import uuid
from django.conf import settings
from django.db import models
from apps.videos.models import Video


class ModerationResult(models.Model):
    DECISION_CHOICES = [
        ("auto_approved", "Auto Approved by AI"),
        ("human_review", "Sent to Human Moderator"),
        ("auto_rejected", "Auto Rejected by AI"),
        ("human_approved", "Approved by Human Moderator"),
        ("human_rejected", "Rejected by Human Moderator"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    video = models.OneToOneField(Video, related_name="moderation_result", on_delete=models.CASCADE)
    visual_score = models.FloatField(default=0.0)
    audio_score = models.FloatField(default=0.0)
    text_score = models.FloatField(default=0.0)
    overall_risk_score = models.FloatField(default=0.0)
    detected_labels = models.JSONField(default=list, blank=True)
    frame_findings = models.JSONField(default=list, blank=True)
    audio_transcript = models.TextField(blank=True)
    decision = models.CharField(max_length=30, choices=DECISION_CHOICES, default="human_review", db_index=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, related_name="moderated_videos", on_delete=models.SET_NULL
    )
    reviewer_notes = models.TextField(blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ModerationLog(models.Model):
    ACTOR_CHOICES = [("ai", "AI Engine"), ("admin", "Human Moderator"), ("system", "System")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    video = models.ForeignKey(Video, related_name="moderation_logs", on_delete=models.CASCADE)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    actor_type = models.CharField(max_length=20, choices=ACTOR_CHOICES, default="ai")
    action = models.CharField(max_length=60)
    previous_status = models.CharField(max_length=30, blank=True)
    new_status = models.CharField(max_length=30, blank=True)
    risk_score = models.FloatField(default=0.0)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]


class Appeal(models.Model):
    STATUS_CHOICES = [("pending", "Pending"), ("approved", "Approved"), ("rejected", "Rejected")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    video = models.ForeignKey(Video, related_name="appeals", on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="appeals", on_delete=models.CASCADE)
    reason = models.TextField(max_length=1000)
    supporting_notes = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending", db_index=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, related_name="reviewed_appeals", on_delete=models.SET_NULL
    )
    admin_response = models.TextField(blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
