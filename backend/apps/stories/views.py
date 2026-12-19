import json
from datetime import timedelta
from django.db import transaction
from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Follow, User
from apps.messaging.models import ChatParticipant, ChatRoom, Message, Notification
from apps.messaging.services import notify_user
from .models import (
    Story,
    StoryArchive,
    StoryHighlight,
    StoryHighlightItem,
    StoryMedia,
    StoryMention,
    StoryPrivacy,
    StoryReaction,
    StoryReply,
    StoryView,
)
from .serializers import StoryHighlightSerializer, StoryPrivacySerializer, StorySerializer


def _parse_json_field(val, default):
    if isinstance(val, (dict, list)):
        return val
    if isinstance(val, str) and val.strip():
        try:
            return json.loads(val)
        except Exception:
            return default
    return default


def _can_view_story(viewer, story: Story, following_ids: set[str]) -> bool:
    owner_id = str(story.user_id)
    if viewer.is_authenticated and str(viewer.id) == owner_id:
        return True
    if story.is_expired or story.expires_at <= timezone.now():
        return False

    viewer_id = str(viewer.id) if viewer.is_authenticated else ""
    if viewer_id and viewer_id in [str(x) for x in (story.hidden_from or [])]:
        return False

    if story.audience == "everyone":
        return True
    if not viewer.is_authenticated:
        return False
    if story.audience == "followers":
        return owner_id in following_ids
    if story.audience == "close_friends":
        priv = StoryPrivacy.objects.filter(user_id=story.user_id).first()
        cf = [str(x) for x in (priv.close_friends if priv else [])]
        return viewer_id in cf
    if story.audience == "custom":
        return viewer_id in [str(x) for x in (story.allowed_users or [])]
    return False


def _user_summary(u, request):
    avatar = getattr(u, "avatar_url", "") or ""
    if not avatar and getattr(u, "avatar", None):
        avatar = request.build_absolute_uri(u.avatar.url)
    return {
        "id": str(u.id),
        "username": u.username,
        "full_name": u.full_name or u.username,
        "avatar_url": avatar,
        "is_verified_blue_tick": bool(getattr(u, "is_verified_blue_tick", False)),
        "verification_tier": getattr(u, "verification_tier", "none"),
    }


class StoryFeedView(APIView):
    """
    GET /api/v1/stories/feed/
    Order:
    1. Your Story
    2. Followed users' stories
    3. Recommended public stories
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        now = timezone.now()
        user = request.user
        following_ids = set()
        if user.is_authenticated:
            following_ids = {
                str(fid) for fid in Follow.objects.filter(follower=user).values_list("following_id", flat=True)
            }

        qs = (
            Story.objects.filter(is_expired=False, expires_at__gt=now)
            .select_related("user")
            .prefetch_related("media_items")
            .order_by("created_at")
        )

        viewed_ids = set()
        reaction_map = {}
        if user.is_authenticated:
            viewed_ids = {
                str(sid) for sid in StoryView.objects.filter(viewer=user, story__expires_at__gt=now).values_list("story_id", flat=True)
            }
            for rx in StoryReaction.objects.filter(user=user, story__expires_at__gt=now):
                reaction_map[str(rx.story_id)] = rx

        ctx = {"request": request, "viewed_ids": viewed_ids, "reaction_map": reaction_map}

        grouped = {}
        for s in qs:
            if not _can_view_story(user, s, following_ids):
                continue
            uid = str(s.user_id)
            if uid not in grouped:
                grouped[uid] = {"user": _user_summary(s.user, request), "stories": [], "has_unseen": False, "is_me": False, "is_following": uid in following_ids}
            grouped[uid]["stories"].append(s)
            if str(s.id) not in viewed_ids:
                grouped[uid]["has_unseen"] = True

        me_id = str(user.id) if user.is_authenticated else ""
        my_group = None
        if me_id:
            if me_id in grouped:
                my_group = grouped.pop(me_id)
                my_group["is_me"] = True
                my_group["stories"] = StorySerializer(my_group["stories"], many=True, context=ctx).data
            else:
                my_group = {
                    "user": _user_summary(user, request),
                    "stories": [],
                    "has_unseen": False,
                    "is_me": True,
                    "is_following": False,
                }

        followed_groups = []
        recommended_groups = []
        for uid, g in grouped.items():
            g["stories"] = StorySerializer(g["stories"], many=True, context=ctx).data
            if uid in following_ids:
                followed_groups.append(g)
            else:
                recommended_groups.append(g)

        followed_groups.sort(key=lambda x: (not x["has_unseen"],))
        recommended_groups.sort(key=lambda x: (not x["has_unseen"],))

        return Response({
            "my_story": my_group,
            "groups": ([my_group] if my_group and my_group["stories"] else []) + followed_groups + recommended_groups,
            "followed": followed_groups,
            "recommended": recommended_groups,
        })


class StoryCreateView(APIView):
    """POST /api/v1/stories/create/"""
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        data = request.data
        story_type = str(data.get("story_type", "photo")).lower()
        if story_type not in {"photo", "video", "text", "collage"}:
            story_type = "photo"

        duration = int(data.get("duration_seconds") or (5 if story_type != "video" else 15))
        duration = max(1, min(60, duration))

        priv, _ = StoryPrivacy.objects.get_or_create(user=request.user)
        audience = str(data.get("audience") or priv.default_audience or "everyone")
        if audience not in {"everyone", "followers", "close_friends", "custom"}:
            audience = "everyone"

        allowed_users = _parse_json_field(data.get("allowed_users"), priv.custom_users or [])
        hidden_from = _parse_json_field(data.get("hidden_from"), priv.hide_from or [])
        style_data = _parse_json_field(data.get("style_data"), {})
        music_data = _parse_json_field(data.get("music_data"), {})
        save_to_archive = str(data.get("save_to_archive", "true" if priv.auto_archive else "false")).lower() in {"true", "1", "yes"}
        allow_sharing = str(data.get("allow_sharing", "true" if priv.allow_sharing else "false")).lower() in {"true", "1", "yes"}

        story = Story.objects.create(
            user=request.user,
            story_type=story_type,
            caption=str(data.get("caption", ""))[:500],
            text_content=str(data.get("text_content", ""))[:1000],
            style_data=style_data,
            music_data=music_data,
            location=str(data.get("location", ""))[:160],
            audience=audience,
            allowed_users=allowed_users if isinstance(allowed_users, list) else [],
            hidden_from=hidden_from if isinstance(hidden_from, list) else [],
            allow_sharing=allow_sharing,
            duration_seconds=duration,
            expires_at=timezone.now() + timedelta(hours=24),
        )

        # Support multiple media URLs (JSON list) or single media_url / uploaded files
        media_items_in = _parse_json_field(data.get("media_items"), [])
        pos = 0
        for item in (media_items_in if isinstance(media_items_in, list) else []):
            url = str(item.get("media_url") or item.get("url") or "").strip()
            if not url:
                continue
            mtype = "video" if str(item.get("media_type", "")).lower() == "video" else "image"
            StoryMedia.objects.create(
                story=story,
                media_type=mtype,
                media_url=url,
                thumbnail_url=str(item.get("thumbnail_url", "")),
                duration_seconds=min(60, int(item.get("duration_seconds") or duration)),
                position=pos,
            )
            pos += 1

        if pos == 0:
            single_url = str(data.get("media_url", "")).strip()
            uploaded_files = request.FILES.getlist("files") or ([request.FILES["file"]] if "file" in request.FILES else [])
            if single_url:
                StoryMedia.objects.create(
                    story=story,
                    media_type="video" if story_type == "video" else "image",
                    media_url=single_url,
                    thumbnail_url=str(data.get("thumbnail_url", "")),
                    duration_seconds=duration,
                    position=0,
                )
            for f in uploaded_files:
                ctype = getattr(f, "content_type", "") or ""
                StoryMedia.objects.create(
                    story=story,
                    media_type="video" if "video" in ctype or story_type == "video" else "image",
                    file=f,
                    duration_seconds=duration,
                    position=pos,
                )
                pos += 1

        # Mentions + notifications
        mentions = _parse_json_field(data.get("mentions"), [])
        for m in (mentions if isinstance(mentions, list) else []):
            mu = User.objects.filter(Q(username__iexact=str(m).lstrip("@")) | Q(id=str(m)) if len(str(m)) == 36 else Q(username__iexact=str(m).lstrip("@"))).first()
            if mu and mu.id != request.user.id:
                StoryMention.objects.get_or_create(story=story, mentioned_user=mu)
                try:
                    notify_user(mu, request.user, "story_mention", "Story Mention", f"@{request.user.username} mentioned you in their story", {"story_id": str(story.id)})
                except Exception:
                    Notification.objects.create(recipient=mu, actor=request.user, notif_type="story_mention", title="Story Mention", body=f"@{request.user.username} mentioned you in their story", data={"story_id": str(story.id)})

        if save_to_archive:
            StoryArchive.objects.get_or_create(user=request.user, story=story)

        return Response(StorySerializer(story, context={"request": request}).data, status=status.HTTP_201_CREATED)


class UserStoriesView(APIView):
    """GET /api/v1/stories/user/<uuid:user_id>/"""
    permission_classes = [permissions.AllowAny]

    def get(self, request, user_id):
        target = get_object_or_404(User, id=user_id)
        now = timezone.now()
        following_ids = set()
        if request.user.is_authenticated:
            following_ids = {
                str(fid) for fid in Follow.objects.filter(follower=request.user).values_list("following_id", flat=True)
            }
        qs = Story.objects.filter(user=target, is_expired=False, expires_at__gt=now).prefetch_related("media_items").order_by("created_at")
        visible = [s for s in qs if _can_view_story(request.user, s, following_ids)]
        return Response({
            "user": _user_summary(target, request),
            "stories": StorySerializer(visible, many=True, context={"request": request}).data,
        })


class StoryViewRecordView(APIView):
    """POST /api/v1/stories/<uuid:story_id>/view/ — unique view per user"""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, story_id):
        story = get_object_or_404(Story, id=story_id)
        if str(story.user_id) == str(request.user.id):
            return Response({"viewed": True, "views_count": story.views_count})
        _, created = StoryView.objects.get_or_create(story=story, viewer=request.user)
        if created:
            Story.objects.filter(id=story.id).update(views_count=F("views_count") + 1)
            story.refresh_from_db(fields=["views_count"])
        return Response({"viewed": True, "unique_new": created, "views_count": story.views_count})


class StoryLikeView(APIView):
    """POST /api/v1/stories/<uuid:story_id>/like/"""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, story_id):
        story = get_object_or_404(Story, id=story_id)
        rx, _ = StoryReaction.objects.get_or_create(story=story, user=request.user)
        rx.is_like = not rx.is_like
        rx.save(update_fields=["is_like"])
        likes_count = StoryReaction.objects.filter(story=story, is_like=True).count()
        Story.objects.filter(id=story.id).update(likes_count=likes_count)
        if rx.is_like and story.user_id != request.user.id:
            Notification.objects.create(
                recipient=story.user,
                actor=request.user,
                notif_type="story_like",
                title="Story Like",
                body=f"@{request.user.username} liked your story",
                data={"story_id": str(story.id)},
            )
        return Response({"liked": rx.is_like, "likes_count": likes_count})


class StoryReactView(APIView):
    """POST /api/v1/stories/<uuid:story_id>/react/"""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, story_id):
        story = get_object_or_404(Story, id=story_id)
        emoji = str(request.data.get("emoji", "")).strip()[:16]
        if not emoji:
            return Response({"detail": "Emoji is required."}, status=status.HTTP_400_BAD_REQUEST)
        rx, _ = StoryReaction.objects.get_or_create(story=story, user=request.user)
        rx.emoji = emoji
        rx.save(update_fields=["emoji"])
        if story.user_id != request.user.id:
            Notification.objects.create(
                recipient=story.user,
                actor=request.user,
                notif_type="story_reaction",
                title="Story Reaction",
                body=f"@{request.user.username} reacted {emoji} to your story",
                data={"story_id": str(story.id), "emoji": emoji},
            )
        return Response({"reacted": True, "emoji": emoji})


class StoryReplyView(APIView):
    """POST /api/v1/stories/<uuid:story_id>/reply/ — saves reply AND delivers straight to DM inbox!"""
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, story_id):
        story = get_object_or_404(Story, id=story_id)
        text = str(request.data.get("text", "")).strip()[:1000]
        if not text:
            return Response({"detail": "Reply text is required."}, status=status.HTTP_400_BAD_REQUEST)

        reply = StoryReply.objects.create(story=story, sender=request.user, text=text)

        # Deliver reply directly into the creator's DM chat room (Inbox)
        room_id = None
        if story.user_id != request.user.id:
            my_rooms = ChatParticipant.objects.filter(user=request.user, room__is_group=False).values_list("room_id", flat=True)
            shared = ChatParticipant.objects.filter(room_id__in=my_rooms, user=story.user).first()
            if shared:
                room = shared.room
            else:
                room = ChatRoom.objects.create(is_group=False, created_by=request.user)
                ChatParticipant.objects.create(room=room, user=request.user, is_accepted=True)
                ChatParticipant.objects.create(room=room, user=story.user, is_accepted=True)
            room_id = str(room.id)
            preview = story.media_items.first()
            Message.objects.create(
                room=room,
                sender=request.user,
                msg_type="text",
                text=f"Replied to your story: {text}",
                media_url=preview.thumbnail_url or preview.media_url if preview else "",
                payload={"story_id": str(story.id), "story_type": story.story_type},
            )
            Notification.objects.create(
                recipient=story.user,
                actor=request.user,
                notif_type="story_reply",
                title="Story Reply",
                body=f"@{request.user.username}: {text[:80]}",
                data={"story_id": str(story.id), "room_id": room_id},
            )

        return Response({"id": str(reply.id), "text": text, "room_id": room_id}, status=status.HTTP_201_CREATED)


class StoryDeleteView(APIView):
    """DELETE /api/v1/stories/<uuid:story_id>/"""
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, story_id):
        story = get_object_or_404(Story, id=story_id)
        if story.user_id != request.user.id and not request.user.is_staff:
            return Response({"detail": "Not allowed."}, status=status.HTTP_403_FORBIDDEN)
        story.delete()
        return Response({"deleted": True})


class StoryViewersView(APIView):
    """GET /api/v1/stories/<uuid:story_id>/viewers/ — creator only"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, story_id):
        story = get_object_or_404(Story, id=story_id)
        if story.user_id != request.user.id:
            return Response({"detail": "Only the creator can view viewers."}, status=status.HTTP_403_FORBIDDEN)
        views = StoryView.objects.filter(story=story).select_related("viewer").order_by("-viewed_at")
        reactions = {str(r.user_id): r for r in StoryReaction.objects.filter(story=story)}
        out = []
        for v in views:
            rx = reactions.get(str(v.viewer_id))
            item = _user_summary(v.viewer, request)
            item["viewed_at"] = v.viewed_at.isoformat()
            item["is_like"] = bool(rx and rx.is_like)
            item["emoji"] = rx.emoji if rx else ""
            out.append(item)
        return Response({
            "views_count": story.views_count,
            "likes_count": story.likes_count,
            "viewers": out,
        })


class StoryArchiveView(APIView):
    """POST /api/v1/stories/<uuid:story_id>/archive/"""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, story_id):
        story = get_object_or_404(Story, id=story_id)
        if story.user_id != request.user.id:
            return Response({"detail": "Not allowed."}, status=status.HTTP_403_FORBIDDEN)
        StoryArchive.objects.get_or_create(user=request.user, story=story)
        story.is_archived = True
        story.save(update_fields=["is_archived"])
        return Response({"archived": True})


class StoryHighlightListCreateView(APIView):
    """GET /api/v1/stories/highlights/  |  POST /api/v1/stories/highlights/create/"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        uid = request.query_params.get("user_id") or str(request.user.id)
        qs = StoryHighlight.objects.filter(user_id=uid).prefetch_related("items__story__media_items")
        return Response(StoryHighlightSerializer(qs, many=True, context={"request": request}).data)

    def post(self, request):
        name = str(request.data.get("name", "")).strip()[:60]
        if not name:
            return Response({"detail": "Highlight name is required."}, status=status.HTTP_400_BAD_REQUEST)
        story_ids = request.data.get("story_ids") or []
        hl = StoryHighlight.objects.create(
            user=request.user,
            name=name,
            cover_url=str(request.data.get("cover_url", "")),
        )
        for idx, sid in enumerate(story_ids if isinstance(story_ids, list) else []):
            st = Story.objects.filter(id=sid, user=request.user).first()
            if st:
                StoryHighlightItem.objects.get_or_create(highlight=hl, story=st, defaults={"position": idx})
        return Response(StoryHighlightSerializer(hl, context={"request": request}).data, status=status.HTTP_201_CREATED)


class StoryPrivacyView(APIView):
    """GET / PUT /api/v1/stories/privacy/"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        priv, _ = StoryPrivacy.objects.get_or_create(user=request.user)
        return Response(StoryPrivacySerializer(priv).data)

    def put(self, request):
        priv, _ = StoryPrivacy.objects.get_or_create(user=request.user)
        ser = StoryPrivacySerializer(priv, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)
