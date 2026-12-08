import hashlib
import io
import json
import zipfile
from pathlib import Path

import pytest
from tools import fetch_engines as fe


def make_zip(path: Path, files: dict[str, bytes]) -> str:
    with zipfile.ZipFile(path, "w") as zf:
        for name, data in files.items():
            zf.writestr(name, data)
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_manifest(path: Path, engines: list[dict]) -> Path:
    path.write_text(json.dumps({"schema": 1, "engines": engines}), encoding="utf-8")
    return path


def base_entry(**over):
    entry = {
        "name": "demo",
        "version": "1.0",
        "url": "https://example.invalid/demo-1.0.zip",
        "sha256": "",
        "license": "MIT",
    }
    entry.update(over)
    return entry


# ---------------------------------------------------------------- manifest


def test_repository_manifest_is_valid():
    engines = fe.load_manifest(fe.DEFAULT_MANIFEST)
    names = {e.name for e in engines}
    assert {"ffmpeg", "libreoffice", "pandoc", "imagemagick", "resvg", "poppler"} <= names
    for e in engines:
        assert e.license and e.source_url and (e.license_files or e.license_urls), e.name


@pytest.mark.parametrize(
    ("override", "message"),
    [
        ({"url": "http://example.invalid/a.zip"}, "https"),
        ({"sha256": "abc"}, "64 hex"),
        ({"name": "Bad Name"}, "invalid name"),
        ({"url": "https://example.invalid/a.tar.gz"}, "archive type"),
        ({"bogus": 1}, "unknown keys"),
    ],
)
def test_manifest_validation(tmp_path, override, message):
    m = write_manifest(tmp_path / "m.json", [base_entry(**override)])
    with pytest.raises(fe.FetchError, match=message):
        fe.load_manifest(m)


def test_duplicate_names(tmp_path):
    m = write_manifest(tmp_path / "m.json", [base_entry(), base_entry()])
    with pytest.raises(fe.FetchError, match="duplicate"):
        fe.load_manifest(m)


# ---------------------------------------------------------------- globs & prune


@pytest.mark.parametrize(
    ("pattern", "path", "ok"),
    [
        ("bin/*.exe", "bin/ffmpeg.exe", True),
        ("bin/*.exe", "bin/sub/x.exe", False),
        ("**/*.dll", "a/b/c.dll", True),
        ("**/*.dll", "c.dll", True),
        ("share/**", "share/x/y.txt", True),
        ("LICENSE*", "license.txt", True),
        ("doc/**", "docs/a", False),
    ],
)
def test_glob(pattern, path, ok):
    assert bool(fe.glob_to_regex(pattern).match(path)) is ok


def test_prune_keep_and_remove(tmp_path):
    for rel in ["bin/a.exe", "bin/b.exe", "bin/c.dll", "doc/readme.txt", "LICENSE"]:
        f = tmp_path / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text("x")
    deleted = fe.prune(tmp_path, keep=["bin/**", "LICENSE"], remove=["bin/b.exe"])
    assert deleted == 2
    assert fe.relative_files(tmp_path) == ["LICENSE", "bin/a.exe", "bin/c.dll"]
    assert not (tmp_path / "doc").exists()


def test_strip_single_root(tmp_path):
    inner = tmp_path / "pkg-1.0" / "nested"
    inner.mkdir(parents=True)
    (inner / "f").write_text("x")
    assert fe.strip_single_root(tmp_path) == inner.parent  # one level only
    (tmp_path / "other.txt").write_text("x")
    assert fe.strip_single_root(tmp_path) == tmp_path


# ---------------------------------------------------------------- extraction safety


def test_zip_slip_rejected(tmp_path):
    archive = tmp_path / "evil.zip"
    make_zip(archive, {"../escape.txt": b"x"})
    target = tmp_path / "out"
    target.mkdir()
    with pytest.raises(fe.FetchError, match="unsafe"):
        fe.extract_zip(archive, target)
    assert not (tmp_path / "escape.txt").exists()


def test_absolute_member_rejected(tmp_path):
    with pytest.raises(fe.FetchError):
        fe._check_member(tmp_path, "C:/Windows/evil.dll")
    with pytest.raises(fe.FetchError):
        fe._check_member(tmp_path, "/etc/passwd")


# ---------------------------------------------------------------- end-to-end install


@pytest.fixture
def served(tmp_path, monkeypatch):
    """Serve a fake engine archive through a patched ``download``."""
    archive = tmp_path / "upstream.zip"
    digest = make_zip(
        archive,
        {
            "demo-1.0/bin/demo.exe": b"exe",
            "demo-1.0/bin/extra.exe": b"extra",
            "demo-1.0/docs/manual.html": b"doc",
            "demo-1.0/LICENSE.txt": b"MIT licence",
        },
    )
    calls = []

    def fake_download(url, dest, *, quiet=False):
        calls.append(url)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(archive.read_bytes())

    monkeypatch.setattr(fe, "download", fake_download)
    return digest, calls


def test_install_end_to_end(tmp_path, served):
    digest, calls = served
    eng = fe.Engine(
        **base_entry(
            sha256=digest,
            keep=["bin/demo.exe"],
            license_files=["LICENSE*"],
            source_url="https://src",
        )
    )
    root = tmp_path / "app"
    kwargs = dict(
        engines_root=root / "engines",
        licenses_root=root / "licenses",
        cache=tmp_path / "cache",
        quiet=True,
    )

    assert fe.install(eng, **kwargs) is True
    assert fe.relative_files(root / "engines" / "demo") == [".engine.json", "bin/demo.exe"]
    assert (root / "licenses/demo/LICENSE.txt").read_text() == "MIT licence"
    assert "https://src" in (root / "licenses/demo/SOURCE.txt").read_text()

    # Second run: already up to date, nothing downloaded.
    assert fe.install(eng, **kwargs) is False
    assert len(calls) == 1

    # Forced reinstall reuses the verified cached archive.
    assert fe.install(eng, force=True, **kwargs) is True
    assert len(calls) == 1


def test_install_rejects_bad_hash(tmp_path, served):
    eng = fe.Engine(**base_entry(sha256="0" * 64))
    with pytest.raises(fe.FetchError, match="SHA-256 mismatch"):
        fe.install(
            eng,
            engines_root=tmp_path / "e",
            licenses_root=tmp_path / "l",
            cache=tmp_path / "c",
            quiet=True,
        )
    assert not (tmp_path / "e" / "demo").exists()


def test_install_requires_pin(tmp_path, served):
    eng = fe.Engine(**base_entry())
    with pytest.raises(fe.FetchError, match="--pin"):
        fe.install(
            eng,
            engines_root=tmp_path / "e",
            licenses_root=tmp_path / "l",
            cache=tmp_path / "c",
            quiet=True,
        )


def test_pin_writes_hash(tmp_path, served):
    digest, _ = served
    m = write_manifest(tmp_path / "m.json", [base_entry()])
    eng = fe.load_manifest(m)[0]
    fe.pin(eng, m, tmp_path / "cache")
    assert fe.load_manifest(m)[0].sha256 == digest


def test_cli_list(tmp_path, capsys):
    m = write_manifest(tmp_path / "m.json", [base_entry(sha256="a" * 64)])
    assert fe.main(["--manifest", str(m), "--root", str(tmp_path), "--list"]) == 0
    out = capsys.readouterr().out
    assert "demo" in out and "missing" in out


def test_7z_extraction(tmp_path):
    py7zr = pytest.importorskip("py7zr")
    archive = tmp_path / "a.7z"
    with py7zr.SevenZipFile(archive, "w") as zf:
        zf.writef(io.BytesIO(b"hi"), "pkg/bin/x.exe")
    out = tmp_path / "out"
    out.mkdir()
    fe.extract_7z(archive, out)
    assert (out / "pkg/bin/x.exe").read_bytes() == b"hi"


def test_prune_protect_and_relocate(tmp_path):
    for rel in (
        "share/config/images_colibre.zip",
        "share/config/images_breeze.zip",
        "share/config/soffice.cfg/x.xml",
        "System64/msvcp140.dll",
        "program/soffice.bin",
        "program/msvcp140.dll",
        "System64/vcruntime140.dll",
    ):
        f = tmp_path / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(rel)
    assert fe.relocate(tmp_path, {"System64": "program", "missing": "program"}) == 1
    assert (tmp_path / "program/msvcp140.dll").read_text() == "program/msvcp140.dll"
    assert (tmp_path / "program/vcruntime140.dll").is_file()
    deleted = fe.prune(
        tmp_path,
        keep=[],
        remove=["share/config/images_*", "!share/config/images_colibre.zip", "System64/**"],
    )
    assert deleted == 2
    assert (tmp_path / "share/config/images_colibre.zip").is_file()
    assert not (tmp_path / "share/config/images_breeze.zip").exists()
    assert (tmp_path / "share/config/soffice.cfg/x.xml").is_file()
    assert not (tmp_path / "System64").exists()
    with pytest.raises(fe.FetchError):
        fe.relocate(tmp_path, {"../x": "program"})
