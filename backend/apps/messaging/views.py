from datetime import timedelta
from decimal import Decimal
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Follow, User, UserBlock
from apps.accounts.serializers import UserPublicSerializer
from apps.wallet.models import CoinTransaction, GiftTransaction, Wallet
from .models import ChatParticipant, ChatRoom, Message, Notification
from .services import notify_user


class MessageSerializer(serializers.ModelSerializer):
    sender = UserPublicSerializer(read_only=True)

    class Meta:
        model = Message
        fields = [
            "id", "room", "sender", "msg_type", "text", "media_url",
            "payload", "reactions", "is_encrypted", "is_read", "expires_at", "created_at",
        ]


class ChatRoomSerializer(serializers.ModelSerializer):
    participants = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    is_pinned = serializers.SerializerMethodField()
    is_accepted = serializers.SerializerMethodField()
    wallpaper = serializers.SerializerMethodField()
    typing_user = serializers.SerializerMethodField()

    class Meta:
        model = ChatRoom
        fields = [
            "id", "is_group", "name", "disappear_seconds", "typing_user",
            "active_call_by", "active_call_participants", "participants",
            "last_message", "unread_count", "is_pinned", "is_accepted", "wallpaper", "created_at",
        ]

    def _my_part(self, obj):
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return None
        return obj.participants.filter(user=req.user).first()

    def get_is_pinned(self, obj):
        p = self._my_part(obj)
        return bool(p.is_pinned) if p else False

    def get_is_accepted(self, obj):
        p = self._my_part(obj)
        return bool(p.is_accepted) if p else True

    def get_wallpaper(self, obj):
        p = self._my_part(obj)
        return p.wallpaper if p else "default"

    def get_typing_user(self, obj):
        req = self.context.get("request")
        if not obj.typing_username or not obj.typing_at:
            return ""
        if (timezone.now() - obj.typing_at).total_seconds() > 6:
            return ""
        if req and req.user.is_authenticated and obj.typing_username == req.user.username:
            return ""
        return obj.typing_username

    def get_participants(self, obj):
        users = User.objects.filter(id__in=obj.participants.values_list("user_id", flat=True))
        return UserPublicSerializer(users, many=True, context=self.context).data

    def get_last_message(self, obj):
        now = timezone.now()
        msg = obj.messages.filter(Q(expires_at__isnull=True) | Q(expires_at__gt=now)).order_by("-created_at").first()
        if not msg:
            return None
        return {
            "id": str(msg.id),
            "msg_type": msg.msg_type,
            "text": msg.text,
            "sender_id": str(msg.sender_id),
            "is_read": bool(msg.is_read),
            "created_at": msg.created_at.isoformat(),
        }

    def get_unread_count(self, obj):
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return 0
        now = timezone.now()
        return (
            obj.messages.filter(is_read=False)
            .filter(Q(expires_at__isnull=True) | Q(expires_at__gt=now))
            .exclude(sender=req.user)
            .count()
        )


class NotificationSerializer(serializers.ModelSerializer):
    actor = UserPublicSerializer(read_only=True)

    class Meta:
        model = Notification
        fields = ["id", "actor", "notif_type", "title", "body", "data", "is_read", "created_at"]


class ChatRoomListCreateView(APIView):
    def get(self, request):
        User.objects.filter(id=request.user.id).update(last_seen=timezone.now(), is_online=True)
        my_parts = ChatParticipant.objects.filter(user=request.user).order_by("-is_pinned")
        room_ids = [p.room_id for p in my_parts]
        rooms_map = {r.id: r for r in ChatRoom.objects.filter(id__in=room_ids)}
        ordered_rooms = [rooms_map[rid] for rid in room_ids if rid in rooms_map]
        return Response(ChatRoomSerializer(ordered_rooms, many=True, context={"request": request}).data)

    def post(self, request):
        participant_ids = request.data.get("participant_ids", [])
        is_group = bool(request.data.get("is_group", False))
        name = str(request.data.get("name", "")).strip()[:120]
        if not participant_ids:
            return Response({"detail": "participant_ids is required."}, status=status.HTTP_400_BAD_REQUEST)

        room = ChatRoom.objects.create(is_group=is_group or len(participant_ids) > 1, name=name, created_by=request.user)
        ChatParticipant.objects.create(room=room, user=request.user, is_admin=True, is_accepted=True)
        for uid in set(participant_ids):
            if str(uid) != str(request.user.id):
                u = get_object_or_404(User, id=uid, is_banned=False)
                if not UserBlock.objects.filter(Q(blocker=u, blocked=request.user) | Q(blocker=request.user, blocked=u)).exists():
                    ChatParticipant.objects.get_or_create(room=room, user=u)
        return Response(ChatRoomSerializer(room, context={"request": request}).data, status=status.HTTP_201_CREATED)


class DirectMessageRoomView(APIView):
    def post(self, request, user_id):
        target = get_object_or_404(User, id=user_id, is_banned=False)
        if target.id == request.user.id:
            return Response({"detail": "Cannot start DM with yourself."}, status=status.HTTP_400_BAD_REQUEST)

        if UserBlock.objects.filter(Q(blocker=target, blocked=request.user) | Q(blocker=request.user, blocked=target)).exists():
            return Response({"detail": "Messaging is blocked between these accounts."}, status=status.HTTP_403_FORBIDDEN)

        if target.allow_messages_from == "nobody":
            return Response({"detail": "This creator has disabled incoming messages."}, status=status.HTTP_403_FORBIDDEN)

        my_room_ids = ChatParticipant.objects.filter(user=request.user).values_list("room_id", flat=True)
        existing_room = (
            ChatRoom.objects.filter(id__in=my_room_ids, is_group=False, participants__user=target)
            .distinct()
            .first()
        )
        if existing_room:
            return Response(ChatRoomSerializer(existing_room, context={"request": request}).data)

        is_follower = Follow.objects.filter(follower=target, following=request.user).exists()
        target_accepted = True if (target.allow_messages_from == "everyone" or is_follower) else False

        room = ChatRoom.objects.create(is_group=False, name="", created_by=request.user)
        ChatParticipant.objects.create(room=room, user=request.user, is_admin=True, is_accepted=True)
        ChatParticipant.objects.create(room=room, user=target, is_accepted=target_accepted)
        return Response(ChatRoomSerializer(room, context={"request": request}).data, status=status.HTTP_201_CREATED)


class MessageUsersSearchView(APIView):
    def get(self, request):
        q = request.query_params.get("q", "").strip()
        blocked_ids = set(
            UserBlock.objects.filter(Q(blocker=request.user) | Q(blocked=request.user))
            .values_list("blocked_id", flat=True)
        )
        qs = User.objects.filter(is_banned=False).exclude(id=request.user.id).exclude(id__in=blocked_ids)
        if q:
            qs = qs.filter(Q(username__icontains=q) | Q(full_name__icontains=q))
        return Response(UserPublicSerializer(qs.order_by("-followers_count")[:25], many=True, context={"request": request}).data)


class RoomMessagesView(APIView):
    def get(self, request, room_id):
        get_object_or_404(ChatParticipant, room_id=room_id, user=request.user)
        User.objects.filter(id=request.user.id).update(last_seen=timezone.now(), is_online=True)
        now = timezone.now()
        Message.objects.filter(room_id=room_id, expires_at__lte=now).delete()
        Message.objects.filter(room_id=room_id, is_read=False).exclude(sender=request.user).update(is_read=True)
        msgs = Message.objects.filter(room_id=room_id).select_related("sender").order_by("created_at")
        room = get_object_or_404(ChatRoom, id=room_id)
        return Response({
            "room": ChatRoomSerializer(room, context={"request": request}).data,
            "messages": MessageSerializer(msgs, many=True, context={"request": request}).data,
        })

    def post(self, request, room_id):
        part = get_object_or_404(ChatParticipant, room_id=room_id, user=request.user)
        room = part.room

        # Spam protection: max 20 messages per 10 seconds
        recent_count = Message.objects.filter(
            sender=request.user, created_at__gte=timezone.now() - timedelta(seconds=10)
        ).count()
        if recent_count >= 20:
            return Response({"detail": "Slow down! Too many messages sent."}, status=status.HTTP_429_TOO_MANY_REQUESTS)

        # Block check
        other_ids = list(ChatParticipant.objects.filter(room=room).exclude(user=request.user).values_list("user_id", flat=True))
        if UserBlock.objects.filter(
            Q(blocker_id__in=other_ids, blocked=request.user) | Q(blocker=request.user, blocked_id__in=other_ids)
        ).exists():
            return Response({"detail": "Messaging is blocked."}, status=status.HTTP_403_FORBIDDEN)

        msg_type = str(request.data.get("msg_type", "text"))[:20]
        text = str(request.data.get("text", "")).strip()
        payload = request.data.get("payload") or {}
        if not text and msg_type == "text":
            return Response({"detail": "Message text is required."}, status=status.HTTP_400_BAD_REQUEST)

        expires_at = timezone.now() + timedelta(seconds=room.disappear_seconds) if room.disappear_seconds > 0 else None
        msg = Message.objects.create(
            room=room,
            sender=request.user,
            msg_type=msg_type,
            text=text or f"Shared {msg_type}",
            media_url=request.data.get("media_url", ""),
            payload=payload if isinstance(payload, dict) else {},
            is_encrypted=True,
            expires_at=expires_at,
        )
        ChatRoom.objects.filter(id=room.id).update(typing_username="", typing_at=None)
        for p in ChatParticipant.objects.filter(room_id=room_id).exclude(user=request.user).select_related("user"):
            notify_user(p.user, "new_message", f"New message from @{request.user.username}", msg.text[:120], actor=request.user, data={"room_id": str(room_id)})
        return Response(MessageSerializer(msg, context={"request": request}).data, status=status.HTTP_201_CREATED)


class RoomPinView(APIView):
    def post(self, request, room_id):
        part = get_object_or_404(ChatParticipant, room_id=room_id, user=request.user)
        part.is_pinned = not part.is_pinned
        part.save(update_fields=["is_pinned"])
        return Response({"is_pinned": part.is_pinned})


class RoomWallpaperView(APIView):
    def post(self, request, room_id):
        part = get_object_or_404(ChatParticipant, room_id=room_id, user=request.user)
        part.wallpaper = str(request.data.get("wallpaper", "default"))[:64]
        part.save(update_fields=["wallpaper"])
        return Response({"wallpaper": part.wallpaper})


class RoomDisappearingView(APIView):
    def post(self, request, room_id):
        get_object_or_404(ChatParticipant, room_id=room_id, user=request.user)
        secs = int(request.data.get("disappear_seconds", 0))
        if secs not in (0, 3600, 86400, 604800):
            secs = 86400
        ChatRoom.objects.filter(id=room_id).update(disappear_seconds=secs)
        return Response({"disappear_seconds": secs})


class RoomTypingView(APIView):
    def post(self, request, room_id):
        get_object_or_404(ChatParticipant, room_id=room_id, user=request.user)
        is_typing = bool(request.data.get("is_typing", True))
        ChatRoom.objects.filter(id=room_id).update(
            typing_username=request.user.username if is_typing else "",
            typing_at=timezone.now() if is_typing else None,
        )
        return Response({"ok": True})


class RoomRequestActionView(APIView):
    def post(self, request, room_id):
        part = get_object_or_404(ChatParticipant, room_id=room_id, user=request.user)
        action = request.data.get("action", "accept")
        if action == "accept":
            part.is_accepted = True
            part.save(update_fields=["is_accepted"])
            return Response({"is_accepted": True})
        part.delete()
        return Response({"declined": True})


class RoomVoiceCallView(APIView):
    def post(self, request, room_id):
        get_object_or_404(ChatParticipant, room_id=room_id, user=request.user)
        room = get_object_or_404(ChatRoom, id=room_id)
        action = request.data.get("action", "start")  # start | join | leave | end
        participants = list(room.active_call_participants or [])
        uname = request.user.username
        if action == "start":
            room.active_call_by = uname
            room.active_call_participants = [uname]
            Message.objects.create(room=room, sender=request.user, msg_type="call", text=f"@{uname} started a Voice Call")
        elif action == "join":
            if uname not in participants:
                participants.append(uname)
            room.active_call_participants = participants
        elif action == "leave":
            participants = [u for u in participants if u != uname]
            room.active_call_participants = participants
            if not participants:
                room.active_call_by = ""
        elif action == "end":
            room.active_call_by = ""
            room.active_call_participants = []
            Message.objects.create(room=room, sender=request.user, msg_type="call", text="Voice Call ended")
        room.save(update_fields=["active_call_by", "active_call_participants"])
        return Response(ChatRoomSerializer(room, context={"request": request}).data)


class ChatGiftSendView(APIView):
    @transaction.atomic
    def post(self, request, room_id):
        get_object_or_404(ChatParticipant, room_id=room_id, user=request.user)
        coins = int(request.data.get("coins", 10))
        gift_name = str(request.data.get("gift_name", "Chat Gift"))[:64]
        if coins < 1 or coins > 50000:
            return Response({"detail": "Invalid coin amount."}, status=status.HTTP_400_BAD_REQUEST)
        other_p = ChatParticipant.objects.filter(room_id=room_id).exclude(user=request.user).select_related("user").first()
        if not other_p:
            return Response({"detail": "No recipient in chat."}, status=status.HTTP_400_BAD_REQUEST)

        sender_w, _ = Wallet.objects.select_for_update().get_or_create(user=request.user)
        if sender_w.coin_balance < coins:
            return Response({"detail": "Insufficient coins."}, status=status.HTTP_400_BAD_REQUEST)
        rec_w, _ = Wallet.objects.select_for_update().get_or_create(user=other_p.user)

        sender_w.coin_balance -= coins
        sender_w.total_spent_coins += coins
        sender_w.save(update_fields=["coin_balance", "total_spent_coins", "updated_at"])
        rec_w.coin_balance += coins
        rec_w.earned_coin_balance += coins
        rec_w.total_earned_coins += coins
        rec_w.save(update_fields=["coin_balance", "earned_coin_balance", "total_earned_coins", "updated_at"])

        CoinTransaction.objects.create(wallet=sender_w, tx_type="gift_sent", coins=-coins, inr_amount=Decimal(coins), metadata={"chat_room": str(room_id)})
        CoinTransaction.objects.create(wallet=rec_w, tx_type="gift_received", coins=coins, inr_amount=Decimal(coins), metadata={"chat_room": str(room_id), "from": request.user.username})
        GiftTransaction.objects.create(sender=request.user, recipient=other_p.user, coins=coins, gift_name=gift_name)

        msg = Message.objects.create(
            room_id=room_id,
            sender=request.user,
            msg_type="gift",
            text=f"Sent {gift_name} ({coins} Coins)",
            payload={"coins": coins, "gift_name": gift_name},
        )
        return Response({"message": MessageSerializer(msg, context={"request": request}).data, "sender_balance": sender_w.coin_balance})


class MessageReactView(APIView):
    def post(self, request, msg_id):
        msg = get_object_or_404(Message, id=msg_id)
        get_object_or_404(ChatParticipant, room_id=msg.room_id, user=request.user)
        reaction = str(request.data.get("reaction", "heart"))[:20]
        reactions = dict(msg.reactions or {})
        if reactions.get(request.user.username) == reaction:
            reactions.pop(request.user.username, None)
        else:
            reactions[request.user.username] = reaction
        msg.reactions = reactions
        msg.save(update_fields=["reactions"])
        return Response({"reactions": msg.reactions})


class NotificationListView(generics.ListAPIView):
    serializer_class = NotificationSerializer

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user).select_related("actor")


class MarkNotificationsReadView(APIView):
    def post(self, request):
        Notification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        return Response({"marked_read": True})
