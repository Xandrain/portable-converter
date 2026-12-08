"""SVG adapter: resvg renders the drawing to PNG; ImageMagick then makes the other
formats (JPG, WEBP, TIFF, BMP, GIF, ICO, PDF) from that PNG, and applies the
Resolution setting.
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
from universal_converter.adapters.magick import MagickAdapter

TIMEOUT = 120
ICO_RENDER_WIDTH = 256  # icons are rendered at the largest icon size


class SvgAdapter(Adapter):
    """SVG to PNG (resvg only, chained to ImageMagick when needed)."""

    name = "resvg"
    tools = ("resvg",)

    def __init__(self, registry, paths) -> None:
        super().__init__(registry, paths)
        self.magick = MagickAdapter(registry, paths)

    def pool(self, task: Task) -> str:
        return "resvg"

    def needs_magick(self, task: Task) -> bool:
        return task.output_fmt.id != "png" or task.settings.max_edge is not None

    def render_command(self, task: Task, target: Path) -> list[str]:
        args = []
        if task.output_fmt.id == "ico":
            args += ["--width", str(ICO_RENDER_WIDTH)]
        return [*args, str(task.source), str(target)]

    def run(self, task: Task) -> StepGenerator:
        if not self.needs_magick(task):
            result = yield Step(
                "resvg", self.render_command(task, task.part), timeout=TIMEOUT, label="Rendering"
            )
            self.check_result(result, "resvg")
            self.validate_output(task)
            return
        work = self.work_dir(task, "svg")
        try:
            png = work / f"job_{task.id:05d}.png"
            result = yield Step(
                "resvg", self.render_command(task, png), timeout=TIMEOUT, label="Rendering"
            )
            self.check_result(result, "resvg")
            if not png.is_file():
                raise ConversionError("resvg did not produce an image.")
            result = yield Step(
                "magick",
                self.magick.build_command(task, source=png),
                timeout=TIMEOUT,
                label="Converting",
            )
            self.check_result(result, "ImageMagick")
            self.validate_output(task)
        finally:
            self.remove_work_dir(work)


class SvgChainAdapter(SvgAdapter):
    """SVG to formats other than PNG: needs both resvg and ImageMagick."""

    name = "resvg+magick"
    tools = ("resvg", "magick")
