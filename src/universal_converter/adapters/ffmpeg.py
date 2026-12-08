"""FFmpeg adapter: video, audio, animated GIF and audio extraction."""

from __future__ import annotations

import json
from dataclasses import dataclass, field

from universal_converter.adapters.base import Adapter, ConversionError, Step, StepGenerator, Task
from universal_converter.formats import Family
from universal_converter.presets import (
    AAC_BITRATE,
    FLAC_LEVEL,
    GIF_FPS,
    GIF_WIDTH,
    MP3_VBR,
    MPEG4_QSCALE,
    OPUS_BITRATE,
    VORBIS_Q,
    VP9_CPU_USED,
    VP9_CRF,
    X264_CRF,
    X264_PRESET,
    ConversionSettings,
    Quality,
)

PROBE_TIMEOUT = 60

# Codecs each container accepts as-is: a container change with these codecs is a
# lossless remux (stream copy) instead of a re-encode.
REMUX_VIDEO = {
    "mp4": {"h264", "hevc", "av1", "mpeg4"},
    "mov": {"h264", "hevc", "mpeg4", "prores", "mjpeg"},
    "mkv": {"h264", "hevc", "av1", "vp8", "vp9", "mpeg4", "mpeg2video", "theora"},
    "webm": {"vp8", "vp9", "av1"},
    "avi": {"mpeg4", "msmpeg4v3", "mjpeg"},
}
REMUX_AUDIO = {
    "mp4": {"aac", "mp3", "ac3", "eac3", "opus", "alac", "flac"},
    "mov": {"aac", "mp3", "ac3", "alac", "pcm_s16le", "pcm_s24le"},
    "mkv": {"aac", "mp3", "ac3", "eac3", "opus", "vorbis", "flac", "dts", "truehd", "pcm_s16le"},
    "webm": {"opus", "vorbis"},
    "avi": {"mp3", "ac3", "pcm_s16le"},
}


@dataclass
class MediaInfo:
    duration: float | None = None
    video_codec: str | None = None
    audio_codec: str | None = None
    width: int | None = None
    height: int | None = None
    audio_channels: int | None = None
    streams: list[dict] = field(default_factory=list)

    @property
    def has_video(self) -> bool:
        return self.video_codec is not None

    @property
    def has_audio(self) -> bool:
        return self.audio_codec is not None


def parse_probe(text: str) -> MediaInfo:
    """Parse ``ffprobe -print_format json -show_format -show_streams`` output."""
    try:
        data = json.loads(text or "{}")
    except json.JSONDecodeError as exc:
        raise ConversionError("Cannot read the media file information.") from exc
    info = MediaInfo(streams=data.get("streams", []))
    try:
        dur = float(data.get("format", {}).get("duration", "nan"))
        info.duration = dur if dur > 0 else None
    except (TypeError, ValueError):
        info.duration = None
    for st in info.streams:
        kind = st.get("codec_type")
        attached = st.get("disposition", {}).get("attached_pic") == 1
        if kind == "video" and info.video_codec is None and not attached:
            info.video_codec = st.get("codec_name", "unknown")
            info.width = st.get("width")
            info.height = st.get("height")
        elif kind == "audio" and info.audio_codec is None:
            info.audio_codec = st.get("codec_name", "unknown")
            info.audio_channels = st.get("channels")
    if info.duration is None:
        for st in info.streams:
            try:
                dur = float(st.get("duration", "nan"))
            except (TypeError, ValueError):
                continue
            if dur > 0:
                info.duration = dur
                break
    return info


def progress_parser(duration: float | None):
    """Return a function turning ``-progress`` lines into a 0..1 fraction."""

    def parse(line: str) -> float | None:
        key, _, value = line.strip().partition("=")
        if key == "progress" and value == "end":
            return 1.0
        if key in ("out_time_us", "out_time_ms") and duration:
            try:
                seconds = int(value) / 1_000_000
            except ValueError:
                return None
            return max(0.0, min(1.0, seconds / duration))
        return None

    return parse


def scale_filter(max_edge: int | None) -> str:
    """Scale filter limiting the longest edge, always producing even dimensions."""
    if max_edge is None:
        return "scale=trunc(iw/2)*2:trunc(ih/2)*2"
    e = max_edge
    return (
        f"scale='if(gte(iw,ih),trunc(min({e},iw)/2)*2,-2)'"
        f":'if(gte(iw,ih),-2,trunc(min({e},ih)/2)*2)'"
    )


def gif_filter(settings: ConversionSettings) -> str:
    width = settings.max_edge or GIF_WIDTH[settings.quality]
    fps = GIF_FPS[settings.quality]
    return (
        f"fps={fps},scale='min({width},iw)':-1:flags=lanczos,split[a][b];"
        "[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5"
    )


def audio_codec_args(fmt_id: str, settings: ConversionSettings, channels: int | None) -> list[str]:
    q = settings.quality
    if fmt_id == "mp3":
        args = ["-c:a", "libmp3lame", "-q:a", str(MP3_VBR[q])]
        if channels and channels > 2:
            args += ["-ac", "2"]
        return args
    if fmt_id == "wav":
        return ["-c:a", "pcm_s16le"]
    if fmt_id == "aac":
        return ["-c:a", "aac", "-b:a", AAC_BITRATE[q]]
    if fmt_id == "flac":
        return ["-c:a", "flac", "-compression_level", str(FLAC_LEVEL[settings.compression])]
    if fmt_id == "ogg":
        return ["-c:a", "libvorbis", "-q:a", str(VORBIS_Q[q])]
    raise ConversionError(f"Unsupported audio format: {fmt_id}")


def can_remux(task: Task, info: MediaInfo) -> bool:
    """True when the streams can be copied into the new container without re-encoding."""
    out = task.output_fmt.id
    s = task.settings
    if task.input_fmt.id == out or out not in REMUX_VIDEO:
        return False
    if s.quality != Quality.HIGH or s.max_edge is not None or not info.has_video:
        return False
    if info.video_codec not in REMUX_VIDEO[out]:
        return False
    return not info.has_audio or info.audio_codec in REMUX_AUDIO[out]


def video_codec_args(task: Task, info: MediaInfo) -> list[str]:
    s = task.settings
    out = task.output_fmt.id
    if out == "agif":
        return ["-map", "0:v:0", "-an", "-sn", "-dn", "-vf", gif_filter(s), "-loop", "0"]

    maps = ["-map", "0:v:0", "-map", "0:a:0?", "-sn", "-dn"]
    if can_remux(task, info):
        return [*maps, "-c", "copy"]

    vf = ["-vf", scale_filter(s.max_edge)]
    if out in ("mp4", "mov", "mkv"):
        args = [
            *maps,
            "-c:v", "libx264",
            "-preset", X264_PRESET[s.compression],
            "-crf", str(X264_CRF[s.quality]),
            "-pix_fmt", "yuv420p",
            *vf,
            "-c:a", "aac", "-b:a", AAC_BITRATE[s.quality],
        ]  # fmt: skip
        if out in ("mp4", "mov"):
            args += ["-movflags", "+faststart"]
        return args
    if out == "webm":
        return [
            *maps,
            "-c:v", "libvpx-vp9",
            "-crf", str(VP9_CRF[s.quality]), "-b:v", "0",
            "-deadline", "good", "-cpu-used", str(VP9_CPU_USED[s.compression]),
            "-row-mt", "1",
            "-pix_fmt", "yuv420p",
            *vf,
            "-c:a", "libopus", "-b:a", OPUS_BITRATE[s.quality],
        ]  # fmt: skip
    if out == "avi":
        return [
            *maps,
            "-c:v", "mpeg4", "-vtag", "xvid", "-q:v", str(MPEG4_QSCALE[s.quality]),
            "-pix_fmt", "yuv420p",
            *vf,
            "-c:a", "libmp3lame", "-q:a", str(MP3_VBR[s.quality]),
        ]  # fmt: skip
    raise ConversionError(f"Unsupported video format: {out}")


class FFmpegAdapter(Adapter):
    name = "ffmpeg"
    tools = ("ffmpeg", "ffprobe")

    def pool(self, task: Task) -> str:
        return "ffmpeg-audio" if task.output_fmt.family is Family.AUDIO else "ffmpeg-video"

    def probe_args(self, task: Task) -> list[str]:
        return [
            "-v", "error", "-print_format", "json", "-show_format", "-show_streams",
            str(task.source),
        ]  # fmt: skip

    def build_command(self, task: Task, info: MediaInfo) -> list[str]:
        out_family = task.output_fmt.family
        if out_family is Family.AUDIO:
            if not info.has_audio:
                raise ConversionError("This file has no audio track.")
            codec = audio_codec_args(task.output_fmt.id, task.settings, info.audio_channels)
            opts = ["-map", "0:a:0", "-vn", "-sn", "-dn", *codec]
        else:
            if not info.has_video:
                raise ConversionError("This file has no video track.")
            opts = video_codec_args(task, info)
        return [
            "-hide_banner", "-nostdin", "-y",
            "-i", str(task.source),
            *opts,
            "-progress", "pipe:1", "-nostats",
            str(task.part),
        ]  # fmt: skip

    def parse_progress(self, duration: float | None):
        return progress_parser(duration)

    def run(self, task: Task) -> StepGenerator:
        result = yield Step(
            "ffprobe", self.probe_args(task), timeout=PROBE_TIMEOUT, label="Reading"
        )
        if not result.ok:
            self.check_result(result, "Reading the file")
        info = parse_probe(result.stdout)
        result = yield Step(
            "ffmpeg",
            self.build_command(task, info),
            progress=self.parse_progress(info.duration),
            label="Converting",
        )
        self.check_result(result, "FFmpeg")
        self.validate_output(task)
