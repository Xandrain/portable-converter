from __future__ import annotations

import pytest

from universal_converter.core import ConverterCore
from universal_converter.engines import EngineRegistry
from universal_converter.paths import AppPaths
from universal_converter.settings import AppSettings


@pytest.fixture
def window(tmp_path, qapp):
    from universal_converter.ui.main_window import MainWindow

    paths = AppPaths(tmp_path / "app")
    paths.ensure_dirs()
    registry = EngineRegistry(paths=paths)
    for tool in ("ffmpeg", "ffprobe", "magick", "soffice"):
        registry.overrides[tool] = ["fake-" + tool]
    win = MainWindow(ConverterCore(paths, registry), AppSettings())
    yield win
    win.queue.jobs.clear()
    win.close()


def make(tmp_path, *names):
    out = []
    for name in names:
        p = tmp_path / "in" / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(b"x")
        out.append(p)
    return out


def formats_in(win):
    return [
        win.cmb_format.itemData(i)
        for i in range(win.cmb_format.count())
        if win.cmb_format.itemData(i)
    ]


def test_empty_window(window):
    assert window.table.rowCount() == 0
    assert not window.btn_convert.isEnabled()
    assert not window.btn_cancel.isEnabled()
    assert formats_in(window) == []


def test_formats_follow_selection(window, tmp_path):
    docx, xlsx, png = make(tmp_path, "a.docx", "b.xlsx", "c.png")
    window.add_paths([str(docx)])
    assert "pdf" in formats_in(window) and "odt" in formats_in(window)
    window.add_paths([str(xlsx)])
    assert formats_in(window) == ["pdf"]
    window.add_paths([str(png)])
    assert formats_in(window) == ["pdf"]
    assert window.btn_convert.isEnabled()  # "same as source" is the default
    window.table.selectRow(0)
    window.remove_selected()
    assert window.table.rowCount() == 2


def test_no_common_format_hint(window, tmp_path):
    window.add_paths([str(p) for p in make(tmp_path, "a.docx", "b.mp3")])
    assert formats_in(window) == []
    assert not window.lbl_hint.isHidden()
    assert not window.btn_convert.isEnabled()


def test_folder_and_duplicates(window, tmp_path):
    make(tmp_path, "a.jpg", "b.png", "notes.xyz", "sub/c.gif")
    window.add_paths([str(tmp_path / "in")])
    assert window.table.rowCount() == 2
    assert "unsupported" in window.lbl_status.text()
    window.chk_subfolders.setChecked(True)
    window.add_paths([str(tmp_path / "in")])
    assert window.table.rowCount() == 3
    fmts = formats_in(window)
    assert fmts[0] == "jpg" and "pdf" in fmts


def test_output_folder_required(window, tmp_path):
    window.add_paths([str(p) for p in make(tmp_path, "a.jpg")])
    window.chk_same.setChecked(False)
    window.edit_output.setText("")
    assert not window.btn_convert.isEnabled()
    window.edit_output.setText(str(tmp_path / "out"))
    assert window.btn_convert.isEnabled()
    assert window.output_dir() == tmp_path / "out"


def test_engines_dialog_and_about(window):
    from universal_converter.ui.dialogs import EnginesDialog, about_text

    EnginesDialog(window.core, window)
    assert "FFmpeg" in about_text(window.core)
