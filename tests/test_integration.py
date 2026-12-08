"""End-to-end conversions with real engines.

Runs when the bundled engines are installed (``tools/fetch_engines.py``) or with
``UC_SYSTEM_ENGINES=1`` and the tools on PATH; skipped otherwise.
"""

from __future__ import annotations

import pytest

from universal_converter.core import ConverterCore
from universal_converter.engines import EngineRegistry
from universal_converter.paths import AppPaths, detect_app_root
from universal_converter.selftest import OPTIONAL_TOOLS, REQUIRED_TOOLS


@pytest.fixture
def core(tmp_path):
    repo = detect_app_root()
    paths = AppPaths(tmp_path / "app")
    paths.ensure_dirs()
    registry = EngineRegistry.load(AppPaths(repo))
    missing = registry.missing(REQUIRED_TOOLS)
    if missing:
        pytest.skip(f"engines not installed: {', '.join(missing)}")
    # Use the repository's engines with a throw-away data folder.
    for tool in (*REQUIRED_TOOLS, *OPTIONAL_TOOLS):
        command = registry.command(tool)
        if command:
            registry.overrides[tool] = command
    registry.paths = paths
    return ConverterCore(paths, registry)


def test_self_test_conversions(core, qapp):
    from universal_converter.selftest import run_self_test

    assert run_self_test(core) == 0, (core.paths.logs / "self-test.log").read_text("utf-8")
