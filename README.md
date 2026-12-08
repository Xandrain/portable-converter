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

Versions, download URLs and SHA-256 hashes are pinned in [`engines.json`](engines.json).

> Status: **phase 1** (MVP): images, video/audio and Office documents with the GUI.
> Markdown (Pandoc), PDF input (Poppler) and SVG (resvg) come in phase 2.

## What phase 1 converts

| Input | Outputs | Engine |
|---|---|---|
| JPG, PNG, WEBP, TIFF, BMP, GIF, HEIC, ICO | JPG, PNG, WEBP, TIFF, BMP, GIF, ICO, PDF | ImageMagick |
| GIF (animated) | MP4, WEBM | FFmpeg |
| MP4, MKV, MOV, AVI, WEBM | MP4, MKV, MOV, AVI, WEBM, animated GIF, MP3, WAV, AAC, FLAC, OGG | FFmpeg |
| MP3, WAV, AAC, FLAC, OGG | MP3, WAV, AAC, FLAC, OGG | FFmpeg |
| DOCX, DOC, ODT, RTF, TXT, HTML | PDF, DOCX, ODT, RTF, TXT, HTML | LibreOffice |
| PPTX, PPT, ODP, XLSX, XLS, ODS | PDF | LibreOffice |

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
| `adapters/` | One adapter per engine (`build_command`, `parse_progress`, `validate_output`) |
| `jobs.py` | `JobQueue`: per-engine pools (FFmpeg video 1, audio CPU/2, ImageMagick CPU, LibreOffice 2 with separate profiles), `QProcess`, timeouts, cancel, `.uc-part` files |
| `batch.py` | Folder scanning and output naming (`name (1).ext`, never overwrites) |
| `ui/` | Main window and dialogs |
| `selftest.py` | `--self-test`: converts generated samples with every engine |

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
python tools/fetch_engines.py        # downloads ~1 GB of engines into engines/
python -m universal_converter        # start the app
python -m universal_converter --self-test   # convert samples with every engine
pytest                               # tests
ruff check . ; ruff format --check . # lint
```

`tests/test_integration.py` runs real conversions when the engines are installed and is
skipped otherwise. On a machine without the bundled engines, `UC_SYSTEM_ENGINES=1` lets
the app use tools found on `PATH` (development only; the packaged app never does).

## Building the portable folder

```powershell
pip install -e ".[build]"
python tools/fetch_engines.py
python tools/build.py      # -> dist/UniversalConverter/ and dist/UniversalConverter-<version>-win64.zip
```

Nuitka `--standalone` produces a folder (never a single .exe). The **Build** GitHub Actions
workflow (run it manually, or push a `v*` tag) does the same on a clean Windows runner,
runs the packaged app's `--self-test` and uploads the zip as an artifact.

`fetch_engines.py --list` shows what is installed, `--force` reinstalls, and
`--pin <name>` downloads an engine and writes its SHA-256 into `engines.json` after
a version bump. The **Engines** GitHub Actions workflow (run it manually) does the
same on a clean Windows machine and reports the result.

Note: LibreOffice does not work reliably from a path containing non-ASCII characters
(é, ü, ...). The app warns about it at start-up; prefer a path such as `C:\Tools\Converter`.

## Licence

Universal Converter is free software released under the
[GNU General Public License v3.0 or later](LICENSE). Each bundled engine keeps its own
licence; see `licenses/<engine>/` in a build.
