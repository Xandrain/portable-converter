from __future__ import annotations

import sys
from pathlib import Path

import pytest

from tests.conftest import run_queue
from universal_converter import formats
from universal_converter.adapters.base import Adapter, ConversionError, Step, Task
from universal_converter.engines import EngineRegistry
from universal_converter.jobs import JobQueue, JobState, default_pool_sizes, unique_output
from universal_converter.paths import AppPaths

FAKE = str(Path(__file__).with_name("fake_engine.py"))


class FakeAdapter(Adapter):
    """Runs tests/fake_engine.py; the mode comes from the source file name."""

    name = "fake"
    tools = ("fake",)

    def __init__(self, registry, paths, pool_name="fake", log=None, seconds=0.3, timeout=None):
        super().__init__(registry, paths)
        self.pool_name = pool_name
        self.log = log
        self.seconds = seconds
        self.timeout = timeout
        self.closed: list[int] = []

    def pool(self, task):
        return self.pool_name

    def run(self, task):
        mode = task.source.stem.split("-")[0]
        if mode == "raise":
            raise ConversionError("refused before starting")
        args = [FAKE, mode, str(task.part)]
        if mode == "sleep":
            args += [str(self.seconds), str(self.log)]

        def progress(line):
            return float(line[2:]) if line.startswith("p=") else None

        try:
            result = yield Step("fake", args, timeout=self.timeout, progress=progress)
            self.check_result(result, "Fake")
            if mode == "empty":
                self.validate_output(task)
        finally:
            self.closed.append(task.id)


@pytest.fixture
def env(tmp_path, qapp):
    paths = AppPaths(tmp_path / "app")
    paths.ensure_dirs()
    registry = EngineRegistry(paths=paths)
    registry.overrides["fake"] = [sys.executable, "-u"]
    out = tmp_path / "out"
    out.mkdir()
    return paths, registry, out


def make_task(i: int, out: Path, mode: str) -> Task:
    src = out.parent / f"{mode}-{i}.png"
    src.write_bytes(b"x")
    return Task(
        id=i,
        source=src,
        input_fmt=formats.get("png"),
        output_fmt=formats.get("txt"),
        output=out / f"{mode}-{i}.txt",
    )


def test_success_progress_and_rename(env):
    paths, registry, out = env
    queue = JobQueue(registry, pool_sizes={"fake": 2})
    adapter = FakeAdapter(registry, paths)
    progress: list[float] = []
    finished: list[tuple[int, str]] = []
    queue.job_progress.connect(lambda _i, v: progress.append(v))
    queue.job_finished.connect(lambda i, s, _m: finished.append((i, s)))
    for i in range(3):
        queue.add(make_task(i, out, "ok"), adapter)
    run_queue(queue)
    assert sorted(finished) == [(0, "done"), (1, "done"), (2, "done")]
    for i in range(3):
        assert (out / f"ok-{i}.txt").read_text() == "data"
        assert not (out / f"ok-{i}.uc-part.txt").exists()
    assert 0.5 in progress and progress[-1] == 1.0
    assert queue.counts()[JobState.DONE] == 3


def test_failure_message_and_cleanup(env):
    paths, registry, out = env
    queue = JobQueue(registry, pool_sizes={"fake": 1})
    adapter = FakeAdapter(registry, paths)
    job = queue.add(make_task(1, out, "fail"), adapter)
    run_queue(queue)
    assert job.state is JobState.FAILED
    assert "code 3" in job.message and "something went wrong" in job.message
    assert adapter.closed == [1]
    assert not any(out.iterdir())


def test_empty_output_is_failure(env):
    paths, registry, out = env
    queue = JobQueue(registry)
    job = queue.add(make_task(1, out, "empty"), FakeAdapter(registry, paths))
    run_queue(queue)
    assert job.state is JobState.FAILED
    assert "did not produce" in job.message


def test_error_before_first_step(env):
    paths, registry, out = env
    queue = JobQueue(registry)
    job = queue.add(make_task(1, out, "raise"), FakeAdapter(registry, paths))
    ok = queue.add(make_task(2, out, "ok"), FakeAdapter(registry, paths))
    run_queue(queue)
    assert job.state is JobState.FAILED and job.message == "refused before starting"
    assert ok.state is JobState.DONE


def test_missing_engine(env):
    paths, registry, out = env
    del registry.overrides["fake"]
    queue = JobQueue(registry)
    jobs = [queue.add(make_task(i, out, "ok"), FakeAdapter(registry, paths)) for i in range(50)]
    run_queue(queue)
    assert all(j.state is JobState.FAILED for j in jobs)
    assert "Engine not found" in jobs[0].message


def test_pool_limits_concurrency(env, tmp_path):
    paths, registry, out = env
    log = tmp_path / "times.log"
    queue = JobQueue(registry, pool_sizes={"fake": 2})
    adapter = FakeAdapter(registry, paths, log=log, seconds=0.4)
    for i in range(4):
        queue.add(make_task(i, out, "sleep"), adapter)
    # Count running jobs from the queue's own signals: process start-up times on a busy
    # CI machine make wall-clock overlaps of the child processes unreliable.
    running = peak = 0

    def started(_job_id):
        nonlocal running, peak
        running += 1
        peak = max(peak, running)

    def finished(*_args):
        nonlocal running
        running -= 1

    queue.job_started.connect(started)
    queue.job_finished.connect(finished)
    run_queue(queue)
    assert peak == 2
    assert all(j.state is JobState.DONE for j in queue.jobs)
    assert len(log.read_text().splitlines()) == 8
    slots = {j.slot for j in queue.jobs}
    assert slots == {0, 1}


def test_timeout_kills_process(env, tmp_path):
    paths, registry, out = env
    queue = JobQueue(registry)
    adapter = FakeAdapter(registry, paths, log=tmp_path / "t.log", seconds=20, timeout=0.5)
    job = queue.add(make_task(1, out, "sleep"), adapter)
    run_queue(queue, timeout_s=10)
    assert job.state is JobState.FAILED
    assert "took too long" in job.message


def test_cancel(env, tmp_path):
    from PySide6.QtCore import QTimer

    paths, registry, out = env
    queue = JobQueue(registry, pool_sizes={"fake": 1})
    adapter = FakeAdapter(registry, paths, log=tmp_path / "c.log", seconds=20)
    jobs = [queue.add(make_task(i, out, "sleep"), adapter) for i in range(3)]
    queue.job_started.connect(lambda _i: QTimer.singleShot(300, queue.cancel))
    run_queue(queue, timeout_s=10)
    assert [j.state for j in jobs] == [JobState.CANCELLED] * 3
    assert adapter.closed == [0]  # cleanup ran for the job that had started
    assert not any(out.iterdir())


def test_queue_can_run_again(env):
    paths, registry, out = env
    queue = JobQueue(registry)
    adapter = FakeAdapter(registry, paths)
    queue.add(make_task(1, out, "ok"), adapter)
    run_queue(queue)
    queue.clear()
    queue.add(make_task(2, out, "ok"), adapter)
    run_queue(queue)
    assert (out / "ok-2.txt").exists()


def test_unique_output(tmp_path):
    target = tmp_path / "a.pdf"
    assert unique_output(target) == target
    target.write_bytes(b"")
    assert unique_output(target) == tmp_path / "a (1).pdf"
    assert unique_output(target, {tmp_path / "a (1).pdf"}) == tmp_path / "a (2).pdf"


def test_default_pool_sizes():
    sizes = default_pool_sizes(4)
    assert sizes["ffmpeg-video"] == 1
    assert sizes["soffice"] == 2
    assert sizes["magick"] == 4
    assert default_pool_sizes(32)["magick"] == 8
    assert default_pool_sizes(8)["ffmpeg-video"] == 2
