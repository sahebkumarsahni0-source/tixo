import secrets
import uuid
from django.conf import settings
from django.db import models


def _gen_stream_key():
    return secrets.token_urlsafe(24)


class LiveStream(models.Model):
    STATUS_CHOICES = [("live", "Live"), ("ended", "Ended")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    host = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="livestreams", on_delete=models.CASCADE)
    title = models.CharField(max_length=160)
    stream_key = models.CharField(max_length=64, unique=True, default=_gen_stream_key)
    hls_playback_url = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default="live", db_index=True)
    viewer_count = models.PositiveIntegerField(default=0)
    total_coins_received = models.PositiveBigIntegerField(default=0)
    beauty_filter = models.CharField(max_length=32, default="natural")

    # PK Battle state
    pk_active = models.BooleanField(default=False)
    pk_opponent = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, related_name="pk_battles", on_delete=models.SET_NULL
    )
    pk_opponent_name = models.CharField(max_length=80, blank=True)
    pk_host_score = models.PositiveBigIntegerField(default=0)
    pk_opponent_score = models.PositiveBigIntegerField(default=0)
    pk_ends_at = models.DateTimeField(null=True, blank=True)

    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)


class LiveComment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    stream = models.ForeignKey(LiveStream, related_name="comments", on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    text = models.CharField(max_length=300)
    is_deleted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class LiveGuest(models.Model):
    STATUS_CHOICES = [("joined", "Joined"), ("removed", "Removed")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    stream = models.ForeignKey(LiveStream, related_name="guests", on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    slot_index = models.PositiveSmallIntegerField(default=1)
    is_muted = models.BooleanField(default=False)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default="joined")
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("stream", "user")


class LiveModeration(models.Model):
    ROLE_CHOICES = [("moderator", "Moderator"), ("muted", "Muted"), ("blocked", "Blocked")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    stream = models.ForeignKey(LiveStream, related_name="moderations", on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    role = models.CharField(max_length=16, choices=ROLE_CHOICES)
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, related_name="assigned_live_mods", on_delete=models.CASCADE
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("stream", "user", "role")
