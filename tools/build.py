"""Build the portable folder and its zip.

    python tools/build.py              # Nuitka build + assemble dist/UniversalConverter + zip
    python tools/build.py --no-zip     # build and assemble only (e.g. to self-test first)
    python tools/build.py --zip-only   # zip an already assembled dist/UniversalConverter

Steps:

1. Nuitka ``--standalone`` (a folder, never ``--onefile``: fewer antivirus false
   positives, and the Qt DLLs stay replaceable as the LGPL requires) compiles
   ``packaging/UniversalConverter.py`` into ``build/nuitka/UniversalConverter.dist``
   (``UniversalConverterApp.exe`` and its runtime).
2. ``dist/UniversalConverter/`` receives that folder as ``app/``, the root launcher
   ``UniversalConverter.exe`` compiled from ``packaging/launcher.c`` (the only program
   at the root; it starts ``app/UniversalConverterApp.exe``), plus ``engines/``, ``licenses/``
   (with the Python, Qt/PySide6 and Nuitka licences added), ``engines.json``,
   ``THIRD_PARTY_NOTICES.md``, ``LICENSE``, ``README.txt`` and an empty ``data/``.
3. The zips are created from it:

   * ``UniversalConverter-<version>-win64.zip``: everything;
   * ``UniversalConverter-<version>-win64-lite.zip``: without LibreOffice and pdf2docx
     (the app installs them on request through Help > Engines);
   * ``UniversalConverter-<version>-app.zip``: the in-app update package (``app/``,
     the launcher, root files and the runtime licences, no engines).

Run ``python tools/fetch_engines.py`` first so the engines are included.
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
USER_AGENT = "universal-converter-build"
# (licenses/ folder, file name, URL, only when the folder has no licence yet)
RUNTIME_LICENSE_URLS = (
    ("pyside6", "LGPL-3.0.txt", "https://www.gnu.org/licenses/lgpl-3.0.txt", False),
    ("pyside6", "GPL-3.0.txt", "https://www.gnu.org/licenses/gpl-3.0.txt", False),
    (
        "nuitka",
        "LICENSE.txt",
        "https://raw.githubusercontent.com/Nuitka/Nuitka/main/LICENSE.txt",
        True,
    ),
    (
        "python",
        "LICENSE.txt",
        "https://raw.githubusercontent.com/python/cpython/3.12/LICENSE",
        True,
    ),
)
APP_DIR_NAME = "UniversalConverter"
APP_EXE_NAME = "UniversalConverterApp"  # the Nuitka build, in app/
LAUNCHER_SRC = REPO / "packaging" / "launcher.c"
BUILD = REPO / "build" / "nuitka"
DIST = REPO / "dist"
APP = DIST / APP_DIR_NAME


def version() -> str:
    text = (REPO / "src" / "universal_converter" / "__init__.py").read_text(encoding="utf-8")
    match = re.search(r'__version__\s*=\s*"([^"]+)"', text)
    if not match:
        raise SystemExit("cannot find __version__")
    return match.group(1)


def nuitka(ver: str) -> Path:
    numeric = ".".join((re.findall(r"\d+", ver) + ["0"] * 4)[:4])
    cmd = [
        sys.executable, "-m", "nuitka",
        "--standalone",
        "--enable-plugin=pyside6",
        "--noinclude-qt-translations",
        # The conversion spec shared with the web version (read by universal_converter.spec).
        f"--include-data-dir={REPO / 'spec'}=universal_converter/spec",
        "--assume-yes-for-downloads",
        "--remove-output",
        f"--output-dir={BUILD}",
        f"--output-filename={APP_EXE_NAME}",
        "--product-name=Universal Converter",
        f"--product-version={numeric}",
        f"--file-version={numeric}",
        "--file-description=Universal Converter (portable)",
        "--copyright=Universal Converter contributors, GPL-3.0-or-later",
    ]  # fmt: skip
    if sys.platform == "win32":
        cmd.append("--windows-console-mode=disable")
    cmd.append(str(REPO / "packaging" / f"{APP_DIR_NAME}.py"))
    env = dict(os.environ)
    env["PYTHONPATH"] = str(REPO / "src") + os.pathsep + env.get("PYTHONPATH", "")
    print("+", " ".join(cmd), flush=True)
    subprocess.run(cmd, check=True, env=env, cwd=REPO)
    out = BUILD / f"{APP_DIR_NAME}.dist"
    if not out.is_dir():
        raise SystemExit(f"Nuitka output not found: {out}")
    return out


def assemble(nuitka_dist: Path, *, require_engines: bool) -> None:
    if APP.exists():
        shutil.rmtree(APP)
    # Only the launcher sits at the root; the runtime and Qt DLLs go to app/.
    shutil.copytree(nuitka_dist, APP / "app")
    compile_launcher(APP / f"{APP_DIR_NAME}.exe")

    engines = REPO / "engines"
    installed = [d for d in engines.iterdir() if d.is_dir()] if engines.is_dir() else []
    if not installed:
        msg = "no engines installed; run tools/fetch_engines.py first"
        if require_engines:
            raise SystemExit(msg)
        print("warning:", msg)
    for folder in installed:
        print(f"  engines/{folder.name}", flush=True)
        shutil.copytree(folder, APP / "engines" / folder.name)
    if (REPO / "licenses").is_dir():
        shutil.copytree(REPO / "licenses", APP / "licenses", ignore=shutil.ignore_patterns(".*"))
    write_runtime_licenses(APP / "licenses")
    shutil.copy2(REPO / "THIRD_PARTY_NOTICES.md", APP / "THIRD_PARTY_NOTICES.md")
    shutil.copy2(REPO / "engines.json", APP / "engines.json")
    shutil.copy2(REPO / "LICENSE", APP / "LICENSE.txt")
    shutil.copy2(REPO / "packaging" / "README.txt", APP / "README.txt")
    data = APP / "data"
    data.mkdir(exist_ok=True)
    (data / "README.txt").write_text(
        "Settings, logs, temporary files and LibreOffice profiles are stored here.\n"
        "You can delete this folder's contents at any time while the app is closed.\n",
        encoding="utf-8",
    )


def find_c_compiler() -> list[str] | None:
    """A C compiler for the launcher: MinGW-w64 gcc (PATH, cross or Nuitka's), or MSVC."""
    for name in ("x86_64-w64-mingw32-gcc", "gcc"):
        exe = shutil.which(name)
        if exe and (name != "gcc" or sys.platform == "win32"):
            return [exe, "-O2", "-s", "-municode", "-mwindows"]
    local = os.environ.get("LOCALAPPDATA")
    if local:
        found = sorted(Path(local, "Nuitka", "Nuitka", "Cache").glob("**/mingw64/bin/gcc.exe"))
        if found:
            return [str(found[-1]), "-O2", "-s", "-municode", "-mwindows"]
    if shutil.which("cl"):
        return ["cl", "/nologo", "/O2"]
    return None


def compile_launcher(target: Path) -> None:
    """Build the root UniversalConverter.exe from packaging/launcher.c."""
    cc = find_c_compiler()
    if cc is None:
        raise SystemExit("no C compiler found for the launcher (install MinGW-w64 gcc)")
    if Path(cc[0]).name.lower().startswith("cl"):
        cmd = [*cc, str(LAUNCHER_SRC), f"/Fe{target}", "/link", "/SUBSYSTEM:WINDOWS",
               "user32.lib"]  # fmt: skip
    else:
        cmd = [*cc, str(LAUNCHER_SRC), "-o", str(target)]
    print("+", " ".join(cmd), flush=True)
    subprocess.run(cmd, check=True, cwd=BUILD.parent if BUILD.parent.is_dir() else REPO)
    print(f"  launcher {target.name} ({target.stat().st_size >> 10} KiB)")


def write_runtime_licenses(target: Path) -> None:
    """Licence texts of the Python runtime, PySide6/Shiboken6 (Qt) and Nuitka."""
    from importlib import metadata

    python_license = Path(sys.base_prefix) / "LICENSE.txt"
    if python_license.is_file():
        (target / "python").mkdir(parents=True, exist_ok=True)
        shutil.copy2(python_license, target / "python" / "LICENSE.txt")
    for folder, dists in (
        ("pyside6", ("PySide6", "PySide6_Essentials", "shiboken6")),
        ("nuitka", ("Nuitka",)),
    ):
        for dist_name in dists:
            try:
                dist = metadata.distribution(dist_name)
            except metadata.PackageNotFoundError:
                continue
            for file in dist.files or []:
                name = Path(str(file)).name.upper()
                if name.startswith(("LICENSE", "COPYING", "NOTICE")):
                    src = Path(str(file.locate()))
                    if src.is_file():
                        dest = target / folder / f"{dist_name}-{src.name}"
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(src, dest)
    # Qt's own LGPL text ships inside PySide6 (Qt/... or the wheel's licence files).
    try:
        import PySide6

        for src in Path(PySide6.__file__).parent.glob("**/LICENSE*"):
            dest = target / "pyside6" / f"Qt-{src.name}"
            if src.is_file() and not dest.exists():
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dest)
    except ImportError:
        pass
    # The wheels do not always ship their licence texts: fetch the official ones.
    for folder, filename, url, only_if_missing in RUNTIME_LICENSE_URLS:
        dest = target / folder / filename
        has_any = (target / folder).is_dir() and any((target / folder).iterdir())
        if dest.exists() or (only_if_missing and has_any):
            continue
        try:
            dest.parent.mkdir(parents=True, exist_ok=True)
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=60) as response:
                dest.write_bytes(response.read())
        except OSError as exc:
            print(f"warning: cannot download {url}: {exc}")


def clean_runtime_data() -> None:
    """Remove what a self-test run left in data/ before zipping."""
    data = APP / "data"
    for child in data.iterdir() if data.is_dir() else []:
        if child.name == "README.txt":
            continue
        if child.is_dir():
            shutil.rmtree(child)
        else:
            child.unlink()


LITE_EXCLUDED = ("libreoffice", "pdf2docx")
"""Engines left out of the Lite zip (installable from the app)."""
APP_PACK_LICENSES = ("python", "pyside6", "nuitka")
APP_PACK_ROOT_FILES = ("README.txt", "LICENSE.txt", "THIRD_PARTY_NOTICES.md", "engines.json")


def zip_members(variant: str) -> list[tuple[Path, str]]:
    """(file, name in the zip) for one variant: ``full``, ``lite`` or ``app``."""
    members = []
    for path in sorted(p for p in APP.rglob("*") if p.is_file()):
        rel = path.relative_to(APP)
        parts = rel.parts
        if variant == "lite":
            if (
                parts[0] in ("engines", "licenses")
                and len(parts) > 1
                and (parts[1] in LITE_EXCLUDED)
            ):
                continue
        elif variant == "app":
            keep = (
                parts[0] == "app"
                or (len(parts) == 1 and (rel.name in APP_PACK_ROOT_FILES or rel.suffix == ".exe"))
                or (parts[0] == "licenses" and len(parts) > 2 and parts[1] in APP_PACK_LICENSES)
            )
            if not keep:
                continue
            members.append((path, rel.as_posix()))
            continue
        members.append((path, f"{APP_DIR_NAME}/{rel.as_posix()}"))
    return members


def zip_name(ver: str, variant: str) -> str:
    suffix = {"full": "win64", "lite": "win64-lite", "app": "app"}[variant]
    return f"{APP_DIR_NAME}-{ver}-{suffix}.zip"


def make_zip(ver: str, variant: str = "full") -> Path:
    if not APP.is_dir():
        raise SystemExit(f"{APP} does not exist; build first")
    clean_runtime_data()
    target = DIST / zip_name(ver, variant)
    target.unlink(missing_ok=True)
    members = zip_members(variant)
    print(f"zipping {len(members)} files into {target.name}", flush=True)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for path, name in members:
            zf.write(path, name)
    print(f"{target} ({target.stat().st_size >> 20} MiB)")
    return target


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--no-zip", action="store_true", help="do not create the zip")
    parser.add_argument("--zip-only", action="store_true", help="only zip dist/UniversalConverter")
    parser.add_argument(
        "--require-engines", action="store_true", help="fail when engines/ is empty"
    )
    args = parser.parse_args(argv)
    ver = version()
    if not args.zip_only:
        assemble(nuitka(ver), require_engines=args.require_engines)
        print(f"assembled {APP}")
    if not args.no_zip:
        for variant in ("full", "lite", "app"):
            make_zip(ver, variant)
    return 0


if __name__ == "__main__":
    sys.exit(main())
