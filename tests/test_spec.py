"""The shared spec (spec/*.json) is valid and the desktop app follows it."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from tools import spec_cases

from universal_converter import formats, presets, spec
from universal_converter.matrix import ConversionMatrix, load_rules

REPO = Path(__file__).resolve().parents[1]


def test_spec_found_in_repo():
    assert spec.spec_dir() == REPO / "spec"


@pytest.mark.parametrize("platform", ["desktop", "web"])
def test_routes_reference_known_formats(platform):
    ConversionMatrix(load_rules(platform))  # raises on an unknown format


def test_every_rule_names_both_platforms():
    for rule in spec.load("routes")["rules"]:
        assert set(rule["engines"]) == {"desktop", "web"}, rule


def test_settings_match_enums_and_defaults():
    settings = spec.load("settings")
    for key, enum in (
        ("quality", presets.Quality),
        ("resolution", presets.Resolution),
        ("compression", presets.Compression),
    ):
        assert [o["id"] for o in settings[key]["options"]] == [e.value for e in enum]
    default = presets.ConversionSettings()
    assert settings["quality"]["default"] == default.quality
    assert settings["resolution"]["default"] == default.resolution
    assert settings["compression"]["default"] == default.compression
    assert settings["pdf_dpi"]["default"] == default.pdf_dpi
    assert set(settings["max_edge"]) == {r.value for r in presets.Resolution} - {"original"}


def test_engine_value_tables_are_complete():
    enums = (presets.Quality, presets.Compression)
    for name, table in spec.load("settings")["engine_values"].items():
        assert any(set(table) == {e.value for e in enum} for enum in enums), name


def test_reference_cases_up_to_date():
    """spec/cases/matrix.json matches the spec; run tools/spec_cases.py after a change."""
    on_disk = (REPO / "spec" / "cases" / "matrix.json").read_text(encoding="utf-8")
    assert on_disk.replace("\r\n", "\n") == spec_cases.render(spec_cases.build())
    on_disk = (REPO / "spec" / "cases" / "ffmpeg.json").read_text(encoding="utf-8")
    assert on_disk.replace("\r\n", "\n") == spec_cases.render(spec_cases.build_ffmpeg())


def test_desktop_matrix_follows_cases():
    cases = json.loads((REPO / "spec" / "cases" / "matrix.json").read_text(encoding="utf-8"))
    matrix = ConversionMatrix()
    desktop = cases["desktop"]
    for fmt_id, outputs in desktop["outputs_for"].items():
        assert matrix.outputs_for(fmt_id) == outputs, fmt_id
    for case in desktop["common_outputs"]:
        assert matrix.common_outputs(case["inputs"]) == case["outputs"], case
    for name, fmt_id in cases["detect"].items():
        found = formats.detect(name)
        assert (found.id if found else None) == fmt_id, name
