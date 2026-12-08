"""ImageMagick adapter: raster images, HEIC input, ICO and image to PDF."""

from __future__ import annotations

from pathlib import Path

from universal_converter.adapters.base import Adapter, Step, StepGenerator, Task
from universal_converter.presets import (
    IMAGE_QUALITY,
    PNG_LEVEL,
    TIFF_COMPRESS,
    WEBP_METHOD,
)

TIMEOUT = 300
ICO_SIZES = "256,128,64,48,32,16"


class MagickAdapter(Adapter):
    name = "magick"
    tools = ("magick",)

    def build_command(self, task: Task, source: Path | None = None) -> list[str]:
        """``source`` replaces the task's file (an intermediate PNG made from an SVG)."""
        s = task.settings
        out = task.output_fmt.id
        # [0]: first frame / page only (animated GIF, multi-page TIFF).
        args = [
            "-limit", "memory", "1GiB", "-limit", "map", "2GiB",
            f"{source or task.source}[0]",
            "-auto-orient",
        ]  # fmt: skip
        if s.max_edge:
            args += ["-resize", f"{s.max_edge}x{s.max_edge}>"]
        if out == "ico":
            # Icons are at most 256x256; auto-resize builds every standard size.
            args += ["-resize", "256x256>", "-define", f"icon:auto-resize={ICO_SIZES}"]
        if out in ("jpg", "pdf", "bmp"):
            # No transparency: flatten onto white instead of black.
            args += ["-background", "white", "-alpha", "remove", "-alpha", "off"]
        if out in ("jpg", "webp", "pdf"):
            args += ["-quality", str(IMAGE_QUALITY[s.quality])]
        if out == "jpg":
            args += ["-sampling-factor", "4:2:0" if s.quality.value != "high" else "1x1"]
        elif out == "png":
            args += ["-define", f"png:compression-level={PNG_LEVEL[s.compression]}"]
        elif out == "webp":
            args += ["-define", f"webp:method={WEBP_METHOD[s.compression]}"]
        elif out == "tiff":
            args += ["-compress", TIFF_COMPRESS[s.compression]]
        elif out == "pdf":
            args += ["-compress", "JPEG"]
        args.append(str(task.part))
        return args

    def run(self, task: Task) -> StepGenerator:
        result = yield Step("magick", self.build_command(task), timeout=TIMEOUT, label="Converting")
        self.check_result(result, "ImageMagick")
        self.validate_output(task)
