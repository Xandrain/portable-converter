# Universal Converter (portable)

A portable file converter for Windows: no installation, it runs from a folder or a
USB stick. It converts common formats in four families:

| Family | Formats |
|---|---|
| Documents | PDF, DOCX, DOC, ODT, RTF, TXT, HTML, Markdown, plus PPTX and XLSX to PDF |
| Images | JPG, PNG, WEBP, TIFF, BMP, GIF, HEIC, SVG, ICO |
| Video | MP4, MKV, MOV, AVI, WEBM, animated GIF |
| Audio | MP3, WAV, AAC, FLAC, OGG, audio extraction from video |

The GUI (PySide6) drives bundled command-line engines as subprocesses:

| Engine | Used for | Licence |
|---|---|---|
| [LibreOffice](https://www.libreoffice.org/) (Still) | Office / ODT / RTF / HTML to PDF and between document formats | MPL-2.0 |
| [Pandoc](https://pandoc.org/) | Markdown | GPL-2.0-or-later |
| [FFmpeg](https://ffmpeg.org/) (gyan.dev GPL build) | Video, audio, animated GIF | GPL-3.0 |
| [ImageMagick](https://imagemagick.org/) portable Q16 | Raster images, HEIC, ICO | ImageMagick (Apache-2.0 style) |
| [resvg](https://github.com/linebender/resvg) | SVG rendering | Apache-2.0 OR MIT |
| [Poppler](https://poppler.freedesktop.org/) | PDF to image / text | GPL-2.0-or-later |
| [Ghostscript](https://www.ghostscript.com/) (optional) | Compress PDF | AGPL-3.0-or-later |
| [pdf2docx](https://github.com/ArtifexSoftware/pdf2docx) + [PyMuPDF](https://pymupdf.readthedocs.io/) (optional) | PDF to Word, best effort | AGPL-3.0-or-later (PyMuPDF) |

## Web version (in progress)

`web/` is a browser version served at <https://haineaux.com/tools/converters/> (hub of
tools: <https://haineaux.com/tools/>, one page per conversion such as
<https://haineaux.com/tools/converters/heic-to-jpg/>): images, SVG,
video, audio, Markdown and PDF to images or text, converted in the browser with
WebAssembly engines (no server, files never leave the computer). It works offline
once a tool has been used and can be installed as an app. Office documents,
Markdown to PDF, Compress PDF and PDF to Word stay in the Windows app.

Both versions read the same [`spec/`](spec/README.md) (formats, conversion routes,
settings), so a conversion is declared once. Web development: `cd web && npm ci &&
npm run dev`; tests: `npm test`; deployment: `.github/workflows/web.yml` (Cloudflare).

Project status and progress: [`STATUS.md`](STATUS.md).

Versions, download URLs and SHA-256 hashes are pinned in [`engines.json`](engines.json);
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) is generated from it
(`python tools/notices.py`).

> Status: **phase 3**: images, video/audio, Office documents, Markdown, PDF input and SVG,
> plus PDF to Word, trimming and GPU video encoding.

## What it converts

| Input | Outputs | Engine |
|---|---|---|
| JPG, PNG, WEBP, TIFF, BMP, GIF, HEIC, ICO | JPG, PNG, WEBP, TIFF, BMP, GIF, ICO, PDF | ImageMagick |
| GIF (animated) | MP4, WEBM | FFmpeg |
| MP4, MKV, MOV, AVI, WEBM | MP4, MKV, MOV, AVI, WEBM, animated GIF, MP3, WAV, AAC, FLAC, OGG | FFmpeg |
| MP3, WAV, AAC, FLAC, OGG | MP3, WAV, AAC, FLAC, OGG | FFmpeg |
| DOCX, DOC, ODT, RTF, TXT, HTML | PDF, DOCX, ODT, RTF, TXT, HTML | LibreOffice |
| PPTX, PPT, ODP, XLSX, XLS, ODS | PDF | LibreOffice |
| Markdown | HTML, DOCX, ODT, RTF, TXT | Pandoc |
| Markdown | PDF | Pandoc to DOCX, then LibreOffice |
| DOCX, ODT, RTF, HTML | Markdown | Pandoc |
| PDF | PNG, JPG, TIFF (one image per page), TXT | Poppler |
| PDF | PDF (**Compress PDF**) | Ghostscript (optional engine) |
| PDF | DOCX (**best effort**) | pdf2docx_cli (optional engine) |
| SVG | PNG | resvg |
| SVG | JPG, WEBP, TIFF, BMP, GIF, ICO, PDF | resvg, then ImageMagick |

A PDF with several pages turned into images gives a folder named after the file
(`report/report-01.png`, `report-02.png`...). **PDF pages** sets the resolution (72 to 600
DPI). Compress PDF uses Quality: High = print (`/printer`), Medium = screen (`/ebook`),
Small file = smallest (`/screen`); a file that cannot be made smaller is copied as is.
Removing `engines/ghostscript/` removes the AGPL engine and hides Compress PDF.

**PDF to Word** is best effort (the app says so): text, simple tables and pictures are
kept, complex layouts are approximated and scanned pages stay pictures (no OCR). It runs
`engines/pdf2docx/python/pdf2docx_cli.py` with the official Python 3.13 embeddable package
next to it, in its own process, so the AGPL code never runs inside the app.
`tools/build_pdf2docx.py` assembles it from `tools/pdf2docx/` (pdf2docx 0.5.13 + PyMuPDF
1.28.2; the python.org zip and every wheel are pinned by SHA-256), without compiling.
`fetch_engines.py` builds it (`"archive": "build"` in `engines.json`). Removing
`engines/pdf2docx/` hides the route. To bump it: edit `requirements.in`, run
`pip-compile --generate-hashes --strip-extras`, then `fetch_engines.py --pin pdf2docx`.

**Trim** (Start / End, e.g. `0:30` to `1:45`) cuts every video, animated GIF and audio
output of the batch; trimmed files are always re-encoded. It is not saved between sessions.

**Use GPU encoding when available** (on by default) encodes H.264 (MP4, MOV, MKV) with
NVIDIA NVENC, Intel Quick Sync or AMD AMF: the first one whose test encode works is used
for the session. Without a usable GPU, or if a file fails on the GPU, x264 on the CPU is
used. WebM (VP9), AVI and GIF always use the CPU.

With several files selected, only the formats valid for all of them are offered.
Settings: **Quality** (High / Medium / Small file: CRF, bitrates, JPEG/WebP quality;
High copies the streams without re-encoding when only the container changes),
**Resolution** (Original, 4K, 1080p, 720p, 480p: longest side, never enlarged) and
**Compression** (encoder effort: x264 preset, VP9 speed, PNG/WebP/FLAC level).

## Architecture

| Module | Role |
|---|---|
| `engines.py` | `EngineRegistry`: installed engine packages (from `engines.json` + `.engine.json` stamps) and tool paths |
| `formats.py`, `matrix.py` | Known formats and the declarative `ConversionMatrix` (input -> outputs -> adapter) |
| `adapters/` | One adapter per engine (`build_command`, `parse_progress`, `validate_output`); chained routes (Markdown to PDF, SVG to JPG) reuse two adapters |
| `jobs.py` | `JobQueue`: per-engine pools (FFmpeg video 1, audio CPU/2, ImageMagick CPU, LibreOffice 2 with separate profiles), `QProcess`, timeouts, cancel, `.uc-part` files |
| `batch.py` | Folder scanning and output naming (`name (1).ext`, never overwrites) |
| `ui/` | Main window and dialogs |
| `selftest.py` | `--self-test`: converts generated samples with every engine |
| `notices.py` | Third-party components (from `engines.json`) for `THIRD_PARTY_NOTICES.md` and Help > Licenses |

LibreOffice inputs are copied to `data/temp` under an ASCII name before conversion.
Logs are written to `data/logs/converter.log`.

## Folder layout

```
src/universal_converter/   application code
tools/fetch_engines.py     downloads, verifies and installs the engines
engines.json               pinned engine manifest
engines/                   installed engines (not committed)
licenses/                  engine licence texts (generated, not committed)
data/                      settings, temp, logs, LibreOffice profiles (runtime, not committed)
tests/
```

All paths are resolved relative to the executable (see `src/universal_converter/paths.py`),
so the app never writes outside its own folder.

## Development setup (Windows)

Requires Python 3.12.

```powershell
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -e ".[dev]"
python tools/fetch_engines.py        # downloads the engines into engines/ (~1 GB installed)
python -m universal_converter        # start the app
python -m universal_converter --self-test   # convert samples with every engine
pytest                               # tests
ruff check . ; ruff format --check . # lint
```

Once the `.venv` exists, double-click **`UniversalConverter.cmd`** at the repository root
to start the app without a terminal (it runs `.venv\Scripts\pythonw.exe -m
universal_converter`).

`tests/test_integration.py` runs real conversions when the engines are installed and is
skipped otherwise. On a machine without the bundled engines, `UC_SYSTEM_ENGINES=1` lets
the app use tools found on `PATH` (development only; the packaged app never does).

## Building the portable folder

```powershell
pip install -e ".[build]"
python tools/fetch_engines.py
python tools/build.py      # -> dist/UniversalConverter/ and the Full, Lite and app zips
```

Nuitka `--standalone` produces a folder (never a single .exe), stored as `app/` in the
portable folder. The root holds a single program, `UniversalConverter.exe`, a 40 KiB
launcher compiled from `packaging/launcher.c` (MinGW-w64 gcc or MSVC) that starts
`app\UniversalConverterApp.exe` with the same arguments and returns its exit code. The
app finds its root (`engines/`, `data/`...) one level above `app/`. The **Build** GitHub Actions
workflow (run it manually, or push a `v*` tag) does the same on a clean Windows runner,
runs the packaged app's `--self-test` and uploads the zip as an artifact.

`fetch_engines.py --list` shows what is installed, `--force` reinstalls, and
`--pin <name>` downloads an engine and writes its SHA-256 into `engines.json` after
a version bump. The **Engines** GitHub Actions workflow (run it manually) does the
same on a clean Windows machine and reports the result.

`fetch_engines.py` needs 7-Zip (`7z.exe`) for Ghostscript, whose official build is an
installer: it is unpacked, never run. Use `--skip-optional` to leave Ghostscript out.

LibreOffice is trimmed for headless conversion (about 440 MiB instead of 1 GB): English
UI only, one icon theme, no help, Python, Java, Base/Firebird, PDF import or bundled
extensions; see `remove` and `move` in `engines.json`. ImageMagick keeps only `magick.exe`.

Note: LibreOffice does not work reliably from a path containing non-ASCII characters
(é, ü, ...). The app warns about it at start-up; prefer a path such as `C:\Tools\Converter`.

## Releases and updates

Run the **Build** workflow with "Publish the release" ticked (it tags `v<__version__>`
from `src/universal_converter/__init__.py`), or push a tag `vX.Y.Z` matching it: the
workflow publishes a GitHub release with three zips:

- `UniversalConverter-X.Y.Z-win64.zip`: everything;
- `UniversalConverter-X.Y.Z-win64-lite.zip`: without LibreOffice and pdf2docx (about
  650 MB less unpacked); Help > Engines > Install or Update Engines adds them later;
- `UniversalConverter-X.Y.Z-app.zip`: the update package used by the app itself.

The app checks for updates when it starts (Help > Check for Updates at Startup) and on
request (Help > Check for Updates). It reads `updates.json` from the `updates` release
(a pre-release kept only for the updater), and shows a Yes/No popup listing what is
newer. Every download is checked against the SHA-256 published in `updates.json`.

- **Engines** are replaced in place: the pack is unpacked next to `engines/<name>`, the
  folders are swapped by renaming (Windows refuses while the engine runs), the new
  engine must start and print its version, otherwise the previous folder is put back.
  Updates wait until no conversion is running.
- **The app** is staged in `data/update/staged/`. The launcher swaps `app/` (and itself)
  at the next start, or right away when the user accepts the restart (exit code 75),
  and keeps the previous version in `data/update/previous/` until the new one has
  started. If it does not start, the launcher restores the previous version.

Engine packs are never built on the user's PC. The **Engine updates** workflow runs every
Monday (and on demand): `tools/engine_packs.py check` looks for newer upstream versions
(the `upstream` entry of each engine in `engines.json`; LibreOffice stays on the 26.2
"Still" branch, pdf2docx is bumped by hand), pins them, installs every engine, runs the
integration tests and probes each engine. Only then is `engines.json` committed and are
the tested packs (`engine/` + `licenses/`) published with a new `updates.json`. An
engine entry may set `min_app` when it needs a newer app.

### Antivirus check and code signing

Both are optional and switch on when their secrets exist (Settings > Secrets and
variables > Actions):

- `VT_API_KEY` (free VirusTotal account): the Build workflow scans the two programs, the
  Lite zip and the app pack, and lists the reports in the release notes.
- SignPath (free for open-source projects through the SignPath Foundation):
  secret `SIGNPATH_API_TOKEN`, variables `SIGNPATH_ORGANIZATION_ID`,
  `SIGNPATH_PROJECT_SLUG` (default `portable-converter`) and `SIGNPATH_POLICY_SLUG`
  (default `release-signing`). On tags, `UniversalConverter.exe` and
  `app/UniversalConverterApp.exe` are signed before the self-test and the zips. The
  SignPath artifact configuration must be a `<zip-file>` containing these two
  `<pe-file>` entries.

### Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by
[SignPath Foundation](https://signpath.org). Only the programs built from this repository
by its GitHub Actions workflows are signed; each release is approved by the maintainer.
The app does not collect any data: it only contacts GitHub to check for updates (which
can be turned off in the Help menu).

## Licence

Universal Converter is free software released under the
[GNU General Public License v3.0 or later](LICENSE). Each bundled engine keeps its own
licence; see `THIRD_PARTY_NOTICES.md`, `licenses/<engine>/` in a build and Help > Licenses.
