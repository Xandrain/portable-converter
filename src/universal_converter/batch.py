"""Collecting input files and planning a batch of conversion tasks."""

from __future__ import annotations

import os
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import Path

from universal_converter import formats
from universal_converter.adapters.base import PART_MARK, Task
from universal_converter.jobs import unique_output
from universal_converter.matrix import ConversionMatrix
from universal_converter.presets import ConversionSettings


@dataclass
class Collected:
    files: list[Path] = field(default_factory=list)
    unsupported: list[Path] = field(default_factory=list)


def collect_files(
    paths: Iterable[Path | str],
    supported: set[str],
    *,
    recursive: bool = False,
) -> Collected:
    """Expand files and folders into the list of supported files.

    ``supported`` holds input format ids. Folders are scanned (with sub-folders when
    ``recursive``); hidden files and our own ``.uc-part`` leftovers are ignored.
    """
    out = Collected()
    seen: set[Path] = set()

    def consider(path: Path, *, explicit: bool) -> None:
        key = path.resolve() if path.exists() else path
        if key in seen or PART_MARK in path.name:
            return
        seen.add(key)
        fmt = formats.detect(path)
        if fmt is not None and fmt.id in supported:
            out.files.append(path)
        elif explicit or not path.name.startswith("."):
            out.unsupported.append(path)

    for item in paths:
        path = Path(item)
        if path.is_dir():
            walker = (
                os.walk(path) if recursive else [(str(path), [], [c.name for c in path.iterdir()])]
            )
            for folder, dirs, names in walker:
                dirs[:] = sorted(d for d in dirs if not d.startswith(".") and PART_MARK not in d)
                for name in sorted(names, key=str.lower):
                    child = Path(folder) / name
                    if child.is_file() and not name.startswith("."):
                        consider(child, explicit=False)
        elif path.is_file():
            consider(path, explicit=True)
    return out


@dataclass
class PlannedTask:
    task: Task
    adapter: str


def plan_tasks(
    files: list[Path],
    output_id: str,
    matrix: ConversionMatrix,
    settings: ConversionSettings,
    output_dir: Path | None,
    *,
    first_id: int = 1,
) -> tuple[list[PlannedTask], list[tuple[Path, str]]]:
    """Create one task per file. ``output_dir`` None means "same folder as the source".

    Returns the planned tasks and the skipped files with a reason.
    """
    out_fmt = formats.get(output_id)
    planned: list[PlannedTask] = []
    skipped: list[tuple[Path, str]] = []
    reserved: set[Path] = set()
    next_id = first_id
    for src in files:
        in_fmt = formats.detect(src)
        if in_fmt is None:
            skipped.append((src, "Unknown file type"))
            continue
        adapter = matrix.route(in_fmt.id, output_id)
        if adapter is None:
            skipped.append((src, f"Cannot convert {in_fmt.id.upper()} to {out_fmt.id.upper()}"))
            continue
        folder = output_dir if output_dir is not None else src.parent
        target = unique_output(folder / (src.stem + out_fmt.extension), reserved | {src})
        reserved.add(target)
        task = Task(
            id=next_id,
            source=src,
            input_fmt=in_fmt,
            output_fmt=out_fmt,
            output=target,
            settings=settings,
        )
        next_id += 1
        planned.append(PlannedTask(task, adapter))
    return planned, skipped
