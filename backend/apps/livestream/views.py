from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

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
        return Response(LiveStreamSerializer(stream).data, status=status.HTTP_201_CREATED)


class EndLiveStreamView(APIView):
    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, host=request.user)
        stream.status = "ended"
        stream.ended_at = timezone.now()
        stream.save(update_fields=["status", "ended_at"])
        return Response(LiveStreamSerializer(stream).data)


class LiveStreamCommentView(APIView):
    def post(self, request, stream_id):
        stream = get_object_or_404(LiveStream, id=stream_id, status="live")
        text = request.data.get("text", "").strip()
        if not text:
            return Response({"detail": "Text required."}, status=status.HTTP_400_BAD_REQUEST)
        c = LiveComment.objects.create(stream=stream, user=request.user, text=text)
        return Response({"id": str(c.id), "username": request.user.username, "text": c.text}, status=status.HTTP_201_CREATED)
