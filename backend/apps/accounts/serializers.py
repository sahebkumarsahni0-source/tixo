import re
from rest_framework import serializers
from .models import BlueTickRequest, Follow, User, UserDevice


class UserPublicSerializer(serializers.ModelSerializer):
    is_following = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "full_name",
            "bio",
            "avatar",
            "avatar_url",
            "verification_tier",
            "is_verified_blue_tick",
            "followers_count",
            "following_count",
            "is_following",
            "is_online",
            "last_seen",
            "allow_messages_from",
        ]

    def get_avatar(self, obj):
        if obj.avatar_url:
            return obj.avatar_url
        return obj.avatar.url if obj.avatar else ""

    def get_is_following(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated or request.user.id == obj.id:
            return False
        return Follow.objects.filter(follower=request.user, following=obj).exists()


class UserMeSerializer(serializers.ModelSerializer):
    avatar = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "phone",
            "full_name",
            "bio",
            "avatar",
            "avatar_url",
            "verification_tier",
            "is_verified_blue_tick",
            "blue_tick_verified_at",
            "is_banned",
            "is_upload_blocked",
            "strike_count",
            "followers_count",
            "following_count",
            "is_staff",
            "date_joined",
            "is_online",
            "last_seen",
            "last_location",
            "allow_messages_from",
        ]
        read_only_fields = [
            "id",
            "phone",
            "verification_tier",
            "is_verified_blue_tick",
            "blue_tick_verified_at",
            "is_banned",
            "is_upload_blocked",
            "strike_count",
            "followers_count",
            "following_count",
            "is_staff",
            "date_joined",
            "is_online",
            "last_seen",
            "last_location",
            "allow_messages_from",
        ]

    def get_avatar(self, obj):
        if obj.avatar_url:
            return obj.avatar_url
        return obj.avatar.url if obj.avatar else ""

    def validate_username(self, value):
        cleaned = value.strip().lower()
        if not re.match(r"^[a-zA-Z0-9_.]{3,30}$", cleaned):
            raise serializers.ValidationError("Username must be 3-30 chars (letters, numbers, _, .).")
        qs = User.objects.filter(username__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(id=self.instance.id)
        if qs.exists():
            raise serializers.ValidationError("Username already taken.")
        return cleaned


class OTPRequestSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=120)
    purpose = serializers.ChoiceField(choices=["register", "login", "reset"], default="login")


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=30)
    password = serializers.CharField(min_length=8, write_only=True, required=False, allow_blank=True)
    identifier = serializers.CharField(max_length=120)
    otp = serializers.CharField(min_length=6, max_length=6)
    full_name = serializers.CharField(max_length=120, required=False, allow_blank=True)

    def validate_username(self, value):
        if not re.match(r"^[a-zA-Z0-9_.]{3,30}$", value):
            raise serializers.ValidationError("Username must be 3-30 chars (letters, numbers, _, .).")
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("Username already taken.")
        return value.lower()


class LoginSerializer(serializers.Serializer):
    username_or_identifier = serializers.CharField()
    password = serializers.CharField(required=False, allow_blank=True, write_only=True)
    otp = serializers.CharField(required=False, allow_blank=True, write_only=True)

    def validate(self, attrs):
        if not attrs.get("password") and not attrs.get("otp"):
            raise serializers.ValidationError("Provide either password or OTP.")
        return attrs


class BlueTickRequestSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)

    class Meta:
        model = BlueTickRequest
        fields = [
            "id",
            "username",
            "category",
            "document_type",
            "document_number_masked",
            "document_file",
            "social_links",
            "reason",
            "status",
            "admin_notes",
            "reviewed_at",
            "created_at",
        ]
        read_only_fields = ["id", "status", "admin_notes", "reviewed_at", "created_at"]


class UserDeviceSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserDevice
        fields = ["id", "fcm_token", "platform"]
