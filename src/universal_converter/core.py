"""Wires the engine registry, adapters and conversion matrix together."""

from __future__ import annotations

from universal_converter.adapters import ADAPTER_CLASSES, Adapter
from universal_converter.engines import EngineRegistry
from universal_converter.matrix import ConversionMatrix
from universal_converter.paths import AppPaths

# What each adapter is for, to explain missing engines to the user.
ADAPTER_PURPOSE = {
    "ffmpeg": ("FFmpeg", "video and audio"),
    "magick": ("ImageMagick", "images"),
    "soffice": ("LibreOffice", "documents"),
}


class ConverterCore:
    def __init__(self, paths: AppPaths, registry: EngineRegistry | None = None) -> None:
        self.paths = paths
        self.registry = registry or EngineRegistry.load(paths)
        self.adapters: dict[str, Adapter] = {
            name: cls(self.registry, paths) for name, cls in ADAPTER_CLASSES.items()
        }
        self.matrix = ConversionMatrix(adapter_available=self.adapter_available)

    def adapter_available(self, name: str) -> bool:
        adapter = self.adapters.get(name)
        return adapter is not None and adapter.available()

    def missing(self) -> list[tuple[str, str]]:
        """(engine label, purpose) of every adapter whose engine is not installed."""
        return [
            ADAPTER_PURPOSE.get(name, (name, name))
            for name in self.adapters
            if not self.adapter_available(name)
        ]

    def supported_inputs(self) -> set[str]:
        return set(self.matrix.supported_inputs())
