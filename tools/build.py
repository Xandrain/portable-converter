"""Build the portable folder and its zip.

    python tools/build.py              # Nuitka build + assemble dist/UniversalConverter + zip
    python tools/build.py --no-zip     # build and assemble only (e.g. to self-test first)
    python tools/build.py --zip-only   # zip an already assembled dist/UniversalConverter

Steps:

1. Nuitka ``--standalone`` (a folder, never ``--onefile``: fewer antivirus false
   positives, and the Qt DLLs stay replaceable as the LGPL requires) compiles
   ``packaging/UniversalConverter.py`` into ``build/nuitka/UniversalConverter.dist``.
2. ``dist/UniversalConverter/`` receives that folder plus ``engines/``, ``licenses/``,
   ``engines.json``, ``LICENSE``, ``README.txt`` and an empty ``data/``.
3. ``dist/UniversalConverter-<version>-win64.zip`` is created from it.

Run ``python tools/fetch_engines.py`` first so the engines are included.
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
APP_DIR_NAME = "UniversalConverter"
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
        "--assume-yes-for-downloads",
        "--remove-output",
        f"--output-dir={BUILD}",
        f"--output-filename={APP_DIR_NAME}",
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
    shutil.copytree(nuitka_dist, APP)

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


def make_zip(ver: str) -> Path:
    if not APP.is_dir():
        raise SystemExit(f"{APP} does not exist; build first")
    clean_runtime_data()
    target = DIST / f"{APP_DIR_NAME}-{ver}-win64.zip"
    target.unlink(missing_ok=True)
    files = sorted(p for p in APP.rglob("*") if p.is_file())
    print(f"zipping {len(files)} files into {target.name}", flush=True)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for path in files:
            zf.write(path, Path(APP_DIR_NAME) / path.relative_to(APP))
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
        make_zip(ver)
    return 0


if __name__ == "__main__":
    sys.exit(main())
