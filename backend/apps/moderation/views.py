from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.response import Response
from apps.videos.models import Video
from .models import Appeal, ModerationLog, ModerationResult
from .serializers import AppealSerializer, ModerationResultSerializer


class MyModerationVideosView(generics.ListAPIView):
    serializer_class = ModerationResultSerializer

    def get_queryset(self):
        return ModerationResult.objects.filter(video__creator=self.request.user).select_related("video", "video__creator").order_by("-created_at")


class AppealListCreateView(generics.ListCreateAPIView):
    serializer_class = AppealSerializer

    def get_queryset(self):
        return Appeal.objects.filter(user=self.request.user).select_related("video", "user").order_by("-created_at")

    def create(self, request, *args, **kwargs):
        video = get_object_or_404(Video, id=request.data.get("video"), creator=request.user)
        if video.moderation_status not in ("rejected", "human_review"):
            return Response({"detail": "Only rejected or flagged videos can be appealed."}, status=status.HTTP_400_BAD_REQUEST)
        if Appeal.objects.filter(video=video, status="pending").exists():
            return Response({"detail": "An appeal for this video is already pending."}, status=status.HTTP_400_BAD_REQUEST)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        appeal = serializer.save(user=request.user, video=video)

        ModerationLog.objects.create(
            video=video,
            actor=request.user,
            actor_type="system",
            action="appeal_submitted",
            previous_status=video.moderation_status,
            new_status=video.moderation_status,
            risk_score=video.risk_score,
            metadata={"appeal_id": str(appeal.id)},
        )
        return Response(AppealSerializer(appeal).data, status=status.HTTP_201_CREATED)
