"""Small test files for the end-to-end checks (e2e/run.mjs): one normal file per tool
and the edge cases (empty, corrupt, wrong extension, no extension, odd name, EXIF/GPS,
rotated photo, transparency). Run once: python3 e2e/make-fixtures.py (needs Pillow and
ffmpeg). The results are committed, so the checks do not need these tools."""
import io, os, struct, subprocess, zipfile
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), "fixtures")
os.makedirs(OUT, exist_ok=True)
p = lambda name: os.path.join(OUT, name)

# A photo shot sideways (EXIF Orientation 6) with a GPS position and a camera name.
img = Image.new("RGB", (320, 200), (40, 120, 200))
d = ImageDraw.Draw(img)
d.rectangle((10, 10, 120, 80), fill=(250, 200, 30))
d.text((140, 90), "TOP", fill=(255, 255, 255))
exif = Image.Exif()
exif[0x0112] = 6  # Orientation: rotate 90 CW to display
exif[0x010F] = "TestCam"
exif[0x0110] = "Model X"
exif[0xA431] = "SERIAL123"  # BodySerialNumber (Exif IFD in practice; fine for the test)
gps = {1: "N", 2: (49.0, 36.0, 0.0), 3: "E", 4: (6.0, 8.0, 0.0)}
exif[0x8825] = gps
img.save(p("photo-gps.jpg"), quality=90, exif=exif.tobytes())

# Same JPEG bytes behind a wrong extension and behind none.
data = open(p("photo-gps.jpg"), "rb").read()
open(p("jpeg-named.png"), "wb").write(data)
open(p("no-extension"), "wb").write(data)
open(p("été 東京 #1 (copie).jpg"), "wb").write(data)

# Transparent PNG (to JPG: the background must become white, not black).
rgba = Image.new("RGBA", (200, 200), (0, 0, 0, 0))
ImageDraw.Draw(rgba).ellipse((40, 40, 160, 160), fill=(200, 30, 30, 255))
rgba.save(p("alpha.png"))
Image.new("RGB", (64, 48), (90, 160, 90)).save(p("small.webp"))

open(p("empty.jpg"), "wb").close()
open(p("corrupt.jpg"), "wb").write(b"\xff\xd8\xff\xe0" + os.urandom(2000))
open(p("corrupt.pdf"), "wb").write(b"%PDF-1.7\n" + os.urandom(1500))

open(p("logo.svg"), "w").write(
    '<?xml version="1.0"?>\n<!-- editor comment -->\n<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">'
    '<metadata>Inkscape stuff</metadata><circle cx="50.000000" cy="50.000000" r="40.000000" fill="#2a7"/></svg>\n')


def pdf(text, pages=1):
    """A tiny PDF with one line of real text per page (Helvetica)."""
    objs = ["<< /Type /Catalog /Pages 2 0 R >>", None, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    kids = []
    for i in range(pages):
        stream = f"BT /F1 24 Tf 72 720 Td ({text} - page {i + 1}) Tj ET".encode()
        objs.append(f"<< /Length {len(stream)} >>\nstream\n{stream.decode()}\nendstream")
        objs.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents {len(objs)} 0 R /Resources << /Font << /F1 3 0 R >> >> >>")
        kids.append(len(objs))
    objs[1] = f"<< /Type /Pages /Kids [{' '.join(f'{k} 0 R' for k in kids)}] /Count {pages} >>"
    out = io.BytesIO()
    out.write(b"%PDF-1.4\n")
    offsets = []
    for n, body in enumerate(objs, 1):
        offsets.append(out.tell())
        out.write(f"{n} 0 obj\n{body}\nendobj\n".encode())
    xref = out.tell()
    out.write(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode())
    for o in offsets:
        out.write(f"{o:010d} 00000 n \n".encode())
    out.write(f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return out.getvalue()


open(p("three-pages.pdf"), "wb").write(pdf("Hello from the test", 3))
open(p("one-page.pdf"), "wb").write(pdf("Second file", 1))

# A scan: a picture of text, for OCR.
scan = Image.new("RGB", (1000, 300), "white")
from PIL import ImageFont
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 64)
except OSError:
    font = ImageFont.load_default(size=64)
ImageDraw.Draw(scan).text((40, 100), "Hello scanner 2026", fill="black", font=font)
scan.save(p("scan.png"))

open(p("notes.md"), "w").write("# Title\n\nSome *Markdown* with a [link](https://example.com).\n\n| a | b |\n|---|---|\n| 1 | 2 |\n")
open(p("letter.rtf"), "w").write(r"{\rtf1\ansi{\fonttbl\f0 Helvetica;}\f0\fs24 Hello \b RTF\b0  world.\par}")

# Minimal DOCX.
with zipfile.ZipFile(p("letter.docx"), "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
    z.writestr("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
    z.writestr("word/document.xml", '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello DOCX</w:t></w:r></w:p></w:body></w:document>')

# Media: 3 s VP9 video with a tone (Chromium has no H.264), a WAV and an MP3.
ff = ["ffmpeg", "-y", "-loglevel", "error"]
subprocess.run(ff + ["-f", "lavfi", "-i", "testsrc=size=320x240:rate=15:duration=3", "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
                     "-c:v", "libvpx-vp9", "-b:v", "200k", "-c:a", "libopus", "-shortest", p("clip.webm")], check=True)
subprocess.run(ff + ["-f", "lavfi", "-i", "sine=frequency=440:duration=4", "-af", "volume=0.1", p("quiet.wav")], check=True)
subprocess.run(ff + ["-i", p("quiet.wav"), "-b:a", "96k", p("quiet.mp3")], check=True)
print("fixtures:", sorted(os.listdir(OUT)))
