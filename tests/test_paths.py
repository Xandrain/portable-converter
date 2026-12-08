from pathlib import Path

import pytest

from universal_converter import paths
from universal_converter.paths import AppPaths, detect_app_root, non_ascii_chars


@pytest.fixture(autouse=True)
def _reset_cache():
    paths.reset_cache()
    yield
    paths.reset_cache()


def test_source_root_is_repository(monkeypatch):
    monkeypatch.delenv(paths.ENV_APP_ROOT, raising=False)
    root = detect_app_root()
    assert (root / "pyproject.toml").is_file()
    assert (root / "src" / "universal_converter" / "paths.py").is_file()


def test_env_override(monkeypatch, tmp_path):
    monkeypatch.setenv(paths.ENV_APP_ROOT, str(tmp_path))
    assert detect_app_root() == tmp_path.resolve()
    assert paths.get_paths().root == tmp_path.resolve()


def test_frozen_root_is_executable_folder(monkeypatch, tmp_path):
    monkeypatch.delenv(paths.ENV_APP_ROOT, raising=False)
    exe = tmp_path / "UniversalConverter.exe"
    exe.write_bytes(b"")
    monkeypatch.setattr(paths.sys, "frozen", True, raising=False)
    monkeypatch.setattr(paths.sys, "executable", str(exe))
    assert detect_app_root() == tmp_path.resolve()


def test_layout(tmp_path):
    p = AppPaths(tmp_path)
    assert p.engines == tmp_path / "engines"
    assert p.licenses == tmp_path / "licenses"
    assert p.temp == tmp_path / "data" / "temp"
    assert p.logs == tmp_path / "data" / "logs"
    assert p.lo_profiles == tmp_path / "data" / "lo-profiles"
    assert p.settings_file == tmp_path / "data" / "settings.json"
    assert p.engine_exe("ffmpeg", "bin", "ffmpeg.exe") == tmp_path / "engines/ffmpeg/bin/ffmpeg.exe"
    assert p.lo_profile(2) == tmp_path / "data/lo-profiles/worker-2"


def test_ensure_dirs_is_idempotent(tmp_path):
    p = AppPaths(tmp_path)
    p.ensure_dirs()
    p.ensure_dirs()
    for folder in (p.data, p.temp, p.logs, p.lo_profiles):
        assert folder.is_dir()
    assert p.is_writable()
    assert not (p.data / ".write-test").exists()


def test_not_writable(tmp_path, monkeypatch):
    p = AppPaths(tmp_path)

    def boom(*_a, **_k):
        raise PermissionError("read-only")

    monkeypatch.setattr(Path, "mkdir", boom)
    assert p.is_writable() is False


@pytest.mark.parametrize(
    ("path", "expected"),
    [
        (r"C:\Tools\Converter", []),
        (r"E:\Mes Documents\Convertisseur", []),
        (r"C:\Users\Hélène\Bureau\Café", ["é", "è"]),
        ("D:/Документы", list("Документы")),
    ],
)
def test_non_ascii_chars(path, expected):
    assert non_ascii_chars(path) == expected


def test_has_non_ascii_root():
    assert AppPaths(Path("/tmp/Téléchargements")).has_non_ascii_root
    assert not AppPaths(Path("/tmp/Downloads")).has_non_ascii_root


def test_root_for_executable(tmp_path):
    from universal_converter.paths import root_for_executable

    # Portable layout: launcher at the root, the Nuitka build in app/.
    app = tmp_path / "UniversalConverter" / "app"
    app.mkdir(parents=True)
    assert root_for_executable(app / "UniversalConverterApp.exe") == app.parent
    # Older layout (everything at the root), and an app/ that holds the engines itself.
    flat = tmp_path / "flat"
    flat.mkdir()
    assert root_for_executable(flat / "UniversalConverter.exe") == flat
    (app / "engines").mkdir()
    assert root_for_executable(app / "UniversalConverterApp.exe") == app
