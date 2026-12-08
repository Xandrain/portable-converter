"""pdf2docx adapter (optional engine): PDF to Word, best effort.

Runs ``engines/pdf2docx/python/pdf2docx_cli.py`` with the embedded Python next to it
(pdf2docx + PyMuPDF, AGPL, in a separate process; built by ``tools/build_pdf2docx.py``).
Text, simple tables and pictures come out well; complex layouts, columns and forms
are approximated, and scanned PDFs give pictures without editable text (no OCR).
The UI says so when this route is chosen.

Input and output go through ``data/temp`` under ASCII names.
"""

from __future__ import annotations

import shutil

from universal_converter.adapters.base import (
    Adapter,
    ConversionError,
    Step,
    StepGenerator,
    StepResult,
    Task,
)

PAGE_TIMEOUT = 30  # seconds per MiB of PDF, on top of a fixed 10 minutes

BEST_EFFORT_NOTE = (
    "PDF to Word is best effort: text, simple tables and pictures are kept, but complex "
    "layouts may change and scanned pages stay pictures (no text recognition)."
)


def cli_progress(line: str) -> float | None:
    """``PROGRESS <done> <total>`` lines printed by pdf2docx_cli."""
    parts = line.split()
    if len(parts) == 3 and parts[0] == "PROGRESS":
        try:
            done, total = int(parts[1]), int(parts[2])
        except ValueError:
            return None
        return done / total if total > 0 else None
    return None


def explain_failure(result: StepResult) -> ConversionError:
    if result.timed_out:
        return ConversionError("PDF to Word took too long and was stopped.")
    detail = result.error_tail(1)
    if result.exit_code == 3:
        if "password" in detail.lower():
            return ConversionError("This PDF is protected by a password.")
        return ConversionError("Cannot read this PDF" + (f": {detail}" if detail else "."))
    return ConversionError(
        f"PDF to Word failed (code {result.exit_code})" + (f": {detail}" if detail else ".")
    )


class Pdf2DocxAdapter(Adapter):
    name = "pdf2docx"
    tools = ("pdf2docx",)

    def run(self, task: Task) -> StepGenerator:
        work = self.work_dir(task, "p2d")
        try:
            staged = work / f"job_{task.id:05d}.pdf"
            out = work / f"out_{task.id:05d}.docx"
            try:
                shutil.copyfile(task.source, staged)
            except OSError as exc:
                raise ConversionError(f"Cannot read the file: {exc.strerror or exc}") from exc
            size_mib = staged.stat().st_size >> 20
            result = yield Step(
                "pdf2docx",
                [str(staged), str(out)],
                timeout=600 + PAGE_TIMEOUT * max(1, size_mib),
                progress=cli_progress,
                label="Converting (best effort)",
            )
            if not result.ok:
                raise explain_failure(result)
            self.validate_output(task, out)
            shutil.move(str(out), str(task.part))
        finally:
            self.remove_work_dir(work)
