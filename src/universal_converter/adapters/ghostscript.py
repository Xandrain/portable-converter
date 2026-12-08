"""Ghostscript adapter (optional engine): Compress PDF.

Re-writes the PDF with ``pdfwrite`` and a ``-dPDFSETTINGS`` preset chosen by the
Quality setting (High: /printer, Medium: /ebook, Small file: /screen). Pictures are
downsampled, fonts subset. If the result is not smaller, the original is kept as is.
Input and output go through ``data/temp`` under ASCII names.
"""

from __future__ import annotations

import re
import shutil

from universal_converter.adapters.base import (
    Adapter,
    ConversionError,
    Step,
    StepGenerator,
    Task,
)
from universal_converter.presets import GS_PDFSETTINGS

PAGE_TIMEOUT = 30

_TOTAL_RE = re.compile(r"Processing pages \d+ through (\d+)")
_PAGE_RE = re.compile(r"^Page (\d+)\s*$")


def gs_progress():
    """Parse Ghostscript's ``Processing pages 1 through N.`` / ``Page k`` lines."""
    total = 0

    def parse(line: str) -> float | None:
        nonlocal total
        match = _TOTAL_RE.search(line)
        if match:
            total = int(match.group(1))
            return 0.0
        match = _PAGE_RE.match(line.strip())
        if match and total:
            return (int(match.group(1)) - 1) / total
        return None

    return parse


class GhostscriptAdapter(Adapter):
    name = "ghostscript"
    tools = ("gs",)

    def build_command(self, task: Task, source, target) -> list[str]:
        return [
            "-dSAFER", "-dBATCH", "-dNOPAUSE", "-dNOPROMPT",
            "-sDEVICE=pdfwrite",
            "-dCompatibilityLevel=1.7",
            f"-dPDFSETTINGS={GS_PDFSETTINGS[task.settings.quality]}",
            "-dDetectDuplicateImages=true",
            f"-sOutputFile={target}",
            str(source),
        ]  # fmt: skip

    def run(self, task: Task) -> StepGenerator:
        work = self.work_dir(task, "gs")
        try:
            staged = work / f"job_{task.id:05d}.pdf"
            result_pdf = work / f"out_{task.id:05d}.pdf"
            try:
                shutil.copyfile(task.source, staged)
            except OSError as exc:
                raise ConversionError(f"Cannot read the file: {exc.strerror or exc}") from exc
            size = staged.stat().st_size
            result = yield Step(
                "gs",
                self.build_command(task, staged, result_pdf),
                timeout=120 + PAGE_TIMEOUT * max(1, size >> 20),
                progress=gs_progress(),
                label="Compressing",
            )
            self.check_result(result, "Ghostscript")
            self.validate_output(task, result_pdf)
            if result_pdf.stat().st_size >= size:
                # Already optimised: keep the original rather than a bigger copy.
                shutil.copyfile(staged, task.part)
            else:
                shutil.move(str(result_pdf), str(task.part))
        finally:
            self.remove_work_dir(work)
