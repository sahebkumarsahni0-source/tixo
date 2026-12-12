from rest_framework import serializers
from .models import Appeal, ModerationLog, ModerationResult


class ModerationResultSerializer(serializers.ModelSerializer):
    video_caption = serializers.CharField(source="video.caption", read_only=True)
    creator_username = serializers.CharField(source="video.creator.username", read_only=True)
    moderation_status = serializers.CharField(source="video.moderation_status", read_only=True)

    class Meta:
        model = ModerationResult
        fields = [
            "id",
            "video",
            "video_caption",
            "creator_username",
            "moderation_status",
            "visual_score",
            "audio_score",
            "text_score",
            "overall_risk_score",
            "detected_labels",
            "frame_findings",
            "decision",
            "reviewer_notes",
            "reviewed_at",
            "created_at",
        ]


class ModerationLogSerializer(serializers.ModelSerializer):
    actor_username = serializers.CharField(source="actor.username", read_only=True, default="AI Engine")

    class Meta:
        model = ModerationLog
        fields = [
            "id",
            "video",
            "actor_username",
            "actor_type",
            "action",
            "previous_status",
            "new_status",
            "risk_score",
            "metadata",
            "created_at",
        ]


class AppealSerializer(serializers.ModelSerializer):
    video_caption = serializers.CharField(source="video.caption", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)

    class Meta:
        model = Appeal
        fields = [
            "id",
            "video",
            "video_caption",
            "username",
            "reason",
            "supporting_notes",
            "status",
            "admin_response",
            "reviewed_at",
            "created_at",
        ]
        read_only_fields = ["id", "status", "admin_response", "reviewed_at", "created_at"]
