from datetime import timedelta
from decimal import Decimal
from django.db import transaction
from django.db.models import F, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Follow, User
from apps.accounts.serializers import UserPublicSerializer
from apps.wallet.models import CoinTransaction, GiftTransaction, Wallet
from .models import LiveComment, LiveGuest, LiveModeration, LiveStream

VIRTUAL_GIFTS = {
    "rose": {"name": "Rose", "coins": 1},
    "heart": {"name": "Heart", "coins": 5},
    "fire": {"name": "Fire", "coins": 10},
    "diamond": {"name": "Diamond", "coins": 50},
    "crown": {"name": "Crown", "coins": 100},
    "rocket": {"name": "Tixo Rocket", "coins": 500},
}


class LiveStreamSerializer(serializers.ModelSerializer):
    host = UserPublicSerializer(read_only=True)
    guests = serializers.SerializerMethodField()
    moderators = serializers.SerializerMethodField()

    class Meta:
        model = LiveStream
        fields = [
            "id", "host", "title", "stream_key", "hls_playback_url",
            "status", "viewer_count", "total_coins_received", "beauty_filter",
            "pk_active", "pk_opponent_name", "pk_host_score", "pk_opponent_score", "pk_ends_at",
            "guests", "moderators", "started_at", "ended_at",
        ]

    def get_guests(self, obj):
        gs = obj.guests.filter(status="joined").select_related("user").order_by("slot_index")[:5]
        return [
            {
                "id": str(g.user_id),
                "username": g.user.username,
                "full_name": g.user.full_name,
                "avatar": g.user.avatar_url or (g.user.avatar.url if g.user.avatar else ""),
                "slot_index": g.slot_index,
                "is_muted": g.is_muted,
            }
            for g in gs
        ]

    def get_moderators(self, obj):
        mods = obj.moderations.filter(role="moderator").select_related("user")
        return [str(m.user_id) for m in mods]


class ActiveLiveStreamListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = LiveStreamSerializer

    def get_queryset(self):
        # Auto-expire stale live streams older than 6 hours and exclude old demo streams
        cutoff = timezone.now() - timedelta(hours=6)
        LiveStream.objects.filter(status="live", started_at__lt=cutoff).update(status="ended", pk_active=False)
        LiveStream.objects.filter(status="live", title="Live with fans!").update(status="ended", pk_active=False)
        return LiveStream.objects.filter(status="live").select_related("host").order_by("-viewer_count", "-started_at")


class LiveRankingView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        top_streams = (
            LiveStream.objects.select_related("host")
            .values("host__id", "host__username", "host__full_name", "host__avatar_url", "host__verification_tier")
            .annotate(total_coins=Sum("total_coins_received"))
            .order_by("-total_coins")[:20]
        )
        return Response([
            {
                "rank": idx + 1,
                "user_id": str(row["host__id"]),
                "username": row["host__username"],
                "full_name": row["host__full_name"],
                "avatar": row["host__avatar_url"] or "",
                "verification_tier": row["host__verification_tier"],
                "total_coins": int(row["total_coins"] or 0),
            }
            for idx, row in enumerate(top_streams)
        ])


class StartLiveStreamView(APIView):
    def post(self, request):
        if not request.user.can_upload():
            return Response({"detail": "Account restricted from going live."}, status=status.HTTP_403_FORBIDDEN)
        title = request.data.get("title", "").strip() or f"@{request.user.username} is Live!"
        beauty_filter = str(request.data.get("beauty_filter", "natural"))[:32]
        stream = LiveStream.objects.create(
            host=request.user,
            title=title,
            beauty_filter=beauty_filter,
            hls_playback_url=f"https://stream.tixo.local/live/{request.user.username}/index.m3u8",
        )
        return Response(LiveStreamSerializer(stream, context={"request": request}).data, status=status.HTTP_201_CREATED)


class EndLiveStreamView(APIView):
    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, host=request.user)
        stream.status = "ended"
        stream.pk_active = False
        stream.ended_at = timezone.now()
        stream.save(update_fields=["status", "pk_active", "ended_at"])
        return Response(LiveStreamSerializer(stream, context={"request": request}).data)


class JoinLiveStreamView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, status="live")
        if request.user.is_authenticated and LiveModeration.objects.filter(
            stream=stream, user=request.user, role="blocked"
        ).exists():
            return Response({"detail": "You are blocked from this LIVE."}, status=status.HTTP_403_FORBIDDEN)
        LiveStream.objects.filter(id=stream.id).update(viewer_count=F("viewer_count") + 1)
        stream.refresh_from_db()
        return Response(LiveStreamSerializer(stream, context={"request": request}).data)


class LiveBeautyFilterView(APIView):
    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, host=request.user, status="live")
        flt = str(request.data.get("beauty_filter", "natural")).strip()[:32]
        stream.beauty_filter = flt
        stream.save(update_fields=["beauty_filter"])
        return Response({"beauty_filter": stream.beauty_filter})


class LivePKBattleView(APIView):
    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, host=request.user, status="live")
        action = request.data.get("action", "start")
        if action == "end":
            stream.pk_active = False
            stream.save(update_fields=["pk_active"])
            return Response(LiveStreamSerializer(stream, context={"request": request}).data)

        opponent_username = str(request.data.get("opponent_username", "")).strip().lstrip("@")
        opp_user = User.objects.filter(username__iexact=opponent_username).first() if opponent_username else None
        stream.pk_active = True
        stream.pk_opponent = opp_user
        stream.pk_opponent_name = opp_user.username if opp_user else (opponent_username or "Challenger")
        stream.pk_host_score = 0
        stream.pk_opponent_score = 0
        stream.pk_ends_at = timezone.now() + timedelta(minutes=3)
        stream.save(
            update_fields=[
                "pk_active", "pk_opponent", "pk_opponent_name",
                "pk_host_score", "pk_opponent_score", "pk_ends_at",
            ]
        )
        return Response(LiveStreamSerializer(stream, context={"request": request}).data)


class LiveGuestView(APIView):
    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, status="live")
        action = request.data.get("action", "join")  # join | leave | remove | toggle_mute
        target_user_id = request.data.get("user_id")
        target_user = get_object_or_404(User, id=target_user_id) if target_user_id else request.user

        if action in ("remove", "toggle_mute") and stream.host_id != request.user.id and target_user.id != request.user.id:
            return Response({"detail": "Only host can manage guests."}, status=status.HTTP_403_FORBIDDEN)

        if action == "leave" or action == "remove":
            LiveGuest.objects.filter(stream=stream, user=target_user).update(status="removed")
            return Response(LiveStreamSerializer(stream, context={"request": request}).data)

        if action == "toggle_mute":
            g = get_object_or_404(LiveGuest, stream=stream, user=target_user, status="joined")
            g.is_muted = not g.is_muted
            g.save(update_fields=["is_muted"])
            return Response(LiveStreamSerializer(stream, context={"request": request}).data)

        if target_user.id == stream.host_id:
            return Response({"detail": "Host is already on stage."}, status=status.HTTP_400_BAD_REQUEST)
        active_count = LiveGuest.objects.filter(stream=stream, status="joined").count()
        if active_count >= 5:
            return Response({"detail": "Multi-Guest limit reached (max 6 creators including host)."}, status=status.HTTP_400_BAD_REQUEST)

        LiveGuest.objects.update_or_create(
            stream=stream,
            user=target_user,
            defaults={"status": "joined", "slot_index": active_count + 1, "is_muted": False},
        )
        return Response(LiveStreamSerializer(stream, context={"request": request}).data)


class LiveVirtualGiftView(APIView):
    @transaction.atomic
    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, status="live")
        gift_key = str(request.data.get("gift_key", "rose")).lower()
        gift = VIRTUAL_GIFTS.get(gift_key)
        if not gift:
            return Response({"detail": "Unknown gift type."}, status=status.HTTP_400_BAD_REQUEST)
        coins = int(gift["coins"])
        side = str(request.data.get("side", "host"))  # host | opponent (for PK)

        if stream.host_id == request.user.id:
            return Response({"detail": "Cannot gift yourself."}, status=status.HTTP_400_BAD_REQUEST)

        sender_wallet, _ = Wallet.objects.select_for_update().get_or_create(user=request.user)
        if sender_wallet.coin_balance < coins:
            return Response({"detail": "Insufficient coins. Please recharge."}, status=status.HTTP_400_BAD_REQUEST)

        recipient = stream.pk_opponent if (side == "opponent" and stream.pk_active and stream.pk_opponent) else stream.host
        rec_wallet, _ = Wallet.objects.select_for_update().get_or_create(user=recipient)

        sender_wallet.coin_balance -= coins
        sender_wallet.total_spent_coins += coins
        sender_wallet.save(update_fields=["coin_balance", "total_spent_coins", "updated_at"])

        rec_wallet.coin_balance += coins
        rec_wallet.earned_coin_balance += coins
        rec_wallet.total_earned_coins += coins
        rec_wallet.save(update_fields=["coin_balance", "earned_coin_balance", "total_earned_coins", "updated_at"])

        CoinTransaction.objects.create(
            wallet=sender_wallet, tx_type="gift_sent", coins=-coins, inr_amount=Decimal(coins),
            metadata={"stream_id": str(stream.id), "gift": gift["name"]},
        )
        CoinTransaction.objects.create(
            wallet=rec_wallet, tx_type="gift_received", coins=coins, inr_amount=Decimal(coins),
            metadata={"stream_id": str(stream.id), "gift": gift["name"], "from": request.user.username},
        )
        GiftTransaction.objects.create(
            sender=request.user, recipient=recipient, livestream=stream, coins=coins, gift_name=gift["name"]
        )

        LiveStream.objects.filter(id=stream.id).update(total_coins_received=F("total_coins_received") + coins)
        if stream.pk_active:
            if side == "opponent":
                LiveStream.objects.filter(id=stream.id).update(pk_opponent_score=F("pk_opponent_score") + coins)
            else:
                LiveStream.objects.filter(id=stream.id).update(pk_host_score=F("pk_host_score") + coins)

        LiveComment.objects.create(
            stream=stream, user=request.user, text=f"Sent {gift['name']} ({coins} Coins)!"
        )
        stream.refresh_from_db()
        return Response({
            "stream": LiveStreamSerializer(stream, context={"request": request}).data,
            "sender_balance": sender_wallet.coin_balance,
            "gift_name": gift["name"],
            "coins": coins,
        })


class LiveModerationView(APIView):
    def _can_moderate(self, stream, user):
        if stream.host_id == user.id:
            return True
        return LiveModeration.objects.filter(stream=stream, user=user, role="moderator").exists()

    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id)
        action = request.data.get("action")  # delete_comment | mute | block | make_mod | remove_mod
        if action in ("make_mod", "remove_mod") and stream.host_id != request.user.id:
            return Response({"detail": "Only host can assign moderators."}, status=status.HTTP_403_FORBIDDEN)
        if not self._can_moderate(stream, request.user):
            return Response({"detail": "Moderator or Host permission required."}, status=status.HTTP_403_FORBIDDEN)

        if action == "delete_comment":
            comment_id = request.data.get("comment_id")
            LiveComment.objects.filter(id=comment_id, stream=stream).update(is_deleted=True)
            return Response({"ok": True, "action": "delete_comment"})

        target_user = get_object_or_404(User, id=request.data.get("user_id"))
        if target_user.id == stream.host_id:
            return Response({"detail": "Cannot moderate host."}, status=status.HTTP_400_BAD_REQUEST)

        if action == "mute":
            LiveModeration.objects.get_or_create(stream=stream, user=target_user, role="muted", defaults={"assigned_by": request.user})
        elif action == "block":
            LiveModeration.objects.get_or_create(stream=stream, user=target_user, role="blocked", defaults={"assigned_by": request.user})
            LiveGuest.objects.filter(stream=stream, user=target_user).update(status="removed")
        elif action == "make_mod":
            LiveModeration.objects.get_or_create(stream=stream, user=target_user, role="moderator", defaults={"assigned_by": request.user})
        elif action == "remove_mod":
            LiveModeration.objects.filter(stream=stream, user=target_user, role="moderator").delete()
        else:
            return Response({"detail": "Invalid action."}, status=status.HTTP_400_BAD_REQUEST)

        return Response({"ok": True, "action": action, "moderators": LiveStreamSerializer(stream).get_moderators(stream)})


class LiveStreamCommentView(APIView):
    def get_permissions(self):
        if self.request.method == "GET":
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def _serialize_comment(self, c: LiveComment, following_ids: set, mod_ids: set):
        return {
            "id": str(c.id),
            "user_id": str(c.user_id),
            "username": c.user.username,
            "full_name": c.user.full_name,
            "verification_tier": c.user.verification_tier,
            "is_following": str(c.user_id) in following_ids,
            "is_moderator": str(c.user_id) in mod_ids,
            "text": c.text,
            "created_at": c.created_at.isoformat(),
        }

    def get(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id)
        comments = LiveComment.objects.filter(stream=stream, is_deleted=False).select_related("user").order_by("-created_at")[:50]
        mod_ids = {str(uid) for uid in LiveModeration.objects.filter(stream=stream, role="moderator").values_list("user_id", flat=True)}
        following_ids = set()
        if request.user.is_authenticated:
            following_ids = {
                str(uid)
                for uid in Follow.objects.filter(follower=request.user).values_list("following_id", flat=True)
            }
        return Response([self._serialize_comment(c, following_ids, mod_ids) for c in reversed(list(comments))])

    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, status="live")
        if LiveModeration.objects.filter(stream=stream, user=request.user, role__in=["muted", "blocked"]).exists():
            return Response({"detail": "You are muted or blocked in this LIVE chat."}, status=status.HTTP_403_FORBIDDEN)
        text = request.data.get("text", "").strip()
        if not text:
            return Response({"detail": "Text required."}, status=status.HTTP_400_BAD_REQUEST)
        c = LiveComment.objects.create(stream=stream, user=request.user, text=text)
        mod_ids = {str(uid) for uid in LiveModeration.objects.filter(stream=stream, role="moderator").values_list("user_id", flat=True)}
        return Response(self._serialize_comment(c, set(), mod_ids), status=status.HTTP_201_CREATED)
