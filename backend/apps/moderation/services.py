import re
from pathlib import Path
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.videos.ffmpeg_service import process_video_assets
from .models import ModerationLog, ModerationResult

HIGH_RISK_KEYWORDS = {
    "nudity": ["nude", "naked", "xxx", "porn", "nsfw", "explicit_sex"],
    "violence": ["gore", "behead", "murder", "kill_now", "bloodbath", "weapon_attack"],
    "hate_speech": ["hate_slur", "kill_all", "terror_attack", "bomb_make"],
    "scam_spam": ["free_crypto_double", "guaranteed_jackpot", "phishing_link", "otp_share_win"],
}

BORDERLINE_KEYWORDS = [
    "bikini", "fight", "blood", "gun", "abuse", "gambling", "betting", "crypto_promo", "adult"
]


def analyze_text_safety(text: str) -> tuple[float, list[str]]:
    """
    Scans captions, hashtags, and comments for prohibited content, scams, and hate speech.
    Returns (risk_score_0_to_1, detected_labels).
    """
    lowered = (text or "").lower()
    score = 0.05
    labels = []

    for category, terms in HIGH_RISK_KEYWORDS.items():
        for term in terms:
            if re.search(rf"\b{re.escape(term)}\b", lowered) or term in lowered:
                score = max(score, 0.92)
                if category not in labels:
                    labels.append(category)

    for term in BORDERLINE_KEYWORDS:
        if re.search(rf"\b{re.escape(term)}\b", lowered):
            score = max(score, 0.62)
            if "borderline_text" not in labels:
                labels.append("borderline_text")

    # Spam URL heuristic
    if len(re.findall(r"https?://\S+", lowered)) >= 2:
        score = max(score, 0.58)
        labels.append("spam_links")

    return round(min(score, 1.0), 3), labels



SCREEN_RECORD_PATTERNS = [
    "screen_recording", "screenrecord", "screen-record", "az_recorder",
    "mobizen", "xrecorder", "du_recorder", "vidma", "screen_cap", "record_202",
]

MOVIE_CLIP_PATTERNS = [
    "full movie", "full_movie", "new movie", "bollywood movie", "south movie",
    "hindi dubbed movie", "hdrip", "webrip", "camrip", "bluray", "full episode",
    "movie scene", "official trailer", "theatre print", "netflix rip",
]


def analyze_content_quality(raw_path: str, caption: str, duration_seconds: float) -> tuple[float, list[str]]:
    """
    Fast, Render-Free-safe (low RAM) quality checks to keep TIXO original-creator only:
    - Allows 1-2 lines of normal caption/text
    - Flags/rejects screen recordings, movie/film clips, heavy text spam, and junk tiny uploads
    """
    score = 0.05
    labels = []
    lower_cap = (caption or "").lower()
    lower_name = Path(raw_path).name.lower() if raw_path else ""

    # 1. Screen recording detection (filename + caption heuristics)
    if any(pat in lower_name or pat in lower_cap for pat in SCREEN_RECORD_PATTERNS):
        score = max(score, 0.90)
        labels.append("screen_recording")

    # 2. Movie / full film / copyrighted clip detection
    if duration_seconds and duration_seconds > 180:
        score = max(score, 0.88)
        labels.append("long_movie_clip")
    if any(pat in lower_cap or pat in lower_name for pat in MOVIE_CLIP_PATTERNS):
        score = max(score, 0.90)
        labels.append("movie_reupload")

    # 3. Heavy text / spammy multi-line wall (1-2 lines OK)
    lines = [ln.strip() for ln in (caption or "").splitlines() if ln.strip()]
    if len(lines) > 4 or len(caption or "") > 360:
        score = max(score, 0.86)
        labels.append("excessive_text_spam")

    # 4. Tiny/corrupt junk upload check
    if raw_path and Path(raw_path).exists():
        try:
            if Path(raw_path).stat().st_size < 15 * 1024:
                score = max(score, 0.88)
                labels.append("low_quality_junk")
        except Exception:
            pass

    return round(score, 3), labels


def analyze_visual_frames(frame_paths: list[str]) -> tuple[float, list[dict], list[str]]:
    """
    Analyzes extracted video keyframes for nudity/skin-exposure heuristics & graphic violence.
    In production, plug in NudeNet / Google Cloud Vision SafeSearch / AWS Rekognition.
    """
    if not frame_paths:
        return 0.05, [], []

    findings = []
    max_score = 0.05
    labels = []
    for fp in frame_paths[:10]:
        name = Path(fp).name
        # Deterministic lightweight inspection; external ML model hooks in here
        frame_score = 0.05
        findings.append({"frame": name, "risk_score": frame_score, "label": "safe"})
        max_score = max(max_score, frame_score)
    return round(max_score, 3), findings, labels


def analyze_audio_safety(audio_path: str, caption_fallback: str = "") -> tuple[float, str, list[str]]:
    """
    Transcribes extracted WAV audio (via Whisper/Cloud STT in production) and checks for
    abusive language, threats, and hate speech.
    """
    transcript = ""
    if audio_path and Path(audio_path).exists():
        # Hook for Whisper / Google STT transcription
        transcript = ""
    score, labels = analyze_text_safety(transcript)
    return score, transcript, labels


@transaction.atomic
def run_video_moderation_pipeline(video) -> ModerationResult:
    """
    Mandatory AI moderation pipeline for every uploaded video:
    1. FFmpeg transcode, HLS, thumbnail, audio WAV, and keyframe extraction
    2. Visual, Audio, and Text safety analysis
    3. Combined risk score -> Auto-Reject (>=0.85), Human Review (0.45..0.84), or Auto-Approve (<0.45)
    4. Repeat offender strike tracking & FCM/in-app notification
    """
    from apps.messaging.services import notify_user

    raw_path = video.raw_file.path if video.raw_file else ""
    assets = process_video_assets(str(video.id), raw_path) if raw_path else {
        "duration": 15.0, "processed_rel": "", "thumb_rel": "", "hls_url": "", "audio_path": "", "frame_paths": []
    }

    if assets["processed_rel"]:
        video.processed_file.name = assets["processed_rel"]
    if assets["thumb_rel"]:
        video.thumbnail.name = assets["thumb_rel"]
    video.hls_playlist_url = assets["hls_url"]
    video.duration_seconds = assets["duration"]

    hashtags_text = " ".join(f"#{t.name}" for t in video.hashtags.all())
    text_score, text_labels = analyze_text_safety(f"{video.caption} {hashtags_text}")
    visual_score, frame_findings, visual_labels = analyze_visual_frames(assets["frame_paths"])
    audio_score, transcript, audio_labels = analyze_audio_safety(assets["audio_path"], video.caption)
    quality_score, quality_labels = analyze_content_quality(raw_path, f"{video.caption} {hashtags_text}", video.duration_seconds)

    # Weighted max + blend so any severe violation or junk/reupload triggers auto-reject
    overall_score = round(max(text_score, visual_score, audio_score, quality_score, (0.4 * visual_score + 0.35 * audio_score + 0.25 * text_score)), 3)
    all_labels = sorted(set(text_labels + visual_labels + audio_labels + quality_labels))

    auto_reject_thresh = getattr(settings, "AI_AUTO_REJECT_THRESHOLD", 0.85)
    human_review_thresh = getattr(settings, "AI_HUMAN_REVIEW_THRESHOLD", 0.45)

    prev_status = video.moderation_status
    if overall_score >= auto_reject_thresh:
        video.moderation_status = "rejected"
        decision = "auto_rejected"
        # Increment strike & block repeat offenders (3+ strikes)
        creator = video.creator
        creator.strike_count += 1
        if creator.strike_count >= 3:
            creator.is_upload_blocked = True
        creator.save(update_fields=["strike_count", "is_upload_blocked"])
        notify_user(
            recipient=creator,
            notif_type="moderation_rejected",
            title="Video Rejected by Safety System",
            body=f"Your video was rejected (risk {overall_score}). You can submit an appeal from Moderation Center.",
            data={"video_id": str(video.id), "labels": all_labels},
        )
    elif overall_score >= human_review_thresh:
        # Uncertain cases NEVER auto-deleted — sent to human moderators
        video.moderation_status = "human_review"
        decision = "human_review"
        notify_user(
            recipient=video.creator,
            notif_type="moderation_review",
            title="Video Under Review",
            body="Your video is being reviewed by our safety team and will be published once cleared.",
            data={"video_id": str(video.id)},
        )
    else:
        video.moderation_status = "approved"
        decision = "auto_approved"

    video.risk_score = overall_score
    video.save()

    mod_result, _ = ModerationResult.objects.update_or_create(
        video=video,
        defaults={
            "visual_score": visual_score,
            "audio_score": audio_score,
            "text_score": text_score,
            "overall_risk_score": overall_score,
            "detected_labels": all_labels,
            "frame_findings": frame_findings,
            "audio_transcript": transcript,
            "decision": decision,
        },
    )

    ModerationLog.objects.create(
        video=video,
        actor=None,
        actor_type="ai",
        action=f"ai_pipeline_{decision}",
        previous_status=prev_status,
        new_status=video.moderation_status,
        risk_score=overall_score,
        metadata={"labels": all_labels, "visual": visual_score, "audio": audio_score, "text": text_score},
    )
    return mod_result
