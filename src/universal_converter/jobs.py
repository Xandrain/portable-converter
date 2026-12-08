"""Job queue: runs conversion tasks with per-engine worker pools.

Everything runs in the Qt event loop of the main thread: engines are external
processes driven by ``QProcess``, so no Python threads are needed. Each engine has a
pool with a fixed number of slots (FFmpeg video 1, ImageMagick one per CPU core,
LibreOffice 2 with one profile per slot...). A job takes a slot of its pool, runs the
steps its adapter yields, writes to a ``.uc-part`` file and renames it at the end.
"""

from __future__ import annotations

import contextlib
import logging
import os
import shutil
import subprocess
import sys
from dataclasses import dataclass, field
from enum import StrEnum
from pathlib import Path

from PySide6.QtCore import QObject, QProcess, QProcessEnvironment, QTimer, Signal

from universal_converter.adapters import Adapter, ConversionError, Step, StepResult, Task
from universal_converter.engines import EngineRegistry

log = logging.getLogger(__name__)

MAX_CAPTURE = 1 << 20  # stdout kept for parsing (ffprobe JSON)
MAX_STDERR = 16 << 10  # stderr tail kept for error messages


def default_pool_sizes(cpu: int | None = None) -> dict[str, int]:
    cpu = cpu or os.cpu_count() or 2
    return {
        "ffmpeg-video": 2 if cpu >= 8 else 1,
        "ffmpeg-audio": max(1, cpu // 2),
        "magick": max(1, min(cpu, 8)),
        "soffice": 2,
        "pandoc": max(1, min(cpu, 4)),
        "poppler": max(1, min(cpu // 2, 4)),
        "resvg": max(1, min(cpu, 8)),
        "ghostscript": max(1, min(cpu // 2, 4)),
    }


class JobState(StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    DONE = "done"
    FAILED = "failed"
    CANCELLED = "cancelled"


STATE_LABELS = {
    JobState.PENDING: "Waiting",
    JobState.RUNNING: "Converting",
    JobState.DONE: "Done",
    JobState.FAILED: "Failed",
    JobState.CANCELLED: "Cancelled",
}


@dataclass
class Job:
    task: Task
    adapter: Adapter
    pool: str
    state: JobState = JobState.PENDING
    progress: float = 0.0
    message: str = ""
    slot: int = -1
    gen: object = None
    step: Step | None = None
    process: QProcess | None = None
    timer: QTimer | None = None
    timed_out: bool = False
    stdout: bytearray = field(default_factory=bytearray)
    stderr: bytearray = field(default_factory=bytearray)
    line_buf: bytearray = field(default_factory=bytearray)
    err_line_buf: bytearray = field(default_factory=bytearray)

    @property
    def id(self) -> int:
        return self.task.id

    @property
    def finished(self) -> bool:
        return self.state in (JobState.DONE, JobState.FAILED, JobState.CANCELLED)


def kill_tree(process: QProcess) -> None:
    """Kill a process and its children (soffice.com starts soffice.bin on Windows)."""
    pid = process.processId()
    if sys.platform == "win32" and pid:
        with contextlib.suppress(OSError, subprocess.TimeoutExpired):
            result = subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(pid)],
                capture_output=True,
                check=False,
                timeout=15,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            if result.returncode == 0:
                return  # QProcess reports the end through finished()
    process.kill()


def unique_output(path: Path, reserved: set[Path] | None = None) -> Path:
    """``path``, or ``name (1).ext``, ``name (2).ext``... if it exists or is reserved."""
    reserved = reserved or set()
    candidate = path
    n = 1
    while candidate.exists() or candidate in reserved:
        candidate = path.with_name(f"{path.stem} ({n}){path.suffix}")
        n += 1
    return candidate


class JobQueue(QObject):
    """Runs jobs; emits progress signals for the UI."""

    job_started = Signal(int)
    job_progress = Signal(int, float)
    job_finished = Signal(int, str, str)  # job id, JobState value, message
    overall_progress = Signal(float)
    all_finished = Signal()

    def __init__(
        self,
        registry: EngineRegistry,
        pool_sizes: dict[str, int] | None = None,
        parent: QObject | None = None,
    ) -> None:
        super().__init__(parent)
        self.registry = registry
        self.pool_sizes = pool_sizes or default_pool_sizes()
        self.jobs: list[Job] = []
        self._by_id: dict[int, Job] = {}
        self._running = False
        self._cancelling = False
        self._schedule_queued = False

    # ------------------------------------------------------------------ public API

    def add(self, task: Task, adapter: Adapter) -> Job:
        job = Job(task=task, adapter=adapter, pool=adapter.pool(task))
        self.jobs.append(job)
        self._by_id[task.id] = job
        return job

    def clear(self) -> None:
        if self._running:
            raise RuntimeError("cannot clear a running queue")
        self.jobs.clear()
        self._by_id.clear()

    def job(self, job_id: int) -> Job:
        return self._by_id[job_id]

    @property
    def running(self) -> bool:
        return self._running

    def start(self) -> None:
        if self._running:
            return
        self._running = True
        self._cancelling = False
        log.info("starting %d job(s)", len(self.jobs))
        self._schedule()

    def cancel(self) -> None:
        """Stop everything: pending jobs are cancelled, running processes killed."""
        if not self._running:
            return
        self._cancelling = True
        for job in self.jobs:
            if job.state is JobState.PENDING:
                self._finish(job, JobState.CANCELLED, "Cancelled", schedule=False)
        for job in list(self.jobs):
            if job.state is JobState.RUNNING:
                if job.process is not None and job.process.state() != QProcess.NotRunning:
                    kill_tree(job.process)  # _on_finished completes the cancellation
                else:
                    self._finish(job, JobState.CANCELLED, "Cancelled", schedule=False)
        self._check_all_done()

    def counts(self) -> dict[JobState, int]:
        out = dict.fromkeys(JobState, 0)
        for job in self.jobs:
            out[job.state] += 1
        return out

    # ------------------------------------------------------------------ scheduling

    def _free_slot(self, pool: str) -> int | None:
        used = {j.slot for j in self.jobs if j.state is JobState.RUNNING and j.pool == pool}
        size = self.pool_sizes.get(pool, 1)
        for slot in range(size):
            if slot not in used:
                return slot
        return None

    def _schedule(self) -> None:
        if not self._running:
            return
        if self._cancelling:
            self._check_all_done()
            return
        for job in self.jobs:
            if job.state is not JobState.PENDING:
                continue
            slot = self._free_slot(job.pool)
            if slot is None:
                continue
            job.slot = slot
            job.task.worker = slot
            job.state = JobState.RUNNING
            job.message = "Starting"
            self.job_started.emit(job.id)
            job.gen = job.adapter.run(job.task)
            self._advance(job, None)
        self._check_all_done()

    def _check_all_done(self) -> None:
        if self._running and all(j.finished for j in self.jobs):
            self._running = False
            self._cancelling = False
            self._emit_overall()
            log.info("queue finished: %s", {k.value: v for k, v in self.counts().items() if v})
            self.all_finished.emit()

    # ------------------------------------------------------------------ steps

    def _advance(self, job: Job, result: StepResult | None) -> None:
        """Send the last step result into the adapter and start the next step."""
        try:
            step = next(job.gen) if result is None else job.gen.send(result)
        except StopIteration:
            self._complete(job)
            return
        except ConversionError as exc:
            self._fail(job, str(exc))
            return
        except Exception as exc:  # a bug in an adapter must not kill the queue
            log.exception("job %d: unexpected error", job.id)
            self._fail(job, f"Unexpected error: {exc}")
            return
        self._start_step(job, step)

    def _start_step(self, job: Job, step: Step) -> None:
        command = self.registry.command(step.tool)
        if command is None:
            self._close_gen(job)
            self._fail(job, f"Engine not found: {step.tool}")
            return
        job.step = step
        job.stdout.clear()
        job.stderr.clear()
        job.line_buf.clear()
        job.err_line_buf.clear()
        job.timed_out = False
        if step.label:
            job.message = step.label

        proc = QProcess(self)
        env = QProcessEnvironment.systemEnvironment()
        for key, value in self.registry.environment(step.tool).items():
            env.insert(key, value)
        proc.setProcessEnvironment(env)
        proc.setProgram(command[0])
        proc.setArguments([*command[1:], *step.args])
        proc.readyReadStandardOutput.connect(lambda j=job: self._on_stdout(j))
        proc.readyReadStandardError.connect(lambda j=job: self._on_stderr(j))
        proc.finished.connect(lambda code, status, j=job: self._on_finished(j, code, status))
        proc.errorOccurred.connect(lambda err, j=job: self._on_error(j, err))
        job.process = proc

        if step.timeout:
            timer = QTimer(self)
            timer.setSingleShot(True)
            timer.timeout.connect(lambda j=job: self._on_timeout(j))
            timer.start(int(step.timeout * 1000))
            job.timer = timer

        log.info("job %d: %s %s", job.id, step.tool, " ".join(step.args))
        proc.start()

    def _on_stdout(self, job: Job) -> None:
        if job.process is None:
            return
        data = bytes(job.process.readAllStandardOutput())
        if len(job.stdout) < MAX_CAPTURE:
            job.stdout.extend(data[: MAX_CAPTURE - len(job.stdout)])
        self._feed_progress(job, data, job.line_buf, "stdout")

    def _on_stderr(self, job: Job) -> None:
        if job.process is None:
            return
        data = bytes(job.process.readAllStandardError())
        job.stderr.extend(data)
        if len(job.stderr) > MAX_STDERR:
            del job.stderr[: len(job.stderr) - MAX_STDERR]
        self._feed_progress(job, data, job.err_line_buf, "stderr")

    def _feed_progress(self, job: Job, data: bytes, buf: bytearray, stream: str) -> None:
        step = job.step
        if step is None or step.progress is None or step.progress_stream != stream:
            return
        buf.extend(data)
        *lines, rest = bytes(buf).replace(b"\r", b"\n").split(b"\n")
        buf[:] = rest
        for raw in lines:
            value = step.progress(raw.decode("utf-8", errors="replace"))
            if value is not None:
                self._set_progress(job, value)

    def _on_timeout(self, job: Job) -> None:
        if job.process is not None and job.process.state() != QProcess.NotRunning:
            log.warning("job %d: timeout, killing %s", job.id, job.step.tool if job.step else "?")
            job.timed_out = True
            kill_tree(job.process)

    def _on_error(self, job: Job, error: QProcess.ProcessError) -> None:
        if error == QProcess.FailedToStart:
            # finished() is not emitted in this case.
            self._release_process(job)
            if self._cancelling:
                self._close_gen(job)
                self._finish(job, JobState.CANCELLED, "Cancelled")
                return
            tool = job.step.tool if job.step else "engine"
            self._advance(job, StepResult(exit_code=-1, stderr=f"Could not start {tool}."))

    def _on_finished(self, job: Job, code: int, status: QProcess.ExitStatus) -> None:
        if job.process is None:
            return
        self._on_stdout(job)
        self._on_stderr(job)
        if job.step and job.step.progress:
            buf = job.err_line_buf if job.step.progress_stream == "stderr" else job.line_buf
            if buf:
                value = job.step.progress(buf.decode("utf-8", errors="replace"))
                if value is not None:
                    self._set_progress(job, value)
        result = StepResult(
            exit_code=code if status == QProcess.NormalExit else -1,
            stdout=job.stdout.decode("utf-8", errors="replace"),
            stderr=job.stderr.decode("utf-8", errors="replace"),
            timed_out=job.timed_out,
        )
        self._release_process(job)
        if self._cancelling:
            self._close_gen(job)
            self._finish(job, JobState.CANCELLED, "Cancelled")
            return
        if not result.ok:
            log.warning("job %d: exit %s: %s", job.id, result.exit_code, result.error_tail(5))
        self._advance(job, result)

    def _release_process(self, job: Job) -> None:
        if job.timer is not None:
            job.timer.stop()
            job.timer.deleteLater()
            job.timer = None
        if job.process is not None:
            job.process.deleteLater()
            job.process = None

    def _close_gen(self, job: Job) -> None:
        if job.gen is not None:
            with contextlib.suppress(Exception):
                job.gen.close()  # runs the adapter's cleanup (finally blocks)

    # ------------------------------------------------------------------ completion

    def _set_progress(self, job: Job, value: float) -> None:
        value = max(0.0, min(1.0, value))
        if value - job.progress >= 0.005 or value >= 1.0:
            job.progress = value
            self.job_progress.emit(job.id, value)
            self._emit_overall()

    def _emit_overall(self) -> None:
        if not self.jobs:
            self.overall_progress.emit(0.0)
            return
        total = sum(1.0 if j.finished else j.progress for j in self.jobs)
        self.overall_progress.emit(total / len(self.jobs))

    def _complete(self, job: Job) -> None:
        task = job.task
        try:
            final = task.output
            if final.exists():  # appeared since the batch was planned
                final = unique_output(final)
            task.part.replace(final)
            task.output = final
        except OSError as exc:
            self._fail(job, f"Cannot write the output file: {exc.strerror or exc}")
            return
        job.progress = 1.0
        self.job_progress.emit(job.id, 1.0)
        self._finish(job, JobState.DONE, "Done")

    def _fail(self, job: Job, message: str) -> None:
        log.warning("job %d failed: %s (%s)", job.id, message, job.task.source)
        self._finish(job, JobState.FAILED, message)

    def _finish(self, job: Job, state: JobState, message: str, *, schedule: bool = True) -> None:
        job.state = state
        job.message = message
        job.step = None
        job.gen = None
        if state is not JobState.DONE:
            part = job.task.part
            with contextlib.suppress(OSError):
                if part.is_dir():
                    shutil.rmtree(part)
                else:
                    part.unlink(missing_ok=True)
        self.job_finished.emit(job.id, state.value, message)
        self._emit_overall()
        if schedule:
            self._queue_schedule()

    def _queue_schedule(self) -> None:
        # Deferred to the event loop: scheduling from inside a finishing job would
        # recurse once per job when many jobs fail immediately.
        if not self._schedule_queued:
            self._schedule_queued = True
            QTimer.singleShot(0, self._run_queued_schedule)

    def _run_queued_schedule(self) -> None:
        self._schedule_queued = False
        self._schedule()
