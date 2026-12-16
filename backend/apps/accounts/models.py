import uuid
import hashlib
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class User(AbstractUser):
    VERIFICATION_TIER_CHOICES = [
        ("none", "No Badge"),
        ("yellow", "Yellow Tick (5K+ Followers)"),
        ("blue", "Blue Tick (50K+ Followers / Verified)"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    phone = models.CharField(max_length=20, unique=True, null=True, blank=True)
    email = models.EmailField(unique=True, null=True, blank=True)
    full_name = models.CharField(max_length=120, blank=True)
    bio = models.TextField(max_length=300, blank=True)
    avatar = models.ImageField(upload_to="avatars/", null=True, blank=True)
    avatar_url = models.URLField(max_length=1000, blank=True)

    # Tiered Automatic + Manual Verification Badges
    verification_tier = models.CharField(
        max_length=20, choices=VERIFICATION_TIER_CHOICES, default="none", db_index=True
    )
    is_verified_blue_tick = models.BooleanField(default=False, db_index=True)
    blue_tick_verified_at = models.DateTimeField(null=True, blank=True)

    # Safety & Repeat Offender Controls
    is_banned = models.BooleanField(default=False, db_index=True)
    ban_reason = models.TextField(blank=True)
    suspended_until = models.DateTimeField(null=True, blank=True)
    is_upload_blocked = models.BooleanField(default=False)
    strike_count = models.PositiveIntegerField(default=0)

    # Cached counters
    followers_count = models.PositiveIntegerField(default=0)
    following_count = models.PositiveIntegerField(default=0)

    # Presence, Privacy & Location
    last_seen = models.DateTimeField(null=True, blank=True)
    is_online = models.BooleanField(default=False)
    last_location = models.CharField(max_length=120, blank=True)
    allow_messages_from = models.CharField(max_length=20, default="everyone")

    def sync_verification_tier(self) -> str:
        """
        Automatically assigns tiered verification badge based on followers:
        - 5,000+ (5K) followers -> yellow (Yellow/Gold Tick)
        - 50,000+ (50K) followers or admin verified -> blue (Blue Tick)
        """
        prev_tier = self.verification_tier
        if self.followers_count >= 50000 or self.is_verified_blue_tick:
            new_tier = "blue"
            self.is_verified_blue_tick = True
            if not self.blue_tick_verified_at:
                self.blue_tick_verified_at = timezone.now()
        elif self.followers_count >= 5000:
            new_tier = "yellow"
        else:
            new_tier = "none"

        if new_tier != prev_tier:
            self.verification_tier = new_tier
            self.save(update_fields=["verification_tier", "is_verified_blue_tick", "blue_tick_verified_at"])
        return new_tier

    def can_upload(self) -> bool:
        if self.is_banned or self.is_upload_blocked:
            return False
        if self.suspended_until and self.suspended_until > timezone.now():
            return False
        return True

    def __str__(self):
        return f"@{self.username}"


class OTPVerification(models.Model):
    PURPOSE_CHOICES = [
        ("register", "Register"),
        ("login", "Login"),
        ("reset", "Password Reset"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    identifier = models.CharField(max_length=120, db_index=True)
    otp_hash = models.CharField(max_length=128)
    purpose = models.CharField(max_length=20, choices=PURPOSE_CHOICES, default="login")
    expires_at = models.DateTimeField()
    is_used = models.BooleanField(default=False)
    attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    @staticmethod
    def hash_otp(otp: str) -> str:
        return hashlib.sha256(otp.encode("utf-8")).hexdigest()

    def verify(self, otp: str) -> bool:
        if self.is_used or self.expires_at < timezone.now() or self.attempts >= 5:
            return False
        self.attempts += 1
        if self.otp_hash == self.hash_otp(otp):
            self.is_used = True
            self.save(update_fields=["attempts", "is_used"])
            return True
        self.save(update_fields=["attempts"])
        return False


class Follow(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    follower = models.ForeignKey(User, related_name="following_relations", on_delete=models.CASCADE)
    following = models.ForeignKey(User, related_name="follower_relations", on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("follower", "following")
        indexes = [models.Index(fields=["follower", "following"])]


class BlueTickRequest(models.Model):
    CATEGORY_CHOICES = [
        ("creator", "Content Creator"),
        ("celebrity", "Public Figure / Celebrity"),
        ("brand", "Brand / Organization"),
        ("journalist", "Journalist / Media"),
    ]
    STATUS_CHOICES = [
        ("pending", "Pending Review"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, related_name="blue_tick_requests", on_delete=models.CASCADE)
    category = models.CharField(max_length=30, choices=CATEGORY_CHOICES, default="creator")
    document_type = models.CharField(max_length=50)
    document_number_masked = models.CharField(max_length=32)
    document_file = models.FileField(upload_to="kyc_docs/", null=True, blank=True)
    social_links = models.JSONField(default=list, blank=True)
    reason = models.TextField(max_length=500)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending", db_index=True)
    reviewed_by = models.ForeignKey(
        User, related_name="reviewed_blue_ticks", null=True, blank=True, on_delete=models.SET_NULL
    )
    admin_notes = models.TextField(blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class UserDevice(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, related_name="devices", on_delete=models.CASCADE)
    fcm_token = models.CharField(max_length=512, unique=True)
    platform = models.CharField(max_length=20, default="android")
    is_active = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)


class UserBlock(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    blocker = models.ForeignKey(User, related_name="blocked_users", on_delete=models.CASCADE)
    blocked = models.ForeignKey(User, related_name="blocked_by", on_delete=models.CASCADE)
    reason = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("blocker", "blocked")
        indexes = [models.Index(fields=["blocker", "blocked"])]
