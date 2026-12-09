"""User-facing conversion settings and the values they map to for each engine."""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from universal_converter import spec


class Quality(StrEnum):
    HIGH = "high"
    MEDIUM = "medium"
    SMALL = "small"


class Resolution(StrEnum):
    ORIGINAL = "original"
    R2160 = "2160p"
    R1080 = "1080p"
    R720 = "720p"
    R480 = "480p"


class Compression(StrEnum):
    FAST = "fast"
    BALANCED = "balanced"
    MAXIMUM = "maximum"


_SETTINGS = spec.load("settings")


def _labels(enum: type[StrEnum], key: str) -> dict:
    return {enum(o["id"]): o["label"] for o in _SETTINGS[key]["options"]}


def _values(enum: type[StrEnum], key: str) -> dict:
    return {enum(k): v for k, v in _SETTINGS["engine_values"][key].items()}


QUALITY_LABELS = _labels(Quality, "quality")
RESOLUTION_LABELS = _labels(Resolution, "resolution")
COMPRESSION_LABELS = _labels(Compression, "compression")

# Rendering resolution of PDF pages turned into images (dots per inch).
PDF_DPI_CHOICES = tuple(o["id"] for o in _SETTINGS["pdf_dpi"]["options"])
PDF_DPI_LABELS = {o["id"]: o["label"] for o in _SETTINGS["pdf_dpi"]["options"]}
DEFAULT_PDF_DPI = _SETTINGS["pdf_dpi"]["default"]

# Longest edge in pixels for each resolution preset (video and images).
MAX_EDGE = {Resolution(k): v for k, v in _SETTINGS["max_edge"].items()}


def parse_time(text: str) -> float | None:
    """Parse a trim time: ``""`` -> None, ``90``, ``1:30``, ``1:02:03.5`` -> seconds.

    Raises ValueError for anything else (negative, letters, minutes >= 60...).
    """
    text = text.strip().replace(",", ".")
    if not text:
        return None
    parts = text.split(":")
    if len(parts) > 3 or any(not p for p in parts):
        raise ValueError(text)
    try:
        values = [float(p) for p in parts]
    except ValueError:
        raise ValueError(text) from None
    if any(v < 0 for v in values) or any(v >= 60 for v in values[1:]):
        raise ValueError(text)
    if any(not p.replace(".", "", 1).isdigit() for p in parts) or "." in "".join(parts[:-1]):
        raise ValueError(text)  # only digits; decimals only on the seconds
    seconds = 0.0
    for v in values:
        seconds = seconds * 60 + v
    return seconds


def format_time(seconds: float | None) -> str:
    """Inverse of :func:`parse_time` (``75.5`` -> ``1:15.5``)."""
    if seconds is None:
        return ""
    whole = int(seconds)
    frac = round(seconds - whole, 3)
    h, rem = divmod(whole, 3600)
    m, s = divmod(rem, 60)
    sec = f"{s:02d}" + (f"{frac:.3f}".rstrip("0").lstrip("0") if frac else "")
    return f"{h}:{m:02d}:{sec}" if h else f"{m}:{sec}"


@dataclass(frozen=True)
class ConversionSettings:
    quality: Quality = Quality.MEDIUM
    resolution: Resolution = Resolution.ORIGINAL
    compression: Compression = Compression.BALANCED
    pdf_dpi: int = DEFAULT_PDF_DPI
    """Resolution used to turn PDF pages into images."""
    trim_start: float | None = None
    """Video/audio: start the output at this time (seconds); None = from the beginning."""
    trim_end: float | None = None
    """Video/audio: stop the output at this time of the source; None = to the end."""
    gpu: bool = True
    """Encode H.264 with the graphics card (NVENC, Quick Sync, AMF) when one works."""

    @property
    def trimmed(self) -> bool:
        return bool(self.trim_start) or self.trim_end is not None

    @property
    def max_edge(self) -> int | None:
        """Longest edge in pixels, or None to keep the original size."""
        return MAX_EDGE.get(self.resolution)

    def to_dict(self) -> dict[str, str | int | bool]:
        return {
            "quality": self.quality.value,
            "resolution": self.resolution.value,
            "compression": self.compression.value,
            "pdf_dpi": self.pdf_dpi,
            "gpu": self.gpu,
            # Trim times are per batch: never saved, so they cannot surprise later.
        }

    @classmethod
    def from_dict(cls, data: dict) -> ConversionSettings:
        def pick(enum, key, default):
            try:
                return enum(data.get(key, default))
            except ValueError:
                return default

        return cls(
            quality=pick(Quality, "quality", Quality.MEDIUM),
            resolution=pick(Resolution, "resolution", Resolution.ORIGINAL),
            compression=pick(Compression, "compression", Compression.BALANCED),
            pdf_dpi=dpi if (dpi := data.get("pdf_dpi")) in PDF_DPI_CHOICES else DEFAULT_PDF_DPI,
            gpu=data.get("gpu", True) is not False,
        )


# --------------------------------------------------------------------------- engine values

# Engine values for each setting, from spec/settings.json (the web version uses the same).
# Video: x264 CRF, VP9 CRF, MPEG-4 Part 2 qscale (AVI); hardware H.264 encoders
# (NVENC, Quick Sync, AMF) use constant-quality values close to the x264 CRF.
# Animated GIF: frames per second and default width (when resolution is Original).
# PDF pages to images: TIFF compression. Compress PDF: Ghostscript -dPDFSETTINGS.
X264_CRF = _values(Quality, "x264_crf")
VP9_CRF = _values(Quality, "vp9_crf")
MPEG4_QSCALE = _values(Quality, "mpeg4_qscale")
X264_PRESET = _values(Compression, "x264_preset")
NVENC_CQ = _values(Quality, "nvenc_cq")
NVENC_PRESET = _values(Compression, "nvenc_preset")
QSV_QUALITY = _values(Quality, "qsv_quality")
QSV_PRESET = _values(Compression, "qsv_preset")
AMF_QP = _values(Quality, "amf_qp")
AMF_QUALITY = _values(Compression, "amf_quality")
VP9_CPU_USED = _values(Compression, "vp9_cpu_used")
GIF_FPS = _values(Quality, "gif_fps")
GIF_WIDTH = _values(Quality, "gif_width")
AAC_BITRATE = _values(Quality, "aac_bitrate")
MP3_VBR = _values(Quality, "mp3_vbr")
VORBIS_Q = _values(Quality, "vorbis_q")
OPUS_BITRATE = _values(Quality, "opus_bitrate")
FLAC_LEVEL = _values(Compression, "flac_level")
IMAGE_QUALITY = _values(Quality, "image_quality")
PNG_LEVEL = _values(Compression, "png_level")
WEBP_METHOD = _values(Compression, "webp_method")
TIFF_COMPRESS = _values(Compression, "tiff_compress")
PDF_TIFF_COMPRESS = _values(Compression, "pdf_tiff_compress")
GS_PDFSETTINGS = _values(Quality, "gs_pdfsettings")
