"""Small test files for the end-to-end checks (e2e/run.mjs): one normal file per tool
and the edge cases (empty, corrupt, wrong extension, no extension, odd name, EXIF/GPS,
rotated photo, transparency, a PDF page held by the rest of its document). Run once: python3 e2e/make-fixtures.py (needs Pillow, pillow-heif
and ffmpeg). The results are committed, so the checks do not need these tools."""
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

# What a phone or a camera can also give: a motion photo (a second photo and a video after
# the first one, each with the GPS position), a photo cut short, one already light.
second = io.BytesIO()
img.resize((160, 100)).save(second, "JPEG", quality=80, exif=exif.tobytes())
video = b"\0\0\0\x18ftypmp42\0\0\0\0mp42isom" + b"\0\0\0\x2amoov\0\0\0\x22udta\0\0\0\x1a\xa9xyz\0\x0e\x15\xc7+49.60+6.13/"
open(p("motion.jpg"), "wb").write(data + second.getvalue() + video)
open(p("cut.jpg"), "wb").write(data[: len(data) * 2 // 3])
# Fine stripes: heavier at any higher quality.
stripes = img.copy()
for x in range(0, 320, 3):
    ImageDraw.Draw(stripes).line((x, 0, x + 40, 200), fill=(200, 90, x % 256))
stripes.save(p("light-gps.jpg"), quality=5, optimize=True, progressive=True, exif=exif.tobytes())
stripes.save(p("light-gps.avif"), quality=5, exif=exif.tobytes())

# A photo of an iPhone, in HEIC: a quarter turn and pure Display P3 colours (red above, green on
# the left, blue on the right once upright). A PSD with transparency.
from iphone_heic import heic

upright = Image.new("RGB", (480, 640))
d = ImageDraw.Draw(upright)
for box, colour in (((0, 0, 479, 159), (255, 0, 0)), ((0, 160, 239, 639), (0, 255, 0)), ((240, 160, 479, 639), (0, 0, 255))):
    d.rectangle(box, fill=colour)
P3 = open(p("p3.icc"), "rb").read()
open(p("iphone.heic"), "wb").write(heic(upright.transpose(Image.Transpose.ROTATE_90), icc=P3, turn=3, quality=90))
subprocess.run(["convert", p("alpha.png"), "-colorspace", "sRGB", "PSD:" + p("alpha.psd")], check=True)

# Animations of 6 frames, and a TIFF of 3 pages with a smaller copy of the first.
frames = []
for i in range(6):
    frame = Image.new("RGB", (120, 80), (30, 60, 120))
    ImageDraw.Draw(frame).ellipse((10 + 14 * i, 25, 40 + 14 * i, 55), fill=(250, 200, 60))
    frames.append(frame)
for name in ("animated.gif", "animated.webp", "animated.png", "animated.avif"):
    frames[0].save(p(name), save_all=True, append_images=frames[1:], duration=120, loop=0)
pages = []
for i, side in enumerate((300, 75, 300, 300)):
    page = Image.new("L", (side, side * 4 // 3), 255)
    ImageDraw.Draw(page).rectangle((side // 10, side // 10, side // 10 + side // 5 * max(1, i), side // 5), fill=0)
    page.encoderinfo = {"tiffinfo": {254: 1 if i == 1 else 2}}  # NewSubfileType: copy or page
    pages.append(page)
pages[0].save(p("pages.tiff"), save_all=True, append_images=pages[1:], compression="tiff_lzw", tiffinfo={254: 2}, dpi=(72, 72))

open(p("empty.jpg"), "wb").close()
open(p("corrupt.jpg"), "wb").write(b"\xff\xd8\xff\xe0" + os.urandom(2000))
open(p("corrupt.pdf"), "wb").write(b"%PDF-1.7\n" + os.urandom(1500))

open(p("logo.svg"), "w").write(
    '<?xml version="1.0"?>\n<!-- editor comment -->\n<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">'
    '<metadata>Inkscape stuff</metadata><circle cx="50.000000" cy="50.000000" r="40.000000" fill="#2a7"/></svg>\n')


def assemble(objs, version="1.4", trailer=""):
    """The bytes of a PDF: objs[n] is the body of object n, 1 the catalog."""
    out = io.BytesIO()
    out.write(f"%PDF-{version}\n".encode())
    offsets = {}
    for n in sorted(objs):
        offsets[n] = out.tell()
        out.write(f"{n} 0 obj\n{objs[n]}\nendobj\n".encode("latin-1"))
    xref, size = out.tell(), max(objs) + 1
    out.write(f"xref\n0 {size}\n0000000000 65535 f \n".encode())
    for n in range(1, size):
        out.write(f"{offsets[n]:010d} 00000 n \n".encode() if n in offsets else b"0000000000 00000 f \n")
    out.write(f"trailer\n<< /Size {size} /Root 1 0 R{trailer} >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return out.getvalue()


def packed(objs, trailer=""):
    """The same PDF as modern programs write it: the objects packed in streams, here three by
    three, each stream with objects that have nothing to do with one another."""
    out = io.BytesIO()
    out.write(b"%PDF-1.7\n")
    size = max(objs) + 1
    rows = {0: (0, 0, 65535)}
    loose = [n for n in sorted(objs) if "endstream" not in objs[n]]
    third = -(-len(loose) // 3)
    bodies = {n: body for n, body in objs.items() if "endstream" in body}
    for i in range(third):
        group = loose[i::third]
        at, head, text = 0, [], []
        for index, n in enumerate(group):
            head.append(f"{n} {at}")
            text.append(objs[n])
            at += len(objs[n].encode("latin-1")) + 1
            rows[n] = (2, size, index)
        first = " ".join(head) + "\n"
        bodies[size] = stream(first + "\n".join(text), f" /Type /ObjStm /N {len(group)} /First {len(first)}")
        size += 1
    for n in sorted(bodies):
        rows[n] = (1, out.tell(), 0)
        out.write(f"{n} 0 obj\n{bodies[n]}\nendobj\n".encode("latin-1"))
    xref = out.tell()
    rows[size] = (1, xref, 0)
    table = b"".join(bytes([kind]) + a.to_bytes(4, "big") + b.to_bytes(2, "big") for kind, a, b in (rows.get(n, (0, 0, 0)) for n in range(size + 1)))
    out.write(f"{size} 0 obj\n<< /Type /XRef /W [1 4 2] /Size {size + 1} /Root 1 0 R{trailer} /Length {len(table)} >>\nstream\n".encode() + table + b"\nendstream\nendobj\n")
    out.write(f"startxref\n{xref}\n%%EOF\n".encode())
    return out.getvalue()


def stream(data, entries=""):
    return f"<< /Length {len(data)}{entries} >>\nstream\n{data}\nendstream"


def pdf(text, pages=1):
    """A tiny PDF with one line of real text per page (Helvetica)."""
    objs = {1: "<< /Type /Catalog /Pages 2 0 R >>", 3: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"}
    kids = []
    for i in range(pages):
        n = 4 + 2 * i
        objs[n] = stream(f"BT /F1 24 Tf 72 720 Td ({text} - page {i + 1}) Tj ET")
        objs[n + 1] = f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents {n} 0 R /Resources << /Font << /F1 3 0 R >> >> >>"
        kids.append(n + 1)
    objs[2] = f"<< /Type /Pages /Kids [{' '.join(f'{k} 0 R' for k in kids)}] /Count {pages} >>"
    return assemble(objs)


def secret_page(write):
    """Three pages. All that is on page 2 says SECRET, and page 2 is held by everything that can
    hold a page: shared resources, bookmarks, named places, a form over the three pages, tags,
    notes, an attached file, thumbnails, private data. Without page 2, no SECRET may be left."""
    kind = lambda type, subtype, more="": f" /Type /{type} /Subtype /{subtype}{more}"
    o = {
        1: "<< /Type /Catalog /Pages 2 0 R /Outlines 20 0 R /AcroForm 30 0 R /StructTreeRoot 40 0 R /MarkInfo << /Marked true >> /Metadata 80 0 R"
           " /Dests << /old [4 0 R /Fit] /SECRET-old [5 0 R /Fit] >> /OpenAction [5 0 R /Fit] /Threads [70 0 R] /PieceInfo << /App << /Private 18 0 R >> >>"
           " /Names << /Dests << /Names [(SECRET place) [5 0 R /Fit] (end) << /D [6 0 R /Fit] >> (start) [4 0 R /Fit]] >>"
           # the cards of the files: some apart, some written in the list
           " /EmbeddedFiles << /Names [(SECRET.txt) 62 0 R (SECRET too.txt) << /Type /Filespec /F (SECRET too.txt) /EF << /F 64 0 R >> >>"
           " (kept.txt) << /Type /Filespec /F (kept.txt) /EF << /F 61 0 R >> >>] >> >> >>",
        # one list of pictures and fonts for every page, as many programs write it
        2: "<< /Type /Pages /Kids [4 0 R 5 0 R 6 0 R] /Count 3 /MediaBox [0 0 595 842] /Resources 3 0 R >>",
        3: "<< /Font << /F1 7 0 R /Drawn 90 0 R /Lent 92 0 R >> /XObject << /Im1 11 0 R /Im2 12 0 R /Im3 13 0 R /Fm2 14 0 R >> >>",
        4: "<< /Type /Page /Parent 2 0 R /Contents 8 0 R /StructParents 0 /Annots [31 0 R 50 0 R 51 0 R 52 0 R] >>",
        5: "<< /Type /Page /Parent 2 0 R /Contents 9 0 R /StructParents 1 /Annots [32 0 R 53 0 R 54 0 R 55 0 R] /B [72 0 R] /Thumb 15 0 R /Metadata 16 0 R"
           " /PieceInfo << /App << /Private 17 0 R >> >> >>",
        6: "<< /Type /Page /Parent 2 0 R /Contents 10 0 R /StructParents 2 /Annots [33 0 R] /B [73 0 R] >>",
        7: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        14: stream("BT /F1 12 Tf 72 500 Td (SECRET drawing) Tj ET", kind("XObject", "Form", " /BBox [0 0 595 842] /Resources << /Font << /F1 7 0 R >> >>")),
        15: stream(("SECRET thumbnail" * 12)[:192], " /Width 8 /Height 8 /ColorSpace /DeviceRGB /BitsPerComponent 8"),
        16: stream("<x>SECRET description</x>", kind("Metadata", "XML")),
        17: stream("SECRET private data of the page"), 18: stream("SECRET private data of the document"),
        # bookmarks: under a page that goes, one that stays; and the other way round
        20: "<< /Type /Outlines /First 21 0 R /Last 25 0 R /Count 6 >>",
        21: "<< /Title (One) /Parent 20 0 R /Next 22 0 R /Dest [4 0 R /Fit] /First 26 0 R /Last 26 0 R /Count 1 >>",
        22: "<< /Title (SECRET chapter) /Parent 20 0 R /Prev 21 0 R /Next 24 0 R /Dest [5 0 R /Fit] /First 23 0 R /Last 23 0 R /Count 1 >>",
        23: "<< /Title (Three) /Parent 22 0 R /A << /S /GoTo /D (end) >> >>",
        24: "<< /Title (SECRET by name) /Parent 20 0 R /Prev 22 0 R /Next 25 0 R /Dest (SECRET place) >>",
        25: "<< /Title (Site) /Parent 20 0 R /Prev 24 0 R /A << /S /URI /URI (https://example.org/) >> >>",
        26: "<< /Title (SECRET part) /Parent 21 0 R /A << /S /GoTo /D /SECRET-old >> >>",
        # a form whose fields have one parent over the three pages, and the same form in XFA
        30: "<< /Fields [34 0 R] /CO [31 0 R 32 0 R] /DR << /Font << /Helv 7 0 R >> >> /DA (/Helv 0 Tf 0 g) /XFA 38 0 R >>",
        34: "<< /T (form) /Kids [31 0 R 32 0 R 33 0 R] >>", 38: stream("<data>SECRET answer</data>"),
        # tags: a section over pages 1 and 2 with a paragraph across them, page 3 on its own
        40: "<< /Type /StructTreeRoot /K 41 0 R /ParentTree 49 0 R /IDTree << /Names [(SECRET id) 45 0 R (three) 47 0 R] >> >>",
        41: "<< /Type /StructElem /S /Document /P 40 0 R /K [42 0 R 45 0 R 47 0 R] >>",
        42: "<< /Type /StructElem /S /Sect /P 41 0 R /T (SECRET section) /K [43 0 R 44 0 R] >>",
        43: "<< /Type /StructElem /S /P /P 42 0 R /Pg 4 0 R /ActualText (SECRET text over two pages) /K [0 << /Type /MCR /Pg 5 0 R /MCID 0 >>] >>",
        44: "<< /Type /StructElem /S /Figure /P 42 0 R /Pg 5 0 R /Alt (SECRET picture) /K 1 >>",
        45: "<< /Type /StructElem /S /Annot /P 41 0 R /ID (SECRET id) /Alt (SECRET note) /K << /Type /OBJR /Pg 5 0 R /Obj 53 0 R >> >>",
        47: "<< /Type /StructElem /S /P /P 41 0 R /Pg 6 0 R /ID (three) /Alt (Page three) /K [0 1] >>",
        49: "<< /Nums [0 [43 0 R 43 0 R] 1 [43 0 R 44 0 R] 2 [47 0 R 47 0 R] 9 45 0 R] >>",
        # page 1 mentions page 2: two links, and a button that hides its note
        50: "<< /Type /Annot /Subtype /Link /Rect [72 300 200 320] /Dest [5 0 R /Fit] >>",
        51: "<< /Type /Annot /Subtype /Link /Rect [72 330 200 350] /A << /S /GoTo /D (SECRET place) >> >>",
        52: "<< /Type /Annot /Subtype /Link /Rect [72 360 200 380] /A << /S /Hide /T [53 0 R] >> >>",
        53: "<< /Type /Annot /Subtype /Text /Rect [400 700 420 720] /P 5 0 R /Contents (SECRET note) /StructParent 9 >>",
        54: "<< /Type /Annot /Subtype /FileAttachment /Rect [400 600 420 620] /P 5 0 R /FS 62 0 R /Contents (SECRET file) >>",
        55: "<< /Type /Annot /Subtype /FileAttachment /Rect [400 500 420 520] /P 5 0 R /FS << /Type /Filespec /F (SECRET too.txt) /EF << /F 64 0 R >> >> >>",
        61: stream("KEPT FILE", " /Type /EmbeddedFile"),
        62: "<< /Type /Filespec /F (SECRET.txt) /EF << /F 63 0 R >> >>", 63: stream("SECRET file", " /Type /EmbeddedFile"),
        64: stream("SECRET file too", " /Type /EmbeddedFile"),
        70: "<< /Type /Thread /F 72 0 R /I << /Title (SECRET thread) >> >>",
        72: "<< /Type /Bead /T 70 0 R /N 73 0 R /V 73 0 R /P 5 0 R /R [0 0 9 9] >>", 73: "<< /Type /Bead /T 70 0 R /N 72 0 R /V 72 0 R /P 6 0 R /R [0 0 9 9] >>",
        # Illustrator and InDesign put a picture of the first page here
        80: stream('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about=""'
                   ' xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:xmpGImg="http://ns.adobe.com/xap/1.0/g/img/">'
                   '<dc:title><rdf:Alt><rdf:li xml:lang="x-default">Kept title</rdf:li></rdf:Alt></dc:title><xmp:Thumbnails><rdf:Alt><rdf:li rdf:parseType="Resource">'
                   '<xmpGImg:image>SECRET</xmpGImg:image></rdf:li></rdf:Alt></xmp:Thumbnails></rdf:Description></rdf:RDF></x:xmpmeta>', kind("Metadata", "XML")),
        # a font drawn by the document: its letter uses a font of the page without saying so
        90: "<< /Type /Font /Subtype /Type3 /FontBBox [0 0 1000 1000] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << /a 91 0 R >>"
            " /Encoding << /Type /Encoding /Differences [97 /a] >> /FirstChar 97 /LastChar 97 /Widths [1000] >>",
        91: stream("1000 0 d0 BT /Lent 1000 Tf (L) Tj ET"), 92: "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
        95: "<< /Title (Kept title) /Author (Kept author) >>",
    }
    for i, word in enumerate(["ONE", "SECRET", "THREE"]):
        more = " /Fm2 Do" if i == 1 else " BT /Drawn 24 Tf 300 720 Td (a) Tj ET"
        o[8 + i] = stream(f"/P << /MCID 0 >> BDC BT /F1 24 Tf 72 720 Td ({word}) Tj ET EMC /Figure << /MCID 1 >> BDC q 60 0 0 60 72 600 cm /Im{i + 1} Do Q EMC{more}")
        o[11 + i] = stream((f"{word} picture " * 20)[:192], kind("XObject", "Image", " /Width 8 /Height 8 /ColorSpace /DeviceRGB /BitsPerComponent 8"))
        o[31 + i] = (f"<< /Type /Annot /Subtype /Widget /FT /Tx /Parent 34 0 R /T ({word} field) /V ({word} answer) /P {4 + i} 0 R /Rect [72 400 300 420]"
                     f" /DA (/Helv 12 Tf 0 g) /AP << /N {35 + i} 0 R >> >>")
        o[35 + i] = stream(f"/Tx BMC BT /Helv 12 Tf 2 4 Td ({word} answer) Tj ET EMC", kind("XObject", "Form", " /BBox [0 0 228 20] /Resources << /Font << /Helv 7 0 R >> >>"))
    return write(o, trailer=" /Info 95 0 R")


open(p("three-pages.pdf"), "wb").write(pdf("Hello from the test", 3))
open(p("one-page.pdf"), "wb").write(pdf("Second file", 1))
open(p("secret-page.pdf"), "wb").write(secret_page(lambda objs, trailer: assemble(objs, "1.7", trailer)))
open(p("secret-packed.pdf"), "wb").write(secret_page(packed))

# A scan: a picture of text, for OCR.
scan = Image.new("RGB", (1000, 300), "white")
from PIL import ImageFont
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 64)
except OSError:
    font = ImageFont.load_default(size=64)
ImageDraw.Draw(scan).text((40, 100), "Hello scanner 2026", fill="black", font=font)
scan.save(p("scan.png"))
open(p("scan.heic"), "wb").write(heic(scan.convert("RGB"), quality=80))

# Three pages in one TIFF, compressed in a way that Tesseract does not read.
sheets = [Image.new("L", (1000, 300), "white") for _ in range(3)]
for sheet, word in zip(sheets, ("First", "Second", "Third")):
    ImageDraw.Draw(sheet).text((40, 100), f"{word} sheet scanned", fill="black", font=font)
sheets[0].save(p("scan-3-pages.tiff"), save_all=True, append_images=sheets[1:], compression="tiff_adobe_deflate")

open(p("notes.md"), "w").write("# Title\n\nSome *Markdown* with a [link](https://example.com).\n\n| a | b |\n|---|---|\n| 1 | 2 |\n")
open(p("letter.rtf"), "w").write(r"{\rtf1\ansi{\fonttbl\f0 Helvetica;}\f0\fs24 Hello \b RTF\b0  world.\par}")

# Minimal DOCX.
with zipfile.ZipFile(p("letter.docx"), "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
    z.writestr("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
    z.writestr("word/document.xml", '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello DOCX</w:t></w:r></w:p></w:body></w:document>')
# The same, cut in the middle, then with bytes changed in _rels/.rels.
letter = open(p("letter.docx"), "rb").read()
open(p("cut.docx"), "wb").write(letter[: len(letter) // 2])
rels = letter.index(b"_rels/.rels") + 40
open(p("damaged.docx"), "wb").write(letter[:rels] + b"\x55" * 20 + letter[rels + 20 :])

# Media: 3 s VP9 video with a tone (Chromium has no H.264), a WAV and an MP3.
ff = ["ffmpeg", "-y", "-loglevel", "error"]
subprocess.run(ff + ["-f", "lavfi", "-i", "testsrc=size=320x240:rate=15:duration=3", "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
                     "-c:v", "libvpx-vp9", "-b:v", "200k", "-c:a", "libopus", "-shortest", p("clip.webm")], check=True)
subprocess.run(ff + ["-f", "lavfi", "-i", "sine=frequency=440:duration=4", "-af", "volume=0.1", p("quiet.wav")], check=True)
subprocess.run(ff + ["-i", p("quiet.wav"), "-b:a", "96k", p("quiet.mp3")], check=True)
# A video without sound.
subprocess.run(ff + ["-f", "lavfi", "-i", "testsrc=size=160x90:rate=5:duration=1", "-c:v", "libvpx-vp9", "-b:v", "50k", p("mute.webm")], check=True)
# speech-late.ogg is not made here: it is the site's own German voice (Read a text aloud, Thorsten,
# CC0): "Guten Tag und willkommen. Dieses Werkzeug schreibt eine Aufnahme direkt im Browser auf. Der
# Termin ist am vierundzwanzigsten Dezember um halb drei in Trier.", after 12 s of silence, in Opus.
print("fixtures:", sorted(os.listdir(OUT)))
