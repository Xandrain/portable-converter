from __future__ import annotations

from universal_converter.batch import collect_files, plan_tasks
from universal_converter.matrix import ConversionMatrix
from universal_converter.presets import ConversionSettings, Quality
from universal_converter.settings import AppSettings

SUPPORTED = {"jpg", "png", "docx", "mp4"}


def touch(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"x")
    return path


def test_collect_files(tmp_path):
    a = touch(tmp_path / "a.JPG")
    touch(tmp_path / "b.xyz")
    touch(tmp_path / ".hidden.png")
    touch(tmp_path / "c.uc-part.png")
    sub = touch(tmp_path / "sub" / "d.docx")
    touch(tmp_path / ".git" / "e.png")
    flat = collect_files([tmp_path], SUPPORTED)
    assert flat.files == [a]
    assert [p.name for p in flat.unsupported] == ["b.xyz"]
    deep = collect_files([tmp_path], SUPPORTED, recursive=True)
    assert deep.files == [a, sub]
    again = collect_files([a, tmp_path, a], SUPPORTED)
    assert again.files == [a]  # no duplicates
    assert collect_files([tmp_path / "missing"], SUPPORTED).files == []


def test_plan_tasks_names(tmp_path):
    src1 = touch(tmp_path / "x" / "photo.png")
    src2 = touch(tmp_path / "y" / "photo.png")
    src3 = touch(tmp_path / "z.docx")
    out = tmp_path / "out"
    out.mkdir()
    touch(out / "photo.jpg")
    planned, skipped = plan_tasks(
        [src1, src2, src3], "jpg", ConversionMatrix(), ConversionSettings(), out, first_id=5
    )
    assert [p.task.output.name for p in planned] == ["photo (1).jpg", "photo (2).jpg"]
    assert [p.task.id for p in planned] == [5, 6]
    assert planned[0].adapter == "magick"
    assert skipped == [(src3, "Cannot convert DOCX to JPG")]


def test_plan_same_folder_never_overwrites_source(tmp_path):
    src = touch(tmp_path / "pic.png")
    planned, _ = plan_tasks([src], "png", ConversionMatrix(), ConversionSettings(), None)
    assert planned[0].task.output == tmp_path / "pic (1).png"


def test_settings_roundtrip(tmp_path):
    path = tmp_path / "data" / "settings.json"
    assert AppSettings.load(path) == AppSettings()
    s = AppSettings(
        output_dir="C:/out",
        same_as_source=False,
        last_format="pdf",
        conversion=ConversionSettings(quality=Quality.HIGH),
    )
    s.save(path)
    assert AppSettings.load(path) == s
    path.write_text("{broken", encoding="utf-8")
    assert AppSettings.load(path) == AppSettings()
    path.write_text('{"conversion": {"quality": "ultra"}}', encoding="utf-8")
    assert AppSettings.load(path).conversion.quality is Quality.MEDIUM
