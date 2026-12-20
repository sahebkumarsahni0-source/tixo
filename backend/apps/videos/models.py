import uuid
from django.conf import settings
from django.db import models


class MusicTrack(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=120)
    artist = models.CharField(max_length=120)
    audio_file = models.FileField(upload_to="music/", null=True, blank=True)
    audio_url = models.URLField(max_length=1000, blank=True)
    cover_url = models.URLField(max_length=1000, blank=True)
    external_id = models.CharField(max_length=120, blank=True, db_index=True)
    duration_seconds = models.PositiveIntegerField(default=30)
    usage_count = models.PositiveIntegerField(default=0)
    is_copyright_cleared = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.title} - {self.artist}"


class SavedMusic(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="saved_music", on_delete=models.CASCADE)
    music = models.ForeignKey(MusicTrack, related_name="saved_by", on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "music")


class Hashtag(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=64, unique=True, db_index=True)
    usage_count = models.PositiveIntegerField(default=0)

    def __str__(self):
        return f"#{self.name}"


class Video(models.Model):
    VISIBILITY_CHOICES = [
        ("public", "Public"),
        ("followers", "Followers Only"),
        ("private", "Private"),
    ]
    MODERATION_STATUS_CHOICES = [
        ("pending", "Pending AI Moderation"),
        ("approved", "Approved"),
        ("human_review", "Flagged for Human Review"),
        ("rejected", "Rejected"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    creator = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="videos", on_delete=models.CASCADE)
    music = models.ForeignKey(MusicTrack, null=True, blank=True, on_delete=models.SET_NULL)
    raw_file = models.FileField(upload_to="videos/raw/", null=True, blank=True)
    processed_file = models.FileField(upload_to="videos/processed/", null=True, blank=True)
    video_url = models.URLField(max_length=1000, blank=True)
    hls_playlist_url = models.CharField(max_length=500, blank=True)
    thumbnail = models.ImageField(upload_to="videos/thumbs/", null=True, blank=True)
    thumbnail_url = models.URLField(max_length=1000, blank=True)

    caption = models.TextField(max_length=500, blank=True)
    hashtags = models.ManyToManyField(Hashtag, related_name="videos", blank=True)
    duration_seconds = models.FloatField(default=0.0)
    filter_name = models.CharField(max_length=32, default="normal")
    location = models.CharField(max_length=120, blank=True)
    tagged_usernames = models.JSONField(default=list, blank=True)
    mute_original_audio = models.BooleanField(default=False)
    POST_TYPE_CHOICES = [("reel", "Reel"), ("post", "Post")]
    MEDIA_TYPE_CHOICES = [("video", "Video"), ("photo", "Photo")]
    post_type = models.CharField(max_length=12, choices=POST_TYPE_CHOICES, default="reel", db_index=True)
    media_type = models.CharField(max_length=12, choices=MEDIA_TYPE_CHOICES, default="video")
    visibility = models.CharField(max_length=20, choices=VISIBILITY_CHOICES, default="public")

    moderation_status = models.CharField(
        max_length=20, choices=MODERATION_STATUS_CHOICES, default="pending", db_index=True
    )
    risk_score = models.FloatField(default=0.0)
    allow_comments = models.BooleanField(default=True)

    views_count = models.PositiveBigIntegerField(default=0)
    likes_count = models.PositiveIntegerField(default=0)
    comments_count = models.PositiveIntegerField(default=0)
    reposts_count = models.PositiveIntegerField(default=0)
    shares_count = models.PositiveIntegerField(default=0)
    saves_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]


class VideoLike(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    video = models.ForeignKey(Video, related_name="likes", on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "video")


class VideoSave(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    video = models.ForeignKey(Video, related_name="saves", on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "video")


class VideoRepost(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    video = models.ForeignKey(Video, related_name="reposts", on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "video")


class VideoComment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    video = models.ForeignKey(Video, related_name="comments", on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    parent = models.ForeignKey("self", null=True, blank=True, related_name="replies", on_delete=models.CASCADE)
    text = models.TextField(max_length=500)
    is_flagged = models.BooleanField(default=False)
    is_hidden = models.BooleanField(default=False)
    likes_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)


class Report(models.Model):
    TARGET_CHOICES = [("video", "Video"), ("comment", "Comment"), ("user", "User"), ("livestream", "LiveStream")]
    STATUS_CHOICES = [("open", "Open"), ("reviewed", "Reviewed"), ("resolved", "Resolved"), ("dismissed", "Dismissed")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="submitted_reports", on_delete=models.CASCADE)
    target_type = models.CharField(max_length=20, choices=TARGET_CHOICES)
    target_id = models.UUIDField()
    reason = models.CharField(max_length=120)
    details = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="open", db_index=True)
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, related_name="resolved_reports", on_delete=models.SET_NULL
    )
    created_at = models.DateTimeField(auto_now_add=True)


class VideoView(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    video = models.ForeignKey(Video, related_name="view_events", on_delete=models.CASCADE)
    viewer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    location = models.CharField(max_length=120, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)


class VideoCommentLike(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    comment = models.ForeignKey(VideoComment, related_name="likes", on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "comment")
