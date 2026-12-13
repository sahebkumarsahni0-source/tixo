import random
from datetime import timedelta
from django.conf import settings
from django.db import transaction
from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.messaging.services import notify_user
from apps.videos.models import Video, VideoLike, VideoSave
from apps.videos.serializers import VideoSerializer
from apps.wallet.models import Wallet
from .models import BlueTickRequest, Follow, OTPVerification, User, UserDevice
from .serializers import (
    BlueTickRequestSerializer,
    LoginSerializer,
    OTPRequestSerializer,
    RegisterSerializer,
    UserDeviceSerializer,
    UserMeSerializer,
    UserPublicSerializer,
)
from .sms_service import send_sms_otp, verify_firebase_phone_id_token


def _issue_tokens(user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


class RequestOTPView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "otp"

    def post(self, request):
        serializer = OTPRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        identifier = serializer.validated_data["identifier"].strip().lower()
        purpose = serializer.validated_data["purpose"]

        otp_code = f"{random.randint(100000, 999999)}"
        OTPVerification.objects.create(
            identifier=identifier,
            otp_hash=OTPVerification.hash_otp(otp_code),
            purpose=purpose,
            expires_at=timezone.now() + timedelta(minutes=5),
        )
        if "@" not in identifier:
            send_sms_otp(identifier, otp_code)

        payload = {"message": "OTP sent successfully.", "expires_in_seconds": 300}
        if settings.DEBUG:
            payload["debug_otp"] = otp_code
        return Response(payload, status=status.HTTP_200_OK)


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        identifier = data["identifier"].strip().lower()

        otp_record = (
            OTPVerification.objects.filter(identifier=identifier, purpose="register", is_used=False)
            .order_by("-created_at")
            .first()
        )
        if not otp_record or not otp_record.verify(data["otp"]):
            return Response({"detail": "Invalid or expired OTP."}, status=status.HTTP_400_BAD_REQUEST)

        is_email = "@" in identifier
        if is_email and User.objects.filter(email__iexact=identifier).exists():
            return Response({"detail": "Email already registered."}, status=status.HTTP_400_BAD_REQUEST)
        if not is_email and User.objects.filter(phone=identifier).exists():
            return Response({"detail": "Phone already registered."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.create_user(
            username=data["username"],
            email=identifier if is_email else None,
            phone=None if is_email else identifier,
            password=data.get("password") or User.objects.make_random_password(),
            full_name=data.get("full_name", ""),
        )
        Wallet.objects.create(user=user)
        return Response(
            {"user": UserMeSerializer(user).data, "tokens": _issue_tokens(user)},
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ident = serializer.validated_data["username_or_identifier"].strip().lower()
        user = User.objects.filter(
            Q(username__iexact=ident) | Q(email__iexact=ident) | Q(phone=ident)
        ).first()
        if not user:
            return Response({"detail": "Invalid credentials."}, status=status.HTTP_401_UNAUTHORIZED)
        if user.is_banned:
            return Response(
                {"detail": f"Account banned: {user.ban_reason or 'Policy violation'}"},
                status=status.HTTP_403_FORBIDDEN,
            )

        password = serializer.validated_data.get("password")
        otp = serializer.validated_data.get("otp")
        if password:
            if not user.check_password(password):
                return Response({"detail": "Invalid credentials."}, status=status.HTTP_401_UNAUTHORIZED)
        elif otp:
            otp_record = (
                OTPVerification.objects.filter(identifier=ident, purpose="login", is_used=False)
                .order_by("-created_at")
                .first()
            )
            if not otp_record or not otp_record.verify(otp):
                return Response({"detail": "Invalid or expired OTP."}, status=status.HTTP_400_BAD_REQUEST)

        Wallet.objects.get_or_create(user=user)
        return Response({"user": UserMeSerializer(user).data, "tokens": _issue_tokens(user)})


class PhoneQuickAuthView(APIView):
    """
    One-step Phone + OTP login/auto-register for guests who try to Like, Comment, Follow, or Save.
    """
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        phone = str(request.data.get("phone", "")).strip()
        otp = str(request.data.get("otp", "")).strip()
        if not phone or not otp:
            return Response({"detail": "Phone and OTP are required."}, status=status.HTTP_400_BAD_REQUEST)

        otp_record = (
            OTPVerification.objects.filter(identifier=phone.lower(), is_used=False)
            .order_by("-created_at")
            .first()
        )
        if not otp_record or not otp_record.verify(otp):
            return Response({"detail": "Invalid or expired OTP."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(phone=phone).first()
        if not user:
            base_uname = f"user_{phone[-4:]}_{random.randint(100, 999)}"
            user = User.objects.create_user(
                username=base_uname,
                email=None,
                phone=phone,
                password=User.objects.make_random_password(),
                full_name=f"Creator {phone[-4:]}",
            )
            Wallet.objects.create(user=user)
        if user.is_banned:
            return Response({"detail": "Account banned."}, status=status.HTTP_403_FORBIDDEN)

        Wallet.objects.get_or_create(user=user)
        return Response({"user": UserMeSerializer(user).data, "tokens": _issue_tokens(user)})


class FirebasePhoneAuthView(APIView):
    """
    Production Firebase Phone Auth endpoint: Android verifies OTP via Firebase SDK
    and sends `id_token` here to receive persistent Tixo JWT tokens.
    """
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        id_token = request.data.get("id_token", "").strip()
        phone = verify_firebase_phone_id_token(id_token) if id_token else None
        if not phone:
            return Response({"detail": "Invalid Firebase Phone ID token."}, status=status.HTTP_401_UNAUTHORIZED)

        user = User.objects.filter(phone=phone).first()
        if not user:
            base_uname = f"tixo_{phone[-4:]}_{random.randint(100, 999)}"
            user = User.objects.create_user(
                username=base_uname,
                email=None,
                phone=phone,
                password=User.objects.make_random_password(),
                full_name=f"Tixo Creator {phone[-4:]}",
            )
            Wallet.objects.create(user=user)
        if user.is_banned:
            return Response({"detail": "Account banned."}, status=status.HTTP_403_FORBIDDEN)

        Wallet.objects.get_or_create(user=user)
        return Response({"user": UserMeSerializer(user).data, "tokens": _issue_tokens(user)})


class MeProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = UserMeSerializer

    def get_object(self):
        return self.request.user


class PublicProfileView(generics.RetrieveAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = UserPublicSerializer
    lookup_field = "username"
    queryset = User.objects.filter(is_banned=False)


class ProfileReelsTabView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = VideoSerializer

    def get_queryset(self):
        username = self.kwargs["username"]
        tab = self.request.query_params.get("tab", "reels")
        user = get_object_or_404(User, username=username, is_banned=False)

        if tab == "liked":
            liked_ids = VideoLike.objects.filter(user=user).values_list("video_id", flat=True)
            return Video.objects.filter(id__in=liked_ids, moderation_status="approved").select_related("creator", "music")
        if tab == "saved":
            saved_ids = VideoSave.objects.filter(user=user).values_list("video_id", flat=True)
            return Video.objects.filter(id__in=saved_ids, moderation_status="approved").select_related("creator", "music")
        return Video.objects.filter(creator=user, moderation_status="approved").select_related("creator", "music")


class ToggleFollowView(APIView):
    @transaction.atomic
    def post(self, request, user_id):
        target = get_object_or_404(User, id=user_id, is_banned=False)
        if target.id == request.user.id:
            return Response({"detail": "Cannot follow yourself."}, status=status.HTTP_400_BAD_REQUEST)

        existing = Follow.objects.filter(follower=request.user, following=target).first()
        if existing:
            existing.delete()
            User.objects.filter(id=request.user.id, following_count__gt=0).update(
                following_count=F("following_count") - 1
            )
            User.objects.filter(id=target.id, followers_count__gt=0).update(
                followers_count=F("followers_count") - 1
            )
            target.refresh_from_db()
            target.sync_verification_tier()
            return Response({"following": False, "verification_tier": target.verification_tier})

        Follow.objects.create(follower=request.user, following=target)
        User.objects.filter(id=request.user.id).update(following_count=F("following_count") + 1)
        User.objects.filter(id=target.id).update(followers_count=F("followers_count") + 1)
        target.refresh_from_db()
        old_tier = target.verification_tier
        new_tier = target.sync_verification_tier()
        if new_tier != old_tier and new_tier != "none":
            tier_labels = {
                "ujla_blue": "Ujla Blue Tick (1,000+ Followers)",
                "red": "Red Tick (5,000+ Followers)",
                "blue": "Blue Tick (10,000+ Followers)",
            }
            notify_user(
                recipient=target,
                notif_type="tier_badge_unlocked",
                title=f"Congratulations! {tier_labels.get(new_tier, new_tier)} Unlocked!",
                body=f"You reached {target.followers_count} followers and automatically earned your {tier_labels.get(new_tier)}!",
                data={"verification_tier": new_tier},
            )
        return Response({"following": True, "verification_tier": new_tier}, status=status.HTTP_201_CREATED)


class FollowersListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = UserPublicSerializer

    def get_queryset(self):
        user_id = self.kwargs["user_id"]
        follower_ids = Follow.objects.filter(following_id=user_id).values_list("follower_id", flat=True)
        return User.objects.filter(id__in=follower_ids, is_banned=False)


class FollowingListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = UserPublicSerializer

    def get_queryset(self):
        user_id = self.kwargs["user_id"]
        following_ids = Follow.objects.filter(follower_id=user_id).values_list("following_id", flat=True)
        return User.objects.filter(id__in=following_ids, is_banned=False)


class BlueTickApplyView(APIView):
    def post(self, request):
        if request.user.is_verified_blue_tick:
            return Response({"detail": "Account already has Blue Tick verification."}, status=status.HTTP_400_BAD_REQUEST)
        if BlueTickRequest.objects.filter(user=request.user, status="pending").exists():
            return Response({"detail": "A verification request is already pending."}, status=status.HTTP_400_BAD_REQUEST)
        serializer = BlueTickRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        req = serializer.save(user=request.user)
        return Response(BlueTickRequestSerializer(req).data, status=status.HTTP_201_CREATED)


class BlueTickStatusView(generics.ListAPIView):
    serializer_class = BlueTickRequestSerializer

    def get_queryset(self):
        return BlueTickRequest.objects.filter(user=self.request.user).order_by("-created_at")


class RegisterFCMDeviceView(APIView):
    def post(self, request):
        serializer = UserDeviceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        device, _ = UserDevice.objects.update_or_create(
            fcm_token=serializer.validated_data["fcm_token"],
            defaults={"user": request.user, "platform": serializer.validated_data.get("platform", "android"), "is_active": True},
        )
        return Response(UserDeviceSerializer(device).data, status=status.HTTP_201_CREATED)
