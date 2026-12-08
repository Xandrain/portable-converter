"""Declarative conversion matrix: which outputs each input format offers, and how.

Each :class:`Rule` says "these inputs can become these outputs with this adapter". The
UI asks :meth:`ConversionMatrix.common_outputs` for the formats every selected file can
be converted to, and only offers those. Routes whose engine is not installed are hidden.

Several adapters chain two engines (Markdown to PDF: Pandoc then LibreOffice; SVG to
JPG: resvg then ImageMagick); their adapter name lists both, and the route is only
offered when both engines are installed.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass

from universal_converter import formats

IMAGES_IN = ("jpg", "png", "webp", "tiff", "bmp", "gif", "heic", "ico")
IMAGES_OUT = ("jpg", "png", "webp", "tiff", "bmp", "gif", "ico", "pdf")
VIDEOS = ("mp4", "mkv", "mov", "avi", "webm")
VIDEO_OUT = (*VIDEOS, "agif")
AUDIOS = ("mp3", "wav", "aac", "flac", "ogg")
WRITER_IN = ("docx", "doc", "odt", "rtf", "txt", "html")
WRITER_OUT = ("pdf", "docx", "odt", "rtf", "txt", "html")
OFFICE_TO_PDF = ("pptx", "ppt", "odp", "xlsx", "xls", "ods")
MARKDOWN_OUT = ("html", "docx", "odt", "rtf", "txt")
TO_MARKDOWN = ("docx", "odt", "rtf", "html")
PDF_OUT = ("png", "jpg", "tiff", "txt")
SVG_CHAIN_OUT = ("jpg", "webp", "tiff", "bmp", "gif", "ico", "pdf")


@dataclass(frozen=True)
class Rule:
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    adapter: str
    same_format: bool = True
    """Allow converting a format to itself (re-encode / resize / compress)."""


RULES: tuple[Rule, ...] = (
    # Images (ImageMagick; HEIC is decoded with the bundled libheif).
    Rule(IMAGES_IN, IMAGES_OUT, "magick"),
    # GIF (possibly animated) to video.
    Rule(("gif",), ("mp4", "webm"), "ffmpeg"),
    # Video to video, animated GIF and audio extraction.
    Rule(VIDEOS, VIDEO_OUT + AUDIOS, "ffmpeg"),
    # Audio to audio.
    Rule(AUDIOS, AUDIOS, "ffmpeg"),
    # Documents (LibreOffice).
    Rule(WRITER_IN, WRITER_OUT, "soffice", same_format=False),
    Rule(OFFICE_TO_PDF, ("pdf",), "soffice"),
    # Markdown (Pandoc); to PDF through a DOCX printed by LibreOffice.
    Rule(("md",), MARKDOWN_OUT, "pandoc"),
    Rule(("md",), ("pdf",), "pandoc+soffice"),
    Rule(TO_MARKDOWN, ("md",), "pandoc"),
    # PDF input: pages to images and text (Poppler), Compress PDF (Ghostscript, optional).
    Rule(("pdf",), PDF_OUT, "poppler"),
    Rule(("pdf",), ("pdf",), "ghostscript"),
    # PDF to Word, best effort (pdf2docx + PyMuPDF, optional separate program).
    Rule(("pdf",), ("docx",), "pdf2docx"),
    # SVG (resvg, then ImageMagick for the other formats and for resizing).
    Rule(("svg",), ("png",), "resvg"),
    Rule(("svg",), SVG_CHAIN_OUT, "resvg+magick"),
)


class ConversionMatrix:
    def __init__(
        self,
        rules: Iterable[Rule] = RULES,
        adapter_available: Callable[[str], bool] | None = None,
    ) -> None:
        self.rules = tuple(rules)
        self._available = adapter_available or (lambda _name: True)
        for rule in self.rules:
            for fmt in (*rule.inputs, *rule.outputs):
                if fmt not in formats.FORMATS:
                    raise ValueError(f"unknown format in conversion matrix: {fmt}")

    def route(self, input_id: str, output_id: str) -> str | None:
        """Adapter name converting ``input_id`` to ``output_id``, or None."""
        for rule in self.rules:
            if input_id in rule.inputs and output_id in rule.outputs:
                if input_id == output_id and not rule.same_format:
                    continue
                if self._available(rule.adapter):
                    return rule.adapter
        return None

    def outputs_for(self, input_id: str) -> list[str]:
        """Every output format reachable from ``input_id``, in display order."""
        found: set[str] = set()
        for rule in self.rules:
            if input_id in rule.inputs and self._available(rule.adapter):
                found.update(o for o in rule.outputs if o != input_id or rule.same_format)
        return sorted(found, key=formats.order_key)

    def common_outputs(self, input_ids: Iterable[str]) -> list[str]:
        """Output formats valid for *every* input format given (the intersection).

        Formats of the inputs' own family come first (images before PDF for images).
        """
        ids = set(input_ids)
        result: set[str] | None = None
        for input_id in ids:
            outs = set(self.outputs_for(input_id))
            result = outs if result is None else result & outs
        families = {formats.get(i).family for i in ids if i in formats.FORMATS}

        def key(fmt_id: str) -> tuple[int, int]:
            same = formats.get(fmt_id).family in families
            return (0 if same else 1, formats.order_key(fmt_id))

        return sorted(result or (), key=key)

    def supported_inputs(self) -> list[str]:
        """Input formats with at least one available route."""
        ids = {i for rule in self.rules for i in rule.inputs}
        return sorted((i for i in ids if self.outputs_for(i)), key=formats.order_key)

    def known_inputs(self) -> list[str]:
        """Input formats with a route, installed or not."""
        ids = {i for rule in self.rules for i in rule.inputs}
        return sorted(ids, key=formats.order_key)
