"""File formats known to the converter.

A format is identified by a short lowercase id (usually its main extension). The
id is what the conversion matrix, the adapters and the UI use; extensions are only
used to recognise input files.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from pathlib import Path


class Family(StrEnum):
    DOCUMENT = "document"
    IMAGE = "image"
    VIDEO = "video"
    AUDIO = "audio"


FAMILY_LABELS = {
    Family.DOCUMENT: "Documents",
    Family.IMAGE: "Images",
    Family.VIDEO: "Video",
    Family.AUDIO: "Audio",
}


@dataclass(frozen=True)
class Format:
    id: str
    family: Family
    label: str
    extensions: tuple[str, ...]

    @property
    def extension(self) -> str:
        """Extension used for output files, with the leading dot."""
        return "." + self.extensions[0]

    @property
    def display(self) -> str:
        return f"{self.id.upper()} - {self.label}"


_FORMATS = [
    # Documents
    Format("pdf", Family.DOCUMENT, "PDF document", ("pdf",)),
    Format("docx", Family.DOCUMENT, "Word document", ("docx",)),
    Format("doc", Family.DOCUMENT, "Word 97-2003 document", ("doc",)),
    Format("odt", Family.DOCUMENT, "OpenDocument text", ("odt",)),
    Format("rtf", Family.DOCUMENT, "Rich Text Format", ("rtf",)),
    Format("txt", Family.DOCUMENT, "Plain text", ("txt",)),
    Format("html", Family.DOCUMENT, "Web page", ("html", "htm")),
    Format("md", Family.DOCUMENT, "Markdown", ("md", "markdown")),
    Format("pptx", Family.DOCUMENT, "PowerPoint presentation", ("pptx",)),
    Format("ppt", Family.DOCUMENT, "PowerPoint 97-2003 presentation", ("ppt",)),
    Format("odp", Family.DOCUMENT, "OpenDocument presentation", ("odp",)),
    Format("xlsx", Family.DOCUMENT, "Excel workbook", ("xlsx",)),
    Format("xls", Family.DOCUMENT, "Excel 97-2003 workbook", ("xls",)),
    Format("ods", Family.DOCUMENT, "OpenDocument spreadsheet", ("ods",)),
    # Images
    Format("jpg", Family.IMAGE, "JPEG image", ("jpg", "jpeg", "jpe", "jfif")),
    Format("png", Family.IMAGE, "PNG image", ("png",)),
    Format("webp", Family.IMAGE, "WebP image", ("webp",)),
    Format("tiff", Family.IMAGE, "TIFF image", ("tiff", "tif")),
    Format("bmp", Family.IMAGE, "Bitmap image", ("bmp",)),
    Format("gif", Family.IMAGE, "GIF image", ("gif",)),
    Format("heic", Family.IMAGE, "HEIC photo", ("heic", "heif")),
    Format("svg", Family.IMAGE, "SVG vector image", ("svg",)),
    Format("ico", Family.IMAGE, "Windows icon", ("ico",)),
    # Video
    Format("mp4", Family.VIDEO, "MP4 video (H.264)", ("mp4", "m4v")),
    Format("mkv", Family.VIDEO, "Matroska video", ("mkv",)),
    Format("mov", Family.VIDEO, "QuickTime video", ("mov",)),
    Format("avi", Family.VIDEO, "AVI video", ("avi",)),
    Format("webm", Family.VIDEO, "WebM video (VP9)", ("webm",)),
    Format("agif", Family.VIDEO, "Animated GIF", ("gif",)),
    # Audio
    Format("mp3", Family.AUDIO, "MP3 audio", ("mp3",)),
    Format("wav", Family.AUDIO, "WAV audio", ("wav",)),
    Format("aac", Family.AUDIO, "AAC audio", ("aac", "m4a")),
    Format("flac", Family.AUDIO, "FLAC audio", ("flac",)),
    Format("ogg", Family.AUDIO, "Ogg Vorbis audio", ("ogg", "oga")),
]

FORMATS: dict[str, Format] = {f.id: f for f in _FORMATS}
"""All formats by id, in display order."""

# "agif" (animated GIF output) shares the .gif extension; a .gif input is the image format.
_BY_EXTENSION: dict[str, Format] = {}
for _fmt in _FORMATS:
    for _ext in _fmt.extensions:
        _BY_EXTENSION.setdefault(_ext, _fmt)


def get(fmt_id: str) -> Format:
    return FORMATS[fmt_id]


def detect(path: Path | str) -> Format | None:
    """Return the input format of ``path`` from its extension, or None if unknown."""
    ext = Path(path).suffix.lower().lstrip(".")
    return _BY_EXTENSION.get(ext)


def order_key(fmt_id: str) -> int:
    """Sort key that keeps formats in display order."""
    return list(FORMATS).index(fmt_id)
