"""Writes HEIC files built like an iPhone's: tiles of 512 px in a grid, Display P3 profile, a quarter turn told
twice (irot and EXIF), GPS position, a small thumbnail, and an HDR gain map as an auxiliary picture.
Used by make-fixtures.py. Needs pillow-heif."""
import io, struct
import pillow_heif
from PIL import Image

def boxes(b, at, end):
    while at + 8 <= end:
        size, typ = struct.unpack('>I4s', b[at:at+8]); h = 8
        if size == 1: size = struct.unpack('>Q', b[at+8:at+16])[0]; h = 16
        if size == 0: size = end - at
        yield typ, at + h, at + size
        at += size

def hevc(img, quality=70, chroma='420'):
    """hvcC box and coded picture of one image."""
    f = io.BytesIO()
    pillow_heif.from_pillow(img).save(f, quality=quality, chroma=chroma, save_nclx_profile=False)
    b = f.getvalue()
    top = {t: (s, e) for t, s, e in boxes(b, 0, len(b))}
    s, e = top[b'meta']
    inner = {t: (s2, e2) for t, s2, e2 in boxes(b, s + 4, e)}
    s, e = inner[b'iprp']
    ipco = next((s2, e2) for t, s2, e2 in boxes(b, s, e) if t == b'ipco')
    hv = next(b[s2-8:e2] for t, s2, e2 in boxes(b, *ipco) if t == b'hvcC')
    s, e = inner[b'iloc']
    v = b[s]; sizes = b[s+4]; bs = b[s+5]
    at = s + 6; n = struct.unpack('>H', b[at:at+2])[0]; at += 2
    out = []
    for _ in range(n):
        at += 2 + (2 if v in (1, 2) else 0) + 2
        base = int.from_bytes(b[at:at+(bs >> 4)], 'big'); at += bs >> 4
        k = struct.unpack('>H', b[at:at+2])[0]; at += 2
        data = b''
        for _ in range(k):
            at += (bs & 15) if v in (1, 2) else 0
            off = int.from_bytes(b[at:at+(sizes >> 4)], 'big'); at += sizes >> 4
            ln = int.from_bytes(b[at:at+(sizes & 15)], 'big'); at += sizes & 15
            data += b[base+off:base+off+ln]
        out.append(data)
    return hv, out[0]

def box(t, *parts): d = b''.join(parts); return struct.pack('>I4s', 8 + len(d), t) + d
def full(t, version, flags, *parts): return box(t, struct.pack('>I', version << 24 | flags), *parts)

def heic(img, icc=None, turn=0, orientation=None, gps=True, quality=70, tile=512, gain=True, thumb=True):
    """img: as the sensor saw it (before the turn). turn: quarter turns counter-clockwise (irot)."""
    w, h = img.size
    cols, rows = -(-w // tile), -(-h // tile)
    tiles, hv = [], None
    for r in range(rows):
        for c in range(cols):
            part = Image.new('RGB', (tile, tile)); part.paste(img.crop((c*tile, r*tile, min(w, (c+1)*tile), min(h, (r+1)*tile))))
            hv, data = hevc(part, quality); tiles.append(data)
    items, props, assoc, refs = [], [], {}, []   # items: id, type, data, hidden
    def prop(b):
        props.append(b); return len(props)
    p_hv = prop(hv); p_tile = prop(full(b'ispe', 0, 0, struct.pack('>II', tile, tile)))
    p_all = prop(full(b'ispe', 0, 0, struct.pack('>II', w, h))); p_pixi = prop(full(b'pixi', 0, 0, bytes([3, 8, 8, 8])))
    p_col = prop(box(b'colr', b'prof', icc) if icc else box(b'colr', b'nclx', struct.pack('>HHHB', 1, 13, 6, 0x80)))
    for i, d in enumerate(tiles): items.append((i + 1, b'hvc1', d, True)); assoc[i + 1] = [p_hv | 0x80, p_tile, p_col]
    grid = len(tiles) + 1
    items.append((grid, b'grid', None, False))
    assoc[grid] = [p_all, p_pixi, p_col] + ([prop(box(b'irot', bytes([turn & 3]))) | 0x80] if turn else [])
    refs.append((b'dimg', grid, list(range(1, grid))))
    nid = grid + 1
    if thumb:
        t = img.resize((320, 240)); hvt, data = hevc(t, 50)
        items.append((nid, b'hvc1', data, False)); assoc[nid] = [prop(hvt) | 0x80, prop(full(b'ispe', 0, 0, struct.pack('>II', 320, 240)))] + ([assoc[grid][-1]] if turn else [])
        refs.append((b'thmb', nid, [grid])); nid += 1
    if gain:
        g = img.convert('L').resize((w // 2 // 2 * 2, h // 2 // 2 * 2)).convert('RGB').resize((512, 384)); hvg, data = hevc(g, 50)
        items.append((nid, b'hvc1', data, True))
        assoc[nid] = [prop(hvg) | 0x80, prop(full(b'ispe', 0, 0, struct.pack('>II', 512, 384))), prop(full(b'auxC', 0, 0, b'urn:com:apple:photo:2020:aux:hdrgainmap\0')) | 0x80]
        refs.append((b'auxl', nid, [grid])); nid += 1
    ex = Image.Exif(); ex[271], ex[272] = 'Apple', 'iPhone 15 Pro'
    ex[274] = orientation or {0: 1, 1: 8, 2: 3, 3: 6}[turn & 3]
    ex.get_ifd(0x8769)[36867] = '2026:07:14 18:30:00'
    if gps:
        g = ex.get_ifd(0x8825); g[1], g[2], g[3], g[4] = 'N', (49.0, 36.0, 40.0), 'E', (6.0, 7.0, 48.0)
    raw = ex.tobytes(); raw = raw if raw.startswith(b'Exif\0\0') else b'Exif\0\0' + raw
    items.append((nid, b'Exif', struct.pack('>I', 6) + raw, True)); assoc[nid] = []; refs.append((b'cdsc', nid, [grid])); nid += 1
    xmp = b'<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></x:xmpmeta>'
    items.append((nid, b'mime', xmp, True)); assoc[nid] = []; refs.append((b'cdsc', nid, [grid])); nid += 1
    idat = bytes([0, 0, rows - 1, cols - 1]) + struct.pack('>HH', w, h)
    infe = [full(b'infe', 2, int(hidden), struct.pack('>HH', i, 0), t, b'\0' + (b'application/rdf+xml\0' if t == b'mime' else b'')) for i, t, _, hidden in items]
    ipma = full(b'ipma', 0, 0, struct.pack('>I', sum(1 for i in assoc if assoc[i])), *[struct.pack('>HB', i, len(a)) + bytes(a) for i, a in sorted(assoc.items()) if a])
    iref = full(b'iref', 0, 0, *[box(t, struct.pack('>HH', a, len(to)), struct.pack('>%dH' % len(to), *to)) for t, a, to in refs])
    ftyp = box(b'ftyp', b'heic', struct.pack('>I', 0), b'mif1', b'MiHB', b'miaf', b'MiHE', b'heic')
    def meta(offset):
        at, rows_ = offset, []
        for i, t, d, _ in items:
            if d is None: rows_.append(struct.pack('>HHHHII', i, 1, 0, 1, 0, 8))
            else: rows_.append(struct.pack('>HHHHII', i, 0, 0, 1, at, len(d))); at += len(d)
        iloc = full(b'iloc', 1, 0, bytes([0x44, 0]), struct.pack('>H', len(items)), *rows_)
        return full(b'meta', 0, 0, full(b'hdlr', 0, 0, b'\0'*4 + b'pict' + b'\0'*13), full(b'pitm', 0, 0, struct.pack('>H', grid)), full(b'iinf', 0, 0, struct.pack('>H', len(items)), *infe), iref, box(b'iprp', box(b'ipco', *props), ipma), box(b'idat', idat), iloc)
    m = meta(0); m = meta(len(ftyp) + len(m) + 8)
    return ftyp + m + box(b'mdat', *[d for _, _, d, _ in items if d is not None])
