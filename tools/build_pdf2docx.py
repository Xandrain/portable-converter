#!/usr/bin/env python3
"""Build the optional PDF to Word engine (pdf2docx + PyMuPDF) into ``engines/pdf2docx/``.

PyMuPDF is AGPL-3.0, so it never runs inside the application: the converter starts
``engines/pdf2docx/python/python.exe pdf2docx_cli.py`` as a separate process and only
talks to it through its command line. The folder holds:

* the official Windows **embeddable** Python (a zip from python.org, pinned below by
  SHA-256; no installer, no registry, isolated by its ``._pth`` file);
* the pinned wheels of ``tools/pdf2docx/requirements.txt`` (every file pinned by
  SHA-256, generated with ``pip-compile --generate-hashes`` from ``requirements.in``),
  installed with ``pip --target`` for that Python;
* ``pdf2docx_cli.py`` (``tools/pdf2docx/``).

Nothing is compiled, so the build takes a minute or two (a Nuitka build of numpy,
OpenCV and fontTools took more than an hour on the Actions runner).

    python tools/build_pdf2docx.py --dest DIR --licenses DIR

Normally run by ``tools/fetch_engines.py`` (engine with ``"archive": "build"``), which
then writes the install stamp and moves ``DIR`` to ``engines/pdf2docx/``. Works from
Linux too (wheels are fetched for win_amd64), but only Windows can smoke-test the result.
"""

from __future__ import annotations

import hashlib
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
SRC = REPO / "tools" / "pdf2docx"
CACHE = REPO / ".cache" / "downloads"
CLI = "pdf2docx_cli.py"

PYTHON_VERSION = "3.13.17"  # keep in step with the "version" in engines.json
PYTHON_TAG = "313"
PYTHON_URL = (
    f"https://www.python.org/ftp/python/{PYTHON_VERSION}/python-{PYTHON_VERSION}-embed-amd64.zip"
)
PYTHON_SHA256 = "9e35319bffedab8b36ad44d8f377cb4f1733bcec257a0b6d04d94f01486ddb38"

# Files of the wheels that are never used (tests, headers, typing stubs, C sources).
PRUNE_DIRS = ("tests", "include", "__pyinstaller", "_pyinstaller", "f2py")
PRUNE_SUFFIXES = (".pyi", ".h", ".hpp", ".c", ".cpp", ".pxd", ".lib")
# OpenCV's video I/O plugin (40 MiB, loaded only to read videos; pdf2docx never does).
PRUNE_GLOBS = ("cv2/opencv_videoio_ffmpeg*.dll",)

# Source code of each bundled package (AGPL/GPL require offering it).
SOURCES = {
    "pdf2docx": "https://github.com/ArtifexSoftware/pdf2docx",
    "pymupdf": "https://github.com/pymupdf/PyMuPDF (MuPDF: https://mupdf.com/releases)",
    "opencv-python-headless": "https://github.com/opencv/opencv-python",
    "numpy": "https://github.com/numpy/numpy",
    "python-docx": "https://github.com/python-openxml/python-docx",
    "lxml": "https://github.com/lxml/lxml",
    "fonttools": "https://github.com/fonttools/fonttools",
    "typing-extensions": "https://github.com/python/typing_extensions",
    "typing_extensions": "https://github.com/python/typing_extensions",
    "fire": "https://github.com/google/python-fire",
    "termcolor": "https://github.com/termcolor/termcolor",
}


def run(cmd: list, **kw) -> None:
    print("+", " ".join(str(c) for c in cmd), flush=True)
    subprocess.run([str(c) for c in cmd], check=True, **kw)


def fetch_python() -> Path:
    CACHE.mkdir(parents=True, exist_ok=True)
    target = CACHE / f"python-{PYTHON_VERSION}-embed-amd64.zip"
    if not target.is_file():
        print(f"downloading {PYTHON_URL}", flush=True)
        request = urllib.request.Request(PYTHON_URL, headers={"User-Agent": "uc-build"})
        tmp = target.with_suffix(".part")
        with urllib.request.urlopen(request, timeout=120) as response, tmp.open("wb") as fh:
            shutil.copyfileobj(response, fh)
        tmp.replace(target)
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    if digest != PYTHON_SHA256:
        target.unlink()
        raise SystemExit(
            f"{target.name}: SHA-256 is {digest}, expected {PYTHON_SHA256} "
            "(update PYTHON_SHA256 after checking python.org)"
        )
    return target


def install_python(dest: Path) -> Path:
    py_dir = dest / "python"
    py_dir.mkdir(parents=True)
    with zipfile.ZipFile(fetch_python()) as zf:
        zf.extractall(py_dir)
    # The ._pth file fixes sys.path (isolated: no PYTHONPATH, no user site, no registry).
    pth = py_dir / f"python{PYTHON_TAG}._pth"
    pth.write_text(
        f"python{PYTHON_TAG}.zip\n.\nLib\\site-packages\n", encoding="ascii", newline="\r\n"
    )
    return py_dir


def install_wheels(py_dir: Path) -> Path:
    site = py_dir / "Lib" / "site-packages"
    run([
        sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check",
        "--target", site,
        "--platform", "win_amd64", "--python-version", PYTHON_VERSION.rsplit(".", 1)[0],
        "--implementation", "cp", "--abi", f"cp{PYTHON_TAG}",
        "--only-binary=:all:", "--no-deps", "--require-hashes", "--no-compile",
        "-r", SRC / "requirements.txt",
    ])  # fmt: skip
    shutil.rmtree(site / "bin", ignore_errors=True)  # console scripts, unused
    pruned = 0
    for path in sorted(site.rglob("*"), reverse=True):
        if not path.exists():
            continue
        rel = path.relative_to(site).parts
        if path.is_dir() and path.name in PRUNE_DIRS and len(rel) > 1:
            shutil.rmtree(path)
            pruned += 1
        elif path.is_file() and path.suffix in PRUNE_SUFFIXES:
            path.unlink()
            pruned += 1
    for pattern in PRUNE_GLOBS:
        for path in site.glob(pattern):
            path.unlink()
            pruned += 1
    print(f"pruned {pruned} unused test/header files and folders")
    return site


def write_licenses(py_dir: Path, site: Path, target: Path) -> None:
    from importlib import metadata

    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    if (py_dir / "LICENSE.txt").is_file():
        shutil.copy2(py_dir / "LICENSE.txt", target / "Python-LICENSE.txt")
    lines = [
        "Engine:      pdf2docx (optional PDF to Word helper, engines/pdf2docx/)",
        "License:     AGPL-3.0-or-later (PyMuPDF/MuPDF); pdf2docx itself is MIT",
        f"Runtime:     Python {PYTHON_VERSION} embeddable package (PSF-2.0)",
        f"             {PYTHON_URL}",
        f"             SHA-256 {PYTHON_SHA256}",
        "Packages:    PyPI wheels pinned by SHA-256 (tools/pdf2docx/requirements.txt):",
        "",
    ]
    dists = metadata.distributions(path=[str(site)])
    for dist in sorted(dists, key=lambda d: d.metadata["Name"].lower()):
        name = dist.metadata["Name"]
        source = SOURCES.get(name.lower(), f"https://pypi.org/project/{name}")
        lines.append(f"  {name}=={dist.version}  source: {source}")
        for file in dist.files or []:
            upper = Path(str(file)).name.upper()
            if upper.startswith(("LICENSE", "LICENCE", "COPYING", "NOTICE", "AUTHORS")):
                src = Path(str(file.locate()))
                if src.is_file():
                    dest = target / name / src.name
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src, dest)
    lines += [
        "",
        "The complete corresponding source code of each package is available from PyPI",
        "(sdist) and at the addresses above; the wrapper's own source is",
        "tools/pdf2docx/pdf2docx_cli.py in https://github.com/Xandrain/portable-converter.",
    ]
    (target / "SOURCE.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")


def smoke_test(py_dir: Path) -> None:
    """On Windows: precompile the packages (faster starts) and run --version."""
    if sys.platform != "win32":
        print("not on Windows: skipping the smoke test")
        return
    exe = py_dir / "python.exe"
    run([exe, "-m", "compileall", "-q", "-j", "0", py_dir / "Lib" / "site-packages"])
    run([exe, py_dir / CLI, "--version"])
    probe = "import pymupdf, cv2, numpy, docx, pdf2docx; print('imports ok')"
    run([exe, "-c", probe])


def main(argv: list[str] | None = None) -> int:
    import argparse

    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--dest", type=Path, required=True, help="folder receiving the engine")
    parser.add_argument("--licenses", type=Path, required=True, help="licences folder to write")
    args = parser.parse_args(argv)
    if args.dest.exists():
        shutil.rmtree(args.dest)
    py_dir = install_python(args.dest)
    site = install_wheels(py_dir)
    shutil.copy2(SRC / CLI, py_dir / CLI)
    write_licenses(py_dir, site, args.licenses)
    smoke_test(py_dir)
    size = sum(p.stat().st_size for p in args.dest.rglob("*") if p.is_file())
    print(f"built {args.dest} ({size >> 20} MiB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
