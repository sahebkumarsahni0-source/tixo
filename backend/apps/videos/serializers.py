from rest_framework import serializers
from apps.accounts.serializers import UserPublicSerializer
from .models import Hashtag, MusicTrack, Report, Video, VideoComment, VideoCommentLike, VideoLike, VideoRepost, VideoSave


class MusicTrackSerializer(serializers.ModelSerializer):
    audio_stream_url = serializers.SerializerMethodField()

    class Meta:
        model = MusicTrack
        fields = [
            "id",
            "title",
            "artist",
            "audio_file",
            "audio_url",
            "audio_stream_url",
            "cover_url",
            "external_id",
            "duration_seconds",
            "usage_count",
        ]

    def get_audio_stream_url(self, obj):
        if obj.audio_url:
            return obj.audio_url
        return obj.audio_file.url if obj.audio_file else ""


class HashtagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Hashtag
        fields = ["id", "name", "usage_count"]


class VideoSerializer(serializers.ModelSerializer):
    creator = UserPublicSerializer(read_only=True)
    music = MusicTrackSerializer(read_only=True)
    hashtags = HashtagSerializer(many=True, read_only=True)
    is_liked = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()
    is_reposted = serializers.SerializerMethodField()
    playback_url = serializers.SerializerMethodField()
    thumbnail = serializers.SerializerMethodField()

    class Meta:
        model = Video
        fields = [
            "id",
            "creator",
            "music",
            "playback_url",
            "hls_playlist_url",
            "thumbnail",
            "thumbnail_url",
            "caption",
            "hashtags",
            "duration_seconds",
            "filter_name",
            "location",
            "tagged_usernames",
            "mute_original_audio",
            "post_type",
            "media_type",
            "visibility",
            "moderation_status",
            "risk_score",
            "allow_comments",
            "views_count",
            "likes_count",
            "comments_count",
            "reposts_count",
            "shares_count",
            "saves_count",
            "is_liked",
            "is_saved",
            "is_reposted",
            "created_at",
        ]

    def get_playback_url(self, obj):
        if obj.video_url:
            return obj.video_url
        if obj.processed_file:
            return obj.processed_file.url
        return obj.raw_file.url if obj.raw_file else ""

    def get_thumbnail(self, obj):
        if obj.thumbnail_url:
            return obj.thumbnail_url
        if obj.thumbnail:
            return obj.thumbnail.url
        if obj.video_url and "res.cloudinary.com" in obj.video_url:
            import re
            return re.sub(r"\.(mp4|mov|webm|mkv)(\?.*)?$", ".jpg", obj.video_url, flags=re.IGNORECASE)
        return ""

    def get_is_liked(self, obj):
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return False
        return VideoLike.objects.filter(user=req.user, video=obj).exists()

    def get_is_saved(self, obj):
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return False
        return VideoSave.objects.filter(user=req.user, video=obj).exists()

    def get_is_reposted(self, obj):
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return False
        return VideoRepost.objects.filter(user=req.user, video=obj).exists()


class VideoUploadSerializer(serializers.Serializer):
    video_file = serializers.FileField(required=False, allow_null=True)
    video_url = serializers.URLField(required=False, allow_blank=True)
    thumbnail_url = serializers.URLField(required=False, allow_blank=True)
    duration_seconds = serializers.FloatField(required=False, default=15.0)
    filter_name = serializers.CharField(max_length=32, required=False, default="normal")
    location = serializers.CharField(max_length=120, required=False, allow_blank=True)
    tagged_usernames = serializers.ListField(child=serializers.CharField(max_length=40), required=False, default=list)
    mute_original_audio = serializers.BooleanField(required=False, default=False)
    caption = serializers.CharField(max_length=500, required=False, allow_blank=True)
    hashtags = serializers.ListField(child=serializers.CharField(max_length=64), required=False, default=list)
    music_id = serializers.UUIDField(required=False, allow_null=True)
    external_music = serializers.DictField(required=False, allow_null=True)
    post_type = serializers.ChoiceField(choices=["reel", "post"], required=False, default="reel")
    media_type = serializers.ChoiceField(choices=["video", "photo"], required=False, default="video")
    visibility = serializers.ChoiceField(choices=["public", "followers", "private"], default="public")
    allow_comments = serializers.BooleanField(default=True)

    def validate_video_file(self, f):
        if not f:
            return f
        max_bytes = 100 * 1024 * 1024
        if f.size > max_bytes:
            raise serializers.ValidationError("Video file exceeds 100 MB limit.")
        allowed_ext = (".mp4", ".mov", ".mkv", ".webm")
        if not f.name.lower().endswith(allowed_ext):
            raise serializers.ValidationError("Unsupported video format. Use MP4, MOV, MKV, or WebM.")
        return f

    def validate(self, attrs):
        if attrs.get("media_type") == "photo":
            if not attrs.get("thumbnail_url") and not attrs.get("video_url"):
                raise serializers.ValidationError("Image URL is required for photo posts.")
        elif not attrs.get("video_file") and not attrs.get("video_url"):
            raise serializers.ValidationError("Either video_url or video_file is required.")
        return attrs


class VideoCommentSerializer(serializers.ModelSerializer):
    user = UserPublicSerializer(read_only=True)
    is_liked = serializers.SerializerMethodField()
    creator_liked = serializers.SerializerMethodField()
    replies = serializers.SerializerMethodField()

    class Meta:
        model = VideoComment
        fields = [
            "id", "video", "user", "parent", "text", "is_flagged",
            "likes_count", "is_liked", "creator_liked", "replies", "created_at",
        ]
        read_only_fields = ["id", "video", "user", "is_flagged", "likes_count", "created_at"]

    def get_is_liked(self, obj):
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return False
        return VideoCommentLike.objects.filter(user=req.user, comment=obj).exists()

    def get_creator_liked(self, obj):
        return VideoCommentLike.objects.filter(user_id=obj.video.creator_id, comment=obj).exists()

    def get_replies(self, obj):
        if obj.parent_id is not None:
            return []
        qs = obj.replies.filter(is_hidden=False).select_related("user").order_by("created_at")[:20]
        return VideoCommentSerializer(qs, many=True, context=self.context).data


class ReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = Report
        fields = ["id", "target_type", "target_id", "reason", "details", "status", "created_at"]
        read_only_fields = ["id", "status", "created_at"]
