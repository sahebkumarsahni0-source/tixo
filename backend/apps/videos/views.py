import re
from django.db import transaction
from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Follow, User
from apps.accounts.serializers import UserPublicSerializer
from apps.moderation.services import analyze_text_safety, run_video_moderation_pipeline
from .models import Hashtag, MusicTrack, Report, Video, VideoComment, VideoLike, VideoSave
from .serializers import (
    HashtagSerializer,
    MusicTrackSerializer,
    ReportSerializer,
    VideoCommentSerializer,
    VideoSerializer,
    VideoUploadSerializer,
)


class VideoFeedView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = VideoSerializer

    def get_queryset(self):
        tab = self.request.query_params.get("tab", "foryou")
        qs = Video.objects.filter(
            moderation_status="approved",
            visibility="public",
            creator__is_banned=False,
        ).select_related("creator", "music").prefetch_related("hashtags")

        if tab == "following" and self.request.user.is_authenticated:
            following_ids = Follow.objects.filter(follower=self.request.user).values_list("following_id", flat=True)
            qs = qs.filter(creator_id__in=following_ids)

        return qs.order_by("-creator__is_verified_blue_tick", "-likes_count", "-views_count", "-created_at")


class ExploreView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        q = request.query_params.get("q", "").strip()
        hashtag_q = request.query_params.get("hashtag", "").strip().lstrip("#")

        videos_qs = Video.objects.filter(moderation_status="approved", visibility="public", creator__is_banned=False)
        creators_qs = User.objects.filter(is_banned=False)

        if q:
            videos_qs = videos_qs.filter(Q(caption__icontains=q) | Q(hashtags__name__icontains=q)).distinct()
            creators_qs = creators_qs.filter(Q(username__icontains=q) | Q(full_name__icontains=q))
        if hashtag_q:
            videos_qs = videos_qs.filter(hashtags__name__iexact=hashtag_q)

        trending_tags = Hashtag.objects.order_by("-usage_count")[:15]
        return Response({
            "trending_hashtags": HashtagSerializer(trending_tags, many=True).data,
            "creators": UserPublicSerializer(creators_qs[:15], many=True, context={"request": request}).data,
            "videos": VideoSerializer(videos_qs.order_by("-views_count", "-likes_count")[:30], many=True, context={"request": request}).data,
        })


class VideoUploadView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        if not request.user.can_upload():
            return Response(
                {"detail": "Your account is currently restricted from uploading videos due to policy strikes."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = VideoUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        music = None
        if data.get("music_id"):
            music = get_object_or_404(MusicTrack, id=data["music_id"])
            MusicTrack.objects.filter(id=music.id).update(usage_count=F("usage_count") + 1)

        video = Video.objects.create(
            creator=request.user,
            raw_file=data["video_file"],
            caption=data.get("caption", ""),
            music=music,
            visibility=data["visibility"],
            allow_comments=data["allow_comments"],
            moderation_status="pending",
        )

        raw_tags = set(t.strip().lstrip("#").lower() for t in data.get("hashtags", []) if t.strip())
        raw_tags.update(t.lower() for t in re.findall(r"#([A-Za-z0-9_]+)", video.caption))
        for tag_name in raw_tags:
            tag, _ = Hashtag.objects.get_or_create(name=tag_name[:64])
            Hashtag.objects.filter(id=tag.id).update(usage_count=F("usage_count") + 1)
            video.hashtags.add(tag)

        mod_result = run_video_moderation_pipeline(video)

        return Response(
            {
                "video": VideoSerializer(video, context={"request": request}).data,
                "moderation": {
                    "status": video.moderation_status,
                    "risk_score": video.risk_score,
                    "decision": mod_result.decision,
                },
            },
            status=status.HTTP_201_CREATED,
        )


class VideoDetailView(generics.RetrieveDestroyAPIView):
    serializer_class = VideoSerializer
    queryset = Video.objects.all()

    def get_permissions(self):
        if self.request.method == "GET":
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        is_owner_or_staff = request.user.is_authenticated and (instance.creator_id == request.user.id or request.user.is_staff)
        if instance.moderation_status != "approved" and not is_owner_or_staff:
            return Response({"detail": "Video is not publicly available."}, status=status.HTTP_403_FORBIDDEN)
        Video.objects.filter(id=instance.id).update(views_count=F("views_count") + 1)
        instance.refresh_from_db()
        return Response(self.get_serializer(instance).data)

    def perform_destroy(self, instance):
        if instance.creator_id != self.request.user.id and not self.request.user.is_staff:
            raise permissions.PermissionDenied("You can only delete your own videos.")
        instance.delete()


class ToggleVideoLikeView(APIView):
    @transaction.atomic
    def post(self, request, pk):
        video = get_object_or_404(Video, id=pk, moderation_status="approved")
        like = VideoLike.objects.filter(user=request.user, video=video).first()
        if like:
            like.delete()
            Video.objects.filter(id=video.id, likes_count__gt=0).update(likes_count=F("likes_count") - 1)
            return Response({"liked": False})
        VideoLike.objects.create(user=request.user, video=video)
        Video.objects.filter(id=video.id).update(likes_count=F("likes_count") + 1)
        return Response({"liked": True}, status=status.HTTP_201_CREATED)


class ToggleVideoSaveView(APIView):
    @transaction.atomic
    def post(self, request, pk):
        video = get_object_or_404(Video, id=pk, moderation_status="approved")
        saved = VideoSave.objects.filter(user=request.user, video=video).first()
        if saved:
            saved.delete()
            Video.objects.filter(id=video.id, saves_count__gt=0).update(saves_count=F("saves_count") - 1)
            return Response({"saved": False})
        VideoSave.objects.create(user=request.user, video=video)
        Video.objects.filter(id=video.id).update(saves_count=F("saves_count") + 1)
        return Response({"saved": True}, status=status.HTTP_201_CREATED)


class VideoShareView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request, pk):
        video = get_object_or_404(Video, id=pk, moderation_status="approved")
        Video.objects.filter(id=video.id).update(shares_count=F("shares_count") + 1)
        return Response({"shared": True})


class VideoCommentListCreateView(generics.ListCreateAPIView):
    serializer_class = VideoCommentSerializer

    def get_permissions(self):
        if self.request.method == "GET":
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        return VideoComment.objects.filter(video_id=self.kwargs["pk"], is_hidden=False).select_related("user").order_by("-created_at")

    def create(self, request, *args, **kwargs):
        video = get_object_or_404(Video, id=self.kwargs["pk"], moderation_status="approved")
        if not video.allow_comments:
            return Response({"detail": "Comments are disabled for this video."}, status=status.HTTP_403_FORBIDDEN)
        text = request.data.get("text", "").strip()
        if not text:
            return Response({"detail": "Comment text is required."}, status=status.HTTP_400_BAD_REQUEST)

        text_score, labels = analyze_text_safety(text)
        if text_score >= 0.85:
            return Response(
                {"detail": "Comment blocked by safety moderation.", "labels": labels},
                status=status.HTTP_400_BAD_REQUEST,
            )

        comment = VideoComment.objects.create(
            video=video,
            user=request.user,
            parent_id=request.data.get("parent"),
            text=text,
            is_flagged=text_score >= 0.45,
        )
        Video.objects.filter(id=video.id).update(comments_count=F("comments_count") + 1)
        return Response(VideoCommentSerializer(comment).data, status=status.HTTP_201_CREATED)


class MusicListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = MusicTrackSerializer
    queryset = MusicTrack.objects.filter(is_copyright_cleared=True).order_by("-usage_count")


class ReportCreateView(generics.CreateAPIView):
    serializer_class = ReportSerializer

    def perform_create(self, serializer):
        serializer.save(reporter=self.request.user)
