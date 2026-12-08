"""User-facing conversion settings and the values they map to for each engine."""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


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


QUALITY_LABELS = {
    Quality.HIGH: "High",
    Quality.MEDIUM: "Medium",
    Quality.SMALL: "Small file",
}

RESOLUTION_LABELS = {
    Resolution.ORIGINAL: "Original",
    Resolution.R2160: "4K (max 3840 px)",
    Resolution.R1080: "1080p (max 1920 px)",
    Resolution.R720: "720p (max 1280 px)",
    Resolution.R480: "480p (max 854 px)",
}

COMPRESSION_LABELS = {
    Compression.FAST: "Fast",
    Compression.BALANCED: "Balanced",
    Compression.MAXIMUM: "Maximum (slower)",
}

# Rendering resolution of PDF pages turned into images (dots per inch).
PDF_DPI_CHOICES = (72, 150, 300, 600)
PDF_DPI_LABELS = {
    72: "72 DPI (screen, small)",
    150: "150 DPI (standard)",
    300: "300 DPI (print)",
    600: "600 DPI (high detail, large)",
}
DEFAULT_PDF_DPI = 150

# Longest edge in pixels for each resolution preset (video and images).
MAX_EDGE = {
    Resolution.R2160: 3840,
    Resolution.R1080: 1920,
    Resolution.R720: 1280,
    Resolution.R480: 854,
}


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

# Video: x264 CRF, VP9 CRF, MPEG-4 Part 2 qscale (AVI).
X264_CRF = {Quality.HIGH: 18, Quality.MEDIUM: 23, Quality.SMALL: 28}
VP9_CRF = {Quality.HIGH: 28, Quality.MEDIUM: 33, Quality.SMALL: 40}
MPEG4_QSCALE = {Quality.HIGH: 2, Quality.MEDIUM: 4, Quality.SMALL: 7}
X264_PRESET = {
    Compression.FAST: "veryfast",
    Compression.BALANCED: "medium",
    Compression.MAXIMUM: "slow",
}
# Hardware H.264 encoders: constant-quality values close to the x264 CRF above, and
# the speed preset for each Compression choice.
NVENC_CQ = {Quality.HIGH: 19, Quality.MEDIUM: 24, Quality.SMALL: 29}
NVENC_PRESET = {Compression.FAST: "p2", Compression.BALANCED: "p5", Compression.MAXIMUM: "p7"}
QSV_QUALITY = {Quality.HIGH: 20, Quality.MEDIUM: 25, Quality.SMALL: 30}
QSV_PRESET = {
    Compression.FAST: "veryfast",
    Compression.BALANCED: "medium",
    Compression.MAXIMUM: "veryslow",
}
AMF_QP = {Quality.HIGH: 20, Quality.MEDIUM: 24, Quality.SMALL: 29}
AMF_QUALITY = {Compression.FAST: "speed", Compression.BALANCED: "balanced",
               Compression.MAXIMUM: "quality"}  # fmt: skip
VP9_CPU_USED = {Compression.FAST: 5, Compression.BALANCED: 3, Compression.MAXIMUM: 1}

# Animated GIF: frames per second and default width (when resolution is Original).
GIF_FPS = {Quality.HIGH: 15, Quality.MEDIUM: 12, Quality.SMALL: 10}
GIF_WIDTH = {Quality.HIGH: 640, Quality.MEDIUM: 480, Quality.SMALL: 320}

# Audio.
AAC_BITRATE = {Quality.HIGH: "256k", Quality.MEDIUM: "192k", Quality.SMALL: "128k"}
MP3_VBR = {Quality.HIGH: 0, Quality.MEDIUM: 2, Quality.SMALL: 5}
VORBIS_Q = {Quality.HIGH: 7, Quality.MEDIUM: 5, Quality.SMALL: 3}
OPUS_BITRATE = {Quality.HIGH: "160k", Quality.MEDIUM: "128k", Quality.SMALL: "96k"}
FLAC_LEVEL = {Compression.FAST: 3, Compression.BALANCED: 5, Compression.MAXIMUM: 8}

# Images.
IMAGE_QUALITY = {Quality.HIGH: 95, Quality.MEDIUM: 85, Quality.SMALL: 70}
PNG_LEVEL = {Compression.FAST: 3, Compression.BALANCED: 6, Compression.MAXIMUM: 9}
WEBP_METHOD = {Compression.FAST: 2, Compression.BALANCED: 4, Compression.MAXIMUM: 6}
TIFF_COMPRESS = {Compression.FAST: "LZW", Compression.BALANCED: "Zip", Compression.MAXIMUM: "Zip"}

# PDF pages to images (Poppler pdftoppm).
PDF_TIFF_COMPRESS = {
    Compression.FAST: "lzw",
    Compression.BALANCED: "deflate",
    Compression.MAXIMUM: "deflate",
}

# Compress PDF (Ghostscript -dPDFSETTINGS): High keeps print quality (300 dpi images),
# Medium is the "ebook" preset (150 dpi), Small file the "screen" preset (72 dpi).
GS_PDFSETTINGS = {Quality.HIGH: "/printer", Quality.MEDIUM: "/ebook", Quality.SMALL: "/screen"}
