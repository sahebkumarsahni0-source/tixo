from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Follow
from apps.accounts.serializers import UserPublicSerializer
from .models import LiveComment, LiveStream


class LiveStreamSerializer(serializers.ModelSerializer):
    host = UserPublicSerializer(read_only=True)

    class Meta:
        model = LiveStream
        fields = [
            "id", "host", "title", "stream_key", "hls_playback_url",
            "status", "viewer_count", "total_coins_received", "started_at", "ended_at",
        ]


class ActiveLiveStreamListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = LiveStreamSerializer
    queryset = LiveStream.objects.filter(status="live").select_related("host").order_by("-viewer_count", "-started_at")


class StartLiveStreamView(APIView):
    def post(self, request):
        if not request.user.can_upload():
            return Response({"detail": "Account restricted from going live."}, status=status.HTTP_403_FORBIDDEN)
        title = request.data.get("title", "").strip() or f"@{request.user.username} is Live!"
        stream = LiveStream.objects.create(
            host=request.user,
            title=title,
            hls_playback_url=f"https://stream.tixo.local/live/{request.user.username}/index.m3u8",
        )
        return Response(LiveStreamSerializer(stream, context={"request": request}).data, status=status.HTTP_201_CREATED)


class EndLiveStreamView(APIView):
    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, host=request.user)
        stream.status = "ended"
        stream.ended_at = timezone.now()
        stream.save(update_fields=["status", "ended_at"])
        return Response(LiveStreamSerializer(stream, context={"request": request}).data)


class JoinLiveStreamView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, status="live")
        LiveStream.objects.filter(id=stream.id).update(viewer_count=F("viewer_count") + 1)
        stream.refresh_from_db()
        return Response(LiveStreamSerializer(stream, context={"request": request}).data)


class LiveStreamCommentView(APIView):
    def get_permissions(self):
        if self.request.method == "GET":
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def _serialize_comment(self, c: LiveComment, following_ids: set):
        return {
            "id": str(c.id),
            "user_id": str(c.user_id),
            "username": c.user.username,
            "full_name": c.user.full_name,
            "verification_tier": c.user.verification_tier,
            "is_following": str(c.user_id) in following_ids,
            "text": c.text,
            "created_at": c.created_at.isoformat(),
        }

    def get(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id)
        comments = LiveComment.objects.filter(stream=stream).select_related("user").order_by("-created_at")[:50]
        following_ids = set()
        if request.user.is_authenticated:
            following_ids = {
                str(uid)
                for uid in Follow.objects.filter(follower=request.user).values_list("following_id", flat=True)
            }
        return Response([self._serialize_comment(c, following_ids) for c in reversed(list(comments))])

    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, status="live")
        text = request.data.get("text", "").strip()
        if not text:
            return Response({"detail": "Text required."}, status=status.HTTP_400_BAD_REQUEST)
        c = LiveComment.objects.create(stream=stream, user=request.user, text=text)
        return Response(self._serialize_comment(c, set()), status=status.HTTP_201_CREATED)
