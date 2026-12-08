"""Engine registry: which bundled tools are installed and where.

Two levels:

* a **package** is one entry of ``engines.json`` (``ffmpeg``, ``libreoffice``...), installed
  in ``engines/<name>/`` by ``tools/fetch_engines.py``, which writes a ``.engine.json``
  stamp with the installed version. Packages carry the version information that a
  future "check for updates" feature compares with a remote manifest.
* a **tool** is one executable inside a package (``ffmpeg`` and ``ffprobe`` both live in
  the ``ffmpeg`` package). Adapters ask the registry for a tool's command line.

For development on a machine without the bundled engines (Linux CI, quick tests), set
``UC_SYSTEM_ENGINES=1`` to fall back to tools found on ``PATH``. The packaged app never
does this, so it only ever runs its own binaries.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import sys
from dataclasses import dataclass, field
from pathlib import Path

from universal_converter.paths import AppPaths

ENV_SYSTEM_ENGINES = "UC_SYSTEM_ENGINES"
STAMP_NAME = ".engine.json"  # written by tools/fetch_engines.py


@dataclass(frozen=True)
class ToolSpec:
    """Where to find one executable."""

    package: str
    candidates: tuple[str, ...]
    """Paths relative to ``engines/<package>/``; ``**`` searches any depth."""
    system_names: tuple[str, ...] = ()
    """Names to look up on PATH when ``UC_SYSTEM_ENGINES=1``."""
    script: str = ""
    """For an interpreter (embedded Python): script it runs, relative to the package."""


TOOLS: dict[str, ToolSpec] = {
    "ffmpeg": ToolSpec("ffmpeg", ("bin/ffmpeg.exe", "ffmpeg.exe"), ("ffmpeg",)),
    "ffprobe": ToolSpec("ffmpeg", ("bin/ffprobe.exe", "ffprobe.exe"), ("ffprobe",)),
    "magick": ToolSpec("imagemagick", ("magick.exe", "**/magick.exe"), ("magick", "convert")),
    "soffice": ToolSpec(
        "libreoffice",
        ("program/soffice.com", "LibreOffice/program/soffice.com", "**/program/soffice.com"),
        ("soffice", "libreoffice"),
    ),
    "pandoc": ToolSpec("pandoc", ("pandoc.exe",), ("pandoc",)),
    "resvg": ToolSpec("resvg", ("resvg.exe",), ("resvg",)),
    "pdftoppm": ToolSpec("poppler", ("Library/bin/pdftoppm.exe", "**/pdftoppm.exe"), ("pdftoppm",)),
    "pdftotext": ToolSpec(
        "poppler", ("Library/bin/pdftotext.exe", "**/pdftotext.exe"), ("pdftotext",)
    ),
    "pdfinfo": ToolSpec("poppler", ("Library/bin/pdfinfo.exe", "**/pdfinfo.exe"), ("pdfinfo",)),
    "gs": ToolSpec("ghostscript", ("bin/gswin64c.exe", "**/gswin64c.exe"), ("gswin64c", "gs")),
    "pdf2docx": ToolSpec(
        "pdf2docx", ("python/python.exe",), ("pdf2docx_cli",), script="python/pdf2docx_cli.py"
    ),
}

PACKAGE_LABELS = {
    "ffmpeg": "FFmpeg",
    "libreoffice": "LibreOffice",
    "pandoc": "Pandoc",
    "imagemagick": "ImageMagick",
    "resvg": "resvg",
    "poppler": "Poppler",
    "ghostscript": "Ghostscript",
    "pdf2docx": "pdf2docx (PyMuPDF)",
}


@dataclass
class Package:
    """One engine package from ``engines.json`` and its installed state."""

    name: str
    manifest_version: str
    license: str = ""
    homepage: str = ""
    source_url: str = ""
    installed_version: str | None = None
    directory: Path | None = None

    @property
    def label(self) -> str:
        return PACKAGE_LABELS.get(self.name, self.name)

    @property
    def installed(self) -> bool:
        return self.installed_version is not None

    @property
    def outdated(self) -> bool:
        """Installed, but older than the version pinned in ``engines.json``.

        A newer version (installed by the in-app updater) is not outdated.
        """
        if not self.installed or not self.manifest_version:
            return False
        if self.installed_version == "unknown":
            return True
        return version_key(self.installed_version or "") < version_key(self.manifest_version)


@dataclass
class EngineRegistry:
    """Resolves tools to command lines and reports what is installed."""

    paths: AppPaths
    allow_system: bool = False
    packages: dict[str, Package] = field(default_factory=dict)
    overrides: dict[str, list[str]] = field(default_factory=dict)
    """Tool name -> full command prefix; used by tests to plug in fake engines."""
    _cache: dict[str, list[str] | None] = field(default_factory=dict, repr=False)

    @classmethod
    def load(cls, paths: AppPaths, *, allow_system: bool | None = None) -> EngineRegistry:
        if allow_system is None:
            allow_system = os.environ.get(ENV_SYSTEM_ENGINES, "") not in ("", "0")
        reg = cls(paths=paths, allow_system=allow_system)
        reg.refresh()
        return reg

    def refresh(self) -> None:
        """Re-read ``engines.json`` and the installed stamps (e.g. after an update)."""
        self._cache.clear()
        self.packages = {}
        manifest = self.paths.root / "engines.json"
        try:
            entries = json.loads(manifest.read_text(encoding="utf-8")).get("engines", [])
        except (OSError, json.JSONDecodeError):
            entries = []
        for entry in entries:
            pkg = Package(
                name=entry.get("name", ""),
                manifest_version=entry.get("version", ""),
                license=entry.get("license", ""),
                homepage=entry.get("homepage", ""),
                source_url=entry.get("source_url", ""),
            )
            self._read_stamp(pkg)
            self.packages[pkg.name] = pkg
        # Packages installed without a manifest entry still count.
        if self.paths.engines.is_dir():
            for folder in self.paths.engines.iterdir():
                if folder.is_dir() and folder.name not in self.packages:
                    pkg = Package(name=folder.name, manifest_version="")
                    self._read_stamp(pkg)
                    if pkg.installed:
                        self.packages[pkg.name] = pkg

    def _read_stamp(self, pkg: Package) -> None:
        folder = self.paths.engine_dir(pkg.name)
        try:
            stamp = json.loads((folder / STAMP_NAME).read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return
        pkg.installed_version = str(stamp.get("version", "")) or "unknown"
        pkg.directory = folder

    # ------------------------------------------------------------------ tools

    def command(self, tool: str) -> list[str] | None:
        """Command prefix to run ``tool`` (``[exe]``), or None if it is not available."""
        if tool in self.overrides:
            return list(self.overrides[tool])
        if tool not in self._cache:
            self._cache[tool] = self._resolve(tool)
        cached = self._cache[tool]
        return list(cached) if cached else None

    def available(self, tool: str) -> bool:
        return self.command(tool) is not None

    def missing(self, tools: list[str] | tuple[str, ...]) -> list[str]:
        return [t for t in tools if not self.available(t)]

    def _resolve(self, tool: str) -> list[str] | None:
        spec = TOOLS.get(tool)
        if spec is None:
            return None
        base = self.paths.engine_dir(spec.package)
        if base.is_dir() and spec.script:
            exe, script = base / spec.candidates[0], base / spec.script
            if exe.is_file() and script.is_file():
                return [str(exe), str(script)]
        elif base.is_dir():
            for rel in spec.candidates:
                if "*" in rel:
                    found = sorted(base.glob(rel))
                    if found:
                        return [str(found[0])]
                elif (base / rel).is_file():
                    return [str(base / rel)]
        if self.allow_system:
            for name in spec.system_names:
                exe = shutil.which(name)
                if exe:
                    return [exe]
        return None

    def tool_path(self, tool: str) -> Path | None:
        cmd = self.command(tool)
        return Path(cmd[-1]) if cmd else None

    def package_of(self, tool: str) -> str | None:
        spec = TOOLS.get(tool)
        return spec.package if spec else None

    # ------------------------------------------------------------------ environment

    def environment(self, tool: str) -> dict[str, str]:
        """Extra environment variables for a tool's process (isolated temp folders)."""
        temp = str(self.paths.temp)
        env = {"TEMP": temp, "TMP": temp, "TMPDIR": temp}
        if tool == "magick":
            exe = self.tool_path("magick")
            if exe is not None and self.paths.engines in exe.parents:
                home = str(exe.parent)
                env["MAGICK_HOME"] = home
                env["MAGICK_CONFIGURE_PATH"] = home
            env["MAGICK_TEMPORARY_PATH"] = temp
        return env


def version_key(version: str) -> tuple[int, ...]:
    """Comparable key of a version string: every number in it, in order.

    ``"7.1.2-37"`` -> ``(7, 1, 2, 37)``; ``"26.09.0-0"`` -> ``(26, 9, 0, 0)``.
    """
    return tuple(int(n) for n in re.findall(r"\d+", version))


def is_windows() -> bool:
    return sys.platform == "win32"
