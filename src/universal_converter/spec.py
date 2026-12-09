"""Loads the conversion spec shared with the web version (``spec/*.json``).

The spec is the single source of truth for formats, conversion routes and settings:
the desktop app (this package) and the web app (``web/``) both read it, so a route or
a setting is declared once. In the repository it lives in ``<repo>/spec``; the frozen
build ships it as ``universal_converter/spec`` next to the compiled package.
"""

from __future__ import annotations

import json
from functools import cache
from pathlib import Path
from typing import Any

PLATFORM = "desktop"
"""Key of this app's engines in ``routes.json`` (the web app uses ``"web"``)."""


def spec_dir() -> Path:
    here = Path(__file__).resolve().parent
    for candidate in (here / "spec", here.parents[1] / "spec"):
        if (candidate / "formats.json").is_file():
            return candidate
    raise FileNotFoundError("conversion spec not found (spec/formats.json)")


@cache
def load(name: str) -> Any:
    """Parsed ``spec/<name>.json``."""
    return json.loads((spec_dir() / f"{name}.json").read_text(encoding="utf-8"))
