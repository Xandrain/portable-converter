#!/usr/bin/env python3
"""Download, verify and install the third-party conversion engines.

Reads ``engines.json`` at the repository root and, for each engine:

1. downloads the pinned archive into ``.cache/downloads/`` (reused if present);
2. verifies its SHA-256 against the manifest (refuses to go on if it differs);
3. extracts it (zip, 7z, msi, or NSIS installer with ``"archive": "nsis"``) to staging;
4. drops the single top-level folder if the archive has one (``strip_root``);
5. moves files where the app needs them (``move``: folder -> folder) and prunes the
   files it does not need (``keep`` / ``remove`` globs, ``!`` protects from ``remove``);
6. replaces ``engines/<name>/`` with the result and writes
   ``engines/<name>/.engine.json`` (version + hash) so the next run can skip it;
7. copies the licence files into ``licenses/<name>/`` with a ``SOURCE.txt``.

Usage::

    python tools/fetch_engines.py                 # install every missing/outdated engine
    python tools/fetch_engines.py ffmpeg resvg    # only these engines
    python tools/fetch_engines.py --force         # reinstall even if up to date
    python tools/fetch_engines.py --list          # show the manifest and install state
    python tools/fetch_engines.py --pin pandoc    # download and write the SHA-256 into
                                                  # engines.json (when bumping a version)
    python tools/fetch_engines.py --pin           # pin every engine that has no hash yet

Engines with ``"archive": "build"`` are not downloaded: their ``build`` script (relative
to the repository) compiles them into the staging folder and writes their licences
itself. Their ``sha256`` pins the build's ``inputs`` file (a requirements file whose
wheels are themselves pinned by hash), so changing it triggers a rebuild.

Glob syntax for ``keep`` / ``remove`` / ``license_files``: paths are relative to the
engine folder and use ``/``; ``*`` matches inside one path segment, ``**`` matches any
number of segments (``share/**`` = everything under ``share``).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MANIFEST = REPO_ROOT / "engines.json"
STAMP_NAME = ".engine.json"
CHUNK = 1024 * 1024
USER_AGENT = "universal-converter-fetch-engines/1.0"


class FetchError(Exception):
    """Any failure while fetching or installing an engine."""


# --------------------------------------------------------------------------- manifest


@dataclass
class Engine:
    name: str
    version: str
    url: str
    sha256: str
    license: str
    archive: str = ""
    strip_root: bool = True
    keep: list[str] = field(default_factory=list)
    remove: list[str] = field(default_factory=list)
    move: dict[str, str] = field(default_factory=dict)
    license_files: list[str] = field(default_factory=list)
    license_urls: list[str] = field(default_factory=list)
    source_url: str = ""
    homepage: str = ""
    optional: bool = False
    notes: str = ""
    build: str = ""
    """``archive: build`` only: script building the engine (repository-relative)."""
    inputs: str = ""
    """``archive: build`` only: file whose SHA-256 is pinned (repository-relative)."""
    upstream: dict = field(default_factory=dict)
    """Where ``tools/engine_packs.py check`` looks for newer versions."""
    min_app: str = ""
    """Oldest app version that works with this engine version (update channel)."""

    @property
    def archive_type(self) -> str:
        if self.archive:
            if self.archive not in (*EXTRACTORS, "build"):
                raise FetchError(f"{self.name}: unknown archive type {self.archive!r}")
            return self.archive
        path = self.url.split("?", 1)[0].lower()
        for ext in ("zip", "7z", "msi"):
            if path.endswith("." + ext):
                return ext
        raise FetchError(f"{self.name}: cannot guess archive type from URL, set 'archive'")

    @property
    def filename(self) -> str:
        base = self.url.split("?", 1)[0].rstrip("/").rsplit("/", 1)[-1]
        return f"{self.name}-{self.version}-{base}"


_NAME_RE = re.compile(r"^[a-z0-9][a-z0-9_-]*$")
_SHA_RE = re.compile(r"^[0-9a-f]{64}$")


def load_manifest(path: Path) -> list[Engine]:
    """Load and validate ``engines.json``."""
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise FetchError(f"cannot read manifest {path}: {exc}") from exc

    known = set(Engine.__dataclass_fields__)
    engines: list[Engine] = []
    seen: set[str] = set()
    for i, entry in enumerate(raw.get("engines", [])):
        unknown = set(entry) - known
        if unknown:
            raise FetchError(f"engine #{i}: unknown keys {sorted(unknown)}")
        try:
            eng = Engine(**entry)
        except TypeError as exc:
            raise FetchError(f"engine #{i}: {exc}") from exc
        if not _NAME_RE.match(eng.name):
            raise FetchError(f"engine #{i}: invalid name {eng.name!r}")
        if eng.name in seen:
            raise FetchError(f"duplicate engine name {eng.name!r}")
        if not all(u.startswith("https://") for u in [eng.url, *eng.license_urls]):
            raise FetchError(f"{eng.name}: url must use https")
        eng.sha256 = eng.sha256.lower()
        if eng.sha256 and not _SHA_RE.match(eng.sha256):
            raise FetchError(f"{eng.name}: sha256 must be 64 hex characters")
        if eng.archive_type == "build" and not (eng.build and eng.inputs):
            raise FetchError(f"{eng.name}: 'build' engines need 'build' and 'inputs'")
        eng.archive_type  # noqa: B018 - validates the archive type early
        seen.add(eng.name)
        engines.append(eng)
    return engines


# --------------------------------------------------------------------------- globs


def glob_to_regex(pattern: str) -> re.Pattern[str]:
    """Translate a ``/``-separated glob with ``**`` support into a regex."""
    pattern = pattern.strip("/")
    out = []
    i = 0
    while i < len(pattern):
        if pattern.startswith("**/", i):
            out.append("(?:.*/)?")
            i += 3
        elif pattern.startswith("**", i):
            out.append(".*")
            i += 2
        elif pattern[i] == "*":
            out.append("[^/]*")
            i += 1
        elif pattern[i] == "?":
            out.append("[^/]")
            i += 1
        else:
            out.append(re.escape(pattern[i]))
            i += 1
    return re.compile("".join(out) + r"\Z", re.IGNORECASE)


def matches_any(rel: str, patterns: list[re.Pattern[str]]) -> bool:
    return any(p.match(rel) for p in patterns)


def relative_files(root: Path) -> list[str]:
    return sorted(p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file())


def prune(root: Path, keep: list[str], remove: list[str]) -> int:
    """Delete files not matching ``keep`` (if given) or matching ``remove``.

    A ``remove`` pattern starting with ``!`` protects the files it matches from the
    other ``remove`` patterns, e.g. ``"share/config/images_*"`` with
    ``"!share/config/images_colibre.zip"``.
    Returns the number of deleted files. Empty folders are removed afterwards.
    """
    keep_re = [glob_to_regex(p) for p in keep]
    remove_re = [glob_to_regex(p) for p in remove if not p.startswith("!")]
    protect_re = [glob_to_regex(p[1:]) for p in remove if p.startswith("!")]
    deleted = 0
    for rel in relative_files(root):
        removed = matches_any(rel, remove_re) and not matches_any(rel, protect_re)
        drop = (keep_re and not matches_any(rel, keep_re)) or removed
        if drop:
            (root / rel).unlink()
            deleted += 1
    # Remove empty folders, deepest first.
    for folder in sorted((p for p in root.rglob("*") if p.is_dir()), reverse=True):
        if not any(folder.iterdir()):
            folder.rmdir()
    return deleted


# --------------------------------------------------------------------------- download


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        while chunk := fh.read(CHUNK):
            digest.update(chunk)
    return digest.hexdigest()


def download(url: str, dest: Path, *, quiet: bool = False) -> None:
    """Stream ``url`` to ``dest`` atomically (via a ``.part`` file)."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_name(dest.name + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp, part.open("wb") as out:
            total = int(resp.headers.get("Content-Length") or 0)
            done = 0
            last = -1
            while chunk := resp.read(CHUNK):
                out.write(chunk)
                done += len(chunk)
                step = (done * 20 // total) if total else (done >> 24)
                if not quiet and step != last:
                    last = step
                    size = f"{done >> 20} / {total >> 20} MiB" if total else f"{done >> 20} MiB"
                    print(f"\r  {size}", end="", flush=True)
        if not quiet:
            print()
    except OSError as exc:
        part.unlink(missing_ok=True)
        raise FetchError(f"download failed for {url}: {exc}") from exc
    part.replace(dest)


def fetch_archive(eng: Engine, cache: Path, *, quiet: bool = False) -> Path:
    """Return the verified archive for ``eng``, downloading it if needed."""
    if not eng.sha256:
        raise FetchError(
            f"{eng.name}: no sha256 pinned in the manifest; run with --pin {eng.name} first"
        )
    dest = cache / eng.filename
    if dest.exists() and sha256_file(dest) == eng.sha256:
        if not quiet:
            print(f"  using cached {dest.name}")
        return dest
    if not quiet:
        print(f"  downloading {eng.url}")
    download(eng.url, dest, quiet=quiet)
    actual = sha256_file(dest)
    if actual != eng.sha256:
        bad = dest.with_name(dest.name + ".bad")
        dest.replace(bad)
        raise FetchError(
            f"{eng.name}: SHA-256 mismatch\n  expected {eng.sha256}\n  got      {actual}\n"
            f"  file kept as {bad} for inspection"
        )
    return dest


# --------------------------------------------------------------------------- extraction


def _check_member(target: Path, name: str) -> Path:
    """Reject absolute paths and ``..`` components (zip-slip protection)."""
    pure = PurePosixPath(name.replace("\\", "/"))
    if pure.is_absolute() or ".." in pure.parts or (pure.parts and ":" in pure.parts[0]):
        raise FetchError(f"unsafe path in archive: {name!r}")
    resolved = (target / pure).resolve()
    if not resolved.is_relative_to(target.resolve()):
        raise FetchError(f"unsafe path in archive: {name!r}")
    return resolved


def extract_zip(archive: Path, target: Path) -> None:
    with zipfile.ZipFile(archive) as zf:
        for info in zf.infolist():
            _check_member(target, info.filename)
        zf.extractall(target)


def _seven_zip_exe() -> str | None:
    found = shutil.which("7z") or shutil.which("7za")
    if found:
        return found
    if os.name == "nt":
        for base in (os.environ.get("PROGRAMFILES"), os.environ.get("PROGRAMFILES(X86)")):
            if base and (Path(base) / "7-Zip" / "7z.exe").is_file():
                return str(Path(base) / "7-Zip" / "7z.exe")
    return None


def extract_7z(archive: Path, target: Path) -> None:
    """Extract with 7-Zip when installed (supports every filter), else with py7zr."""
    seven = _seven_zip_exe()
    if seven:
        listing = subprocess.run(
            [seven, "l", "-slt", "-ba", str(archive)], capture_output=True, text=True, check=True
        ).stdout
        for line in listing.splitlines():
            if line.startswith("Path = "):
                _check_member(target, line[7:])
        subprocess.run(
            [seven, "x", "-y", f"-o{target}", str(archive)], check=True, stdout=subprocess.DEVNULL
        )
        return
    try:
        import py7zr
    except ImportError:
        raise FetchError("7z archive: install 7-Zip or py7zr (pip install py7zr)") from None
    try:
        with py7zr.SevenZipFile(archive) as zf:
            for name in zf.getnames():
                _check_member(target, name)
            zf.extractall(target)
    except py7zr.exceptions.Bad7zFile as exc:
        raise FetchError(f"invalid 7z archive {archive.name}: {exc}") from exc
    except py7zr.exceptions.UnsupportedCompressionMethodError as exc:
        raise FetchError(
            f"{archive.name} uses a 7z filter py7zr cannot decode; install 7-Zip"
        ) from exc


def extract_msi(archive: Path, target: Path) -> None:
    """Administrative install of an MSI (Windows) or msitools' ``msiextract`` elsewhere."""
    if os.name == "nt":
        log = target.parent / "msiexec.log"
        cmd = ["msiexec", "/a", str(archive), "/qn", f"TARGETDIR={target}", "/l*", str(log)]
        result = subprocess.run(cmd, check=False)
        if result.returncode != 0:
            raise FetchError(f"msiexec failed with code {result.returncode}, see {log}")
        # The administrative install leaves a copy of the .msi in the target folder.
        for leftover in target.glob("*.msi"):
            leftover.unlink()
        return
    tool = shutil.which("msiextract")
    if not tool:
        raise FetchError("MSI extraction needs Windows (msiexec) or msitools (msiextract)")
    subprocess.run([tool, "-C", str(target), str(archive)], check=True, stdout=subprocess.DEVNULL)


def extract_nsis(archive: Path, target: Path) -> None:
    """Unpack an NSIS installer (.exe) without running it; needs the 7-Zip CLI."""
    seven = _seven_zip_exe()
    if not seven:
        raise FetchError("NSIS installer: install 7-Zip (7z.exe) to unpack it")
    listing = subprocess.run(
        [seven, "l", "-slt", "-ba", str(archive)], capture_output=True, text=True, check=True
    ).stdout
    for line in listing.splitlines():
        if line.startswith("Path = "):
            _check_member(target, line[7:])
    subprocess.run(
        [seven, "x", "-y", f"-o{target}", str(archive)], check=True, stdout=subprocess.DEVNULL
    )
    # Installer scaffolding, never part of the program.
    shutil.rmtree(target / "$PLUGINSDIR", ignore_errors=True)
    for uninstaller in target.glob("uninst*.exe"):
        uninstaller.unlink()


EXTRACTORS = {"zip": extract_zip, "7z": extract_7z, "msi": extract_msi, "nsis": extract_nsis}


def strip_single_root(folder: Path) -> Path:
    """If ``folder`` contains exactly one sub-folder and nothing else, return it.

    Only one level is stripped, so ``keep`` globs stay predictable.
    """
    children = list(folder.iterdir())
    if len(children) == 1 and children[0].is_dir():
        return children[0]
    return folder


# --------------------------------------------------------------------------- install


def relocate(root: Path, moves: dict[str, str]) -> int:
    """Move the files of each source folder into a destination folder (never overwrites).

    Used for the LibreOffice MSI, whose administrative install puts the Visual C++
    runtime in ``System64/`` instead of next to ``soffice.bin``. Returns the number of
    files moved.
    """
    moved = 0
    for src_rel, dest_rel in moves.items():
        src = root / src_rel
        dest = root / dest_rel
        _check_member(root, src_rel)
        _check_member(root, dest_rel)
        if not src.is_dir():
            continue
        dest.mkdir(parents=True, exist_ok=True)
        for file in sorted(p for p in src.iterdir() if p.is_file()):
            target = dest / file.name
            if not target.exists():
                shutil.move(str(file), str(target))
                moved += 1
    return moved


def installed_stamp(engine_dir: Path) -> dict | None:
    try:
        return json.loads((engine_dir / STAMP_NAME).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def is_up_to_date(eng: Engine, engines_root: Path) -> bool:
    stamp = installed_stamp(engines_root / eng.name)
    return bool(stamp) and stamp.get("version") == eng.version and stamp.get("sha256") == eng.sha256


def write_licenses(eng: Engine, engine_dir: Path, licenses_root: Path) -> list[str]:
    """Copy licence files into ``licenses/<name>/`` and write ``SOURCE.txt``."""
    out = licenses_root / eng.name
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    patterns = [glob_to_regex(p) for p in eng.license_files]
    copied = []
    for rel in relative_files(engine_dir):
        if patterns and matches_any(rel, patterns):
            dest = out / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(engine_dir / rel, dest)
            copied.append(rel)
    for url in eng.license_urls:
        name = url.split("?", 1)[0].rstrip("/").rsplit("/", 1)[-1]
        download(url, out / name, quiet=True)
        copied.append(name)
    lines = [
        f"Engine:      {eng.name}",
        f"Version:     {eng.version}",
        f"License:     {eng.license}",
        f"Homepage:    {eng.homepage or '-'}",
        f"Binary from: {eng.url}",
        f"SHA-256:     {eng.sha256}",
        f"Source code: {eng.source_url or '-'}",
        "",
        "The binaries in engines/" + eng.name + "/ are unmodified upstream builds,",
        "only unneeded files were removed. The complete corresponding source code is",
        "available at the address above.",
    ]
    (out / "SOURCE.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return copied


def install(
    eng: Engine,
    *,
    engines_root: Path,
    licenses_root: Path,
    cache: Path,
    force: bool = False,
    quiet: bool = False,
) -> bool:
    """Install one engine. Returns False if it was already up to date."""
    if not force and is_up_to_date(eng, engines_root):
        if not quiet:
            print(f"[{eng.name}] {eng.version} already installed")
        return False
    if not quiet:
        print(f"[{eng.name}] {eng.version}")
    if eng.archive_type == "build":
        return install_built(
            eng, engines_root=engines_root, licenses_root=licenses_root, cache=cache, quiet=quiet
        )
    archive = fetch_archive(eng, cache / "downloads", quiet=quiet)

    staging_parent = cache / "staging"
    staging_parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=staging_parent, prefix=f"{eng.name}-") as tmp:
        extracted = Path(tmp) / "x"
        extracted.mkdir()
        if not quiet:
            print(f"  extracting ({eng.archive_type})")
        EXTRACTORS[eng.archive_type](archive, extracted)
        content = strip_single_root(extracted) if eng.strip_root else extracted

        # Licences are copied before pruning so they survive a narrow 'keep' list.
        copied = write_licenses(eng, content, licenses_root)
        relocate(content, eng.move)
        deleted = prune(content, eng.keep, eng.remove)
        if not any(content.iterdir()):
            raise FetchError(f"{eng.name}: nothing left after pruning, check 'keep'")

        stamp = {
            "name": eng.name,
            "version": eng.version,
            "sha256": eng.sha256,
            "url": eng.url,
            "license": eng.license,
        }
        (content / STAMP_NAME).write_text(json.dumps(stamp, indent=2) + "\n", encoding="utf-8")

        dest = engines_root / eng.name
        engines_root.mkdir(parents=True, exist_ok=True)
        if dest.exists():
            shutil.rmtree(dest)
        shutil.move(str(content), str(dest))
    if not quiet:
        size = sum(p.stat().st_size for p in dest.rglob("*") if p.is_file())
        print(
            f"  installed to {dest} ({size >> 20} MiB, {deleted} files pruned, "
            f"{len(copied)} licence files)"
        )
    return True


def inputs_digest(path: Path) -> str:
    """SHA-256 of a text build input, with LF line endings (git may check out CRLF)."""
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def install_built(
    eng: Engine, *, engines_root: Path, licenses_root: Path, cache: Path, quiet: bool = False
) -> bool:
    """Install an ``archive: build`` engine by running its build script."""
    inputs = REPO_ROOT / eng.inputs
    digest = inputs_digest(inputs)
    if eng.sha256 and digest != eng.sha256:
        raise FetchError(
            f"{eng.name}: {eng.inputs} SHA-256 is {digest}, engines.json pins {eng.sha256}"
        )
    staging_parent = cache / "staging"
    staging_parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=staging_parent, prefix=f"{eng.name}-") as tmp:
        content = Path(tmp) / "x"
        script = REPO_ROOT / eng.build
        cmd = [
            sys.executable,
            str(script),
            "--dest",
            str(content),
            "--licenses",
            str(licenses_root / eng.name),
        ]
        if not quiet:
            print("  building:", " ".join(cmd), flush=True)
        subprocess.run(cmd, check=True)
        for url in eng.license_urls:
            name = url.split("?", 1)[0].rstrip("/").rsplit("/", 1)[-1]
            target = licenses_root / eng.name / name
            if target.exists():  # e.g. COPYING of two packages: keep both
                target = target.with_name(f"{url.split('/')[4]}-{name}")
            download(url, target, quiet=True)
        stamp = {
            "name": eng.name,
            "version": eng.version,
            "sha256": digest,
            "url": eng.url,
            "license": eng.license,
        }
        (content / STAMP_NAME).write_text(json.dumps(stamp, indent=2) + "\n", encoding="utf-8")
        dest = engines_root / eng.name
        engines_root.mkdir(parents=True, exist_ok=True)
        if dest.exists():
            shutil.rmtree(dest)
        shutil.move(str(content), str(dest))
    if not quiet:
        size = sum(p.stat().st_size for p in dest.rglob("*") if p.is_file())
        print(f"  installed to {dest} ({size >> 20} MiB)")
    return True


def pin(eng: Engine, manifest: Path, cache: Path) -> str:
    """Download ``eng.url`` and write its SHA-256 into the manifest file.

    For ``archive: build`` engines, hash the local ``inputs`` file instead.
    """
    if eng.archive_type == "build":
        digest = inputs_digest(REPO_ROOT / eng.inputs)
    else:
        dest = cache / "downloads" / eng.filename
        print(f"[{eng.name}] downloading {eng.url} to compute its SHA-256")
        download(eng.url, dest)
        digest = sha256_file(dest)
    raw = json.loads(manifest.read_text(encoding="utf-8"))
    for entry in raw["engines"]:
        if entry["name"] == eng.name:
            entry["sha256"] = digest
    manifest.write_text(json.dumps(raw, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"  sha256 = {digest} (written to {manifest.name})")
    return digest


# --------------------------------------------------------------------------- CLI


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("names", nargs="*", help="engines to process (default: all)")
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument(
        "--root", type=Path, default=REPO_ROOT, help="app root containing engines/ and licenses/"
    )
    parser.add_argument("--cache", type=Path, default=REPO_ROOT / ".cache")
    parser.add_argument("--force", action="store_true", help="reinstall even if up to date")
    parser.add_argument("--skip-optional", action="store_true", help="skip engines marked optional")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--list", action="store_true", help="show engines and install state")
    group.add_argument(
        "--pin", action="store_true", help="download and write the SHA-256 of the named engines"
    )
    args = parser.parse_args(argv)

    try:
        engines = load_manifest(args.manifest)
        by_name = {e.name: e for e in engines}
        unknown = [n for n in args.names if n not in by_name]
        if unknown:
            raise FetchError(f"unknown engine(s): {', '.join(unknown)}")
        selected = [by_name[n] for n in args.names] if args.names else engines
        if args.skip_optional:
            selected = [e for e in selected if not e.optional]
        engines_root = args.root / "engines"

        if args.list:
            for e in selected:
                stamp = installed_stamp(engines_root / e.name)
                state = "missing"
                if stamp:
                    state = (
                        "up to date"
                        if is_up_to_date(e, engines_root)
                        else (f"outdated ({stamp.get('version')})")
                    )
                pinned = "pinned" if e.sha256 else "NOT PINNED"
                opt = " optional" if e.optional else ""
                print(f"{e.name:14} {e.version:14} {e.license:22} {pinned:10} {state}{opt}")
            return 0

        if args.pin:
            # Without names, pin only the engines that have no hash yet.
            targets = selected if args.names else [e for e in selected if not e.sha256]
            failures = 0
            for e in targets:
                try:
                    pin(e, args.manifest, args.cache)
                except FetchError as exc:
                    failures += 1
                    print(f"  ERROR: {exc}", file=sys.stderr)
            return 1 if failures else 0

        failures = 0
        for e in selected:
            try:
                install(
                    e,
                    engines_root=engines_root,
                    licenses_root=args.root / "licenses",
                    cache=args.cache,
                    force=args.force,
                )
            except (FetchError, OSError, subprocess.CalledProcessError) as exc:
                failures += 1
                print(f"  ERROR: {exc}", file=sys.stderr)
        return 1 if failures else 0
    except FetchError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
