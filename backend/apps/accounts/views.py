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
import re
from .models import BlueTickRequest, Follow, OTPVerification, User, UserBlock, UserDevice
from .serializers import (
    BlueTickRequestSerializer,
    LoginSerializer,
    OTPRequestSerializer,
    RegisterSerializer,
    UserDeviceSerializer,
    UserMeSerializer,
    UserPublicSerializer,
)
from .sms_service import send_sms_otp, verify_firebase_phone_id_token, verify_google_id_token



def _normalize_real_phone(raw: str):
    cleaned = re.sub(r"[\s\-()]+", "", str(raw or "").strip())
    digits = re.sub(r"\D", "", cleaned)
    if len(digits) == 10:
        norm = f"+91{digits}"
    elif 10 <= len(digits) <= 15:
        norm = f"+{digits}"
    else:
        return None
    tail10 = digits[-10:]
    if len(set(tail10)) <= 1 or tail10 in {"1234567890", "0123456789", "9876543210"}:
        return None
    return norm


def _find_user_by_phone(norm_phone: str):
    if not norm_phone:
        return None
    tail10 = re.sub(r"\D", "", norm_phone)[-10:]
    return User.objects.filter(Q(phone=norm_phone) | Q(phone__endswith=tail10)).first()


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
        raw_identifier = serializer.validated_data["identifier"].strip()
        purpose = serializer.validated_data["purpose"]
        identifier = raw_identifier.lower()
        if "@" not in raw_identifier:
            norm = _normalize_real_phone(raw_identifier)
            if not norm:
                return Response({"detail": "Please enter a valid 10-digit real mobile number."}, status=status.HTTP_400_BAD_REQUEST)
            identifier = norm
            if purpose == "register" and _find_user_by_phone(norm):
                return Response(
                    {"detail": "Is mobile number se pehle se ek Tixo ID bani hui hai. Ek number se sirf ek hi ID ban sakti hai — kripya Login karein."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        elif purpose == "register":
            return Response(
                {"detail": "Tixo ID sirf real mobile number se hi ban sakti hai."},
                status=status.HTTP_400_BAD_REQUEST,
            )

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
        raw_identifier = data["identifier"].strip()
        if "@" in raw_identifier:
            return Response({"detail": "Tixo account sirf real mobile number se hi ban sakta hai."}, status=status.HTTP_400_BAD_REQUEST)
        norm_phone = _normalize_real_phone(raw_identifier)
        if not norm_phone:
            return Response({"detail": "Invalid mobile number. Valid 10-digit real number daalein."}, status=status.HTTP_400_BAD_REQUEST)

        otp_record = (
            OTPVerification.objects.filter(
                Q(identifier=norm_phone) | Q(identifier=raw_identifier.lower()),
                purpose="register",
                is_used=False,
            )
            .order_by("-created_at")
            .first()
        )
        if not otp_record or not otp_record.verify(data["otp"]):
            return Response({"detail": "Invalid or expired OTP."}, status=status.HTTP_400_BAD_REQUEST)

        if _find_user_by_phone(norm_phone):
            return Response(
                {"detail": "Is mobile number se pehle se ek ID bani hai. Ek number se dusri ID nahi ban sakti."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = User.objects.create_user(
            username=data["username"],
            email=None,
            phone=norm_phone,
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
        raw_phone = str(request.data.get("phone", "")).strip()
        otp = str(request.data.get("otp", "")).strip()
        phone = _normalize_real_phone(raw_phone)
        if not phone or not otp:
            return Response({"detail": "Valid real phone number and OTP are required."}, status=status.HTTP_400_BAD_REQUEST)

        otp_record = (
            OTPVerification.objects.filter(
                Q(identifier=phone) | Q(identifier=raw_phone.lower()),
                is_used=False,
            )
            .order_by("-created_at")
            .first()
        )
        if not otp_record or not otp_record.verify(otp):
            return Response({"detail": "Invalid or expired OTP."}, status=status.HTTP_400_BAD_REQUEST)

        user = _find_user_by_phone(phone)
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


class GoogleAuthView(APIView):
    """
    Google Sign-In / Firebase Google Auth endpoint.
    Accepts `id_token`, verifies it with Firebase Admin or Google OAuth2 tokeninfo,
    finds or creates the user by email, and returns long-lived Tixo JWT tokens.
    """
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        id_token = str(request.data.get("id_token", "")).strip()
        info = verify_google_id_token(id_token)
        if not info or not info.get("email"):
            return Response({"detail": "Invalid Google ID token."}, status=status.HTTP_401_UNAUTHORIZED)

        email = info["email"]
        user = User.objects.filter(email__iexact=email).first()
        is_new_user = False
        if not user:
            is_new_user = True
            raw_prefix = re.sub(r"[^a-zA-Z0-9_]", "", email.split("@")[0]).lower()[:16] or "tixo_user"
            base_uname = f"{raw_prefix}_{random.randint(100, 999)}"
            while User.objects.filter(username=base_uname).exists():
                base_uname = f"{raw_prefix}_{random.randint(1000, 9999)}"
            user = User.objects.create_user(
                username=base_uname,
                email=email,
                phone=None,
                password=User.objects.make_random_password(),
                full_name=info.get("name") or raw_prefix.title(),
                avatar_url=info.get("picture") or "",
            )
            Wallet.objects.create(user=user)
        elif user.is_banned:
            return Response({"detail": "Account banned."}, status=status.HTTP_403_FORBIDDEN)

        Wallet.objects.get_or_create(user=user)
        return Response({"user": UserMeSerializer(user).data, "tokens": _issue_tokens(user), "is_new_user": is_new_user})


class FirebasePhoneAuthView(APIView):
    """
    Production Firebase Phone Auth endpoint: Android verifies OTP via Firebase SDK
    and sends `id_token` here to receive persistent Tixo JWT tokens.
    """
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        id_token = request.data.get("id_token", "").strip()
        raw_phone = verify_firebase_phone_id_token(id_token) if id_token else None
        phone = _normalize_real_phone(raw_phone) if raw_phone else None
        if not phone:
            return Response({"detail": "Invalid Firebase Phone ID token."}, status=status.HTTP_401_UNAUTHORIZED)

        user = _find_user_by_phone(phone)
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
        User.objects.filter(id=self.request.user.id).update(last_seen=timezone.now(), is_online=True)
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


class ToggleBlockUserView(APIView):
    def post(self, request, user_id):
        target = get_object_or_404(User, id=user_id)
        if target.id == request.user.id:
            return Response({"detail": "Cannot block yourself."}, status=status.HTTP_400_BAD_REQUEST)
        existing = UserBlock.objects.filter(blocker=request.user, blocked=target).first()
        if existing:
            existing.delete()
            return Response({"blocked": False, "username": target.username})
        UserBlock.objects.create(
            blocker=request.user,
            blocked=target,
            reason=str(request.data.get("reason", ""))[:200],
        )
        Follow.objects.filter(
            Q(follower=request.user, following=target) | Q(follower=target, following=request.user)
        ).delete()
        return Response({"blocked": True, "username": target.username})


class BlockedUsersListView(APIView):
    def get(self, request):
        blocks = UserBlock.objects.filter(blocker=request.user).select_related("blocked").order_by("-created_at")
        return Response([
            {
                "id": str(b.blocked.id),
                "username": b.blocked.username,
                "full_name": b.blocked.full_name,
                "avatar": b.blocked.avatar_url or (b.blocked.avatar.url if b.blocked.avatar else ""),
                "blocked_at": b.created_at.isoformat(),
            }
            for b in blocks
        ])


TIXO_KNOWLEDGE_BASE = [
    {
        "keywords": ["upload", "video", "reel", "camera", "filter", "hd", "timer", "record", "banana", "kaise banaye"],
        "answer": "Tixo me Reel banane ke liye niche center '+' button dabayein. Yahan aapko Live Camera, HD & Beauty Filters, Flash, 15s/30s/60s Timer, Front/Back Flip, Gallery upload, Location, Tag People (@username), aur Music Picker milta hai. Video post karte hi uska audio automatically Song Library me bhi add ho jata hai!",
    },
    {
        "keywords": ["song", "music", "audio", "gana", "sound", "use audio"],
        "answer": "Kisi bhi Reel par niche chal rahe Song pill ya ghumte hue Music Disc par tap karke aap turant us video ke audio se apni nayi Reel shoot kar sakte hain. Upload screen ke Music Picker me aapko naye aur trending gaane + Preview Play/Pause milta hai.",
    },
    {
        "keywords": ["live", "pk", "battle", "guest", "multi", "moderator", "mute", "block", "beauty", "ranking"],
        "answer": "Tixo LIVE me jaane ke liye 'Live' tab kholein aur 'Go Live' dabayein. Yahan aapko PK Battle (2 creators aamne-saamne), Multi-Guest LIVE (4-6 log), Virtual Gifts (Rose, Heart, Crown), LIVE Ranking, LIVE Moderator, Chat Control (Delete, Mute, Block), aur Beauty Filters sab kuch milta hai!",
    },
    {
        "keywords": ["coin", "coins", "wallet", "gift", "razorpay", "upi", "pay", "payment", "kharid", "buy", "withdraw", "paise", "income", "earn"],
        "answer": "Tixo Wallet me aap Razorpay UPI (PhonePe, GPay, Paytm, QR) se Coins (1 Coin = ₹1) kharid sakte hain. Creators ko LIVE aur Reels par jo Virtual Gifts (Rose, Heart, Crown) milte hain, wahi earned coins bank/UPI me withdraw kiye ja sakte hain. Profile ke ☰ menu me Creator Insights me apni poori Income & Views chart bhi dekh sakte hain.",
    },
    {
        "keywords": ["refer", "referral", "invite", "share", "watermark", "download"],
        "answer": "Apne Profile ke ☰ (Three-line) menu me 'Refer & Earn' par jakar apna TIXO referral code dosto ko share karein. Kisi bhi Reel ko Share button se Tixo logo + @username watermark aur animated outro ke saath download aur share kar sakte hain.",
    },
    {
        "keywords": ["tick", "verified", "verify", "blue", "yellow", "pila", "follower", "5k", "50k"],
        "answer": "Tixo par 2 Verified Ticks milte hain: 5,000 (5K) followers pure hone par clean Yellow/Gold Tick milta hai, aur 50,000 (50K) followers pure hone par official Blue Tick automatic mil jata hai! Aap Profile ☰ menu se Blue Tick ke liye apply bhi kar sakte hain.",
    },
    {
        "keywords": ["chat", "message", "call", "voice", "group", "seen", "reaction", "wallpaper", "pin", "disappearing", "privacy", "request", "encrypt", "block"],
        "answer": "Tixo Messages bilkul WhatsApp jaisa fast aur secure hai: 1-on-1 aur Group Voice Call, Message Reactions, Typing Indicator, Online/Last Seen, Blue Seen Ticks, Disappearing Messages, Chat Wallpaper, Pinned Chats, Message Requests, Block & Report, aur End-to-End Encryption! Saath hi chat me seedhe Reels, LIVE, Profile aur Gifts bhi bhej sakte hain.",
    },
    {
        "keywords": ["account", "id", "phone", "number", "otp", "login", "register", "security", "hack", "password"],
        "answer": "Tixo par har account sirf real mobile number aur OTP se banta hai, aur ek mobile number se sirf ek hi Tixo ID ban sakti hai taaki aapka account 100% secure rahe.",
    },
    {
        "keywords": ["location", "tag", "insights", "analytics", "chart", "view"],
        "answer": "Profile ke ☰ (Three-line) menu me 'Creator Insights' par tap karke aap apne Views, Followers, Income, aur Viewer Locations ka poora chart dekh sakte hain. Video upload karte waqt real GPS Location aur @username Tagging bhi add kar sakte hain.",
    },
]


class SupportAIChatView(APIView):
    def post(self, request):
        query = str(request.data.get("message", "")).strip()
        if not query:
            return Response({"detail": "Please enter your question."}, status=status.HTTP_400_BAD_REQUEST)

        q_lower = query.lower()
        scored = []
        for item in TIXO_KNOWLEDGE_BASE:
            score = sum(1 for kw in item["keywords"] if kw in q_lower)
            if score > 0:
                scored.append((score, item["answer"]))
        scored.sort(key=lambda x: x[0], reverse=True)

        if scored:
            reply = "\n\n".join([ans for _, ans in scored[:2]])
        else:
            reply = (
                f"Namaste @{request.user.username}! Main Tixo AI Support hoon. Aap Tixo ke kisi bhi feature ke baare me pooch sakte hain — jaise:\n"
                "• Reels banana, HD Filters & Trending Songs\n"
                "• LIVE Stream, PK Battle, Multi-Guest & Virtual Gifts\n"
                "• Coins kharidna (Razorpay UPI), Withdraw & Refer & Earn\n"
                "• 5K Yellow Tick & 50K Blue Tick\n"
                "• Chat, Group Voice Call, Privacy & Creator Insights\n\n"
                "Apna sawal thoda detail me likhein, main turant madad karunga!"
            )

        return Response({
            "reply": reply,
            "suggestions": [
                "5K Yellow aur 50K Blue Tick kaise milega?",
                "LIVE PK Battle aur Multi-Guest kaise chalayein?",
                "Coins kaise kharidein aur withdraw karein?",
                "Video ka audio aur songs kaise use karein?",
            ],
        })
