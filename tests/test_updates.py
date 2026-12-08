from __future__ import annotations

import hashlib
import json
import zipfile

import pytest

from universal_converter import updates as upd
from universal_converter.engines import EngineRegistry, version_key
from universal_converter.paths import AppPaths


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def make_pack(path, name, version, files=None, licenses=None):
    files = files if files is not None else {"bin/ffmpeg.exe": b"new", "bin/ffprobe.exe": b"new"}
    with zipfile.ZipFile(path, "w") as zf:
        for rel, data in files.items():
            zf.writestr(f"engine/{rel}", data)
        zf.writestr("engine/.engine.json", json.dumps({"version": version}))
        for rel, data in (licenses or {"LICENSE.txt": b"GPL"}).items():
            zf.writestr(f"licenses/{rel}", data)
    return upd.Release(name, version, path.as_uri(), sha(path), path.stat().st_size)


def make_root(tmp_path, ffmpeg="9.1"):
    root = tmp_path / "root"
    (root / "engines" / "ffmpeg" / "bin").mkdir(parents=True)
    (root / "engines" / "ffmpeg" / "bin" / "ffmpeg.exe").write_bytes(b"old")
    (root / "engines" / "ffmpeg" / "bin" / "ffprobe.exe").write_bytes(b"old")
    (root / "engines" / "ffmpeg" / ".engine.json").write_text(json.dumps({"version": ffmpeg}))
    (root / "licenses" / "ffmpeg").mkdir(parents=True)
    (root / "licenses" / "ffmpeg" / "LICENSE.txt").write_text("old")
    (root / "engines.json").write_text(
        json.dumps({"engines": [{"name": "ffmpeg", "version": "9.1"}]})
    )
    paths = AppPaths(root)
    return paths, EngineRegistry.load(paths, allow_system=False)


def manifest_json(app="0.2.0", engines=None):
    digest = "a" * 64
    return json.dumps(
        {
            "schema": 1,
            "app": {"version": app, "url": "https://x/app.zip", "sha256": digest, "size": 5},
            "engines": engines
            or {
                "ffmpeg": {"version": "9.2", "url": "https://x/f.zip", "sha256": digest},
                "libreoffice": {"version": "26.2.8", "url": "https://x/l.zip", "sha256": digest},
            },
        }
    )


def test_version_key_and_outdated(tmp_path):
    assert version_key("7.1.2-37") > version_key("7.1.2-9")
    assert version_key("26.09.0-0") < version_key("26.11.0-0")
    assert version_key("9.1") < version_key("9.1.1")
    _paths, reg = make_root(tmp_path, ffmpeg="9.2")
    assert not reg.packages["ffmpeg"].outdated  # newer than engines.json: fine


def test_parse_manifest_validation():
    m = upd.parse_manifest(manifest_json())
    assert m.app.version == "0.2.0" and set(m.engines) == {"ffmpeg", "libreoffice"}
    with pytest.raises(upd.UpdateError, match="schema"):
        upd.parse_manifest('{"schema": 2}')
    bad = json.loads(manifest_json())
    bad["engines"]["ffmpeg"]["url"] = "http://x/f.zip"
    with pytest.raises(upd.UpdateError, match="https"):
        upd.parse_manifest(json.dumps(bad))
    bad["engines"]["ffmpeg"] = {"version": "1", "url": "https://x", "sha256": "nope"}
    with pytest.raises(upd.UpdateError, match="SHA-256"):
        upd.parse_manifest(json.dumps(bad))


def test_find_updates(tmp_path):
    _paths, reg = make_root(tmp_path)
    m = upd.parse_manifest(manifest_json())
    found = upd.find_updates(m, reg, app_version="0.1.0")
    assert [(a.release.name, a.current) for a in found] == [("app", "0.1.0"), ("ffmpeg", "9.1")]
    assert "9.1 → 9.2" in found[1].describe()
    # Missing engines only on request; app not offered from a source checkout.
    found = upd.find_updates(m, reg, app_version="0.2.0", include_missing=True)
    assert [(a.release.name, a.is_install) for a in found] == [
        ("ffmpeg", False),
        ("libreoffice", True),
    ]
    assert not upd.find_updates(m, reg, app_version="0.1.0", app_updatable=False)[0].release.is_app
    # An engine that needs a newer app waits for the app update.
    raw = json.loads(manifest_json())
    raw["engines"]["ffmpeg"]["min_app"] = "0.3.0"
    found = upd.find_updates(upd.parse_manifest(json.dumps(raw)), reg, app_version="0.2.0")
    assert found == []


def test_download_checks_hash(tmp_path):
    pack = tmp_path / "pack.zip"
    rel = make_pack(pack, "ffmpeg", "9.2")
    seen = []
    out = upd.download(rel, tmp_path / "dl", progress=lambda m, d, t: seen.append((d, t)))
    assert sha(out) == rel.sha256 and seen[-1][0] == rel.size
    bad = upd.Release("ffmpeg", "9.3", rel.url, "0" * 64, rel.size)
    with pytest.raises(upd.UpdateError, match="SHA-256"):
        upd.download(bad, tmp_path / "dl")
    assert not list((tmp_path / "dl").glob("*.part"))
    with pytest.raises(upd.Cancelled):
        upd.download(
            upd.Release("ffmpeg", "9.4", rel.url, rel.sha256), tmp_path / "dl",
            cancelled=lambda: True,
        )  # fmt: skip


def test_safe_extract_refuses_zip_slip(tmp_path):
    evil = tmp_path / "evil.zip"
    with zipfile.ZipFile(evil, "w") as zf:
        zf.writestr("engine/../../escape.txt", b"x")
    with pytest.raises(upd.UpdateError, match="unsafe"):
        upd.safe_extract(evil, tmp_path / "out", prefix="engine")
    assert not (tmp_path / "escape.txt").exists()


def test_install_engine_swaps_and_cleans(tmp_path):
    paths, reg = make_root(tmp_path)
    rel = make_pack(tmp_path / "p.zip", "ffmpeg", "9.2")
    probed = []
    upd.install_engine(tmp_path / "p.zip", rel, reg, probe=lambda r, n: probed.append(n))
    assert probed == ["ffmpeg"]
    assert (paths.engines / "ffmpeg" / "bin" / "ffmpeg.exe").read_bytes() == b"new"
    assert (paths.licenses / "ffmpeg" / "LICENSE.txt").read_bytes() == b"GPL"
    assert reg.packages["ffmpeg"].installed_version == "9.2"
    assert sorted(p.name for p in paths.engines.iterdir()) == ["ffmpeg"]
    assert sorted(p.name for p in paths.licenses.iterdir()) == ["ffmpeg"]


def test_install_engine_rolls_back_when_probe_fails(tmp_path):
    paths, reg = make_root(tmp_path)
    rel = make_pack(tmp_path / "p.zip", "ffmpeg", "9.2")

    def broken(_reg, name):
        raise upd.UpdateError(f"{name}: does not start")

    with pytest.raises(upd.UpdateError, match="previous version was restored"):
        upd.install_engine(tmp_path / "p.zip", rel, reg, probe=broken)
    assert (paths.engines / "ffmpeg" / "bin" / "ffmpeg.exe").read_bytes() == b"old"
    assert (paths.licenses / "ffmpeg" / "LICENSE.txt").read_text() == "old"
    assert reg.packages["ffmpeg"].installed_version == "9.1"
    assert sorted(p.name for p in paths.engines.iterdir()) == ["ffmpeg"]


def test_install_engine_rejects_wrong_version_and_installs_missing(tmp_path):
    _paths, reg = make_root(tmp_path)
    rel = make_pack(tmp_path / "p.zip", "ffmpeg", "9.2")
    wrong = upd.Release("ffmpeg", "9.3", rel.url, rel.sha256)
    with pytest.raises(upd.UpdateError, match=r"expected 9\.3"):
        upd.install_engine(tmp_path / "p.zip", wrong, reg, probe=lambda r, n: None)
    assert reg.packages["ffmpeg"].installed_version == "9.1"
    # An engine that is not installed yet (Lite variant).
    lo = make_pack(tmp_path / "lo.zip", "pandoc", "3.14", files={"pandoc.exe": b"x"})
    upd.install_engine(tmp_path / "lo.zip", lo, reg, probe=lambda r, n: None)
    assert reg.packages["pandoc"].installed_version == "3.14"
    assert reg.available("pandoc")


def test_cleanup_leftovers(tmp_path):
    paths, _reg = make_root(tmp_path)
    (paths.engines / ".old-ffmpeg").mkdir()
    (paths.licenses / ".staging-x").mkdir()
    upd.cleanup_leftovers(paths)
    assert sorted(p.name for p in paths.engines.iterdir()) == ["ffmpeg"]
    assert sorted(p.name for p in paths.licenses.iterdir()) == ["ffmpeg"]


def test_stage_and_confirm_app_update(tmp_path):
    paths, _reg = make_root(tmp_path)
    pack = tmp_path / "app.zip"
    with zipfile.ZipFile(pack, "w") as zf:
        zf.writestr("app/UniversalConverterApp.exe", b"exe")
        zf.writestr("UniversalConverter.exe", b"launcher")
        zf.writestr("README.txt", b"new readme")
        zf.writestr("engines.json", b"{}")
        zf.writestr("licenses/python/LICENSE.txt", b"PSF")
    rel = upd.Release("app", "0.2.0", pack.as_uri(), sha(pack))
    staged = upd.stage_app_update(pack, rel, paths)
    assert (staged / "app" / "UniversalConverterApp.exe").is_file()
    assert (staged / "UniversalConverter.exe").is_file()
    assert not (staged / "README.txt").exists() and not (staged / "licenses").exists()
    assert (paths.root / "README.txt").read_text() == "new readme"
    assert (paths.licenses / "python" / "LICENSE.txt").read_text() == "PSF"
    assert upd.staged_app_version(paths) == "0.2.0"

    # What the launcher leaves after swapping in the update:
    folder = upd.update_dir(paths)
    (folder / "previous" / "app").mkdir(parents=True)
    (folder / "PENDING").write_text("")
    assert "updated" in upd.confirm_app_update(paths)
    assert not (folder / "PENDING").exists() and not (folder / "previous").exists()
    assert upd.confirm_app_update(paths) is None
    (folder / "ROLLED_BACK").write_text("")
    assert "restored" in upd.confirm_app_update(paths)


def test_stage_app_update_rejects_incomplete_pack(tmp_path):
    paths, _reg = make_root(tmp_path)
    pack = tmp_path / "app.zip"
    with zipfile.ZipFile(pack, "w") as zf:
        zf.writestr("README.txt", b"x")
    with pytest.raises(upd.UpdateError, match="incomplete"):
        upd.stage_app_update(pack, upd.Release("app", "0.2.0", "https://x", "a" * 64), paths)
    assert upd.staged_app_version(paths) is None
    assert (paths.root / "README.txt").exists() is False


def test_controller_check_and_install(tmp_path, qapp, monkeypatch):
    """The startup flow: manifest -> Yes/No popup -> download -> install -> refresh."""
    from PySide6.QtCore import QEventLoop, QTimer
    from PySide6.QtWidgets import QMessageBox, QWidget

    from universal_converter.ui.updater import UpdateController

    paths, reg = make_root(tmp_path)
    rel = make_pack(tmp_path / "p.zip", "ffmpeg", "9.2")
    channel = tmp_path / "updates.json"
    channel.write_text(
        json.dumps(
            {
                "schema": 1,
                "engines": {"ffmpeg": {"version": "9.2", "url": rel.url, "sha256": rel.sha256}},
            }
        )
    )
    monkeypatch.setenv(upd.ENV_UPDATE_URL, channel.as_uri())
    monkeypatch.setattr(upd, "probe_engine", lambda r, n: None)
    import universal_converter.ui.updater as ui_updater

    asked = []
    monkeypatch.setattr(
        ui_updater.QMessageBox, "question",
        lambda *a, **k: asked.append(a[2]) or QMessageBox.Yes,
    )  # fmt: skip
    monkeypatch.setattr(ui_updater.QMessageBox, "information", lambda *a, **k: None)
    monkeypatch.setattr(ui_updater.QMessageBox, "warning", lambda *a, **k: asked.append(a[2]))
    # install_engine is called with the default probe captured at import: patch it there too.
    real_install = upd.install_engine
    monkeypatch.setattr(
        upd, "install_engine", lambda a, r, g: real_install(a, r, g, probe=lambda *_: None)
    )

    parent = QWidget()
    ctrl = UpdateController(parent, paths, reg)
    changed = []
    ctrl.engines_changed.connect(lambda: changed.append(True))
    loop = QEventLoop()
    ctrl.installed.connect(lambda *a: QTimer.singleShot(0, loop.quit))
    QTimer.singleShot(10000, loop.quit)
    ctrl.check(manual=False)
    loop.exec()
    assert asked and "FFmpeg 9.1 → 9.2" in asked[0]
    assert changed == [True]
    assert reg.packages["ffmpeg"].installed_version == "9.2"
    parent.deleteLater()


def test_cleanup_removes_previous_app_once_confirmed(tmp_path):
    paths, _reg = make_root(tmp_path)
    folder = upd.update_dir(paths)
    (folder / "previous").mkdir(parents=True)
    (folder / "PENDING").write_text("")
    upd.cleanup_leftovers(paths)
    assert (folder / "previous").exists()  # not confirmed yet: the launcher may roll back
    (folder / "PENDING").unlink()
    upd.cleanup_leftovers(paths)
    assert not (folder / "previous").exists()
