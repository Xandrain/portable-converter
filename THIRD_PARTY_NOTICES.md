# Third-party notices

Universal Converter is free software under the GNU General Public License v3.0 or later
(`LICENSE`). Source code: <https://github.com/Xandrain/portable-converter>.

It runs the engines below as separate programs, from the `engines/` folder. They
are unmodified upstream builds (unneeded files removed) and keep their own licences.
The licence texts are in `licenses/<engine>/`, with a `SOURCE.txt` that records the
exact download, its SHA-256 and where to get the corresponding source code.
This file is generated from `engines.json` by `tools/notices.py`.

## Engines

| Component | Version | Licence | Used for | Source code |
|---|---|---|---|---|
| [FFmpeg](https://www.gyan.dev/ffmpeg/builds/) | 9.1 | GPL-3.0-or-later | Video, audio and animated GIF | <https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz> |
| [LibreOffice](https://www.libreoffice.org/) | 26.2.7 | MPL-2.0 | Office documents to PDF and between document formats | <https://download.documentfoundation.org/libreoffice/src/26.2.7/> |
| [Pandoc](https://pandoc.org/) | 3.14 | GPL-2.0-or-later | Markdown | <https://github.com/jgm/pandoc/archive/refs/tags/3.14.tar.gz> |
| [ImageMagick](https://imagemagick.org/) | 7.1.2-37 | ImageMagick | Raster images, HEIC, ICO | <https://github.com/ImageMagick/ImageMagick/archive/refs/tags/7.1.2-37.tar.gz> |
| [resvg](https://github.com/linebender/resvg) | 0.51.0 | Apache-2.0 OR MIT | SVG rendering | <https://github.com/linebender/resvg/archive/refs/tags/v0.51.0.tar.gz> |
| [Poppler](https://poppler.freedesktop.org/) | 26.09.0-0 | GPL-2.0-or-later | PDF pages to images, PDF to text | <https://poppler.freedesktop.org/poppler-26.09.0.tar.xz> |
| [Ghostscript](https://www.ghostscript.com/) | 10.08.0 | AGPL-3.0-or-later | Compress PDF (optional) | <https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/download/gs10080/ghostscript-10.08.0.tar.gz> |
| [pdf2docx (PyMuPDF)](https://github.com/ArtifexSoftware/pdf2docx) | 0.5.13+pymupdf1.28.2+py3.13.17 | AGPL-3.0-or-later | PDF to Word, best effort (optional) | <https://github.com/pymupdf/PyMuPDF/archive/refs/tags/1.28.2.tar.gz> |

## Application runtime

| Component | Version | Licence | Used for | Source code |
|---|---|---|---|---|
| [Python](https://www.python.org/) | 3.12 | PSF-2.0 | Runtime of the application | <https://www.python.org/downloads/source/> |
| [Qt for Python (PySide6, Shiboken6) and Qt](https://www.qt.io/qt-for-python) | 6 | LGPL-3.0-only | User interface. The Qt libraries are separate, replaceable DLL files. | <https://download.qt.io/official_releases/QtForPython/> |
| [Nuitka runtime](https://nuitka.net/) | 2 | Apache-2.0 | Compiles the application into app/UniversalConverterApp.exe | <https://github.com/Nuitka/Nuitka> |

## Notes

- FFmpeg is the GPL build from gyan.dev (it includes x264 and x265). H.264, HEVC and
  AAC may be covered by patents in some countries.
- ImageMagick includes libheif and libde265 (LGPL-3.0) to read HEIC photos.
- Poppler includes poppler-data (its own licences, in `licenses/poppler/`).
- Ghostscript is licensed under the GNU Affero GPL v3. It is an optional engine:
  delete `engines/ghostscript/` to remove it (Compress PDF is then hidden).
- Qt and PySide6 are used under the LGPL v3: their DLLs in the application folder can
  be replaced with compatible builds.
