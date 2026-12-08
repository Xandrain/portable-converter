"""Common types for engine adapters.

An adapter turns one :class:`Task` (convert this file to that format) into a sequence
of :class:`Step` (run this tool with these arguments). ``Adapter.run`` is a generator:
it yields a step, the job queue runs it asynchronously with ``QProcess`` and sends the
:class:`StepResult` back into the generator, which yields the next step or returns.
This lets an adapter use the result of a step (e.g. the duration found by ffprobe) to
build the next command, without threads.

The output is always written to ``task.part`` (same folder and extension as the final
file, with ``.uc-part`` in the name); the job queue renames it once the adapter has
returned and :meth:`Adapter.validate_output` passed. An adapter that produces several
files (one image per PDF page) calls :meth:`Task.use_folder_output`: the output then
becomes a folder named after the file, written as ``<name>.uc-part`` and renamed the
same way.
"""

from __future__ import annotations

import shutil
import uuid
from collections.abc import Callable, Generator
from dataclasses import dataclass, field
from pathlib import Path

from universal_converter.engines import EngineRegistry
from universal_converter.formats import Format
from universal_converter.paths import AppPaths
from universal_converter.presets import ConversionSettings

PART_MARK = ".uc-part"

# First bytes of output files, used to validate results.
MAGIC: dict[str, tuple[bytes, ...]] = {
    "pdf": (b"%PDF",),
    "png": (b"\x89PNG\r\n\x1a\n",),
    "jpg": (b"\xff\xd8\xff",),
    "gif": (b"GIF87a", b"GIF89a"),
    "agif": (b"GIF87a", b"GIF89a"),
    "bmp": (b"BM",),
    "tiff": (b"II*\x00", b"MM\x00*"),
    "ico": (b"\x00\x00\x01\x00",),
    "webp": (b"RIFF",),
    "docx": (b"PK\x03\x04",),
    "odt": (b"PK\x03\x04",),
    "rtf": (b"{\\rtf",),
    "doc": (b"\xd0\xcf\x11\xe0",),
    "mkv": (b"\x1a\x45\xdf\xa3",),
    "webm": (b"\x1a\x45\xdf\xa3",),
    "flac": (b"fLaC",),
    "ogg": (b"OggS",),
    "wav": (b"RIFF",),
    "avi": (b"RIFF",),
}


class ConversionError(Exception):
    """A conversion failed; the message is shown to the user."""


@dataclass
class Task:
    """One file to convert."""

    id: int
    source: Path
    input_fmt: Format
    output_fmt: Format
    output: Path
    settings: ConversionSettings = field(default_factory=ConversionSettings)
    worker: int = 0
    """Index of the pool slot running the task (selects the LibreOffice profile)."""
    folder_output: bool = False
    """True when :attr:`output` is a folder holding several files (see use_folder_output)."""

    @property
    def part(self) -> Path:
        """Temporary output path, renamed to :attr:`output` on success."""
        if self.folder_output:
            return self.output.with_name(self.output.name + PART_MARK)
        return self.output.with_name(self.output.stem + PART_MARK + self.output.suffix)

    def use_folder_output(self) -> Path:
        """Switch to a folder output (``report.png`` -> ``report/``); returns the part folder.

        The files inside are named ``<folder name>-<n><ext>``.
        """
        if not self.folder_output:
            self.output = self.output.with_name(self.output.stem)
            self.folder_output = True
        self.part.mkdir(parents=True, exist_ok=True)
        return self.part


@dataclass
class Step:
    """One external process to run."""

    tool: str
    args: list[str]
    timeout: float | None = None
    """Seconds before the process is killed; None for no limit."""
    progress: Callable[[str], float | None] | None = None
    """Called with each output line; returns a fraction 0..1 or None."""
    progress_stream: str = "stdout"
    """Where the progress lines are printed: ``stdout`` or ``stderr``."""
    label: str = ""


@dataclass
class StepResult:
    exit_code: int
    stdout: str = ""
    stderr: str = ""
    timed_out: bool = False

    @property
    def ok(self) -> bool:
        return self.exit_code == 0 and not self.timed_out

    def error_tail(self, lines: int = 3) -> str:
        """Last meaningful lines of stderr (or stdout), for error messages."""
        text = self.stderr.strip() or self.stdout.strip()
        tail = [ln.strip() for ln in text.splitlines() if ln.strip()][-lines:]
        return " | ".join(tail)


StepGenerator = Generator[Step, StepResult, None]


class Adapter:
    """Base class of engine adapters."""

    name = "base"
    tools: tuple[str, ...] = ()
    """Tools that must be available for the adapter to work."""

    def __init__(self, registry: EngineRegistry, paths: AppPaths) -> None:
        self.registry = registry
        self.paths = paths

    def available(self) -> bool:
        return not self.registry.missing(self.tools)

    def pool(self, task: Task) -> str:
        """Name of the worker pool that runs ``task``."""
        return self.name

    def run(self, task: Task) -> StepGenerator:  # pragma: no cover - abstract
        raise NotImplementedError
        yield  # makes this a generator

    def work_dir(self, task: Task, prefix: str) -> Path:
        """A fresh ASCII-named folder in ``data/temp`` for intermediate files."""
        work = self.paths.temp / f"{prefix}-{task.id:05d}-{uuid.uuid4().hex[:8]}"
        work.mkdir(parents=True)
        return work

    @staticmethod
    def remove_work_dir(work: Path) -> None:
        shutil.rmtree(work, ignore_errors=True)

    def validate_output(self, task: Task, path: Path | None = None) -> None:
        """Raise :class:`ConversionError` if the output file is missing or wrong."""
        path = path or task.part
        if path.is_dir():
            files = sorted(p for p in path.iterdir() if p.is_file())
            if not files:
                raise ConversionError("The engine did not produce any file.")
            for file in files:
                self.validate_output(task, file)
            return
        try:
            size = path.stat().st_size
        except OSError:
            raise ConversionError("The engine did not produce an output file.") from None
        if size == 0:
            raise ConversionError("The output file is empty.")
        magic = MAGIC.get(task.output_fmt.id)
        if magic:
            with path.open("rb") as fh:
                head = fh.read(16)
            if not any(head.startswith(m) for m in magic):
                raise ConversionError("The output file is not a valid " + task.output_fmt.label)

    def check_result(self, result: StepResult, what: str) -> None:
        if result.timed_out:
            raise ConversionError(f"{what} took too long and was stopped.")
        if result.exit_code != 0:
            detail = result.error_tail()
            raise ConversionError(
                f"{what} failed (code {result.exit_code})" + (f": {detail}" if detail else ".")
            )
