"""Built-in self-test: ``UniversalConverter.exe --self-test`` (or ``python -m universal_converter
--self-test``).

Generates small sample files with the bundled engines (in a folder whose name contains
spaces and accents), converts them through the real job queue, checks every output and
opens the main window once. The report goes to ``data/logs/self-test.log`` (and to the
console when there is one); the exit code is 0 when everything passed. Used to
smoke-test packaged builds on a clean Windows machine.
"""

from __future__ import annotations

import contextlib
import os
import shutil
import subprocess
import sys
import time
from collections.abc import Callable
from pathlib import Path

from universal_converter import APP_NAME, __version__
from universal_converter.batch import plan_tasks
from universal_converter.core import ConverterCore
from universal_converter.jobs import JobQueue, JobState
from universal_converter.presets import ConversionSettings, Quality

BATCH_TIMEOUT_S = 15 * 60

REQUIRED_TOOLS = (
    "ffmpeg", "ffprobe", "magick", "soffice", "pandoc", "resvg", "pdfinfo", "pdftoppm", "pdftotext",
)  # fmt: skip
OPTIONAL_TOOLS = ("gs", "pdf2docx")

# (input file name, output format) pairs, grouped in batches; later batches can use the
# outputs of earlier ones.
BATCHES: list[list[tuple[str, str]]] = [
    [
        ("clip vidéo.mp4", "webm"),
        ("clip vidéo.mp4", "mkv"),
        ("clip vidéo.mp4", "agif"),
        ("clip vidéo.mp4", "mp3"),
        ("tone.wav", "flac"),
        ("tone.wav", "ogg"),
        ("tone.wav", "aac"),
        ("rose été.png", "jpg"),
        ("rose été.png", "webp"),
        ("rose été.png", "ico"),
        ("rose été.png", "pdf"),
        ("notes été.txt", "pdf"),
        ("notes été.txt", "docx"),
        ("page.html", "odt"),
        ("page.html", "md"),
        ("readme été.md", "html"),
        ("readme été.md", "docx"),
        ("readme été.md", "pdf"),
        ("long.md", "pdf"),
        ("logo été.svg", "png"),
        ("logo été.svg", "ico"),
        ("logo été.svg", "jpg"),
    ],
    [
        ("notes été.docx", "pdf"),
        ("notes été.docx", "md"),
        ("rose été.jpg", "tiff"),
        ("readme été.pdf", "png"),
        ("readme été.pdf", "txt"),
        ("long.pdf", "jpg"),
        ("long.pdf", "pdf"),
        ("long.pdf", "docx"),
    ],
]

# Trimmed conversions (Trim 0:00.5 to 0:01.5 of 2 s samples): outputs must last ~1 s.
TRIM_BATCH: list[tuple[str, str]] = [
    ("clip vidéo.mp4", "mp4"),
    ("clip vidéo.mp4", "agif"),
    ("tone.wav", "mp3"),
]
TRIM_START, TRIM_END = 0.5, 1.5

# Routes that use an optional engine: skipped (not failed) when it is not installed.
OPTIONAL_ROUTES = {("pdf", "pdf"), ("pdf", "docx")}

SVG_SAMPLE = """<svg xmlns="http://www.w3.org/2000/svg"
     width="120" height="80" viewBox="0 0 120 80">
  <rect x="4" y="4" width="112" height="72" rx="12" fill="#2a7ae2"/>
  <circle cx="40" cy="40" r="22" fill="#ffd23f"/>
  <text x="72" y="48" font-family="sans-serif" font-size="20" fill="white">é</text>
</svg>
"""

MARKDOWN_SAMPLE = """# Self-test été

Some **bold**, *italic* and `code`, accents é è à ç ü, and 東京.

- first item
- second item

| Format | Engine |
|--------|--------|
| MD     | Pandoc |
| PDF    | LibreOffice |
"""


class Reporter:
    def __init__(self, log_file: Path) -> None:
        log_file.parent.mkdir(parents=True, exist_ok=True)
        self.fh = log_file.open("w", encoding="utf-8")
        self.failures = 0

    def line(self, text: str = "") -> None:
        self.fh.write(text + "\n")
        self.fh.flush()
        if sys.stdout is not None:
            with contextlib.suppress(OSError, UnicodeEncodeError):
                print(text, flush=True)

    def check(self, ok: bool, label: str, detail: str = "") -> None:
        if not ok:
            self.failures += 1
        self.line(f"[{'PASS' if ok else 'FAIL'}] {label}" + (f": {detail}" if detail else ""))

    def close(self) -> None:
        self.fh.close()


def _run(cmd: list[str], env: dict[str, str] | None = None) -> subprocess.CompletedProcess:
    full_env = {**os.environ, **(env or {})}
    return subprocess.run(
        cmd,
        capture_output=True,
        timeout=300,
        check=False,
        env=full_env,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )


def make_samples(core: ConverterCore, folder: Path, report: Reporter) -> None:
    reg = core.registry
    ffmpeg = reg.command("ffmpeg")
    if ffmpeg:
        r = _run(
            [
                *ffmpeg,
                "-hide_banner",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc=size=320x240:rate=25:duration=2",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=440:duration=2",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-shortest",
                str(folder / "clip vidéo.mp4"),
            ]
        )
        report.check(
            r.returncode == 0,
            "sample video (ffmpeg)",
            r.stderr.decode(errors="replace")[-300:] if r.returncode else "",
        )
        r = _run(
            [
                *ffmpeg,
                "-hide_banner",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=660:duration=2",
                str(folder / "tone.wav"),
            ]
        )
        report.check(r.returncode == 0, "sample audio (ffmpeg)")
    magick = reg.command("magick")
    if magick:
        r = _run(
            [*magick, "rose:", "-resize", "300%", str(folder / "rose été.png")],
            reg.environment("magick"),
        )
        report.check(
            r.returncode == 0,
            "sample image (magick)",
            r.stderr.decode(errors="replace")[-300:] if r.returncode else "",
        )
    (folder / "notes été.txt").write_text(
        "Universal Converter self-test\n\nAccents: é è à ç ü, “quotes”, 東京\n", encoding="utf-8"
    )
    (folder / "readme été.md").write_text(MARKDOWN_SAMPLE, encoding="utf-8")
    # Long enough for several PDF pages (multi-page PDF to images gives a folder).
    paragraphs = "\n\n".join(
        f"Paragraph {i}. " + "Lorem ipsum dolor sit amet. " * 12 for i in range(60)
    )
    (folder / "long.md").write_text("# Long document\n\n" + paragraphs + "\n", encoding="utf-8")
    (folder / "logo été.svg").write_text(SVG_SAMPLE, encoding="utf-8")
    (folder / "page.html").write_text(
        "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Test</title></head>"
        "<body><h1>Self-test</h1><p>Paragraph with <b>bold</b> and é.</p></body></html>",
        encoding="utf-8",
    )


def run_batch(
    core: ConverterCore,
    folder: Path,
    pairs: list[tuple[str, str]],
    report: Reporter,
    pump: Callable[[], None],
    settings: ConversionSettings | None = None,
) -> None:
    from PySide6.QtCore import QEventLoop, QTimer

    queue = JobQueue(core.registry)
    settings = settings or ConversionSettings(quality=Quality.SMALL)
    expected: list[tuple[str, str, int]] = []
    next_id = 1
    for name, out in pairs:
        src = folder / name
        label = f"{name} -> {out}"
        in_id = src.suffix.lower().lstrip(".")
        if (in_id, out) in OPTIONAL_ROUTES and core.matrix.route(in_id, out) is None:
            report.line(f"[SKIP] {label}: optional engine not installed")
            continue
        if not src.is_file():
            report.check(False, label, "input file missing")
            continue
        planned, skipped = plan_tasks([src], out, core.matrix, settings, None, first_id=next_id)
        if skipped:
            report.check(False, label, skipped[0][1])
            continue
        for p in planned:
            queue.add(p.task, core.adapters[p.adapter])
            expected.append((label, out, p.task.id))
            next_id = p.task.id + 1
    if not expected:
        return

    loop = QEventLoop()
    queue.all_finished.connect(loop.quit)
    timer = QTimer()
    timer.setSingleShot(True)
    timer.timeout.connect(loop.quit)
    timer.start(BATCH_TIMEOUT_S * 1000)
    started = time.monotonic()
    queue.start()
    if queue.running:
        loop.exec()
    if queue.running:
        queue.cancel()
        pump()
        report.check(False, "batch", f"timed out after {BATCH_TIMEOUT_S} s")
    elapsed = time.monotonic() - started
    for label, _out, job_id in expected:
        job = queue.job(job_id)
        if job.state is JobState.DONE:
            output = job.task.output
            if output.is_dir():
                files = sorted(p for p in output.iterdir() if p.is_file())
                report.check(len(files) > 1, label, f"{output.name}/: {len(files)} files")
                continue
            size = output.stat().st_size if output.exists() else 0
            if settings.trimmed and size > 0:
                length = media_duration(core, output)
                want = (settings.trim_end or 0) - (settings.trim_start or 0)
                ok = length is not None and abs(length - want) < 0.35
                report.check(ok, label + " (trimmed)", f"{output.name}, {length} s")
                continue
            report.check(size > 0, label, f"{output.name}, {size} bytes")
        else:
            report.check(False, label, f"{job.state.value}: {job.message}")
    report.line(f"  batch time: {elapsed:.1f} s")


def media_duration(core: ConverterCore, path: Path) -> float | None:
    ffprobe = core.registry.command("ffprobe")
    if not ffprobe:
        return None
    r = _run([*ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
              str(path)])  # fmt: skip
    try:
        return round(float(r.stdout.decode().strip()), 2)
    except ValueError:
        return None


def ui_smoke(core: ConverterCore, folder: Path, report: Reporter) -> None:
    from universal_converter.settings import AppSettings
    from universal_converter.ui.main_window import MainWindow

    try:
        win = MainWindow(core, AppSettings())
        win.add_paths([str(folder)])
        n_formats = win.cmb_format.count()
        win.show()
        win.close()
        report.check(
            len(win.rows) > 0, "main window", f"{len(win.rows)} files listed, {n_formats} formats"
        )
    except Exception as exc:  # pragma: no cover - reported, not raised
        report.check(False, "main window", repr(exc))


def run_self_test(core: ConverterCore, *, keep: bool = False) -> int:
    from PySide6.QtWidgets import QApplication

    app = QApplication.instance() or QApplication(sys.argv[:1])

    def pump() -> None:
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            app.processEvents()
            time.sleep(0.05)

    paths = core.paths
    paths.ensure_dirs()
    report = Reporter(paths.logs / "self-test.log")
    report.line(f"{APP_NAME} {__version__} self-test")
    report.line(f"App folder: {paths.root}")
    for pkg in core.registry.packages.values():
        report.line(f"  {pkg.label:<12} {pkg.installed_version or 'not installed'}")
    for tool in REQUIRED_TOOLS:
        report.check(
            core.registry.available(tool),
            f"engine {tool}",
            str(core.registry.tool_path(tool) or "missing"),
        )
    for tool in OPTIONAL_TOOLS:
        report.line(f"[INFO] optional engine {tool}: {core.registry.tool_path(tool) or 'missing'}")

    folder = paths.temp / f"self-test {time.strftime('%Y%m%d-%H%M%S')} été"
    folder.mkdir(parents=True, exist_ok=True)
    try:
        make_samples(core, folder, report)
        for i, batch in enumerate(BATCHES, 1):
            report.line(f"Batch {i}")
            run_batch(core, folder, batch, report, pump)
        report.line("Trimmed batch")
        trim = ConversionSettings(quality=Quality.SMALL, trim_start=TRIM_START, trim_end=TRIM_END)
        run_batch(core, folder, TRIM_BATCH, report, pump, trim)
        from universal_converter.adapters.ffmpeg import _HW_CACHE

        for exe, encoder in _HW_CACHE.items():
            report.line(f"[INFO] GPU encoder for {exe}: {encoder or 'none (CPU x264)'}")
        ui_smoke(core, folder, report)
    finally:
        if not keep and report.failures == 0:
            shutil.rmtree(folder, ignore_errors=True)
    report.line(
        "RESULT: "
        + ("OK" if report.failures == 0 else f"{report.failures} failure(s)")
        + (f" (files kept in {folder})" if keep or report.failures else "")
    )
    report.close()
    return 0 if report.failures == 0 else 1
