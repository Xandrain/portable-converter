from __future__ import annotations

import json
from pathlib import Path

import pytest

from universal_converter import formats
from universal_converter.adapters import FFmpegAdapter, MagickAdapter, SofficeAdapter
from universal_converter.adapters.base import ConversionError, StepResult, Task
from universal_converter.adapters.ffmpeg import (
    MediaInfo,
    can_remux,
    parse_probe,
    progress_parser,
    scale_filter,
)
from universal_converter.engines import EngineRegistry
from universal_converter.paths import AppPaths
from universal_converter.presets import Compression, ConversionSettings, Quality, Resolution


@pytest.fixture
def paths(tmp_path):
    p = AppPaths(tmp_path / "app")
    p.ensure_dirs()
    return p


def task(src: str, out: str, tmp_path: Path, **settings) -> Task:
    source = tmp_path / src
    return Task(
        id=7,
        source=source,
        input_fmt=formats.detect(source),
        output_fmt=formats.get(out),
        output=tmp_path / "out" / (source.stem + formats.get(out).extension),
        settings=ConversionSettings(**settings),
    )


VIDEO = MediaInfo(duration=10.0, video_codec="h264", audio_codec="aac", width=1920, height=1080)


def after(args: list[str], flag: str) -> str:
    return args[args.index(flag) + 1]


# --------------------------------------------------------------------------- ffmpeg


def test_probe_parsing():
    data = {
        "format": {"duration": "12.5"},
        "streams": [
            {"codec_type": "video", "codec_name": "mjpeg", "disposition": {"attached_pic": 1}},
            {"codec_type": "audio", "codec_name": "mp3", "channels": 6},
        ],
    }
    info = parse_probe(json.dumps(data))
    assert info.duration == 12.5
    assert not info.has_video  # cover art is not a video track
    assert info.audio_codec == "mp3" and info.audio_channels == 6
    info = parse_probe(
        json.dumps(
            {
                "format": {},
                "streams": [{"codec_type": "video", "codec_name": "vp9", "duration": "3.0"}],
            }
        )
    )
    assert info.duration == 3.0 and info.video_codec == "vp9"
    with pytest.raises(ConversionError):
        parse_probe("not json")


def test_progress_parser():
    parse = progress_parser(10.0)
    assert parse("out_time_us=5000000") == 0.5
    assert parse("out_time_ms=20000000") == 1.0  # clamped
    assert parse("frame=12") is None
    assert parse("progress=end") == 1.0
    assert progress_parser(None)("out_time_us=5000000") is None


def test_mp4_encode(tmp_path, paths):
    a = FFmpegAdapter(EngineRegistry(paths=paths), paths)
    t = task("clip.mkv", "mp4", tmp_path, quality=Quality.SMALL, compression=Compression.FAST)
    args = a.build_command(t, VIDEO)
    assert args[:3] == ["-hide_banner", "-nostdin", "-y"]
    assert after(args, "-i") == str(t.source)
    assert after(args, "-c:v") == "libx264"
    assert after(args, "-crf") == "28"
    assert after(args, "-preset") == "veryfast"
    assert after(args, "-pix_fmt") == "yuv420p"
    assert "+faststart" in args
    assert args[-1] == str(t.part) and ".uc-part" in args[-1] and args[-1].endswith(".mp4")
    assert after(args, "-progress") == "pipe:1"


def test_remux_only_when_lossless_possible(tmp_path):
    t = task("clip.mkv", "mp4", tmp_path, quality=Quality.HIGH)
    assert can_remux(t, VIDEO)
    assert not can_remux(task("clip.mkv", "mp4", tmp_path, quality=Quality.MEDIUM), VIDEO)
    assert not can_remux(
        task("clip.mkv", "mp4", tmp_path, quality=Quality.HIGH, resolution=Resolution.R720), VIDEO
    )
    assert not can_remux(task("clip.mkv", "webm", tmp_path, quality=Quality.HIGH), VIDEO)
    assert not can_remux(task("clip.mp4", "mp4", tmp_path, quality=Quality.HIGH), VIDEO)
    pcm = MediaInfo(duration=1, video_codec="h264", audio_codec="pcm_s16le")
    assert not can_remux(task("clip.mov", "mp4", tmp_path, quality=Quality.HIGH), pcm)


def test_remux_command(tmp_path, paths):
    a = FFmpegAdapter(EngineRegistry(paths=paths), paths)
    args = a.build_command(task("clip.mkv", "mov", tmp_path, quality=Quality.HIGH), VIDEO)
    assert after(args, "-c") == "copy"
    assert "-c:v" not in args


def test_webm_avi_gif(tmp_path, paths):
    a = FFmpegAdapter(EngineRegistry(paths=paths), paths)
    webm = a.build_command(task("clip.mp4", "webm", tmp_path), VIDEO)
    assert after(webm, "-c:v") == "libvpx-vp9" and after(webm, "-c:a") == "libopus"
    assert after(webm, "-b:v") == "0"
    avi = a.build_command(task("clip.mp4", "avi", tmp_path), VIDEO)
    assert after(avi, "-c:v") == "mpeg4" and after(avi, "-c:a") == "libmp3lame"
    gif = a.build_command(task("clip.mp4", "agif", tmp_path, resolution=Resolution.R480), VIDEO)
    assert "-an" in gif and "palettegen" in after(gif, "-vf") and "min(854,iw)" in after(gif, "-vf")
    assert gif[-1].endswith(".gif")


def test_scale_filter():
    assert scale_filter(None) == "scale=trunc(iw/2)*2:trunc(ih/2)*2"
    assert "min(1280,iw)" in scale_filter(1280) and "min(1280,ih)" in scale_filter(1280)


def test_audio_extraction(tmp_path, paths):
    a = FFmpegAdapter(EngineRegistry(paths=paths), paths)
    t = task("clip.mp4", "mp3", tmp_path, quality=Quality.HIGH)
    info = MediaInfo(duration=5, video_codec="h264", audio_codec="aac", audio_channels=6)
    args = a.build_command(t, info)
    assert "-vn" in args and after(args, "-c:a") == "libmp3lame"
    assert after(args, "-q:a") == "0" and after(args, "-ac") == "2"
    assert a.pool(t) == "ffmpeg-audio"
    assert a.pool(task("clip.mp4", "webm", tmp_path)) == "ffmpeg-video"
    for out, codec in (
        ("wav", "pcm_s16le"),
        ("aac", "aac"),
        ("flac", "flac"),
        ("ogg", "libvorbis"),
    ):
        assert after(a.build_command(task("s.wav", out, tmp_path), info), "-c:a") == codec


def test_missing_tracks(tmp_path, paths):
    a = FFmpegAdapter(EngineRegistry(paths=paths), paths)
    with pytest.raises(ConversionError, match="no audio"):
        a.build_command(task("clip.mp4", "mp3", tmp_path), MediaInfo(video_codec="h264"))
    with pytest.raises(ConversionError, match="no video"):
        a.build_command(task("clip.mp4", "webm", tmp_path), MediaInfo(audio_codec="aac"))


def test_ffmpeg_generator_flow(tmp_path, paths):
    a = FFmpegAdapter(EngineRegistry(paths=paths), paths)
    t = task("clip.mp4", "wav", tmp_path)
    gen = a.run(t)
    probe = next(gen)
    assert probe.tool == "ffprobe" and str(t.source) == probe.args[-1]
    probe_out = json.dumps(
        {"format": {"duration": "2"}, "streams": [{"codec_type": "audio", "codec_name": "aac"}]}
    )
    convert = gen.send(StepResult(0, stdout=probe_out))
    assert convert.tool == "ffmpeg" and convert.progress("out_time_us=1000000") == 0.5
    t.part.parent.mkdir(parents=True)
    t.part.write_bytes(b"RIFF....WAVE")
    with pytest.raises(StopIteration):
        gen.send(StepResult(0))
    gen = a.run(t)
    next(gen)
    with pytest.raises(ConversionError, match="Reading the file failed"):
        gen.send(StepResult(1, stderr="Invalid data found when processing input"))


# --------------------------------------------------------------------------- magick


def test_magick_commands(tmp_path, paths):
    a = MagickAdapter(EngineRegistry(paths=paths), paths)
    jpg = a.build_command(
        task("photo.heic", "jpg", tmp_path, quality=Quality.MEDIUM, resolution=Resolution.R1080)
    )
    assert jpg[jpg.index("-auto-orient") - 1].endswith("photo.heic[0]")
    assert after(jpg, "-resize") == "1920x1920>"
    assert after(jpg, "-quality") == "85"
    assert "remove" in jpg  # transparency flattened
    assert jpg[-1].endswith(".uc-part.jpg")
    ico = a.build_command(task("logo.png", "ico", tmp_path))
    assert "icon:auto-resize=256,128,64,48,32,16" in ico
    png = a.build_command(task("a.bmp", "png", tmp_path, compression=Compression.MAXIMUM))
    assert "png:compression-level=9" in png and "-resize" not in png
    tiff = a.build_command(task("a.png", "tiff", tmp_path, compression=Compression.FAST))
    assert after(tiff, "-compress") == "LZW"
    webp = a.build_command(task("a.png", "webp", tmp_path))
    assert "webp:method=4" in webp
    assert a.pool(task("a.png", "webp", tmp_path)) == "magick"


def test_validate_output(tmp_path, paths):
    a = MagickAdapter(EngineRegistry(paths=paths), paths)
    t = task("a.png", "pdf", tmp_path)
    with pytest.raises(ConversionError, match="did not produce"):
        a.validate_output(t)
    t.part.parent.mkdir(parents=True)
    t.part.write_bytes(b"")
    with pytest.raises(ConversionError, match="empty"):
        a.validate_output(t)
    t.part.write_bytes(b"<html>")
    with pytest.raises(ConversionError, match="not a valid"):
        a.validate_output(t)
    t.part.write_bytes(b"%PDF-1.7\n")
    a.validate_output(t)


# --------------------------------------------------------------------------- soffice


def test_soffice_staging_and_command(tmp_path, paths):
    a = SofficeAdapter(EngineRegistry(paths=paths), paths)
    src = tmp_path / "Rapport été (final).docx"
    src.write_bytes(b"PK\x03\x04 fake docx")
    t = task(src.name, "pdf", tmp_path)
    t.worker = 1
    gen = a.run(t)
    step = next(gen)
    assert step.tool == "soffice" and step.timeout
    args = step.args
    staged = Path(args[-1])
    assert staged.read_bytes() == src.read_bytes()
    assert str(staged).isascii() and staged.name == "job_00007.docx"
    assert args[0].startswith("-env:UserInstallation=file:")
    assert args[0].endswith("lo-profiles/worker-1")
    assert "--headless" in args and after(args, "--convert-to") == "pdf"
    outdir = Path(after(args, "--outdir"))
    # Simulate LibreOffice writing the result.
    (outdir / "job_00007.pdf").write_bytes(b"%PDF-1.7 result")
    t.output.parent.mkdir(parents=True)
    with pytest.raises(StopIteration):
        gen.send(StepResult(0))
    assert t.part.read_bytes() == b"%PDF-1.7 result"
    assert not staged.exists()  # work folder removed


def test_soffice_filters(tmp_path, paths):
    a = SofficeAdapter(EngineRegistry(paths=paths), paths)
    t = task("notes.txt", "docx", tmp_path)
    args = a.build_command(t, tmp_path / "in.txt", tmp_path)
    assert "--infilter=Text (encoded):UTF8" in args
    assert after(args, "--convert-to") == "docx:MS Word 2007 XML"
    html = a.build_command(task("page.html", "odt", tmp_path), tmp_path / "x.html", tmp_path)
    assert "--infilter=HTML (StarWriter)" in html


def test_soffice_no_output(tmp_path, paths):
    a = SofficeAdapter(EngineRegistry(paths=paths), paths)
    (tmp_path / "broken.doc").write_bytes(b"garbage")
    t = task("broken.doc", "pdf", tmp_path)
    gen = a.run(t)
    step = next(gen)
    work = Path(step.args[-1]).parents[1]
    retry = gen.send(StepResult(0))  # first attempt lost: retried once
    assert retry.tool == "soffice"
    with pytest.raises(ConversionError, match="could not convert"):
        gen.send(StepResult(0, stdout="Error: source file could not be loaded"))
    assert not work.exists()


def test_soffice_missing_input(tmp_path, paths):
    a = SofficeAdapter(EngineRegistry(paths=paths), paths)
    with pytest.raises(ConversionError, match="Cannot read"):
        next(a.run(task("absent.docx", "pdf", tmp_path)))
