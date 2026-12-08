"""Third-party notices, generated from ``engines.json``.

``THIRD_PARTY_NOTICES.md`` (repository root, copied into the portable folder) and the
Help > Licenses window both come from :func:`components`, so they always list what
``engines.json`` pins. Regenerate the file with ``python tools/notices.py`` after
changing the manifest; a test fails while it is out of date.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from universal_converter import APP_NAME

APP_SOURCE = "https://github.com/Xandrain/portable-converter"

ENGINE_ROLES = {
    "ffmpeg": "Video, audio and animated GIF",
    "libreoffice": "Office documents to PDF and between document formats",
    "pandoc": "Markdown",
    "imagemagick": "Raster images, HEIC, ICO",
    "resvg": "SVG rendering",
    "poppler": "PDF pages to images, PDF to text",
    "ghostscript": "Compress PDF (optional)",
    "pdf2docx": "PDF to Word, best effort (optional)",
}


@dataclass(frozen=True)
class Component:
    name: str
    """Folder name in ``licenses/``."""
    label: str
    version: str
    license: str
    role: str
    homepage: str = ""
    source_url: str = ""
    optional: bool = False


# Parts of the application itself (Python runtime and Qt), packaged by Nuitka.
RUNTIME_COMPONENTS = (
    Component(
        "python",
        "Python",
        "3.12",
        "PSF-2.0",
        "Runtime of the application",
        "https://www.python.org/",
        "https://www.python.org/downloads/source/",
    ),
    Component(
        "pyside6",
        "Qt for Python (PySide6, Shiboken6) and Qt",
        "6",
        "LGPL-3.0-only",
        "User interface. The Qt libraries are separate, replaceable DLL files.",
        "https://www.qt.io/qt-for-python",
        "https://download.qt.io/official_releases/QtForPython/",
    ),
    Component(
        "nuitka",
        "Nuitka runtime",
        "2",
        "Apache-2.0",
        "Compiles the application into app/UniversalConverterApp.exe",
        "https://nuitka.net/",
        "https://github.com/Nuitka/Nuitka",
    ),
)


def engine_components(manifest: Path) -> list[Component]:
    try:
        entries = json.loads(manifest.read_text(encoding="utf-8")).get("engines", [])
    except (OSError, json.JSONDecodeError):
        return []
    from universal_converter.engines import PACKAGE_LABELS

    return [
        Component(
            name=e.get("name", ""),
            label=PACKAGE_LABELS.get(e.get("name", ""), e.get("name", "")),
            version=e.get("version", ""),
            license=e.get("license", ""),
            role=ENGINE_ROLES.get(e.get("name", ""), ""),
            homepage=e.get("homepage", ""),
            source_url=e.get("source_url", ""),
            optional=bool(e.get("optional", False)),
        )
        for e in entries
    ]


def components(manifest: Path) -> list[Component]:
    """Every third-party component: the engines first, then the runtime."""
    return [*engine_components(manifest), *RUNTIME_COMPONENTS]


def render_markdown(manifest: Path) -> str:
    lines = [
        "# Third-party notices",
        "",
        f"{APP_NAME} is free software under the GNU General Public License v3.0 or later",
        f"(`LICENSE`). Source code: <{APP_SOURCE}>.",
        "",
        "It runs the engines below as separate programs, from the `engines/` folder. They",
        "are unmodified upstream builds (unneeded files removed) and keep their own licences.",
        "The licence texts are in `licenses/<engine>/`, with a `SOURCE.txt` that records the",
        "exact download, its SHA-256 and where to get the corresponding source code.",
        "This file is generated from `engines.json` by `tools/notices.py`.",
        "",
        "## Engines",
        "",
        "| Component | Version | Licence | Used for | Source code |",
        "|---|---|---|---|---|",
    ]
    comps = components(manifest)
    for c in comps:
        if c in RUNTIME_COMPONENTS:
            continue
        name = f"[{c.label}]({c.homepage})" if c.homepage else c.label
        source = f"<{c.source_url}>" if c.source_url else "-"
        lines.append(f"| {name} | {c.version} | {c.license} | {c.role} | {source} |")
    lines += [
        "",
        "## Application runtime",
        "",
        "| Component | Version | Licence | Used for | Source code |",
        "|---|---|---|---|---|",
    ]
    for c in RUNTIME_COMPONENTS:
        lines.append(
            f"| [{c.label}]({c.homepage}) | {c.version} | {c.license} | {c.role} "
            f"| <{c.source_url}> |"
        )
    lines += [
        "",
        "## Notes",
        "",
        "- FFmpeg is the GPL build from gyan.dev (it includes x264 and x265). H.264, HEVC and",
        "  AAC may be covered by patents in some countries.",
        "- ImageMagick includes libheif and libde265 (LGPL-3.0) to read HEIC photos.",
        "- Poppler includes poppler-data (its own licences, in `licenses/poppler/`).",
        "- Ghostscript is licensed under the GNU Affero GPL v3. It is an optional engine:",
        "  delete `engines/ghostscript/` to remove it (Compress PDF is then hidden).",
        "- Qt and PySide6 are used under the LGPL v3: their DLLs in the application folder can",
        "  be replaced with compatible builds.",
        "",
    ]
    return "\n".join(lines)
