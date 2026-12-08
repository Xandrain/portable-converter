"""Poppler adapter: PDF pages to PNG/JPG/TIFF images (pdftoppm) and PDF to text.

A one-page PDF gives one image file. A longer PDF gives a folder named after the
file, with one image per page (``report/report-01.png``, ``report-02.png``...). The page
count comes from ``pdfinfo`` and the per-page progress from ``pdftoppm -progress``.
"""

from __future__ import annotations

import re
import shutil

from universal_converter.adapters.base import (
    Adapter,
    ConversionError,
    Step,
    StepGenerator,
    StepResult,
    Task,
)
from universal_converter.presets import IMAGE_QUALITY, PDF_TIFF_COMPRESS

INFO_TIMEOUT = 60
TEXT_TIMEOUT = 300
PAGE_TIMEOUT = 60  # per page, on top of a fixed minute

_PAGES_RE = re.compile(r"^Pages:\s+(\d+)", re.MULTILINE)
_PROGRESS_RE = re.compile(r"^\s*(\d+)\s+(\d+)\s")

# pdftoppm option and the extension it gives its files, by output format.
DEVICES = {"png": ("-png", ".png"), "jpg": ("-jpeg", ".jpg"), "tiff": ("-tiff", ".tif")}


def parse_pages(result: StepResult) -> int:
    """Page count from ``pdfinfo`` output."""
    text = result.stdout + "\n" + result.stderr
    if not result.ok:
        low = text.lower()
        if "password" in low or "encrypt" in low:
            raise ConversionError("This PDF is protected by a password.")
        detail = result.error_tail()
        raise ConversionError("Cannot read this PDF" + (f": {detail}" if detail else "."))
    match = _PAGES_RE.search(text)
    if not match or int(match.group(1)) < 1:
        raise ConversionError("This PDF has no pages.")
    return int(match.group(1))


def page_progress(line: str) -> float | None:
    """``pdftoppm -progress`` prints ``<page> <last page> <file>`` after each page."""
    match = _PROGRESS_RE.match(line)
    if not match:
        return None
    done, total = int(match.group(1)), int(match.group(2))
    return done / total if total else None


class PopplerAdapter(Adapter):
    name = "poppler"
    tools = ("pdfinfo", "pdftoppm", "pdftotext")

    def text_command(self, task: Task) -> list[str]:
        return ["-layout", "-enc", "UTF-8", "-eol", "dos", str(task.source), str(task.part)]

    def image_command(self, task: Task, prefix: str, *, single: bool) -> list[str]:
        s = task.settings
        out = task.output_fmt.id
        device, _ext = DEVICES[out]
        args = ["-r", str(s.pdf_dpi), device]
        if out == "jpg":
            args += ["-jpegopt", f"quality={IMAGE_QUALITY[s.quality]},optimize=y"]
        elif out == "tiff":
            args += ["-tiffcompression", PDF_TIFF_COMPRESS[s.compression]]
        args.append("-singlefile" if single else "-progress")
        args += [str(task.source), prefix]
        return args

    def run(self, task: Task) -> StepGenerator:
        if task.output_fmt.id == "txt":
            yield from self._to_text(task)
        elif task.output_fmt.id in DEVICES:
            yield from self._to_images(task)
        else:
            raise ConversionError(f"Unsupported output format for PDF: {task.output_fmt.id}")

    def _to_text(self, task: Task) -> StepGenerator:
        result = yield Step(
            "pdftotext", self.text_command(task), timeout=TEXT_TIMEOUT, label="Extracting text"
        )
        if not result.ok:
            parse_pages(result)  # raises a clear message (password, damaged file)
        self.check_result(result, "Poppler")
        try:
            text = task.part.read_text(encoding="utf-8", errors="replace")
        except OSError:
            raise ConversionError("The engine did not produce an output file.") from None
        if not text.strip():
            raise ConversionError(
                "This PDF contains no text (it may be scanned pages; OCR is not supported)."
            )

    def _to_images(self, task: Task) -> StepGenerator:
        result = yield Step("pdfinfo", [str(task.source)], timeout=INFO_TIMEOUT, label="Reading")
        pages = parse_pages(result)
        _device, ext = DEVICES[task.output_fmt.id]
        work = self.work_dir(task, "pdf")
        try:
            single = pages == 1
            result = yield Step(
                "pdftoppm",
                self.image_command(task, str(work / "page"), single=single),
                timeout=60 + PAGE_TIMEOUT * pages,
                progress=None if single else page_progress,
                progress_stream="stderr",
                label="Rendering pages",
            )
            self.check_result(result, "Poppler")
            produced = sorted(work.glob(f"page*{ext}"))
            if not produced:
                raise ConversionError("Poppler did not produce any image.")
            final_ext = task.output_fmt.extension
            if single:
                shutil.move(str(produced[0]), str(task.part))
            else:
                folder = task.use_folder_output()
                base = task.output.name
                for file in produced:
                    number = file.stem.rsplit("-", 1)[-1]
                    shutil.move(str(file), str(folder / f"{base}-{number}{final_ext}"))
            self.validate_output(task)
        finally:
            self.remove_work_dir(work)
