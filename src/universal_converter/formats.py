"""File formats known to the converter.

A format is identified by a short lowercase id (usually its main extension). The
id is what the conversion matrix, the adapters and the UI use; extensions are only
used to recognise input files.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from pathlib import Path

from universal_converter import spec


class Family(StrEnum):
    DOCUMENT = "document"
    IMAGE = "image"
    VIDEO = "video"
    AUDIO = "audio"


FAMILY_LABELS = {Family(f["id"]): f["label"] for f in spec.load("formats")["families"]}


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
    Format(f["id"], Family(f["family"]), f["label"], tuple(f["extensions"]))
    for f in spec.load("formats")["formats"]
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
