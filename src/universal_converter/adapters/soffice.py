"""LibreOffice adapter: Office documents to PDF and between Writer formats.

Each pool slot has its own LibreOffice profile (``data/lo-profiles/worker-N``), because
two instances sharing a profile fight over the same IPC pipe. Inputs are copied into
``data/temp`` under a plain ASCII name before conversion, which avoids LibreOffice's
problems with accents and very long paths; the result is then moved next to the final
output.
"""

from __future__ import annotations

import shutil
import uuid
from pathlib import Path

from universal_converter import formats
from universal_converter.adapters.base import (
    Adapter,
    ConversionError,
    Step,
    StepGenerator,
    Task,
)

TIMEOUT = 300
ATTEMPTS = 2

# --convert-to argument and extension of the produced file, by output format.
EXPORT_FILTERS: dict[str, tuple[str, str]] = {
    "pdf": ("pdf", "pdf"),
    "docx": ("docx:MS Word 2007 XML", "docx"),
    "doc": ("doc:MS Word 97", "doc"),
    "odt": ("odt", "odt"),
    "rtf": ("rtf:Rich Text Format", "rtf"),
    "txt": ("txt:Text (encoded):UTF8", "txt"),
    "html": ("html:HTML (StarWriter)", "html"),
}

# Import filters forced for some inputs.
IMPORT_FILTERS: dict[str, str] = {
    "txt": "Text (encoded):UTF8",
    # Opens HTML in Writer (not Writer/Web), which can export to every Writer format.
    "html": "HTML (StarWriter)",
}


class SofficeAdapter(Adapter):
    name = "soffice"
    tools = ("soffice",)

    def profile_uri(self, task: Task) -> str:
        return self.paths.lo_profile(task.worker).resolve().as_uri()

    def build_command(
        self, task: Task, staged: Path, outdir: Path, input_id: str | None = None
    ) -> list[str]:
        try:
            convert_to, _ext = EXPORT_FILTERS[task.output_fmt.id]
        except KeyError:
            raise ConversionError(f"Unsupported document format: {task.output_fmt.id}") from None
        args = [
            f"-env:UserInstallation={self.profile_uri(task)}",
            "--headless", "--invisible", "--norestore", "--nolockcheck",
            "--nologo", "--nodefault",
        ]  # fmt: skip
        infilter = IMPORT_FILTERS.get(input_id or task.input_fmt.id)
        if infilter:
            args.append(f"--infilter={infilter}")
        args += ["--convert-to", convert_to, "--outdir", str(outdir), str(staged)]
        return args

    def stage_input(
        self, task: Task, source: Path | None = None, input_id: str | None = None
    ) -> tuple[Path, Path, Path]:
        """Copy the input to an ASCII-only path; return (work dir, staged file, out dir)."""
        source = source or task.source
        extension = formats.get(input_id).extension if input_id else task.input_fmt.extension
        work = self.paths.temp / f"lo-{task.id:05d}-{uuid.uuid4().hex[:8]}"
        indir = work / "in"
        outdir = work / "out"
        indir.mkdir(parents=True)
        outdir.mkdir()
        staged = indir / f"job_{task.id:05d}{extension}"
        try:
            shutil.copyfile(source, staged)
        except OSError as exc:
            shutil.rmtree(work, ignore_errors=True)
            raise ConversionError(f"Cannot read the file: {exc.strerror or exc}") from exc
        self.paths.lo_profile(task.worker).mkdir(parents=True, exist_ok=True)
        return work, staged, outdir

    def run(self, task: Task) -> StepGenerator:
        yield from self.convert(task)

    def convert(
        self, task: Task, source: Path | None = None, input_id: str | None = None
    ) -> StepGenerator:
        """Convert ``source`` (default: the task's file) to ``task.part``.

        Used directly by :meth:`run`, and by the Markdown to PDF chain with the
        intermediate DOCX made by Pandoc.
        """
        work, staged, outdir = self.stage_input(task, source, input_id)
        try:
            _convert_to, ext = EXPORT_FILTERS[task.output_fmt.id]
            produced = outdir / f"{staged.stem}.{ext}"
            command = self.build_command(task, staged, outdir, input_id)
            result = None
            for _attempt in range(ATTEMPTS):
                result = yield Step("soffice", command, timeout=TIMEOUT, label="Converting")
                self.check_result(result, "LibreOffice")
                if produced.is_file():
                    break
                # A brand-new profile makes LibreOffice restart itself once, and the
                # first conversion is sometimes lost (exit 0, no file): try again.
            if not produced.is_file():
                detail = result.error_tail() if result else ""
                raise ConversionError(
                    "LibreOffice could not convert this file" + (f": {detail}" if detail else ".")
                )
            self.validate_output(task, produced)
            shutil.move(str(produced), str(task.part))
        finally:
            shutil.rmtree(work, ignore_errors=True)
