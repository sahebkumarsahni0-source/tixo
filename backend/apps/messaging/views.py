from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.serializers import UserPublicSerializer
from .models import ChatParticipant, ChatRoom, Message, Notification
from .services import notify_user


class MessageSerializer(serializers.ModelSerializer):
    sender = UserPublicSerializer(read_only=True)

    class Meta:
        model = Message
        fields = ["id", "room", "sender", "text", "media_url", "is_read", "created_at"]


class ChatRoomSerializer(serializers.ModelSerializer):
    participants = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()

    class Meta:
        model = ChatRoom
        fields = ["id", "is_group", "name", "participants", "last_message", "unread_count", "created_at"]

    def get_participants(self, obj):
        users = User.objects.filter(id__in=obj.participants.values_list("user_id", flat=True))
        return UserPublicSerializer(users, many=True, context=self.context).data

    def get_last_message(self, obj):
        msg = obj.messages.order_by("-created_at").first()
        if not msg:
            return None
        return {
            "id": str(msg.id),
            "text": msg.text,
            "sender_id": str(msg.sender_id),
            "is_read": bool(msg.is_read),
            "created_at": msg.created_at.isoformat(),
        }

    def get_unread_count(self, obj):
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return 0
        return obj.messages.filter(is_read=False).exclude(sender=req.user).count()


class NotificationSerializer(serializers.ModelSerializer):
    actor = UserPublicSerializer(read_only=True)

    class Meta:
        model = Notification
        fields = ["id", "actor", "notif_type", "title", "body", "data", "is_read", "created_at"]


class ChatRoomListCreateView(APIView):
    def get(self, request):
        room_ids = ChatParticipant.objects.filter(user=request.user).values_list("room_id", flat=True)
        rooms = ChatRoom.objects.filter(id__in=room_ids).order_by("-created_at")
        return Response(ChatRoomSerializer(rooms, many=True, context={"request": request}).data)

    def post(self, request):
        participant_ids = request.data.get("participant_ids", [])
        is_group = bool(request.data.get("is_group", False))
        name = request.data.get("name", "")
        if not participant_ids:
            return Response({"detail": "participant_ids is required."}, status=status.HTTP_400_BAD_REQUEST)

        room = ChatRoom.objects.create(is_group=is_group or len(participant_ids) > 1, name=name, created_by=request.user)
        ChatParticipant.objects.create(room=room, user=request.user, is_admin=True)
        for uid in set(participant_ids):
            if str(uid) != str(request.user.id):
                u = get_object_or_404(User, id=uid, is_banned=False)
                ChatParticipant.objects.get_or_create(room=room, user=u)
        return Response(ChatRoomSerializer(room, context={"request": request}).data, status=status.HTTP_201_CREATED)


class DirectMessageRoomView(APIView):
    def post(self, request, user_id):
        target = get_object_or_404(User, id=user_id, is_banned=False)
        if target.id == request.user.id:
            return Response({"detail": "Cannot start DM with yourself."}, status=status.HTTP_400_BAD_REQUEST)

        my_room_ids = ChatParticipant.objects.filter(user=request.user).values_list("room_id", flat=True)
        existing_room = (
            ChatRoom.objects.filter(id__in=my_room_ids, is_group=False, participants__user=target)
            .distinct()
            .first()
        )
        if existing_room:
            return Response(ChatRoomSerializer(existing_room, context={"request": request}).data)

        room = ChatRoom.objects.create(is_group=False, name="", created_by=request.user)
        ChatParticipant.objects.create(room=room, user=request.user, is_admin=True)
        ChatParticipant.objects.create(room=room, user=target)
        return Response(ChatRoomSerializer(room, context={"request": request}).data, status=status.HTTP_201_CREATED)


class MessageUsersSearchView(APIView):
    def get(self, request):
        q = request.query_params.get("q", "").strip()
        qs = User.objects.filter(is_banned=False).exclude(id=request.user.id)
        if q:
            qs = qs.filter(Q(username__icontains=q) | Q(full_name__icontains=q))
        return Response(UserPublicSerializer(qs.order_by("-followers_count")[:25], many=True, context={"request": request}).data)


class RoomMessagesView(APIView):
    def get(self, request, room_id):
        get_object_or_404(ChatParticipant, room_id=room_id, user=request.user)
        Message.objects.filter(room_id=room_id, is_read=False).exclude(sender=request.user).update(is_read=True)
        msgs = Message.objects.filter(room_id=room_id).select_related("sender").order_by("created_at")
        return Response(MessageSerializer(msgs, many=True, context={"request": request}).data)

    def post(self, request, room_id):
        get_object_or_404(ChatParticipant, room_id=room_id, user=request.user)
        text = request.data.get("text", "").strip()
        if not text:
            return Response({"detail": "Message text is required."}, status=status.HTTP_400_BAD_REQUEST)
        msg = Message.objects.create(room_id=room_id, sender=request.user, text=text, media_url=request.data.get("media_url", ""))
        for p in ChatParticipant.objects.filter(room_id=room_id).exclude(user=request.user).select_related("user"):
            notify_user(p.user, "new_message", f"New message from @{request.user.username}", text[:120], actor=request.user, data={"room_id": str(room_id)})
        return Response(MessageSerializer(msg, context={"request": request}).data, status=status.HTTP_201_CREATED)


class NotificationListView(generics.ListAPIView):
    serializer_class = NotificationSerializer

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user).select_related("actor")


class MarkNotificationsReadView(APIView):
    def post(self, request):
        Notification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        return Response({"marked_read": True})
