"""FFmpeg adapter: video, audio, animated GIF and audio extraction.

Phase 3 options:

* **Trim**: ``settings.trim_start`` / ``trim_end`` (seconds of the source) cut every
  video, GIF and audio output of the batch. A trimmed file is always re-encoded (a
  stream copy could only cut at keyframes).
* **GPU encoding** (``settings.gpu``, on by default): H.264 outputs (MP4, MOV, MKV) use
  the first hardware encoder that works on this PC, NVIDIA NVENC, Intel Quick Sync or
  AMD AMF. Each is tried once per session with a tiny test encode (cached); if none
  works, or the GPU encode of a file fails, x264 on the CPU is used.
"""

from __future__ import annotations

import json
from collections.abc import Generator
from dataclasses import dataclass, field

from universal_converter.adapters.base import (
    Adapter,
    ConversionError,
    Step,
    StepGenerator,
    StepResult,
    Task,
)
from universal_converter.formats import Family
from universal_converter.presets import (
    AAC_BITRATE,
    AMF_QP,
    AMF_QUALITY,
    FLAC_LEVEL,
    GIF_FPS,
    GIF_WIDTH,
    MP3_VBR,
    MPEG4_QSCALE,
    NVENC_CQ,
    NVENC_PRESET,
    OPUS_BITRATE,
    QSV_PRESET,
    QSV_QUALITY,
    VORBIS_Q,
    VP9_CPU_USED,
    VP9_CRF,
    X264_CRF,
    X264_PRESET,
    ConversionSettings,
    Quality,
)

PROBE_TIMEOUT = 60
GPU_TEST_TIMEOUT = 30
SOFTWARE_H264 = "libx264"
H264_OUTPUTS = ("mp4", "mov", "mkv")

# Hardware H.264 encoders, in the order they are tried, with their display names.
HW_ENCODERS = {
    "h264_nvenc": "NVIDIA",
    "h264_qsv": "Intel Quick Sync",
    "h264_amf": "AMD",
}
# ffmpeg executable -> working hardware encoder (or None), found once per session.
_HW_CACHE: dict[str, str | None] = {}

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


def trim_window(task: Task, info: MediaInfo) -> tuple[float, float | None]:
    """(start, length) in seconds for the trim settings; length None = to the end."""
    s = task.settings
    start = s.trim_start or 0.0
    end = s.trim_end
    if end is not None and end <= start:
        raise ConversionError("The trim end time must be after the start time.")
    if info.duration is not None and start >= info.duration:
        raise ConversionError(
            f"The trim start ({start:g} s) is after the end of this file ({info.duration:.1f} s)."
        )
    if end is not None and info.duration is not None:
        end = min(end, info.duration)
    return start, (end - start) if end is not None else None


def output_duration(task: Task, info: MediaInfo) -> float | None:
    """Expected length of the output, for the progress bar."""
    start, length = trim_window(task, info)
    if length is not None:
        return length
    return info.duration - start if info.duration is not None else None


def h264_args(encoder: str, settings: ConversionSettings) -> list[str]:
    """Video codec options for libx264 or one of the hardware encoders."""
    q, c = settings.quality, settings.compression
    if encoder == "h264_nvenc":
        return [
            "-c:v", "h264_nvenc", "-preset", NVENC_PRESET[c], "-tune", "hq",
            "-rc", "vbr", "-cq", str(NVENC_CQ[q]), "-b:v", "0", "-pix_fmt", "yuv420p",
        ]  # fmt: skip
    if encoder == "h264_qsv":
        return [
            "-c:v", "h264_qsv", "-preset", QSV_PRESET[c],
            "-global_quality", str(QSV_QUALITY[q]), "-pix_fmt", "nv12",
        ]  # fmt: skip
    if encoder == "h264_amf":
        qp = str(AMF_QP[q])
        return [
            "-c:v", "h264_amf", "-quality", AMF_QUALITY[c],
            "-rc", "cqp", "-qp_i", qp, "-qp_p", qp, "-qp_b", qp, "-pix_fmt", "yuv420p",
        ]  # fmt: skip
    return [
        "-c:v", "libx264", "-preset", X264_PRESET[c], "-crf", str(X264_CRF[q]),
        "-pix_fmt", "yuv420p",
    ]  # fmt: skip


def gpu_test_args(encoder: str) -> list[str]:
    """A tiny encode that fails quickly when the encoder or its driver is missing."""
    pix = "nv12" if encoder == "h264_qsv" else "yuv420p"
    return [
        "-hide_banner", "-nostdin", "-v", "error",
        "-f", "lavfi", "-i", "color=c=black:s=640x360:r=25:d=0.4",
        "-frames:v", "10", "-c:v", encoder, "-pix_fmt", pix, "-f", "null", "-",
    ]  # fmt: skip


def uses_h264(task: Task, info: MediaInfo) -> bool:
    """True when the conversion encodes H.264 video (where a GPU encoder can help)."""
    return (
        task.output_fmt.family is not Family.AUDIO
        and task.output_fmt.id in H264_OUTPUTS
        and info.has_video
        and not can_remux(task, info)
    )


def can_remux(task: Task, info: MediaInfo) -> bool:
    """True when the streams can be copied into the new container without re-encoding."""
    out = task.output_fmt.id
    s = task.settings
    if task.input_fmt.id == out or out not in REMUX_VIDEO or s.trimmed:
        return False
    if s.quality != Quality.HIGH or s.max_edge is not None or not info.has_video:
        return False
    if info.video_codec not in REMUX_VIDEO[out]:
        return False
    return not info.has_audio or info.audio_codec in REMUX_AUDIO[out]


def video_codec_args(task: Task, info: MediaInfo, encoder: str = SOFTWARE_H264) -> list[str]:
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
            *h264_args(encoder, s),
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

    def build_command(self, task: Task, info: MediaInfo, encoder: str = SOFTWARE_H264) -> list[str]:
        out_family = task.output_fmt.family
        if out_family is Family.AUDIO:
            if not info.has_audio:
                raise ConversionError("This file has no audio track.")
            codec = audio_codec_args(task.output_fmt.id, task.settings, info.audio_channels)
            opts = ["-map", "0:a:0", "-vn", "-sn", "-dn", *codec]
        else:
            if not info.has_video:
                raise ConversionError("This file has no video track.")
            opts = video_codec_args(task, info, encoder)
        start, length = trim_window(task, info)
        seek = ["-ss", f"{start:.3f}"] if start > 0 else []
        limit = ["-t", f"{length:.3f}"] if length is not None else []
        return [
            "-hide_banner", "-nostdin", "-y",
            *seek,
            "-i", str(task.source),
            *opts,
            *limit,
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
        duration = output_duration(task, info)
        encoder = SOFTWARE_H264
        if task.settings.gpu and uses_h264(task, info):
            encoder = yield from self.find_gpu_encoder()
        hw = encoder != SOFTWARE_H264
        result = yield Step(
            "ffmpeg",
            self.build_command(task, info, encoder),
            progress=self.parse_progress(duration),
            label=f"Converting (GPU: {HW_ENCODERS[encoder]})" if hw else "Converting",
        )
        if hw and not result.ok and not result.timed_out:
            # Some files exceed what the GPU accepts (size, profile, busy sessions):
            # do this one on the CPU.
            task.part.unlink(missing_ok=True)
            result = yield Step(
                "ffmpeg",
                self.build_command(task, info, SOFTWARE_H264),
                progress=self.parse_progress(duration),
                label="Converting (CPU)",
            )
        self.check_result(result, "FFmpeg")
        self.validate_output(task)

    def find_gpu_encoder(self) -> Generator[Step, StepResult, str]:
        """First hardware H.264 encoder that works here, else libx264 (cached)."""
        key = " ".join(self.registry.command("ffmpeg") or ["ffmpeg"])
        if key not in _HW_CACHE:
            found = None
            for encoder in HW_ENCODERS:
                result = yield Step(
                    "ffmpeg",
                    gpu_test_args(encoder),
                    timeout=GPU_TEST_TIMEOUT,
                    label="Checking the graphics card",
                )
                if result.ok:
                    found = encoder
                    break
            _HW_CACHE[key] = found
        return _HW_CACHE[key] or SOFTWARE_H264
