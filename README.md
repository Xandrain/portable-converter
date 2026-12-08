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

> Status: **phase 0** (project foundations). The conversion UI comes in phase 1.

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
pytest                               # tests
ruff check . ; ruff format --check . # lint
```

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
