import uuid
from django.conf import settings
from django.db import models


class ChatRoom(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    is_group = models.BooleanField(default=False)
    name = models.CharField(max_length=120, blank=True)
    disappear_seconds = models.PositiveIntegerField(default=0)  # 0=off, 86400=24h, 604800=7d
    typing_username = models.CharField(max_length=60, blank=True)
    typing_at = models.DateTimeField(null=True, blank=True)
    active_call_by = models.CharField(max_length=60, blank=True)
    active_call_participants = models.JSONField(default=list, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="created_rooms")
    created_at = models.DateTimeField(auto_now_add=True)


class ChatParticipant(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    room = models.ForeignKey(ChatRoom, related_name="participants", on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="chat_memberships", on_delete=models.CASCADE)
    is_admin = models.BooleanField(default=False)
    is_pinned = models.BooleanField(default=False)
    is_accepted = models.BooleanField(default=True)  # False = Message Request
    wallpaper = models.CharField(max_length=64, default="default")
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("room", "user")


class Message(models.Model):
    MSG_TYPES = [
        ("text", "Text"),
        ("reel", "Reel Share"),
        ("live", "LIVE Share"),
        ("profile", "Profile Share"),
        ("gift", "Coin Gift"),
        ("call", "Voice Call"),
        ("screenshot", "Screenshot Alert"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    room = models.ForeignKey(ChatRoom, related_name="messages", on_delete=models.CASCADE)
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="sent_messages", on_delete=models.CASCADE)
    msg_type = models.CharField(max_length=20, choices=MSG_TYPES, default="text")
    text = models.TextField(max_length=2000)
    media_url = models.URLField(blank=True)
    payload = models.JSONField(default=dict, blank=True)
    reactions = models.JSONField(default=dict, blank=True)
    is_encrypted = models.BooleanField(default=True)
    is_read = models.BooleanField(default=False)
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["created_at"]


class Notification(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="notifications", on_delete=models.CASCADE)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, related_name="acted_notifications", on_delete=models.SET_NULL
    )
    notif_type = models.CharField(max_length=40, db_index=True)
    title = models.CharField(max_length=160)
    body = models.TextField(max_length=500)
    data = models.JSONField(default=dict, blank=True)
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
