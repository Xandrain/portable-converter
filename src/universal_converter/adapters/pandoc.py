"""Pandoc adapter: Markdown to HTML/DOCX/ODT/RTF/TXT, documents to Markdown, and
Markdown to PDF (Pandoc to DOCX, then LibreOffice to PDF: no LaTeX needed).
"""

from __future__ import annotations

from pathlib import Path

from universal_converter.adapters.base import (
    Adapter,
    ConversionError,
    Step,
    StepGenerator,
    Task,
)
from universal_converter.adapters.soffice import SofficeAdapter

TIMEOUT = 300

# Pandoc reader for each input format.
READERS = {
    "md": "gfm",
    "docx": "docx",
    "odt": "odt",
    "rtf": "rtf",
    "html": "html",
}

# Pandoc writer for each output format, and whether it needs --standalone.
WRITERS: dict[str, tuple[str, bool]] = {
    "html": ("html5", True),
    "docx": ("docx", False),
    "odt": ("odt", False),
    "rtf": ("rtf", True),
    "txt": ("plain", False),
    "md": ("gfm", False),
}


def pandoc_args(
    source: Path, input_id: str, output_id: str, target: Path, *, title: str
) -> list[str]:
    try:
        reader = READERS[input_id]
        writer, standalone = WRITERS[output_id]
    except KeyError:
        raise ConversionError(
            f"Pandoc cannot convert {input_id.upper()} to {output_id.upper()}."
        ) from None
    args = ["--from", reader, "--to", writer, "--output", str(target)]
    if standalone:
        args.append("--standalone")
    if output_id == "html":
        # One self-contained file: pictures are embedded, styles inline.
        args += ["--embed-resources", "--metadata", f"pagetitle={title}"]
    if output_id in ("md", "txt"):
        args.append("--wrap=none")
    # Relative picture paths in Markdown/HTML are resolved next to the source file.
    args += ["--resource-path", str(source.parent), str(source)]
    return args


class PandocAdapter(Adapter):
    name = "pandoc"
    tools = ("pandoc",)

    def build_command(self, task: Task, target: Path | None = None) -> list[str]:
        return pandoc_args(
            task.source,
            task.input_fmt.id,
            task.output_fmt.id,
            target or task.part,
            title=task.source.stem,
        )

    def run(self, task: Task) -> StepGenerator:
        result = yield Step("pandoc", self.build_command(task), timeout=TIMEOUT, label="Converting")
        self.check_result(result, "Pandoc")
        self.validate_output(task)


class MarkdownPdfAdapter(Adapter):
    """Markdown to PDF: Pandoc writes a DOCX in data/temp, LibreOffice prints it."""

    name = "pandoc+soffice"
    tools = ("pandoc", "soffice")

    def __init__(self, registry, paths) -> None:
        super().__init__(registry, paths)
        self.soffice = SofficeAdapter(registry, paths)

    def pool(self, task: Task) -> str:
        # The LibreOffice step needs a LibreOffice profile slot.
        return "soffice"

    def build_command(self, task: Task, docx: Path) -> list[str]:
        return pandoc_args(task.source, task.input_fmt.id, "docx", docx, title=task.source.stem)

    def run(self, task: Task) -> StepGenerator:
        work = self.work_dir(task, "md")
        try:
            docx = work / f"job_{task.id:05d}.docx"
            result = yield Step(
                "pandoc", self.build_command(task, docx), timeout=TIMEOUT, label="Converting"
            )
            self.check_result(result, "Pandoc")
            if not docx.is_file():
                raise ConversionError("Pandoc did not produce the intermediate document.")
            yield from self.soffice.convert(task, docx, "docx")
        finally:
            self.remove_work_dir(work)
