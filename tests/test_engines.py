from __future__ import annotations

import json

from universal_converter.engines import EngineRegistry
from universal_converter.paths import AppPaths


def make_root(tmp_path):
    paths = AppPaths(tmp_path)
    (tmp_path / "engines.json").write_text(
        json.dumps(
            {
                "engines": [
                    {"name": "ffmpeg", "version": "9.1", "license": "GPL-3.0-or-later"},
                    {"name": "libreoffice", "version": "26.2.7", "license": "MPL-2.0"},
                    {"name": "imagemagick", "version": "7.1.2-37", "license": "ImageMagick"},
                ]
            }
        ),
        encoding="utf-8",
    )
    ff = tmp_path / "engines" / "ffmpeg"
    (ff / "bin").mkdir(parents=True)
    (ff / "bin" / "ffmpeg.exe").write_bytes(b"")
    (ff / "bin" / "ffprobe.exe").write_bytes(b"")
    (ff / ".engine.json").write_text(json.dumps({"version": "9.1"}), encoding="utf-8")
    lo = tmp_path / "engines" / "libreoffice" / "LibreOffice Still" / "program"
    lo.mkdir(parents=True)
    (lo / "soffice.com").write_bytes(b"")
    (tmp_path / "engines" / "libreoffice" / ".engine.json").write_text(
        json.dumps({"version": "26.2.6"}), encoding="utf-8"
    )
    return paths


def test_packages_and_versions(tmp_path):
    reg = EngineRegistry.load(make_root(tmp_path), allow_system=False)
    ff = reg.packages["ffmpeg"]
    assert ff.installed and ff.installed_version == "9.1" and not ff.outdated
    lo = reg.packages["libreoffice"]
    assert lo.outdated and lo.manifest_version == "26.2.7"
    im = reg.packages["imagemagick"]
    assert not im.installed and im.label == "ImageMagick"


def test_tool_resolution(tmp_path):
    reg = EngineRegistry.load(make_root(tmp_path), allow_system=False)
    assert reg.command("ffmpeg") == [str(tmp_path / "engines/ffmpeg/bin/ffmpeg.exe")]
    assert reg.available("ffprobe")
    soffice = reg.tool_path("soffice")
    assert soffice is not None and soffice.name == "soffice.com"  # found with ** glob
    assert not reg.available("magick")
    assert reg.missing(["ffmpeg", "magick", "nope"]) == ["magick", "nope"]
    assert reg.package_of("ffprobe") == "ffmpeg"


def test_system_fallback_is_opt_in(tmp_path, monkeypatch):
    monkeypatch.setattr("shutil.which", lambda name: f"/usr/bin/{name}")
    paths = AppPaths(tmp_path)
    assert EngineRegistry.load(paths, allow_system=False).command("magick") is None
    assert EngineRegistry.load(paths, allow_system=True).command("magick") == ["/usr/bin/magick"]
    monkeypatch.setenv("UC_SYSTEM_ENGINES", "1")
    assert EngineRegistry.load(paths).available("pandoc")


def test_overrides_and_environment(tmp_path):
    paths = make_root(tmp_path)
    reg = EngineRegistry.load(paths, allow_system=False)
    reg.overrides["magick"] = ["python", "fake.py"]
    assert reg.command("magick") == ["python", "fake.py"]
    env = reg.environment("ffmpeg")
    assert env["TEMP"] == str(paths.temp)
    im = tmp_path / "engines" / "imagemagick"
    im.mkdir()
    (im / "magick.exe").write_bytes(b"")
    reg = EngineRegistry.load(paths, allow_system=False)
    env = reg.environment("magick")
    assert env["MAGICK_HOME"] == str(im)
    assert env["MAGICK_TEMPORARY_PATH"] == str(paths.temp)


def test_missing_manifest(tmp_path):
    reg = EngineRegistry.load(AppPaths(tmp_path), allow_system=False)
    assert reg.packages == {}
    assert not reg.available("ffmpeg")
