"""Phase 2 adapters (Pandoc, Poppler, resvg, Ghostscript), folder outputs, notices."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

from tests.conftest import run_queue
from universal_converter import formats
from universal_converter.adapters import (
    GhostscriptAdapter,
    MarkdownPdfAdapter,
    PandocAdapter,
    PopplerAdapter,
    SvgAdapter,
    SvgChainAdapter,
)
from universal_converter.adapters.base import Adapter, ConversionError, Step, StepResult, Task
from universal_converter.adapters.ghostscript import gs_progress
from universal_converter.adapters.poppler import page_progress, parse_pages
from universal_converter.engines import EngineRegistry
from universal_converter.jobs import JobQueue, JobState
from universal_converter.paths import AppPaths
from universal_converter.presets import ConversionSettings, Quality, Resolution
from universal_converter.settings import AppSettings

REPO = Path(__file__).resolve().parents[1]


@pytest.fixture
def paths(tmp_path):
    p = AppPaths(tmp_path / "app")
    p.ensure_dirs()
    return p


@pytest.fixture
def registry(paths):
    return EngineRegistry(paths=paths)


def task(src: str, out: str, tmp_path: Path, **settings) -> Task:
    source = tmp_path / src
    return Task(
        id=3,
        source=source,
        input_fmt=formats.detect(source),
        output_fmt=formats.get(out),
        output=tmp_path / "out" / (source.stem + formats.get(out).extension),
        settings=ConversionSettings(**settings),
    )


def after(args: list[str], flag: str) -> str:
    return args[args.index(flag) + 1]


# --------------------------------------------------------------------------- pandoc


def test_pandoc_markdown_commands(tmp_path, paths, registry):
    a = PandocAdapter(registry, paths)
    html = a.build_command(task("Notes été.md", "html", tmp_path))
    assert after(html, "--from") == "gfm" and after(html, "--to") == "html5"
    assert "--standalone" in html and "--embed-resources" in html
    assert "pagetitle=Notes été" in html
    assert after(html, "--resource-path") == str(tmp_path)
    assert html[-1] == str(tmp_path / "Notes été.md")
    assert after(html, "--output").endswith(".uc-part.html")
    docx = a.build_command(task("a.md", "docx", tmp_path))
    assert after(docx, "--to") == "docx" and "--standalone" not in docx
    assert after(a.build_command(task("a.md", "txt", tmp_path)), "--to") == "plain"
    md = a.build_command(task("report.docx", "md", tmp_path))
    assert after(md, "--from") == "docx" and after(md, "--to") == "gfm" and "--wrap=none" in md
    with pytest.raises(ConversionError):
        a.build_command(task("a.md", "pdf", tmp_path))


def test_markdown_pdf_chain(tmp_path, paths, registry):
    a = MarkdownPdfAdapter(registry, paths)
    t = task("readme.md", "pdf", tmp_path)
    t.source.write_text("# Hi\n", encoding="utf-8")
    assert a.pool(t) == "soffice"
    assert a.tools == ("pandoc", "soffice")
    gen = a.run(t)
    step = next(gen)
    assert step.tool == "pandoc" and after(step.args, "--to") == "docx"
    docx = Path(after(step.args, "--output"))
    assert str(docx).isascii() and docx.parent.parent == paths.temp
    docx.write_bytes(b"PK\x03\x04 docx")
    lo = gen.send(StepResult(0))
    assert lo.tool == "soffice" and after(lo.args, "--convert-to") == "pdf"
    staged = Path(lo.args[-1])
    assert staged.suffix == ".docx" and staged.read_bytes() == b"PK\x03\x04 docx"
    (Path(after(lo.args, "--outdir")) / (staged.stem + ".pdf")).write_bytes(b"%PDF-1.7")
    t.output.parent.mkdir(parents=True)
    with pytest.raises(StopIteration):
        gen.send(StepResult(0))
    assert t.part.read_bytes() == b"%PDF-1.7"
    assert not docx.parent.exists()  # work folder removed


def test_markdown_pdf_pandoc_failure(tmp_path, paths, registry):
    a = MarkdownPdfAdapter(registry, paths)
    gen = a.run(task("x.md", "pdf", tmp_path))
    step = next(gen)
    work = Path(after(step.args, "--output")).parent
    with pytest.raises(ConversionError, match="Pandoc failed"):
        gen.send(StepResult(64, stderr="Cannot decode byte '\\xe9'"))
    assert not work.exists()


# --------------------------------------------------------------------------- poppler


def test_parse_pages_and_progress():
    assert parse_pages(StepResult(0, stdout="Title: x\nPages:          12\n")) == 12
    with pytest.raises(ConversionError, match="password"):
        parse_pages(StepResult(1, stderr="Command Line Error: Incorrect password"))
    with pytest.raises(ConversionError, match="Cannot read"):
        parse_pages(StepResult(1, stderr="Syntax Error: Couldn't find trailer dictionary"))
    with pytest.raises(ConversionError, match="no pages"):
        parse_pages(StepResult(0, stdout="Pages: 0\n"))
    assert page_progress("3 12 C:/tmp/page-03.png") == 0.25
    assert page_progress("Syntax Warning: x") is None


def test_pdf_to_images_multi_page(tmp_path, paths, registry):
    a = PopplerAdapter(registry, paths)
    t = task("Rapport été.pdf", "jpg", tmp_path, quality=Quality.SMALL)
    t.settings = ConversionSettings(quality=Quality.SMALL, pdf_dpi=300)
    t.output.parent.mkdir(parents=True)
    gen = a.run(t)
    info = next(gen)
    assert info.tool == "pdfinfo"
    render = gen.send(StepResult(0, stdout="Pages: 3\n"))
    assert render.tool == "pdftoppm" and render.progress_stream == "stderr"
    assert after(render.args, "-r") == "300" and "-jpeg" in render.args
    assert after(render.args, "-jpegopt").startswith("quality=70")
    assert "-progress" in render.args and "-singlefile" not in render.args
    prefix = Path(render.args[-1])
    for n in (1, 2, 3):
        Path(f"{prefix}-{n}.jpg").write_bytes(b"\xff\xd8\xff\xe0jpeg")
    with pytest.raises(StopIteration):
        gen.send(StepResult(0))
    assert t.folder_output and t.output == tmp_path / "out" / "Rapport été"
    assert t.part.name == "Rapport été.uc-part"
    assert sorted(p.name for p in t.part.iterdir()) == [
        "Rapport été-1.jpg",
        "Rapport été-2.jpg",
        "Rapport été-3.jpg",
    ]
    assert not prefix.parent.exists()


def test_pdf_to_image_single_page(tmp_path, paths, registry):
    a = PopplerAdapter(registry, paths)
    t = task("one.pdf", "tiff", tmp_path)
    t.output.parent.mkdir(parents=True)
    gen = a.run(t)
    next(gen)
    render = gen.send(StepResult(0, stdout="Pages: 1\n"))
    assert "-singlefile" in render.args and "-tiff" in render.args
    assert after(render.args, "-tiffcompression") == "deflate"
    Path(render.args[-1] + ".tif").write_bytes(b"II*\x00data")
    with pytest.raises(StopIteration):
        gen.send(StepResult(0))
    assert not t.folder_output and t.part.read_bytes() == b"II*\x00data"
    assert t.part.name == "one.uc-part.tiff"


def test_pdf_to_text(tmp_path, paths, registry):
    a = PopplerAdapter(registry, paths)
    t = task("scan.pdf", "txt", tmp_path)
    t.output.parent.mkdir(parents=True)
    gen = a.run(t)
    step = next(gen)
    assert (
        step.tool == "pdftotext" and "-layout" in step.args and after(step.args, "-enc") == "UTF-8"
    )
    t.part.write_text("\f\f\n", encoding="utf-8")
    with pytest.raises(ConversionError, match="no text"):
        gen.send(StepResult(0))
    gen = a.run(t)
    next(gen)
    t.part.write_text("Hello", encoding="utf-8")
    with pytest.raises(StopIteration):
        gen.send(StepResult(0))


# --------------------------------------------------------------------------- svg


def test_svg_direct_png(tmp_path, paths, registry):
    a = SvgAdapter(registry, paths)
    t = task("logo.svg", "png", tmp_path)
    assert not a.needs_magick(t)
    step = next(a.run(t))
    assert step.tool == "resvg" and step.args == [str(t.source), str(t.part)]
    assert a.pool(t) == "resvg"


def test_svg_chain_to_ico(tmp_path, paths, registry):
    a = SvgChainAdapter(registry, paths)
    assert a.tools == ("resvg", "magick")
    t = task("logo.svg", "ico", tmp_path)
    t.output.parent.mkdir(parents=True)
    gen = a.run(t)
    render = next(gen)
    assert after(render.args, "--width") == "256"
    png = Path(render.args[-1])
    png.write_bytes(b"\x89PNG\r\n\x1a\n")
    convert = gen.send(StepResult(0))
    assert convert.tool == "magick" and convert.args[convert.args.index("-auto-orient") - 1] == (
        f"{png}[0]"
    )
    assert "icon:auto-resize=256,128,64,48,32,16" in convert.args
    t.part.write_bytes(b"\x00\x00\x01\x00icon")
    with pytest.raises(StopIteration):
        gen.send(StepResult(0))
    assert not png.parent.exists()


def test_svg_resize_goes_through_magick(tmp_path, paths, registry):
    a = SvgAdapter(registry, paths)
    t = task("logo.svg", "png", tmp_path, resolution=Resolution.R720)
    assert a.needs_magick(t)


# --------------------------------------------------------------------------- ghostscript


def test_gs_progress():
    parse = gs_progress()
    assert parse("GPL Ghostscript 10.08.0 (2026-09-08)") is None
    assert parse("Processing pages 1 through 4.") == 0.0
    assert parse("Page 3") == 0.5
    assert parse("Page x") is None


@pytest.mark.parametrize(
    ("quality", "preset"),
    [(Quality.HIGH, "/printer"), (Quality.MEDIUM, "/ebook"), (Quality.SMALL, "/screen")],
)
def test_gs_command(tmp_path, paths, registry, quality, preset):
    a = GhostscriptAdapter(registry, paths)
    t = task("big été.pdf", "pdf", tmp_path, quality=quality)
    args = a.build_command(t, tmp_path / "in.pdf", tmp_path / "out.pdf")
    assert f"-dPDFSETTINGS={preset}" in args and "-sDEVICE=pdfwrite" in args
    assert "-dSAFER" in args and args[-1] == str(tmp_path / "in.pdf")


def test_gs_keeps_original_when_not_smaller(tmp_path, paths, registry):
    a = GhostscriptAdapter(registry, paths)
    t = task("small.pdf", "pdf", tmp_path)
    t.source.write_bytes(b"%PDF-1.4 tiny")
    t.output.parent.mkdir(parents=True)
    gen = a.run(t)
    step = next(gen)
    staged = Path(step.args[-1])
    assert str(staged).isascii() and staged.read_bytes() == b"%PDF-1.4 tiny"
    out = Path(next(x for x in step.args if x.startswith("-sOutputFile="))[13:])
    out.write_bytes(b"%PDF-1.7 a much bigger rewritten file")
    with pytest.raises(StopIteration):
        gen.send(StepResult(0))
    assert t.part.read_bytes() == b"%PDF-1.4 tiny"
    assert not staged.parent.exists()


# --------------------------------------------------------------------------- job queue


class FolderAdapter(Adapter):
    """Writes two files into a folder output with a fake engine run."""

    name = "folder"
    tools = ("py",)

    def run(self, task):
        folder = task.use_folder_output()
        script = (
            "import sys,pathlib;d=pathlib.Path(sys.argv[1]);"
            "[(d/f'x-{i}.txt').write_text('ok') for i in (1,2)];"
            "print('1 2 a',file=sys.stderr,flush=True);print('2 2 b',file=sys.stderr)"
        )
        result = yield Step(
            "py", ["-c", script, str(folder)], progress=page_progress, progress_stream="stderr"
        )
        self.check_result(result, "Fake")
        self.validate_output(task)


def test_folder_output_renamed_and_progress(tmp_path, paths, registry, qapp):
    registry.overrides["py"] = [sys.executable]
    out = tmp_path / "out"
    out.mkdir()
    (out / "doc").mkdir()  # an existing folder with the same name is never overwritten
    src = tmp_path / "doc.pdf"
    src.write_bytes(b"%PDF")
    t = Task(1, src, formats.get("pdf"), formats.get("txt"), out / "doc.txt")
    queue = JobQueue(registry, pool_sizes={"folder": 1})
    progress: list[float] = []
    queue.job_progress.connect(lambda _id, v: progress.append(v))
    queue.add(t, FolderAdapter(registry, paths))
    run_queue(queue)
    job = queue.job(1)
    assert job.state is JobState.DONE, job.message
    assert t.output == out / "doc (1)"
    assert sorted(p.name for p in t.output.iterdir()) == ["x-1.txt", "x-2.txt"]
    assert 0.5 in progress and not (out / "doc.uc-part").exists()


def test_failed_folder_output_removed(tmp_path, paths, registry, qapp):
    registry.overrides["py"] = [sys.executable, "-c", "import sys; sys.exit(2)"]

    class Failing(FolderAdapter):
        def run(self, task):
            task.use_folder_output()
            (task.part / "partial.txt").write_text("x")
            result = yield Step("py", [])
            self.check_result(result, "Fake")

    src = tmp_path / "doc.pdf"
    src.write_bytes(b"%PDF")
    t = Task(1, src, formats.get("pdf"), formats.get("png"), tmp_path / "doc.png")
    queue = JobQueue(registry, pool_sizes={"folder": 1})
    queue.add(t, Failing(registry, paths))
    run_queue(queue)
    assert queue.job(1).state is JobState.FAILED
    assert not t.part.exists()


# --------------------------------------------------------------------------- settings, notices, UI


def test_pdf_dpi_setting_roundtrip():
    s = AppSettings.from_dict({"conversion": {"pdf_dpi": 300}})
    assert s.conversion.pdf_dpi == 300
    assert AppSettings.from_dict(s.to_dict()).conversion.pdf_dpi == 300
    assert AppSettings.from_dict({"conversion": {"pdf_dpi": 123}}).conversion.pdf_dpi == 150


def test_third_party_notices_up_to_date():
    from universal_converter.notices import render_markdown

    current = (REPO / "THIRD_PARTY_NOTICES.md").read_text(encoding="utf-8")
    assert current == render_markdown(REPO / "engines.json"), "run python tools/notices.py"
    assert "Ghostscript" in current and "AGPL-3.0" in current


def test_format_labels_and_hints():
    from universal_converter.ui.main_window import format_hint, format_label

    assert format_label("pdf", {"pdf"}).startswith("PDF - Compress PDF")
    assert format_label("pdf", {"docx"}).startswith("PDF - PDF document")
    assert "folder" in format_hint("png", {"pdf"})
    assert "OCR" in format_hint("txt", {"pdf"})
    assert format_hint("png", {"jpg"}) == ""


def test_licenses_dialog(tmp_path, qapp):
    from universal_converter.core import ConverterCore
    from universal_converter.ui.dialogs import LicensesDialog

    root = tmp_path / "app"
    paths = AppPaths(root)
    paths.ensure_dirs()
    (root / "engines.json").write_text((REPO / "engines.json").read_text("utf-8"), "utf-8")
    (root / "LICENSE").write_text("GNU GENERAL PUBLIC LICENSE", "utf-8")
    lic = paths.licenses / "pandoc"
    lic.mkdir(parents=True)
    (lic / "COPYING").write_text("pandoc licence text", "utf-8")
    (lic / "SOURCE.txt").write_text("Engine: pandoc", "utf-8")
    dlg = LicensesDialog(ConverterCore(paths, EngineRegistry(paths=paths)))
    assert "GNU GENERAL PUBLIC LICENSE" in dlg.text.toPlainText()
    labels = [dlg.list.item(i).text() for i in range(dlg.list.count())]
    assert any(t.startswith("Ghostscript") and "optional" in t for t in labels)
    row = next(i for i, t in enumerate(labels) if t.startswith("Pandoc"))
    dlg.list.setCurrentRow(row)
    text = dlg.text.toPlainText()
    assert "pandoc licence text" in text and "GPL-2.0-or-later" in text and "Engine: pandoc" in text
    dlg.close()
