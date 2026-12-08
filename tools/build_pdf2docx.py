#!/usr/bin/env python3
"""Build the optional PDF to Word engine: ``pdf2docx_cli.exe`` (pdf2docx + PyMuPDF).

PyMuPDF is AGPL-3.0, so it is never imported by the application: it lives in its own
program, compiled here with Nuitka ``--standalone`` from ``tools/pdf2docx/``. Every
wheel is pinned by SHA-256 in ``tools/pdf2docx/requirements.txt`` (generated with
``pip-compile --generate-hashes`` from ``requirements.in``), and engines.json pins the
SHA-256 of that requirements file.

    python tools/build_pdf2docx.py --dest DIR --licenses DIR

Normally run by ``tools/fetch_engines.py`` (engine with ``"archive": "build"``), which
then writes the install stamp and moves ``DIR`` to ``engines/pdf2docx/``.
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import venv
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
SRC = REPO / "tools" / "pdf2docx"
WORK = REPO / "build" / "pdf2docx"
EXE_NAME = "pdf2docx_cli"
NUITKA = "nuitka>=2.5,<3"

# Imports pdf2docx never needs at run time (GUI, CLI helper, tests, plotting).
NOFOLLOW = (
    "tkinter",
    "pdf2docx.gui",
    "pdf2docx.main",
    "fire",
    "matplotlib",
    "IPython",
    "pytest",
    "numpy.tests",
    "numpy.f2py",
    "numpy.distutils",
)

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
    "fire": "https://github.com/google/python-fire",
    "termcolor": "https://github.com/termcolor/termcolor",
}


def run(cmd: list[str], **kw) -> None:
    print("+", " ".join(str(c) for c in cmd), flush=True)
    subprocess.run([str(c) for c in cmd], check=True, **kw)


def venv_python(env: Path) -> Path:
    return env / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")


def make_venv() -> Path:
    env = WORK / "venv"
    if env.exists():
        shutil.rmtree(env)
    venv.EnvBuilder(with_pip=True, clear=True).create(env)
    py = venv_python(env)
    run([py, "-m", "pip", "install", "-q", "--upgrade", "pip"])
    run([
        py, "-m", "pip", "install", "-q",
        "--require-hashes", "--no-deps", "--only-binary=:all:",
        "-r", SRC / "requirements.txt",
    ])  # fmt: skip
    run([py, "-m", "pip", "install", "-q", NUITKA])
    run([py, "-m", "pip", "check"])
    return py


def compile_exe(py: Path) -> Path:
    out = WORK / "out"
    if out.exists():
        shutil.rmtree(out)
    cmd = [
        py, "-m", "nuitka",
        "--standalone",
        "--assume-yes-for-downloads",
        "--remove-output",
        f"--output-dir={out}",
        f"--output-filename={EXE_NAME}",
        "--noinclude-pytest-mode=nofollow",
        "--noinclude-unittest-mode=nofollow",
        "--noinclude-setuptools-mode=nofollow",
        "--include-package-data=pymupdf",
        "--product-name=pdf2docx_cli",
        "--file-version=1.0.0.0",
        "--product-version=1.0.0.0",
        "--file-description=PDF to DOCX helper of Universal Converter (pdf2docx + PyMuPDF)",
        "--copyright=AGPL-3.0 (PyMuPDF), MIT (pdf2docx)",
    ]  # fmt: skip
    cmd += [f"--nofollow-import-to={m}" for m in NOFOLLOW]
    if sys.platform == "win32":
        cmd.append("--windows-console-mode=force")
    cmd.append(SRC / "pdf2docx_cli.py")
    run(cmd, cwd=WORK)
    dist = out / "pdf2docx_cli.dist"
    if not dist.is_dir():
        raise SystemExit(f"Nuitka output not found: {dist}")
    return dist


def installed_dists(py: Path) -> list[tuple[str, str, Path]]:
    """(name, version, dist-info folder) of the pinned packages in the venv."""
    code = (
        "import json, re\n"
        "from importlib import metadata\n"
        "req = open(r'%s', encoding='utf-8').read()\n"
        "names = re.findall(r'^([A-Za-z0-9_.-]+)==', req, re.M)\n"
        "out = []\n"
        "for n in names:\n"
        "    d = metadata.distribution(n)\n"
        "    out.append([n, d.version, str(d._path)])\n"
        "print(json.dumps(out))\n"
    ) % (SRC / "requirements.txt")
    import json

    text = subprocess.run(
        [str(py), "-I", "-c", code], check=True, capture_output=True, text=True
    ).stdout
    return [(n, v, Path(p)) for n, v, p in json.loads(text)]


def write_licenses(py: Path, target: Path) -> None:
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    lines = [
        "Engine:      pdf2docx (optional PDF to Word helper, engines/pdf2docx/)",
        "License:     AGPL-3.0-or-later (PyMuPDF/MuPDF); pdf2docx itself is MIT",
        "Built from:  tools/pdf2docx/ in the Universal Converter repository, compiled",
        "             with Nuitka from these PyPI packages (pinned by SHA-256):",
        "",
    ]
    for name, version, dist_info in installed_dists(py):
        source = SOURCES.get(name.lower(), f"https://pypi.org/project/{name}")
        lines.append(f"  {name}=={version}  source: {source}")
        for lic in sorted(dist_info.rglob("*")):
            upper = lic.name.upper()
            if lic.is_file() and upper.startswith(
                ("LICENSE", "LICENCE", "COPYING", "NOTICE", "AUTHORS")
            ):
                dest = target / name / lic.relative_to(dist_info)
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(lic, dest)
    lines += [
        "",
        "The complete corresponding source code of each package is available from PyPI",
        "(sdist) and at the addresses above; the wrapper's own source is",
        "tools/pdf2docx/pdf2docx_cli.py in https://github.com/Xandrain/portable-converter.",
    ]
    (target / "SOURCE.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--dest", type=Path, required=True, help="folder receiving the program")
    parser.add_argument("--licenses", type=Path, required=True, help="licences folder to write")
    args = parser.parse_args(argv)
    WORK.mkdir(parents=True, exist_ok=True)
    py = make_venv()
    dist = compile_exe(py)
    write_licenses(py, args.licenses)
    if args.dest.exists():
        shutil.rmtree(args.dest)
    shutil.copytree(dist, args.dest)
    exe = args.dest / (EXE_NAME + (".exe" if sys.platform == "win32" else ""))
    run([exe, "--version"], env={**os.environ, "PYTHONIOENCODING": "utf-8"})
    size = sum(p.stat().st_size for p in args.dest.rglob("*") if p.is_file())
    print(f"built {exe} ({size >> 20} MiB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
