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

# Longest edge in pixels for each resolution preset (video and images).
MAX_EDGE = {
    Resolution.R2160: 3840,
    Resolution.R1080: 1920,
    Resolution.R720: 1280,
    Resolution.R480: 854,
}


@dataclass(frozen=True)
class ConversionSettings:
    quality: Quality = Quality.MEDIUM
    resolution: Resolution = Resolution.ORIGINAL
    compression: Compression = Compression.BALANCED

    @property
    def max_edge(self) -> int | None:
        """Longest edge in pixels, or None to keep the original size."""
        return MAX_EDGE.get(self.resolution)

    def to_dict(self) -> dict[str, str]:
        return {
            "quality": self.quality.value,
            "resolution": self.resolution.value,
            "compression": self.compression.value,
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
