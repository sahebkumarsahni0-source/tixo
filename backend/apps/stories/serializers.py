from rest_framework import serializers
from .models import (
    Story,
    StoryArchive,
    StoryHighlight,
    StoryHighlightItem,
    StoryMedia,
    StoryPrivacy,
    StoryReaction,
    StoryReply,
    StoryView,
)


class StoryMediaSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = StoryMedia
        fields = ["id", "media_type", "url", "media_url", "thumbnail_url", "width", "height", "duration_seconds", "position"]

    def get_url(self, obj):
        if obj.media_url:
            return obj.media_url
        if obj.file:
            request = self.context.get("request")
            return request.build_absolute_uri(obj.file.url) if request else obj.file.url
        return ""


class StorySerializer(serializers.ModelSerializer):
    user = serializers.SerializerMethodField()
    media_items = StoryMediaSerializer(many=True, read_only=True)
    is_viewed = serializers.SerializerMethodField()
    is_liked = serializers.SerializerMethodField()
    my_reaction = serializers.SerializerMethodField()

    class Meta:
        model = Story
        fields = [
            "id",
            "user",
            "story_type",
            "caption",
            "text_content",
            "style_data",
            "music_data",
            "location",
            "audience",
            "allow_sharing",
            "duration_seconds",
            "views_count",
            "likes_count",
            "is_expired",
            "is_archived",
            "created_at",
            "expires_at",
            "media_items",
            "is_viewed",
            "is_liked",
            "my_reaction",
        ]

    def get_user(self, obj):
        u = obj.user
        avatar = getattr(u, "avatar_url", "") or ""
        if not avatar and getattr(u, "avatar", None):
            req = self.context.get("request")
            avatar = req.build_absolute_uri(u.avatar.url) if req else u.avatar.url
        return {
            "id": str(u.id),
            "username": u.username,
            "full_name": u.full_name or u.username,
            "avatar_url": avatar,
            "is_verified_blue_tick": bool(getattr(u, "is_verified_blue_tick", False)),
            "verification_tier": getattr(u, "verification_tier", "none"),
        }

    def get_is_viewed(self, obj):
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return False
        viewed_ids = self.context.get("viewed_ids")
        if viewed_ids is not None:
            return str(obj.id) in viewed_ids
        return StoryView.objects.filter(story=obj, viewer=req.user).exists()

    def get_is_liked(self, obj):
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return False
        liked_map = self.context.get("reaction_map")
        if liked_map is not None:
            r = liked_map.get(str(obj.id))
            return bool(r and r.is_like)
        return StoryReaction.objects.filter(story=obj, user=req.user, is_like=True).exists()

    def get_my_reaction(self, obj):
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return ""
        liked_map = self.context.get("reaction_map")
        if liked_map is not None:
            r = liked_map.get(str(obj.id))
            return r.emoji if r else ""
        r = StoryReaction.objects.filter(story=obj, user=req.user).first()
        return r.emoji if r else ""


class StoryHighlightSerializer(serializers.ModelSerializer):
    items = serializers.SerializerMethodField()

    class Meta:
        model = StoryHighlight
        fields = ["id", "name", "cover_url", "created_at", "updated_at", "items"]

    def get_items(self, obj):
        stories = [item.story for item in obj.items.select_related("story__user").prefetch_related("story__media_items")]
        return StorySerializer(stories, many=True, context=self.context).data


class StoryPrivacySerializer(serializers.ModelSerializer):
    class Meta:
        model = StoryPrivacy
        fields = [
            "default_audience",
            "close_friends",
            "custom_users",
            "hide_from",
            "auto_archive",
            "allow_replies",
            "allow_sharing",
        ]
