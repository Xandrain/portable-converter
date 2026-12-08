from __future__ import annotations

import json
import zipfile

from tools import engine_packs as ep

GS = {
    "name": "ghostscript",
    "version": "10.08.0",
    "url": "https://github.com/A/ghostpdl-downloads/releases/download/gs10080/gs10080w64.exe",
    "source_url": "https://github.com/A/ghostpdl-downloads/releases/download/gs10080/ghostscript-10.08.0.tar.gz",
    "license_urls": ["https://raw.githubusercontent.com/A/ghostpdl/ghostpdl-10.08.0/LICENSE"],
    "sha256": "a" * 64,
    "upstream": {"github": "A/ghostpdl-downloads", "match": "name", "pattern": r"(\d+\.\d+\.\d+)"},
}
POPPLER = {
    "name": "poppler",
    "version": "26.09.0-0",
    "url": "https://github.com/o/poppler-windows/releases/download/v26.09.0-0/Release-26.09.0-0.zip",
    "source_url": "https://poppler.freedesktop.org/poppler-26.09.0.tar.xz",
    "license_urls": [
        "https://gitlab.freedesktop.org/poppler/poppler/-/raw/poppler-26.09.0/COPYING"
    ],
    "sha256": "b" * 64,
    "upstream": {"github": "o/poppler-windows", "pattern": r"^v(\d+\.\d+\.\d+-\d+)$"},
}
FFMPEG = {
    "name": "ffmpeg",
    "version": "9.1",
    "url": "https://github.com/G/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip",
    "source_url": "https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz",
    "sha256": "c" * 64,
    "upstream": {"github": "G/codexffmpeg", "pattern": r"^(\d+\.\d+(?:\.\d+)?)$"},
}
LO = {
    "name": "libreoffice",
    "version": "26.2.7",
    "url": "https://dl/stable/26.2.7/win/x86_64/LibreOffice_26.2.7_Win_x86-64.msi",
    "source_url": "https://dl/src/26.2.7/",
    "sha256": "d" * 64,
    "upstream": {"listing": "https://dl/stable/", "pattern": r'href="(26\.2\.\d+)/"'},
}

RELEASES = {
    "A/ghostpdl-downloads": [
        {"tag_name": "gs10090", "name": "Ghostscript/GhostPDL 10.09.0"},
        {"tag_name": "gs10100rc1", "name": "Ghostscript 10.10.0 rc", "prerelease": True},
        {"tag_name": "gs10080", "name": "Ghostscript/GhostPDL 10.08.0"},
    ],
    "o/poppler-windows": [{"tag_name": "v26.11.0-0"}, {"tag_name": "v26.09.0-0"}],
    "G/codexffmpeg": [{"tag_name": "9.1"}, {"tag_name": "9.0.3"}],
}


def fake_fetch(url):
    if url.startswith("https://api.github.com/repos/"):
        repo = url.split("/repos/")[1].split("/releases")[0]
        return json.dumps(RELEASES[repo]).encode()
    assert url == "https://dl/stable/"
    return b'<a href="26.2.7/">26.2.7/</a><a href="26.2.8/">x</a><a href="26.8.3/">y</a>'


def test_check_bumps_versions_and_urls(tmp_path):
    manifest = tmp_path / "engines.json"
    manifest.write_text(json.dumps({"engines": [GS, POPPLER, FFMPEG, LO]}))
    logged = []
    bumped = ep.check(
        manifest, apply=True, fetch=fake_fetch, log=lambda *a, **k: logged.append(a[0])
    )
    assert bumped == ["ghostscript", "poppler", "libreoffice"]
    entries = {e["name"]: e for e in json.loads(manifest.read_text())["engines"]}
    gs = entries["ghostscript"]
    assert gs["version"] == "10.09.0" and gs["sha256"] == ""
    assert gs["url"].endswith("/download/gs10090/gs10090w64.exe")
    assert gs["source_url"].endswith("/gs10090/ghostscript-10.09.0.tar.gz")
    assert gs["license_urls"] == [
        "https://raw.githubusercontent.com/A/ghostpdl/ghostpdl-10.09.0/LICENSE"
    ]
    pop = entries["poppler"]
    assert pop["url"].endswith("/v26.11.0-0/Release-26.11.0-0.zip")
    assert pop["source_url"].endswith("poppler-26.11.0.tar.xz")
    assert "poppler-26.11.0/COPYING" in pop["license_urls"][0]
    assert entries["ffmpeg"] == FFMPEG  # already the latest
    lo = entries["libreoffice"]
    assert lo["version"] == "26.2.8"  # stays on the 26.2 ("Still") branch
    assert lo["url"] == "https://dl/stable/26.2.8/win/x86_64/LibreOffice_26.2.8_Win_x86-64.msi"


def test_replace_does_not_touch_longer_versions():
    assert ep._replace("ffmpeg-9.1.tar.xz /9.1/ 9.10 19.1 9.1.2", "9.1", "9.2") == (
        "ffmpeg-9.2.tar.xz /9.2/ 9.10 19.1 9.1.2"
    )


def make_engine(root, name, version, files):
    folder = root / "engines" / name
    for rel, data in files.items():
        (folder / rel).parent.mkdir(parents=True, exist_ok=True)
        (folder / rel).write_bytes(data)
    (folder / ".engine.json").write_text(json.dumps({"version": version}))
    (root / "licenses" / name).mkdir(parents=True, exist_ok=True)
    (root / "licenses" / name / "COPYING").write_text("GPL")


def test_pack_pending_and_channel(tmp_path):
    root = tmp_path
    make_engine(root, "ffmpeg", "9.1", {"bin/ffmpeg.exe": b"x"})
    make_engine(root, "pdf2docx", "0.5.13+py3.13", {"python/python.exe": b"y"})
    manifest = root / "engines.json"
    manifest.write_text(
        json.dumps(
            {
                "engines": [
                    {"name": "ffmpeg", "version": "9.1"},
                    {"name": "pdf2docx", "version": "0.5.13+py3.13", "min_app": "0.2.0"},
                ]
            }
        )
    )
    channel = ep.load_channel(None)
    assert ep.pending(manifest, channel) == ["ffmpeg", "pdf2docx"]

    out = root / "packs"
    pack = ep.pack("pdf2docx", root, out)
    assert pack.name == "engine-pdf2docx-0.5.13_py3.13.zip"
    with zipfile.ZipFile(pack) as zf:
        assert sorted(zf.namelist()) == [
            "engine/.engine.json",
            "engine/python/python.exe",
            "licenses/COPYING",
        ]
    ep.pack("ffmpeg", root, out)

    app_zip = root / "app.zip"
    app_zip.write_bytes(b"app")
    data = ep.build_channel(
        channel, manifest, packs=out, base_url="https://h/", app_zip=app_zip,
        app_version="0.2.0", app_url="https://h/app.zip", app_page="https://h/v0.2.0",
    )  # fmt: skip
    assert data["app"]["version"] == "0.2.0" and data["app"]["size"] == 3
    assert data["engines"]["pdf2docx"]["url"] == "https://h/engine-pdf2docx-0.5.13_py3.13.zip"
    assert data["engines"]["pdf2docx"]["min_app"] == "0.2.0"
    assert data["engines"]["ffmpeg"]["version"] == "9.1"
    assert ep.pending(manifest, data) == []

    # The app reads what the CI writes.
    from universal_converter.updates import parse_manifest

    parsed = parse_manifest(json.dumps(data))
    assert parsed.engines["ffmpeg"].sha256 == data["engines"]["ffmpeg"]["sha256"]
