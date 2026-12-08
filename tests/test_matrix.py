from __future__ import annotations

import pytest

from universal_converter import formats
from universal_converter.matrix import RULES, ConversionMatrix, Rule


def test_detect_aliases():
    assert formats.detect("a/B.JPEG").id == "jpg"
    assert formats.detect("x.tif").id == "tiff"
    assert formats.detect("x.htm").id == "html"
    assert formats.detect("clip.gif").id == "gif"  # never the animated-GIF output format
    assert formats.detect("x.heif").id == "heic"
    assert formats.detect("x.unknown") is None
    assert formats.detect("noext") is None


def test_output_extensions():
    assert formats.get("agif").extension == ".gif"
    assert formats.get("jpg").extension == ".jpg"
    assert formats.get("tiff").extension == ".tiff"


def test_rules_reference_known_formats():
    ConversionMatrix(RULES)  # validates
    with pytest.raises(ValueError):
        ConversionMatrix([Rule(("nope",), ("pdf",), "x")])


def test_outputs_for_each_family():
    m = ConversionMatrix()
    assert "pdf" in m.outputs_for("docx")
    assert "docx" not in m.outputs_for("docx")  # no pointless same-format document copy
    assert m.outputs_for("xlsx") == ["pdf"]
    assert m.outputs_for("pptx") == ["pdf"]
    img = m.outputs_for("heic")
    assert {"jpg", "png", "webp", "tiff", "pdf", "ico"} <= set(img)
    assert "heic" not in img  # no HEVC encoding
    vid = m.outputs_for("mkv")
    assert {"mp4", "webm", "agif", "mp3", "wav", "flac", "ogg", "aac"} <= set(vid)
    assert "mkv" in vid  # re-encode / resize
    assert m.outputs_for("flac") == ["mp3", "wav", "aac", "flac", "ogg"]
    assert set(m.outputs_for("gif")) >= {"png", "mp4", "webm"}


def test_common_outputs_intersection():
    m = ConversionMatrix()
    assert m.common_outputs(["docx", "xlsx", "pptx"]) == ["pdf"]
    assert set(m.common_outputs(["mp4", "wav"])) == {"mp3", "wav", "aac", "flac", "ogg"}
    assert m.common_outputs(["docx", "mp3"]) == []
    assert m.common_outputs([]) == []
    jpg_png = m.common_outputs(["jpg", "png"])
    assert jpg_png[0] == "jpg" and "pdf" in jpg_png


def test_unavailable_adapter_hides_routes():
    m = ConversionMatrix(adapter_available=lambda name: name not in ("soffice", "pandoc"))
    assert m.outputs_for("docx") == []
    assert "docx" not in m.supported_inputs()
    assert "docx" in m.known_inputs()
    assert m.route("docx", "pdf") is None
    assert m.route("png", "jpg") == "magick"
    assert m.route("png", "pdf") == "magick"


def test_route():
    m = ConversionMatrix()
    assert m.route("mov", "mp3") == "ffmpeg"
    assert m.route("txt", "pdf") == "soffice"
    assert m.route("docx", "docx") is None
    assert m.route("mp3", "mp4") is None


def test_phase2_routes():
    m = ConversionMatrix()
    assert m.outputs_for("md") == ["pdf", "docx", "odt", "rtf", "txt", "html"]
    assert m.route("md", "pdf") == "pandoc+soffice"
    assert m.route("md", "docx") == "pandoc"
    assert m.route("docx", "md") == "pandoc"
    assert m.route("docx", "pdf") == "soffice"
    assert m.outputs_for("pdf") == ["pdf", "docx", "txt", "jpg", "png", "tiff"]
    assert m.route("pdf", "pdf") == "ghostscript"
    assert m.route("pdf", "png") == "poppler"
    assert m.route("svg", "png") == "resvg"
    assert m.route("svg", "ico") == "resvg+magick"
    assert "svg" not in m.outputs_for("svg")
    assert set(m.common_outputs(["pdf", "png"])) == {"pdf", "jpg", "png", "tiff"}


def test_chained_route_needs_both_engines():
    m = ConversionMatrix(adapter_available=lambda name: "soffice" not in name)
    assert "pdf" not in m.outputs_for("md")
    assert "docx" in m.outputs_for("md")
    m = ConversionMatrix(adapter_available=lambda name: name != "ghostscript")
    assert "pdf" not in m.outputs_for("pdf")  # Compress PDF hidden without Ghostscript
