from __future__ import annotations

from tools import build


def test_zip_variants(tmp_path, monkeypatch):
    app = tmp_path / "UniversalConverter"
    for rel in (
        "UniversalConverter.exe",
        "README.txt",
        "engines.json",
        "app/UniversalConverterApp.exe",
        "engines/ffmpeg/bin/ffmpeg.exe",
        "engines/libreoffice/program/soffice.com",
        "engines/pdf2docx/python/python.exe",
        "licenses/libreoffice/LICENSE",
        "licenses/ffmpeg/LICENSE",
        "licenses/python/LICENSE.txt",
        "data/README.txt",
    ):
        (app / rel).parent.mkdir(parents=True, exist_ok=True)
        (app / rel).write_text("x")
    monkeypatch.setattr(build, "APP", app)

    def names(variant):
        return {name for _path, name in build.zip_members(variant)}

    full = names("full")
    assert "UniversalConverter/engines/libreoffice/program/soffice.com" in full
    lite = names("lite")
    assert len(full) - len(lite) == 3
    assert not any("libreoffice" in n or "pdf2docx" in n for n in lite)
    assert "UniversalConverter/engines/ffmpeg/bin/ffmpeg.exe" in lite
    assert names("app") == {
        "UniversalConverter.exe",
        "README.txt",
        "engines.json",
        "app/UniversalConverterApp.exe",
        "licenses/python/LICENSE.txt",
    }
    assert build.zip_name("0.2.0", "lite") == "UniversalConverter-0.2.0-win64-lite.zip"
