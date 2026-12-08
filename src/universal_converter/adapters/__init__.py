"""Engine adapters: turn a conversion task into engine command lines."""

from __future__ import annotations

from universal_converter.adapters.base import (
    Adapter,
    ConversionError,
    Step,
    StepGenerator,
    StepResult,
    Task,
)
from universal_converter.adapters.ffmpeg import FFmpegAdapter
from universal_converter.adapters.ghostscript import GhostscriptAdapter
from universal_converter.adapters.magick import MagickAdapter
from universal_converter.adapters.pandoc import MarkdownPdfAdapter, PandocAdapter
from universal_converter.adapters.pdf2docx import Pdf2DocxAdapter
from universal_converter.adapters.poppler import PopplerAdapter
from universal_converter.adapters.soffice import SofficeAdapter
from universal_converter.adapters.svg import SvgAdapter, SvgChainAdapter

ADAPTER_CLASSES: dict[str, type[Adapter]] = {
    cls.name: cls
    for cls in (
        FFmpegAdapter,
        MagickAdapter,
        SofficeAdapter,
        PandocAdapter,
        MarkdownPdfAdapter,
        PopplerAdapter,
        SvgAdapter,
        SvgChainAdapter,
        GhostscriptAdapter,
        Pdf2DocxAdapter,
    )
}

__all__ = [
    "ADAPTER_CLASSES",
    "Adapter",
    "ConversionError",
    "FFmpegAdapter",
    "GhostscriptAdapter",
    "MagickAdapter",
    "MarkdownPdfAdapter",
    "PandocAdapter",
    "Pdf2DocxAdapter",
    "PopplerAdapter",
    "SofficeAdapter",
    "Step",
    "StepGenerator",
    "StepResult",
    "SvgAdapter",
    "SvgChainAdapter",
    "Task",
]
