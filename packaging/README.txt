Universal Converter (portable)
==============================

Convert documents, images, video and audio on Windows without installing anything.
Everything stays in this folder: you can copy it to a USB stick.

Start
-----
Double-click UniversalConverter.exe (the only program in this folder; it starts the
application stored in the app\ folder).

Keep this folder in a path with plain ASCII characters (for example C:\Tools\Converter):
LibreOffice, used for documents, can fail when the path contains accents.

Use
---
1. Drop files or folders on the list, or use Add Files... / Add Folder...
   (tick "Include subfolders" to scan sub-folders too).
2. Choose the output format. Only formats valid for every file in the list are shown.
3. Choose an output folder, or tick "Same as source".
4. Adjust Quality, Resolution and Compression if needed, then click Convert.

Converted files never overwrite existing files: "name (1).ext" is used instead.
If a file fails, hover over its status to see the reason.

A PDF turned into images gives one image per page; a PDF with several pages gives a
folder named after the file. Choosing PDF as the output for PDF files compresses them
(Compress PDF), according to the Quality setting.

Folders
-------
app\        the application itself (Python runtime and Qt libraries); do not start
            anything in it directly, use UniversalConverter.exe
engines\    FFmpeg, LibreOffice, ImageMagick, Pandoc, resvg, Poppler, Ghostscript,
            pdf2docx (unmodified builds; delete engines\ghostscript or
            engines\pdf2docx to remove the optional AGPL engines used by Compress PDF
            and PDF to Word)
licenses\   licence texts and source code links of every engine
data\       settings, logs (data\logs), temporary files, downloaded updates
engines.json  versions and SHA-256 of the bundled engines
THIRD_PARTY_NOTICES.md  list of the third-party components and their licences

Updates
-------
When it starts, the app checks on GitHub for a new version of itself and of its engines
and asks before installing anything (turn this off in Help > Check for Updates at
Startup). Each download is checked (SHA-256). If an updated engine or app does not
start, the previous version is put back automatically.

The Lite version comes without LibreOffice (Word/Office documents) and PDF to Word:
install them from Help > Engines > Install or Update Engines.

Troubleshooting
---------------
UniversalConverter.exe --self-test converts sample files with every engine and writes
the result to data\logs\self-test.log.

Licence
-------
Universal Converter is free software under the GNU General Public License v3.0 or
later (LICENSE.txt). Each engine keeps its own licence (see licenses\ and Help > Licenses).
