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
from universal_converter.adapters.magick import MagickAdapter
from universal_converter.adapters.soffice import SofficeAdapter

ADAPTER_CLASSES: dict[str, type[Adapter]] = {
    cls.name: cls for cls in (FFmpegAdapter, MagickAdapter, SofficeAdapter)
}

__all__ = [
    "ADAPTER_CLASSES",
    "Adapter",
    "ConversionError",
    "FFmpegAdapter",
    "MagickAdapter",
    "SofficeAdapter",
    "Step",
    "StepGenerator",
    "StepResult",
    "Task",
]
