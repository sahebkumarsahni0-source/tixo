import uuid
from datetime import timedelta
from django.conf import settings
from django.db import models
from django.utils import timezone


def default_expiry():
    return timezone.now() + timedelta(hours=24)


class Story(models.Model):
    STORY_TYPES = [
        ("photo", "Photo"),
        ("video", "Video"),
        ("text", "Text"),
        ("collage", "Collage"),
    ]
    AUDIENCE_CHOICES = [
        ("everyone", "Everyone"),
        ("followers", "Followers"),
        ("close_friends", "Close Friends"),
        ("custom", "Custom"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="stories", on_delete=models.CASCADE)
    story_type = models.CharField(max_length=16, choices=STORY_TYPES, default="photo")
    caption = models.TextField(max_length=500, blank=True)
    text_content = models.TextField(max_length=1000, blank=True)
    style_data = models.JSONField(default=dict, blank=True)  # font, colors, gradient, stickers, filter, overlays
    music_data = models.JSONField(default=dict, blank=True)  # title, artist, audio_url, start_sec, volume
    location = models.CharField(max_length=160, blank=True)
    audience = models.CharField(max_length=20, choices=AUDIENCE_CHOICES, default="everyone", db_index=True)
    allowed_users = models.JSONField(default=list, blank=True)  # list of user UUID strings for custom audience
    hidden_from = models.JSONField(default=list, blank=True)    # list of user UUID strings to hide from
    allow_sharing = models.BooleanField(default=True)
    duration_seconds = models.PositiveSmallIntegerField(default=5)  # photo=5, video<=60
    views_count = models.PositiveIntegerField(default=0)
    likes_count = models.PositiveIntegerField(default=0)
    is_expired = models.BooleanField(default=False, db_index=True)
    is_archived = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    expires_at = models.DateTimeField(default=default_expiry, db_index=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"Story({self.user_id}, {self.story_type}, {self.id})"


class StoryMedia(models.Model):
    MEDIA_TYPES = [
        ("image", "Image"),
        ("video", "Video"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    story = models.ForeignKey(Story, related_name="media_items", on_delete=models.CASCADE)
    media_type = models.CharField(max_length=12, choices=MEDIA_TYPES, default="image")
    media_url = models.URLField(max_length=1000, blank=True)
    file = models.FileField(upload_to="stories/", null=True, blank=True)
    thumbnail_url = models.URLField(max_length=1000, blank=True)
    width = models.PositiveIntegerField(default=0)
    height = models.PositiveIntegerField(default=0)
    duration_seconds = models.PositiveSmallIntegerField(default=5)
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position"]


class StoryView(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    story = models.ForeignKey(Story, related_name="views", on_delete=models.CASCADE)
    viewer = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="story_views", on_delete=models.CASCADE)
    viewed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("story", "viewer")


class StoryReaction(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    story = models.ForeignKey(Story, related_name="reactions", on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="story_reactions", on_delete=models.CASCADE)
    emoji = models.CharField(max_length=16, blank=True)
    is_like = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("story", "user")


class StoryReply(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    story = models.ForeignKey(Story, related_name="replies", on_delete=models.CASCADE)
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="sent_story_replies", on_delete=models.CASCADE)
    text = models.TextField(max_length=1000)
    created_at = models.DateTimeField(auto_now_add=True)


class StoryMention(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    story = models.ForeignKey(Story, related_name="mentions", on_delete=models.CASCADE)
    mentioned_user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="story_mentions", on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("story", "mentioned_user")


class StoryPrivacy(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, related_name="story_privacy", on_delete=models.CASCADE)
    default_audience = models.CharField(max_length=20, choices=Story.AUDIENCE_CHOICES, default="everyone")
    close_friends = models.JSONField(default=list, blank=True)
    custom_users = models.JSONField(default=list, blank=True)
    hide_from = models.JSONField(default=list, blank=True)
    auto_archive = models.BooleanField(default=True)
    allow_replies = models.BooleanField(default=True)
    allow_sharing = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)


class StoryHighlight(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="story_highlights", on_delete=models.CASCADE)
    name = models.CharField(max_length=60)
    cover_url = models.URLField(max_length=1000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]


class StoryHighlightItem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    highlight = models.ForeignKey(StoryHighlight, related_name="items", on_delete=models.CASCADE)
    story = models.ForeignKey(Story, related_name="highlight_items", on_delete=models.CASCADE)
    position = models.PositiveSmallIntegerField(default=0)
    added_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("highlight", "story")
        ordering = ["position", "added_at"]


class StoryArchive(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="archived_stories", on_delete=models.CASCADE)
    story = models.OneToOneField(Story, related_name="archive_entry", on_delete=models.CASCADE)
    archived_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-archived_at"]
