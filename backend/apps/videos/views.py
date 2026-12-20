import os
import re
import requests as http_requests
from django.db import transaction
from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Follow, User
from apps.accounts.serializers import UserPublicSerializer
from apps.moderation.services import analyze_text_safety, run_video_moderation_pipeline
from .models import Hashtag, MusicTrack, Report, SavedMusic, Video, VideoComment, VideoLike, VideoRepost, VideoSave
from .serializers import (
    HashtagSerializer,
    MusicTrackSerializer,
    ReportSerializer,
    VideoCommentSerializer,
    VideoSerializer,
    VideoUploadSerializer,
)

FALLBACK_TRENDING_SONGS = [
    {
        "external_id": "itunes_fallback_1",
        "title": "Kajri Gaavela Kamariya",
        "artist": "Neelkamal Singh, Vinay Vinayak",
        "duration_seconds": 255,
        "cover_url": "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/55/31/98/5531987b-92c4-2d1a-56d3-2285a080886a/cover.jpg/200x200bb.jpg",
        "audio_url": "",
    },
    {
        "external_id": "itunes_fallback_2",
        "title": "Sohnea",
        "artist": "Miss Pooja",
        "duration_seconds": 269,
        "cover_url": "",
        "audio_url": "",
    },
    {
        "external_id": "itunes_fallback_3",
        "title": "Aail Badu Nache",
        "artist": "Ritesh Pandey, Shilpi Raj",
        "duration_seconds": 217,
        "cover_url": "",
        "audio_url": "",
    },
    {
        "external_id": "itunes_fallback_4",
        "title": "Kala Chashma",
        "artist": "Amar Arshi, Badshah, Neha Kakkar",
        "duration_seconds": 187,
        "cover_url": "",
        "audio_url": "",
    },
    {
        "external_id": "itunes_fallback_5",
        "title": "Dilwa Ke Raniya",
        "artist": "Manish Samrat",
        "duration_seconds": 235,
        "cover_url": "",
        "audio_url": "",
    },
]


def _get_or_create_external_music(ext: dict) -> MusicTrack | None:
    if not ext or not isinstance(ext, dict):
        return None
    title = str(ext.get("title", "")).strip()[:120]
    artist = str(ext.get("artist", "Unknown Artist")).strip()[:120]
    if not title:
        return None
    external_id = str(ext.get("external_id", "")).strip()[:120]
    cover_url = str(ext.get("cover_url", "")).strip()[:1000]
    audio_url = str(ext.get("audio_url", "")).strip()[:1000]
    duration_seconds = int(ext.get("duration_seconds") or 30)

    track = None
    if external_id:
        track = MusicTrack.objects.filter(external_id=external_id).first()
    if not track:
        track = MusicTrack.objects.filter(title__iexact=title, artist__iexact=artist).first()
    if not track:
        track = MusicTrack.objects.create(
            title=title,
            artist=artist,
            external_id=external_id,
            cover_url=cover_url,
            audio_url=audio_url,
            duration_seconds=max(1, duration_seconds),
            is_copyright_cleared=True,
        )
    else:
        changed = False
        if cover_url and not track.cover_url:
            track.cover_url = cover_url
            changed = True
        if audio_url and not track.audio_url:
            track.audio_url = audio_url
            changed = True
        if changed:
            track.save(update_fields=["cover_url", "audio_url"])
    return track


class VideoFeedView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = VideoSerializer

    def get_queryset(self):
        tab = self.request.query_params.get("tab", "foryou")
        post_type = self.request.query_params.get("post_type", "").strip().lower()
        qs = Video.objects.filter(
            moderation_status="approved",
            visibility="public",
            creator__is_banned=False,
        ).select_related("creator", "music").prefetch_related("hashtags")

        if tab == "following" and self.request.user.is_authenticated:
            following_ids = Follow.objects.filter(follower=self.request.user).values_list("following_id", flat=True)
            qs = qs.filter(creator_id__in=following_ids)

        if post_type in ("post", "reel"):
            qs = qs.filter(post_type=post_type)
        return qs.order_by("-created_at", "-creator__is_verified_blue_tick", "-likes_count")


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


class UploadConfigView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({
            "cloudinary_cloud_name": os.getenv("CLOUDINARY_CLOUD_NAME", "").strip(),
            "cloudinary_upload_preset": os.getenv("CLOUDINARY_UPLOAD_PRESET", "").strip(),
        })


class VideoUploadView(APIView):
    parser_classes = [JSONParser, MultiPartParser, FormParser]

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
        elif data.get("external_music"):
            music = _get_or_create_external_music(data["external_music"])
            if music:
                MusicTrack.objects.filter(id=music.id).update(usage_count=F("usage_count") + 1)

        video = Video.objects.create(
            creator=request.user,
            raw_file=data.get("video_file"),
            video_url=data.get("video_url", ""),
            thumbnail_url=data.get("thumbnail_url", ""),
            post_type=data.get("post_type", "reel"),
            media_type=data.get("media_type", "video"),
            duration_seconds=data.get("duration_seconds", 15.0),
            filter_name=data.get("filter_name", "normal"),
            location=data.get("location", ""),
            mute_original_audio=data.get("mute_original_audio", False),
            caption=data.get("caption", ""),
            music=music,
            visibility=data["visibility"],
            allow_comments=data["allow_comments"],
            moderation_status="pending",
        )

        if not music and video.video_url and "res.cloudinary.com" in video.video_url and "/video/upload/" in video.video_url:
            extracted_audio = video.video_url.replace("/video/upload/", "/video/upload/f_mp3/", 1)
            thumb_cover = video.thumbnail_url or request.user.avatar_url or ""
            orig_track = MusicTrack.objects.create(
                title=f"Original Audio - @{request.user.username}",
                artist=request.user.full_name or request.user.username,
                audio_url=extracted_audio,
                cover_url=thumb_cover,
                external_id=f"orig_{video.id}",
                duration_seconds=max(5, int(video.duration_seconds or 15)),
                usage_count=1,
            )
            video.music = orig_track
            video.save(update_fields=["music"])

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


class ToggleVideoRepostView(APIView):
    @transaction.atomic
    def post(self, request, pk):
        video = get_object_or_404(Video, id=pk, moderation_status="approved")
        repost = VideoRepost.objects.filter(user=request.user, video=video).first()
        if repost:
            repost.delete()
            Video.objects.filter(id=video.id, reposts_count__gt=0).update(reposts_count=F("reposts_count") - 1)
            return Response({"reposted": False})
        VideoRepost.objects.create(user=request.user, video=video)
        Video.objects.filter(id=video.id).update(reposts_count=F("reposts_count") + 1)
        return Response({"reposted": True}, status=status.HTTP_201_CREATED)


class VideoShareView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request, pk):
        from urllib.parse import quote
        video = get_object_or_404(Video, id=pk, moderation_status="approved")
        Video.objects.filter(id=video.id).update(shares_count=F("shares_count") + 1)
        raw_url = video.video_url or (video.raw_file.url if video.raw_file else "")
        watermark_url = raw_url
        uname = (video.creator.username or "tixo").replace("/", "")
        if raw_url and "res.cloudinary.com" in raw_url and "/video/upload/" in raw_url:
            brand = quote("TIXO")
            handle = quote(f"@{uname}")
            dur = max(4, int(video.duration_seconds or 10))
            outro_start = max(2, dur - 2)
            transform = (
                f"fl_attachment:tixo_{uname}/"
                f"l_text:Arial_24_bold:{brand},co_rgb:EC4899,e_shadow:35/fl_layer_apply,g_south_east,x_24,y_58/"
                f"l_text:Arial_20_bold:{handle},co_white,e_shadow:35/fl_layer_apply,g_south_east,x_24,y_30/"
                f"l_text:Arial_56_bold:{brand},co_rgb:EC4899,e_shadow:50/fl_layer_apply,g_center,y_-28,so_{outro_start}/"
                f"l_text:Arial_26_bold:{handle},co_white,e_shadow:45/fl_layer_apply,g_center,y_28,so_{outro_start}"
            )
            watermark_url = raw_url.replace("/video/upload/", f"/video/upload/{transform}/", 1)
        return Response({
            "shared": True,
            "watermark_url": watermark_url,
            "playback_url": raw_url,
            "share_text": f"Watch @{uname} on Tixo! Download watermarked video: {watermark_url}",
        })


class VideoCommentListCreateView(generics.ListCreateAPIView):
    serializer_class = VideoCommentSerializer

    def get_permissions(self):
        if self.request.method == "GET":
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        return VideoComment.objects.filter(video_id=self.kwargs["pk"], parent__isnull=True, is_hidden=False).select_related("user", "video").order_by("-likes_count", "-created_at")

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


class MusicSearchView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        q = request.query_params.get("q", "").strip()
        tab = request.query_params.get("tab", "foryou").strip().lower()

        saved_ext_ids = set()
        saved_ids = set()
        if request.user.is_authenticated:
            saved_qs = SavedMusic.objects.filter(user=request.user).select_related("music")
            saved_ids = {str(s.music_id) for s in saved_qs}
            saved_ext_ids = {s.music.external_id for s in saved_qs if s.music.external_id}

        if tab == "saved":
            if not request.user.is_authenticated:
                return Response([])
            tracks = [s.music for s in SavedMusic.objects.filter(user=request.user).select_related("music").order_by("-created_at")]
            return Response([
                {
                    "id": str(t.id),
                    "external_id": t.external_id,
                    "title": t.title,
                    "artist": t.artist,
                    "cover_url": t.cover_url,
                    "audio_url": t.audio_url or (t.audio_file.url if t.audio_file else ""),
                    "duration_seconds": t.duration_seconds,
                    "is_saved": True,
                    "source": "saved",
                }
                for t in tracks
            ])

        if tab == "original":
            qs = MusicTrack.objects.filter(is_copyright_cleared=True).order_by("-usage_count")[:25]
            return Response([
                {
                    "id": str(t.id),
                    "external_id": t.external_id,
                    "title": t.title,
                    "artist": t.artist,
                    "cover_url": t.cover_url,
                    "audio_url": t.audio_url or (t.audio_file.url if t.audio_file else ""),
                    "duration_seconds": t.duration_seconds,
                    "is_saved": str(t.id) in saved_ids,
                    "source": "original",
                }
                for t in qs
            ])

        search_term = q or ("Bollywood trending hits 2026" if tab == "trending" else "Hindi Punjabi Bhojpuri Pop hits")
        results = []
        # Include recent Original / DB Tracks first when not searching specifically
        db_qs = MusicTrack.objects.filter(is_copyright_cleared=True)
        if q:
            db_qs = db_qs.filter(Q(title__icontains=q) | Q(artist__icontains=q))
        for t in db_qs.order_by("-usage_count")[:10]:
            stream = t.audio_url or (t.audio_file.url if t.audio_file else "")
            if stream:
                results.append({
                    "id": str(t.id),
                    "external_id": t.external_id or f"db_{t.id}",
                    "title": t.title,
                    "artist": t.artist,
                    "cover_url": t.cover_url,
                    "audio_url": stream,
                    "duration_seconds": t.duration_seconds,
                    "is_saved": str(t.id) in saved_ids,
                    "source": "original",
                })

        try:
            resp = http_requests.get(
                "https://itunes.apple.com/search",
                params={"term": search_term, "media": "music", "entity": "song", "limit": 25, "country": "IN"},
                timeout=5,
            )
            if resp.status_code == 200:
                for item in resp.json().get("results", []):
                    preview = item.get("previewUrl", "")
                    if not preview:
                        continue
                    ext_id = f"itunes_{item.get('trackId', '')}"
                    results.append({
                        "id": None,
                        "external_id": ext_id,
                        "title": item.get("trackName", "Unknown Track"),
                        "artist": item.get("artistName", "Unknown Artist"),
                        "cover_url": item.get("artworkUrl100", ""),
                        "audio_url": preview,
                        "duration_seconds": max(15, int((item.get("trackTimeMillis") or 30000) / 1000)),
                        "is_saved": ext_id in saved_ext_ids,
                        "source": "internet",
                    })
        except Exception:
            pass

        if len(results) < 12:
            for item in FALLBACK_TRENDING_SONGS:
                if q and q.lower() not in item["title"].lower() and q.lower() not in item["artist"].lower():
                    continue
                results.append({
                    "id": None,
                    **item,
                    "is_saved": item["external_id"] in saved_ext_ids,
                    "source": "curated",
                })

        return Response(results)


class ToggleSaveMusicView(APIView):
    @transaction.atomic
    def post(self, request):
        music_id = request.data.get("music_id")
        if music_id:
            track = get_object_or_404(MusicTrack, id=music_id)
        else:
            track = _get_or_create_external_music(request.data)
            if not track:
                return Response({"detail": "Music title or music_id required."}, status=status.HTTP_400_BAD_REQUEST)

        existing = SavedMusic.objects.filter(user=request.user, music=track).first()
        if existing:
            existing.delete()
            return Response({"saved": False, "music_id": str(track.id)})
        SavedMusic.objects.create(user=request.user, music=track)
        return Response({"saved": True, "music_id": str(track.id)}, status=status.HTTP_201_CREATED)


class ReportCreateView(generics.CreateAPIView):
    serializer_class = ReportSerializer

    def perform_create(self, serializer):
        serializer.save(reporter=self.request.user)


class VideoViewPingView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request, pk):
        video = get_object_or_404(Video, id=pk, moderation_status="approved")
        Video.objects.filter(id=video.id).update(views_count=F("views_count") + 1)
        loc = str(request.data.get("location", "") or "").strip()[:120]
        if not loc and request.user.is_authenticated:
            loc = request.user.last_location or ""
        VideoView.objects.create(
            video=video,
            viewer=request.user if request.user.is_authenticated else None,
            location=loc,
        )
        return Response({"ok": True})


class ToggleCommentLikeView(APIView):
    def post(self, request, comment_id):
        comment = get_object_or_404(VideoComment, id=comment_id, is_hidden=False)
        existing = VideoCommentLike.objects.filter(user=request.user, comment=comment).first()
        if existing:
            existing.delete()
            VideoComment.objects.filter(id=comment.id, likes_count__gt=0).update(likes_count=F("likes_count") - 1)
            liked = False
        else:
            VideoCommentLike.objects.create(user=request.user, comment=comment)
            VideoComment.objects.filter(id=comment.id).update(likes_count=F("likes_count") + 1)
            liked = True
        comment.refresh_from_db()
        return Response({"liked": liked, "likes_count": comment.likes_count})
