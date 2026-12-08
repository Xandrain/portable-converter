"""Check for, download and install updates of the app and of its engines.

The update channel is a JSON manifest published by the CI as an asset of the
``updates`` GitHub release (see ``tools/engine_packs.py``)::

    {
      "schema": 1,
      "app": {"version": "0.2.0", "url": "https://...", "sha256": "...", "size": 123,
              "page": "https://github.com/.../releases/tag/v0.2.0"},
      "engines": {
        "ffmpeg": {"version": "9.1", "url": "https://...", "sha256": "...", "size": 123,
                   "min_app": "0.2.0"}
      }
    }

Engine packs are zips built and tested by the CI from ``engines.json``::

    engine/...            content of engines/<name>/ (with its .engine.json stamp)
    licenses/...          content of licenses/<name>/

Installing an engine never leaves a half-installed folder: the pack is downloaded,
checked against its SHA-256, extracted next to ``engines/<name>``, then the two
folders are swapped by renaming. The new engine is probed (it must start and print
its version); if anything fails the previous folder is put back. Windows refuses to
rename a folder whose program is running, so an engine in use is never replaced.

App updates replace ``app/`` and the root launcher, which are in use while the app
runs. The app only stages them in ``data/update/staged/`` (with a ``READY.json``
marker); the launcher swaps the folders before starting the app (see
``packaging/launcher.c``) and keeps the previous version in ``data/update/previous/``
until the new one has started (:func:`confirm_app_update`); if it does not, the
launcher restores the previous version.
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import logging
import os
import re
import shutil
import subprocess
import urllib.request
import zipfile
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

from universal_converter import __version__
from universal_converter.engines import STAMP_NAME, TOOLS, EngineRegistry, version_key
from universal_converter.paths import AppPaths

log = logging.getLogger(__name__)

UPDATE_URL = "https://github.com/Xandrain/portable-converter/releases/download/updates/updates.json"
ENV_UPDATE_URL = "UC_UPDATE_URL"
"""Overrides the manifest URL (tests, a private mirror)."""
USER_AGENT = f"UniversalConverter/{__version__}"
RESTART_EXIT_CODE = 75
"""Exit code that asks the launcher to apply a staged app update and restart."""
CHUNK = 256 * 1024

# How to check that an engine starts: (tool, version argument).
PROBES: dict[str, tuple[str, list[str]]] = {
    "ffmpeg": ("ffmpeg", ["-hide_banner", "-version"]),
    "imagemagick": ("magick", ["-version"]),
    "libreoffice": ("soffice", ["--version"]),
    "pandoc": ("pandoc", ["--version"]),
    "resvg": ("resvg", ["--version"]),
    "poppler": ("pdfinfo", ["-v"]),
    "ghostscript": ("gs", ["--version"]),
    "pdf2docx": ("pdf2docx", ["--version"]),
}

ProgressFn = Callable[[str, int, int], None]
"""(message, done, total) - total 0 means unknown."""
CancelFn = Callable[[], bool]


class UpdateError(Exception):
    """Any failure while checking, downloading or installing an update."""


class Cancelled(UpdateError):
    pass


# --------------------------------------------------------------------------- manifest


@dataclass(frozen=True)
class Release:
    """One downloadable item of the manifest."""

    name: str
    """``app`` or an engine package name."""
    version: str
    url: str
    sha256: str
    size: int = 0
    min_app: str = ""
    page: str = ""

    @property
    def is_app(self) -> bool:
        return self.name == "app"


@dataclass
class Manifest:
    app: Release | None
    engines: dict[str, Release]


_SHA_RE = re.compile(r"^[0-9a-f]{64}$")
_NAME_RE = re.compile(r"^[a-z0-9][a-z0-9_-]*$")


def _release(name: str, raw: object, *, allow_insecure: bool) -> Release:
    if not isinstance(raw, dict):
        raise UpdateError(f"update manifest: '{name}' is not an object")
    try:
        rel = Release(
            name=name,
            version=str(raw["version"]),
            url=str(raw["url"]),
            sha256=str(raw["sha256"]).lower(),
            size=int(raw.get("size", 0)),
            min_app=str(raw.get("min_app", "")),
            page=str(raw.get("page", "")),
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise UpdateError(f"update manifest: invalid entry '{name}': {exc}") from exc
    if not _SHA_RE.match(rel.sha256):
        raise UpdateError(f"update manifest: '{name}' has no valid SHA-256")
    if not rel.url.startswith("https://") and not allow_insecure:
        raise UpdateError(f"update manifest: '{name}' must be downloaded over https")
    return rel


def parse_manifest(data: bytes | str, *, allow_insecure: bool = False) -> Manifest:
    try:
        raw = json.loads(data)
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise UpdateError(f"update manifest is not valid JSON: {exc}") from exc
    if not isinstance(raw, dict) or raw.get("schema") != 1:
        raise UpdateError("unsupported update manifest (schema)")
    app = raw.get("app")
    engines = raw.get("engines") or {}
    if not isinstance(engines, dict):
        raise UpdateError("update manifest: 'engines' is not an object")
    result = Manifest(
        app=_release("app", app, allow_insecure=allow_insecure) if app else None,
        engines={},
    )
    for name, entry in engines.items():
        if _NAME_RE.match(name) and name != "app":
            result.engines[name] = _release(name, entry, allow_insecure=allow_insecure)
    return result


def manifest_url() -> str:
    return os.environ.get(ENV_UPDATE_URL) or UPDATE_URL


def _open(url: str, timeout: float):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    return urllib.request.urlopen(request, timeout=timeout)


def fetch_manifest(url: str | None = None, *, timeout: float = 15) -> Manifest:
    url = url or manifest_url()
    try:
        with _open(url, timeout) as response:
            data = response.read(4 << 20)
    except OSError as exc:
        raise UpdateError(f"cannot reach the update server: {exc}") from exc
    return parse_manifest(data, allow_insecure=not url.startswith("https://"))


def is_newer(remote: str, local: str | None) -> bool:
    if not local or local == "unknown":
        return True
    return version_key(remote) > version_key(local)


@dataclass(frozen=True)
class Available:
    """An update (or an engine that can be installed) found in the manifest."""

    release: Release
    label: str
    current: str | None
    """Installed version; None when the engine is not installed."""

    @property
    def is_install(self) -> bool:
        return self.current is None

    def describe(self) -> str:
        size = f" ({self.release.size / 1048576:.0f} MB)" if self.release.size else ""
        if self.current is None:
            return f"{self.label} {self.release.version} (not installed){size}"
        return f"{self.label} {self.current} → {self.release.version}{size}"


def find_updates(
    manifest: Manifest,
    registry: EngineRegistry,
    *,
    app_version: str = __version__,
    app_updatable: bool = True,
    include_missing: bool = False,
) -> list[Available]:
    """Updates newer than what is installed, app first.

    Engines that are not installed are only listed with ``include_missing`` (the Lite
    variant installs them on request; the startup check does not nag about them).
    An engine whose ``min_app`` is newer than the running app is skipped: it becomes
    available once the app is updated.
    """
    found: list[Available] = []
    if manifest.app and app_updatable and is_newer(manifest.app.version, app_version):
        found.append(Available(manifest.app, "Universal Converter", app_version))
    for name, rel in sorted(manifest.engines.items()):
        if rel.min_app and version_key(rel.min_app) > version_key(app_version):
            continue
        pkg = registry.packages.get(name)
        label = pkg.label if pkg else name
        if pkg is not None and pkg.installed:
            if is_newer(rel.version, pkg.installed_version):
                found.append(Available(rel, label, pkg.installed_version))
        elif include_missing:
            found.append(Available(rel, label, None))
    return found


# --------------------------------------------------------------------------- download


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def download(
    rel: Release,
    folder: Path,
    *,
    progress: ProgressFn | None = None,
    cancelled: CancelFn | None = None,
    label: str = "",
) -> Path:
    """Download ``rel`` into ``folder`` and verify its size and SHA-256."""
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"{rel.name}-{re.sub(r'[^A-Za-z0-9._+-]', '_', rel.version)}.zip"
    if target.is_file() and sha256_file(target) == rel.sha256:
        return target  # downloaded earlier (e.g. an update that was postponed)
    part = target.with_suffix(".part")
    digest = hashlib.sha256()
    done = 0
    message = f"Downloading {label or rel.name} {rel.version}"
    try:
        with _open(rel.url, 60) as response, part.open("wb") as out:
            total = rel.size or int(response.headers.get("Content-Length") or 0)
            while True:
                if cancelled and cancelled():
                    raise Cancelled("cancelled")
                block = response.read(CHUNK)
                if not block:
                    break
                out.write(block)
                digest.update(block)
                done += len(block)
                if rel.size and done > rel.size:
                    raise UpdateError(f"{rel.name}: download is bigger than announced")
                if progress:
                    progress(message, done, total)
    except OSError as exc:
        part.unlink(missing_ok=True)
        raise UpdateError(f"download of {label or rel.name} failed: {exc}") from exc
    except UpdateError:
        part.unlink(missing_ok=True)
        raise
    if digest.hexdigest() != rel.sha256:
        part.unlink(missing_ok=True)
        raise UpdateError(
            f"{label or rel.name}: the downloaded file is damaged or was altered "
            "(SHA-256 mismatch). Nothing was changed."
        )
    part.replace(target)
    return target


def safe_extract(archive: Path, target: Path, *, prefix: str = "") -> int:
    """Extract the members of ``archive`` under ``prefix/`` into ``target``.

    Refuses absolute paths and ``..`` (zip slip). Returns the number of files.
    """
    count = 0
    base = target.resolve()
    with zipfile.ZipFile(archive) as zf:
        for info in zf.infolist():
            name = info.filename.replace("\\", "/")
            pure = PurePosixPath(name)
            if pure.is_absolute() or ".." in pure.parts or (pure.parts and ":" in pure.parts[0]):
                raise UpdateError(f"unsafe path in update package: {info.filename}")
            if prefix:
                if not pure.parts or pure.parts[0] != prefix:
                    continue
                pure = PurePosixPath(*pure.parts[1:]) if len(pure.parts) > 1 else None
                if pure is None:
                    continue
            dest = (target / pure).resolve()
            if base != dest and base not in dest.parents:
                raise UpdateError(f"unsafe path in update package: {info.filename}")
            if info.is_dir():
                dest.mkdir(parents=True, exist_ok=True)
                continue
            dest.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info) as src, dest.open("wb") as out:
                shutil.copyfileobj(src, out, CHUNK)
            count += 1
    return count


# --------------------------------------------------------------------------- engines


def _rmtree(path: Path) -> None:
    if path.exists():
        shutil.rmtree(path, ignore_errors=True)


def cleanup_leftovers(paths: AppPaths) -> None:
    """Remove folders left by an interrupted engine update (``.staging-*``, ``.old-*``)
    and what remains of an earlier app update.

    The launcher that applied an app update keeps running from
    ``data/update/previous`` (or ``failed``) until the app exits, so its file can only
    be deleted at a later start.
    """
    folder = update_dir(paths)
    if not (folder / "PENDING").exists():
        for name in ("previous", "failed"):
            _rmtree(folder / name)
    for root in (paths.engines, paths.licenses):
        if not root.is_dir():
            continue
        for child in root.iterdir():
            if child.name.startswith((".staging-", ".old-")):
                _rmtree(child)


def probe_engine(registry: EngineRegistry, name: str, *, timeout: float = 120) -> None:
    """Check that the installed engine ``name`` starts; raise UpdateError if not."""
    registry.refresh()
    tools = [tool for tool, spec in TOOLS.items() if spec.package == name]
    for tool in tools:
        if registry.command(tool) is None:
            raise UpdateError(f"{name}: {tool} is missing from the new version")
    probe = PROBES.get(name)
    if probe is None:
        return
    tool, args = probe
    cmd = registry.command(tool)
    if cmd is None:
        return
    if name == "pdf2docx":
        cmd, args = cmd[:1], ["-c", "import fitz, pdf2docx"]
    elif name == "libreoffice":
        # Its own profile in data/, so nothing is written to the user's AppData.
        profile = registry.paths.lo_profiles / "probe"
        args = [f"-env:UserInstallation={profile.resolve().as_uri()}", *args]
    try:
        result = subprocess.run(
            [*cmd, *args],
            capture_output=True,
            timeout=timeout,
            env={**os.environ, **registry.environment(tool)},
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            check=False,
        )
    except (OSError, subprocess.SubprocessError) as exc:
        raise UpdateError(f"{name}: the new version does not start ({exc})") from exc
    if result.returncode != 0:
        tail = (result.stderr or result.stdout).decode("utf-8", "replace").strip()[-300:]
        raise UpdateError(
            f"{name}: the new version does not start (exit code {result.returncode}) {tail}"
        )


def install_engine(
    archive: Path,
    rel: Release,
    registry: EngineRegistry,
    *,
    probe: Callable[[EngineRegistry, str], None] = probe_engine,
) -> None:
    """Replace ``engines/<name>`` (and its licences) with the pack ``archive``.

    On any failure the previous version is restored and UpdateError is raised.
    """
    paths = registry.paths
    name = rel.name
    staging = paths.engines / f".staging-{name}"
    lic_staging = paths.licenses / f".staging-{name}"
    current = paths.engine_dir(name)
    old = paths.engines / f".old-{name}"
    lic_current = paths.licenses / name
    lic_old = paths.licenses / f".old-{name}"
    for folder in (staging, lic_staging, old, lic_old):
        _rmtree(folder)
    paths.engines.mkdir(parents=True, exist_ok=True)
    paths.licenses.mkdir(parents=True, exist_ok=True)

    try:
        if safe_extract(archive, staging, prefix="engine") == 0:
            raise UpdateError(f"{name}: the update package is empty")
        safe_extract(archive, lic_staging, prefix="licenses")
        try:
            stamp = json.loads((staging / STAMP_NAME).read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise UpdateError(f"{name}: the update package has no version stamp") from exc
        if str(stamp.get("version")) != rel.version:
            raise UpdateError(
                f"{name}: package contains version {stamp.get('version')}, expected {rel.version}"
            )
    except (UpdateError, OSError, zipfile.BadZipFile) as exc:
        _rmtree(staging)
        _rmtree(lic_staging)
        if isinstance(exc, UpdateError):
            raise
        raise UpdateError(f"{name}: cannot unpack the update: {exc}") from exc

    had_current = current.exists()
    try:
        if had_current:
            current.rename(old)
    except OSError as exc:
        _rmtree(staging)
        _rmtree(lic_staging)
        raise UpdateError(
            f"{name} is in use (a conversion may still be running). Close the programs "
            f"using it and try again. ({exc})"
        ) from exc

    try:
        staging.rename(current)
        if lic_staging.exists():
            if lic_current.exists():
                lic_current.rename(lic_old)
            lic_staging.rename(lic_current)
        probe(registry, name)
    except (UpdateError, OSError) as exc:
        log.warning("engine update %s failed, rolling back: %s", name, exc)
        _rmtree(current)
        if had_current:
            old.rename(current)
        if lic_old.exists():
            _rmtree(lic_current)
            lic_old.rename(lic_current)
        _rmtree(lic_staging)
        registry.refresh()
        if isinstance(exc, UpdateError):
            raise UpdateError(f"{exc}\nThe previous version was restored.") from exc
        raise UpdateError(
            f"{name}: cannot install the update ({exc}). The previous version was restored."
        ) from exc

    _rmtree(old)
    _rmtree(lic_old)
    registry.refresh()
    log.info("engine %s updated to %s", name, rel.version)


# --------------------------------------------------------------------------- app


def update_dir(paths: AppPaths) -> Path:
    return paths.data / "update"


ROOT_FILES = ("README.txt", "LICENSE.txt", "THIRD_PARTY_NOTICES.md", "engines.json")
APP_LICENSE_DIRS = ("python", "pyside6", "nuitka")


def stage_app_update(archive: Path, rel: Release, paths: AppPaths) -> Path:
    """Unpack an app pack into ``data/update/staged`` for the launcher to apply.

    The pack holds ``app/``, ``UniversalConverter.exe`` and the root files. Files
    that are not in use (README, licences, ``engines.json``) are copied right away;
    ``app/`` and the launcher are swapped by the launcher at the next start.
    """
    staged = update_dir(paths) / "staged"
    _rmtree(staged)
    try:
        safe_extract(archive, staged)
    except (OSError, zipfile.BadZipFile) as exc:
        _rmtree(staged)
        raise UpdateError(f"cannot unpack the app update: {exc}") from exc
    if not (staged / "app" / "UniversalConverterApp.exe").is_file():
        _rmtree(staged)
        raise UpdateError("the app update package is incomplete (app/ is missing)")
    try:
        for name in ROOT_FILES:
            src = staged / name
            if src.is_file():
                shutil.copy2(src, paths.root / name)
                src.unlink()
        for name in APP_LICENSE_DIRS:
            src = staged / "licenses" / name
            if src.is_dir():
                _rmtree(paths.licenses / name)
                shutil.copytree(src, paths.licenses / name)
        _rmtree(staged / "licenses")
        (staged / "READY.json").write_text(
            json.dumps({"version": rel.version}) + "\n", encoding="utf-8"
        )
    except OSError as exc:
        _rmtree(staged)
        raise UpdateError(f"cannot prepare the app update: {exc}") from exc
    log.info("app update %s staged in %s", rel.version, staged)
    return staged


def staged_app_version(paths: AppPaths) -> str | None:
    try:
        ready = update_dir(paths) / "staged" / "READY.json"
        return str(json.loads(ready.read_text(encoding="utf-8")).get("version")) or None
    except (OSError, json.JSONDecodeError):
        return None


def confirm_app_update(paths: AppPaths) -> str | None:
    """Called once the app has started: keep the update the launcher just applied.

    Returns a message about the last update (applied, or rolled back by the launcher)
    to show the user once, or None.
    """
    folder = update_dir(paths)
    message = None
    pending = folder / "PENDING"
    if pending.exists():
        with contextlib.suppress(OSError):
            pending.unlink()
        _rmtree(folder / "previous")
        message = f"Universal Converter was updated to version {__version__}."
        log.info("app update to %s confirmed", __version__)
    rolled = folder / "ROLLED_BACK"
    if rolled.exists():
        with contextlib.suppress(OSError):
            rolled.unlink()
        _rmtree(folder / "failed")
        message = (
            "The last update of Universal Converter did not start, so the previous "
            f"version ({__version__}) was restored."
        )
        log.warning("app update was rolled back by the launcher")
    with contextlib.suppress(OSError):
        for leftover in folder.glob("*.zip"):
            leftover.unlink()
    return message


def app_updatable(paths: AppPaths) -> bool:
    """App updates need the portable layout (launcher + app/), not a source checkout."""
    return (paths.root / "UniversalConverter.exe").is_file() and (paths.root / "app").is_dir()
