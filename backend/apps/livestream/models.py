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
    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)


class LiveComment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    stream = models.ForeignKey(LiveStream, related_name="comments", on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    text = models.CharField(max_length=300)
    created_at = models.DateTimeField(auto_now_add=True)
