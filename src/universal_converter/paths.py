"""Path resolution for portable mode.

Every path the app uses is resolved relative to the folder that contains the
executable (or the repository root when running from source), so the app can run
from any folder or USB stick without writing anywhere else.

Layout of the app root::

    <root>/
        UniversalConverter.exe   launcher (frozen build only), starts app/...
        app/                     UniversalConverterApp.exe, Python runtime, Qt DLLs
        engines/                 bundled third-party binaries
        licenses/                licence texts of the engines
        data/
            settings.json
            temp/
            logs/
            lo-profiles/
"""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass
from pathlib import Path

ENV_APP_ROOT = "UC_APP_ROOT"
"""Environment variable that overrides the detected app root (tests, debugging)."""


def is_frozen() -> bool:
    """Return True when running from a Nuitka (or PyInstaller) build."""
    # Nuitka defines the module-level name ``__compiled__`` in compiled modules.
    return "__compiled__" in globals() or bool(getattr(sys, "frozen", False))


def detect_app_root() -> Path:
    """Return the folder the application lives in.

    * ``UC_APP_ROOT`` environment variable, if set;
    * frozen build: the folder containing the executable, or its parent when the
      executable is in ``app/`` (the portable layout: launcher at the root);
    * from source: the repository root (two levels above this package).
    """
    override = os.environ.get(ENV_APP_ROOT)
    if override:
        return Path(override).resolve()
    if is_frozen():
        # In a Nuitka --standalone build, sys.executable is the app's .exe.
        return root_for_executable(Path(sys.executable).resolve())
    return Path(__file__).resolve().parents[2]


def root_for_executable(exe: Path) -> Path:
    """App root for a frozen executable: ``<root>/app/X.exe`` -> ``<root>``."""
    folder = exe.parent
    if folder.name.lower() == "app" and not (folder / "engines").is_dir():
        return folder.parent
    return folder


def non_ascii_chars(path: Path | str) -> list[str]:
    """Return the distinct non-ASCII characters found in ``path``, in order.

    LibreOffice does not work reliably when its install path contains non-ASCII
    characters, so the UI warns the user when this list is not empty.
    """
    seen: list[str] = []
    for ch in str(path):
        if ord(ch) > 127 and ch not in seen:
            seen.append(ch)
    return seen


@dataclass(frozen=True)
class AppPaths:
    """All filesystem locations used by the application."""

    root: Path

    @property
    def engines(self) -> Path:
        return self.root / "engines"

    @property
    def licenses(self) -> Path:
        return self.root / "licenses"

    @property
    def data(self) -> Path:
        return self.root / "data"

    @property
    def temp(self) -> Path:
        return self.data / "temp"

    @property
    def logs(self) -> Path:
        return self.data / "logs"

    @property
    def lo_profiles(self) -> Path:
        return self.data / "lo-profiles"

    @property
    def settings_file(self) -> Path:
        return self.data / "settings.json"

    @property
    def has_non_ascii_root(self) -> bool:
        return bool(non_ascii_chars(self.root))

    def engine_dir(self, name: str) -> Path:
        """Folder of a bundled engine, e.g. ``engine_dir("ffmpeg")``."""
        return self.engines / name

    def engine_exe(self, name: str, *relative: str) -> Path:
        """Path of an engine executable, e.g. ``engine_exe("ffmpeg", "bin", "ffmpeg.exe")``."""
        return self.engine_dir(name).joinpath(*relative)

    def lo_profile(self, worker: int) -> Path:
        """Dedicated LibreOffice profile folder for one parallel worker."""
        return self.lo_profiles / f"worker-{worker}"

    def ensure_dirs(self) -> None:
        """Create the writable data folders if they do not exist yet."""
        for folder in (self.data, self.temp, self.logs, self.lo_profiles):
            folder.mkdir(parents=True, exist_ok=True)

    def is_writable(self) -> bool:
        """Return True if the data folder can be written (False on a read-only medium)."""
        try:
            self.ensure_dirs()
            probe = self.data / ".write-test"
            probe.write_bytes(b"")
            probe.unlink()
        except OSError:
            return False
        return True


_cached: AppPaths | None = None


def get_paths() -> AppPaths:
    """Return the process-wide :class:`AppPaths`, detecting the root once."""
    global _cached
    if _cached is None:
        _cached = AppPaths(detect_app_root())
    return _cached


def reset_cache() -> None:
    """Forget the cached paths (used by tests)."""
    global _cached
    _cached = None
