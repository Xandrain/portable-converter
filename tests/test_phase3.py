"""Phase 3: PDF to Word (pdf2docx), build engines, trimming, GPU encoding."""

from __future__ import annotations

import json
import logging
from pathlib import Path

import pytest
from tools import fetch_engines as fe
from tools.pdf2docx import pdf2docx_cli as cli

from universal_converter import formats
from universal_converter.adapters import FFmpegAdapter, Pdf2DocxAdapter
from universal_converter.adapters import ffmpeg as ffmpeg_mod
from universal_converter.adapters.base import ConversionError, StepResult, Task
from universal_converter.adapters.ffmpeg import (
    MediaInfo,
    can_remux,
    output_duration,
    trim_window,
)
from universal_converter.adapters.pdf2docx import BEST_EFFORT_NOTE, cli_progress, explain_failure
from universal_converter.engines import EngineRegistry
from universal_converter.matrix import ConversionMatrix
from universal_converter.notices import engine_components
from universal_converter.paths import AppPaths
from universal_converter.presets import ConversionSettings, Quality, format_time, parse_time
from universal_converter.ui.main_window import format_hint, format_label

REPO = Path(__file__).resolve().parents[1]
VIDEO = MediaInfo(duration=10.0, video_codec="h264", audio_codec="aac", width=1920, height=1080)


@pytest.fixture
def paths(tmp_path):
    p = AppPaths(tmp_path / "app")
    p.ensure_dirs()
    return p


def make_task(tmp_path: Path, name: str = "Rapport été.pdf") -> Task:
    source = tmp_path / name
    return Task(
        id=7,
        source=source,
        input_fmt=formats.detect(source),
        output_fmt=formats.get("docx"),
        output=tmp_path / "out" / (source.stem + ".docx"),
    )


# --------------------------------------------------------------------------- adapter


def test_cli_progress():
    assert cli_progress("PROGRESS 3 12") == 0.25
    assert cli_progress("PROGRESS 12 12") == 1.0
    assert cli_progress("PROGRESS 1 0") is None
    assert cli_progress("PROGRESS a b") is None
    assert cli_progress("warning: something") is None


def test_pdf2docx_runs_on_ascii_copy(tmp_path, paths):
    a = Pdf2DocxAdapter(EngineRegistry(paths=paths), paths)
    t = make_task(tmp_path)
    t.source.write_bytes(b"%PDF-1.7 test")
    t.output.parent.mkdir(parents=True)
    gen = a.run(t)
    step = next(gen)
    assert step.tool == "pdf2docx" and step.progress is cli_progress
    staged, out = (Path(x) for x in step.args)
    assert str(staged).isascii() and str(out).isascii()
    assert staged.read_bytes() == b"%PDF-1.7 test"
    out.write_bytes(b"PK\x03\x04 docx")
    with pytest.raises(StopIteration):
        gen.send(StepResult(0))
    assert t.part.read_bytes() == b"PK\x03\x04 docx"
    assert not staged.parent.exists()


def test_pdf2docx_rejects_invalid_output(tmp_path, paths):
    a = Pdf2DocxAdapter(EngineRegistry(paths=paths), paths)
    t = make_task(tmp_path)
    t.source.write_bytes(b"%PDF-1.7")
    t.output.parent.mkdir(parents=True)
    gen = a.run(t)
    step = next(gen)
    Path(step.args[1]).write_bytes(b"not a zip")
    with pytest.raises(ConversionError, match="not a valid"):
        gen.send(StepResult(0))


@pytest.mark.parametrize(
    ("result", "message"),
    [
        (StepResult(3, stderr="The PDF is password-protected."), "password"),
        (StepResult(3, stderr="Cannot open the PDF: broken"), "Cannot read this PDF"),
        (StepResult(4, stderr="Conversion failed: KeyError: 'x'"), "failed \\(code 4\\)"),
        (StepResult(-1, timed_out=True), "too long"),
    ],
)
def test_pdf2docx_errors(result, message):
    assert isinstance(explain_failure(result), ConversionError)
    with pytest.raises(ConversionError, match=message):
        raise explain_failure(result)


def test_route_only_when_installed():
    with_engine = ConversionMatrix()
    assert with_engine.route("pdf", "docx") == "pdf2docx"
    without = ConversionMatrix(adapter_available=lambda name: name != "pdf2docx")
    assert without.route("pdf", "docx") is None
    assert "docx" not in without.outputs_for("pdf")


def test_ui_labels_best_effort():
    assert "best effort" in format_label("docx", {"pdf"})
    assert format_hint("docx", {"pdf"}) == BEST_EFFORT_NOTE
    assert "best effort" not in format_label("docx", {"odt"})


def test_notices_list_pdf2docx():
    comps = {c.name: c for c in engine_components(REPO / "engines.json")}
    assert comps["pdf2docx"].optional
    assert comps["pdf2docx"].license.startswith("AGPL")


# --------------------------------------------------------------------------- CLI wrapper


def test_cli_progress_handler(capsys):
    handler = cli.ProgressHandler()
    log = logging.getLogger("p2d-test")
    log.handlers[:] = [handler]
    log.setLevel(logging.INFO)
    log.propagate = False
    log.info("[3/4] Parsing pages...")
    log.info("(1/2) Page 1")
    log.info("(2/2) Page 2")
    log.info("[4/4] Creating pages...")
    log.info("(1/2) Page 1")
    log.info("(1/2) Page 1")  # repeated lines never move progress backwards
    log.info("(2/2) Page 2")
    log.warning("Ignore Line 'x' due to overlap")
    out = capsys.readouterr()
    assert out.out.split("\n")[:-1] == [
        "PROGRESS 1 4",
        "PROGRESS 2 4",
        "PROGRESS 3 4",
        "PROGRESS 4 4",
    ]
    assert "overlap" in out.err


def test_cli_needs_two_paths(capsys):
    assert cli.main([]) == 2


# --------------------------------------------------------------------------- fetch_engines


def build_entry(**kw) -> dict:
    entry = {
        "name": "built",
        "version": "1.0",
        "url": "https://pypi.org/project/x/",
        "sha256": "",
        "license": "MIT",
        "archive": "build",
        "build": "tools/x.py",
        "inputs": "tools/x.txt",
    }
    entry.update(kw)
    return entry


def test_manifest_build_entries(tmp_path):
    m = tmp_path / "m.json"
    m.write_text(json.dumps({"engines": [build_entry()]}))
    assert fe.load_manifest(m)[0].archive_type == "build"
    m.write_text(json.dumps({"engines": [build_entry(build="")]}))
    with pytest.raises(fe.FetchError, match="need 'build'"):
        fe.load_manifest(m)
    m.write_text(json.dumps({"engines": [build_entry(archive="rar")]}))
    with pytest.raises(fe.FetchError, match="unknown archive type"):
        fe.load_manifest(m)


def test_pdf2docx_pin_matches_requirements():
    """engines.json pins the hashed requirements file: bump both together."""
    eng = next(e for e in fe.load_manifest(REPO / "engines.json") if e.name == "pdf2docx")
    hint = "run: python tools/fetch_engines.py --pin pdf2docx"
    assert eng.sha256 == fe.inputs_digest(REPO / eng.inputs), hint
    assert (REPO / eng.build).is_file()
    reqs = (REPO / eng.inputs).read_text(encoding="utf-8")
    assert "pdf2docx==0.5.13" in reqs and "pymupdf==" in reqs and "--hash=sha256:" in reqs


def test_install_built_runs_script(tmp_path, monkeypatch):
    inputs = tmp_path / "req.txt"
    inputs.write_text("x==1\n")
    script = tmp_path / "build.py"
    script.write_text(
        "import sys, pathlib\n"
        "a = sys.argv\n"
        "d = pathlib.Path(a[a.index('--dest') + 1]); d.mkdir(parents=True)\n"
        "(d / 'tool.exe').write_text('x')\n"
        "l = pathlib.Path(a[a.index('--licenses') + 1]); l.mkdir(parents=True)\n"
        "(l / 'SOURCE.txt').write_text('src')\n"
    )
    monkeypatch.setattr(fe, "REPO_ROOT", tmp_path)
    digest = fe.inputs_digest(inputs)
    eng = fe.Engine(**build_entry(build="build.py", inputs="req.txt", sha256=digest))
    root = tmp_path / "app"
    kwargs = dict(
        engines_root=root / "engines", licenses_root=root / "licenses", cache=tmp_path / "c"
    )
    assert fe.install(eng, quiet=True, **kwargs)
    assert (root / "engines" / "built" / "tool.exe").is_file()
    assert (root / "licenses" / "built" / "SOURCE.txt").is_file()
    assert fe.is_up_to_date(eng, root / "engines")
    assert not fe.install(eng, quiet=True, **kwargs)
    eng.sha256 = "0" * 64
    with pytest.raises(fe.FetchError, match="pins"):
        fe.install(eng, quiet=True, **kwargs)


# --------------------------------------------------------------------------- trim


@pytest.mark.parametrize(
    ("text", "seconds"),
    [("", None), ("  ", None), ("90", 90.0), ("1:30", 90.0), ("1:02:03.5", 3723.5), ("0,5", 0.5)],
)
def test_parse_time(text, seconds):
    assert parse_time(text) == seconds
    if seconds is not None:
        assert parse_time(format_time(seconds)) == seconds


@pytest.mark.parametrize("text", ["-1", "1:60", "abc", "1::2", "1:2:3:4", "1e3", "1:2.5:3"])
def test_parse_time_rejects(text):
    with pytest.raises(ValueError):
        parse_time(text)


def video_task(tmp_path, out="mp4", src="clip.mkv", **settings) -> Task:
    source = tmp_path / src
    return Task(
        id=9,
        source=source,
        input_fmt=formats.detect(source),
        output_fmt=formats.get(out),
        output=tmp_path / "out" / (source.stem + formats.get(out).extension),
        settings=ConversionSettings(**settings),
    )


def after(args: list[str], flag: str) -> str:
    return args[args.index(flag) + 1]


def test_trim_arguments(tmp_path, paths):
    a = FFmpegAdapter(EngineRegistry(paths=paths), paths)
    args = a.build_command(video_task(tmp_path, trim_start=5, trim_end=8.5), VIDEO)
    assert args.index("-ss") < args.index("-i") and after(args, "-ss") == "5.000"
    assert args.index("-t") > args.index("-i") and after(args, "-t") == "3.500"
    only_end = a.build_command(video_task(tmp_path, out="mp3", trim_end=4), VIDEO)
    assert "-ss" not in only_end and after(only_end, "-t") == "4.000"
    only_start = a.build_command(video_task(tmp_path, out="agif", trim_start=2), VIDEO)
    assert after(only_start, "-ss") == "2.000" and "-t" not in only_start
    # An end past the file is clamped; no trim gives neither option.
    clamped = a.build_command(video_task(tmp_path, trim_start=8, trim_end=99), VIDEO)
    assert after(clamped, "-t") == "2.000"
    plain = a.build_command(video_task(tmp_path), VIDEO)
    assert "-ss" not in plain and "-t" not in plain


def test_trim_errors_and_duration(tmp_path):
    with pytest.raises(ConversionError, match="after the end of this file"):
        trim_window(video_task(tmp_path, trim_start=10), VIDEO)
    with pytest.raises(ConversionError, match="after the start"):
        trim_window(video_task(tmp_path, trim_start=5, trim_end=5), VIDEO)
    assert output_duration(video_task(tmp_path, trim_start=4), VIDEO) == 6.0
    assert output_duration(video_task(tmp_path, trim_end=3), VIDEO) == 3.0
    assert output_duration(video_task(tmp_path), VIDEO) == 10.0


def test_trim_disables_remux(tmp_path):
    assert can_remux(video_task(tmp_path, quality=Quality.HIGH), VIDEO)
    assert not can_remux(video_task(tmp_path, quality=Quality.HIGH, trim_start=1), VIDEO)


def test_settings_keep_gpu_not_trim():
    s = ConversionSettings(trim_start=3, trim_end=9, gpu=False)
    data = s.to_dict()
    assert "trim_start" not in data and data["gpu"] is False
    back = ConversionSettings.from_dict(data)
    assert back.trim_start is None and back.trim_end is None and back.gpu is False
    assert ConversionSettings.from_dict({}).gpu is True


# --------------------------------------------------------------------------- GPU encoding


@pytest.mark.parametrize(
    ("encoder", "flag", "value"),
    [
        ("libx264", "-crf", "23"),
        ("h264_nvenc", "-cq", "24"),
        ("h264_qsv", "-global_quality", "25"),
        ("h264_amf", "-qp_p", "24"),
    ],
)
def test_h264_encoders(tmp_path, paths, encoder, flag, value):
    a = FFmpegAdapter(EngineRegistry(paths=paths), paths)
    args = a.build_command(video_task(tmp_path), VIDEO, encoder)
    assert after(args, "-c:v") == encoder and after(args, flag) == value
    assert after(args, "-c:a") == "aac"


def probe_json() -> str:
    return json.dumps(
        {
            "format": {"duration": "10"},
            "streams": [
                {"codec_type": "video", "codec_name": "vp9", "width": 640, "height": 360},
                {"codec_type": "audio", "codec_name": "opus"},
            ],
        }
    )


@pytest.fixture
def clean_gpu_cache(monkeypatch):
    monkeypatch.setattr(ffmpeg_mod, "_HW_CACHE", {})


def test_gpu_detected_once_and_used(tmp_path, paths, clean_gpu_cache):
    a = FFmpegAdapter(EngineRegistry(paths=paths), paths)
    t = video_task(tmp_path, src="clip.webm")
    t.output.parent.mkdir(parents=True)
    gen = a.run(t)
    next(gen)  # ffprobe
    step = gen.send(StepResult(0, stdout=probe_json()))
    assert after(step.args, "-c:v") == "h264_nvenc" and "-f" in step.args  # test encode
    step = gen.send(StepResult(1, stderr="Cannot load nvcuda.dll"))
    assert after(step.args, "-c:v") == "h264_qsv"
    step = gen.send(StepResult(0))
    assert after(step.args, "-c:v") == "h264_qsv" and step.args[-1] == str(t.part)
    assert "Intel" in step.label
    t.part.write_bytes(b"....ftypisom")
    with pytest.raises(StopIteration):
        gen.send(StepResult(0))
    # Second file: no new detection.
    gen = a.run(t)
    next(gen)
    step = gen.send(StepResult(0, stdout=probe_json()))
    assert after(step.args, "-c:v") == "h264_qsv" and step.args[-1] == str(t.part)


def test_gpu_failure_falls_back_to_cpu(tmp_path, paths, clean_gpu_cache):
    a = FFmpegAdapter(EngineRegistry(paths=paths), paths)
    ffmpeg_mod._HW_CACHE[" ".join(a.registry.command("ffmpeg") or ["ffmpeg"])] = "h264_amf"
    t = video_task(tmp_path, src="clip.webm")
    t.output.parent.mkdir(parents=True)
    gen = a.run(t)
    next(gen)
    step = gen.send(StepResult(0, stdout=probe_json()))
    assert after(step.args, "-c:v") == "h264_amf"
    t.part.write_bytes(b"partial")
    step = gen.send(StepResult(1, stderr="AMF failed"))
    assert after(step.args, "-c:v") == "libx264" and not t.part.exists()
    t.part.write_bytes(b"....ftypisom")
    with pytest.raises(StopIteration):
        gen.send(StepResult(0))


def test_no_gpu_when_disabled_or_not_h264(tmp_path, paths, clean_gpu_cache):
    a = FFmpegAdapter(EngineRegistry(paths=paths), paths)
    for t in (
        video_task(tmp_path, src="clip.webm", gpu=False),
        video_task(tmp_path, out="webm", src="clip.mp4"),
        video_task(tmp_path, out="mp3", src="clip.mp4"),
    ):
        gen = a.run(t)
        next(gen)
        step = gen.send(StepResult(0, stdout=probe_json()))
        assert step.args[-1] == str(t.part), t.output_fmt.id
    assert ffmpeg_mod._HW_CACHE == {}


def test_inputs_digest_ignores_crlf(tmp_path):
    lf, crlf = tmp_path / "lf.txt", tmp_path / "crlf.txt"
    lf.write_bytes(b"a==1\n  --hash=sha256:x\n")
    crlf.write_bytes(b"a==1\r\n  --hash=sha256:x\r\n")
    assert fe.inputs_digest(lf) == fe.inputs_digest(crlf)


def test_registry_runs_embedded_python_script(paths):
    reg = EngineRegistry(paths=paths)
    assert reg.command("pdf2docx") is None
    folder = paths.engine_dir("pdf2docx") / "python"
    folder.mkdir(parents=True)
    (folder / "python.exe").write_bytes(b"")
    assert reg.command("pdf2docx") is None  # the script is missing
    (folder / "pdf2docx_cli.py").write_text("")
    reg._cache.clear()
    assert reg.command("pdf2docx") == [str(folder / "python.exe"), str(folder / "pdf2docx_cli.py")]
