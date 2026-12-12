import json
import os
import shutil
import subprocess
from pathlib import Path
from django.conf import settings


def ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None and shutil.which("ffprobe") is not None


def probe_duration(input_path: str) -> float:
    if not ffmpeg_available():
        return 15.0
    cmd = [
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "json", input_path,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    if res.returncode != 0:
        return 0.0
    try:
        data = json.loads(res.stdout)
        return float(data.get("format", {}).get("duration", 0.0))
    except (ValueError, TypeError):
        return 0.0


def process_video_assets(video_id: str, input_path: str) -> dict:
    """
    Transcodes vertical MP4 (720x1280 H.264/AAC), generates thumbnail,
    extracts audio WAV for AI speech moderation, and extracts 1fps keyframes.
    """
    work_dir = Path(settings.MEDIA_ROOT) / "processing" / str(video_id)
    frames_dir = work_dir / "frames"
    hls_dir = Path(settings.MEDIA_ROOT) / "videos" / "hls" / str(video_id)
    work_dir.mkdir(parents=True, exist_ok=True)
    frames_dir.mkdir(parents=True, exist_ok=True)
    hls_dir.mkdir(parents=True, exist_ok=True)

    thumb_path = Path(settings.MEDIA_ROOT) / "videos" / "thumbs" / f"{video_id}.jpg"
    thumb_path.parent.mkdir(parents=True, exist_ok=True)
    processed_mp4 = Path(settings.MEDIA_ROOT) / "videos" / "processed" / f"{video_id}.mp4"
    processed_mp4.parent.mkdir(parents=True, exist_ok=True)
    audio_wav = work_dir / "audio.wav"
    hls_playlist = hls_dir / "index.m3u8"

    if not ffmpeg_available():
        return {
            "duration": 15.0,
            "processed_rel": "",
            "thumb_rel": "",
            "hls_url": "",
            "audio_path": "",
            "frame_paths": [],
        }

    duration = probe_duration(input_path)

    # 1. Transcode normalized vertical MP4 (faststart for mobile streaming)
    subprocess.run(
        [
            "ffmpeg", "-y", "-i", input_path,
            "-vf", "scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "24",
            "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
            str(processed_mp4),
        ],
        capture_output=True, timeout=180,
    )

    # 2. Generate HLS playlist for adaptive streaming
    subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(processed_mp4 if processed_mp4.exists() else input_path),
            "-codec:", "copy", "-start_number", "0",
            "-hls_time", "4", "-hls_list_size", "0", "-f", "hls",
            str(hls_playlist),
        ],
        capture_output=True, timeout=120,
    )

    # 3. Extract thumbnail at 1s
    subprocess.run(
        ["ffmpeg", "-y", "-i", input_path, "-ss", "00:00:01", "-vframes", "1", str(thumb_path)],
        capture_output=True, timeout=30,
    )

    # 4. Extract audio WAV (16kHz mono) for AI audio moderation
    subprocess.run(
        ["ffmpeg", "-y", "-i", input_path, "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1", str(audio_wav)],
        capture_output=True, timeout=60,
    )

    # 5. Extract keyframes (1 frame every 2 seconds, max 15 frames) for visual AI moderation
    subprocess.run(
        ["ffmpeg", "-y", "-i", input_path, "-vf", "fps=0.5", "-vframes", "15", str(frames_dir / "frame_%03d.jpg")],
        capture_output=True, timeout=60,
    )

    frame_paths = sorted(str(p) for p in frames_dir.glob("*.jpg"))
    return {
        "duration": duration,
        "processed_rel": f"videos/processed/{video_id}.mp4" if processed_mp4.exists() else "",
        "thumb_rel": f"videos/thumbs/{video_id}.jpg" if thumb_path.exists() else "",
        "hls_url": f"{settings.MEDIA_URL}videos/hls/{video_id}/index.m3u8" if hls_playlist.exists() else "",
        "audio_path": str(audio_wav) if audio_wav.exists() else "",
        "frame_paths": frame_paths,
    }
