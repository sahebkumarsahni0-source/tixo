from datetime import timedelta
from django.db import transaction
from django.db.models import Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import BlueTickRequest, User
from apps.accounts.serializers import BlueTickRequestSerializer, UserMeSerializer
from apps.messaging.services import notify_user
from apps.moderation.models import Appeal, ModerationLog, ModerationResult
from apps.moderation.serializers import AppealSerializer, ModerationLogSerializer, ModerationResultSerializer
from apps.videos.models import Report, Video, VideoComment
from apps.videos.serializers import ReportSerializer, VideoSerializer
from apps.wallet.models import CoinTransaction, GiftTransaction, WithdrawalRequest
from apps.wallet.serializers import WithdrawalRequestSerializer
from .models import PlatformSetting


class IsAdminStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)


class PlatformSettingSerializer(serializers.ModelSerializer):
    has_razorpay_secret = serializers.SerializerMethodField()
    razorpay_key_secret_masked = serializers.SerializerMethodField()

    class Meta:
        model = PlatformSetting
        fields = [
            "coin_inr_rate",
            "gift_commission_percent",
            "ai_auto_reject_threshold",
            "ai_human_review_threshold",
            "min_withdrawal_coins",
            "razorpay_key_id",
            "razorpay_key_secret",
            "has_razorpay_secret",
            "razorpay_key_secret_masked",
            "razorpay_mode",
            "updated_at",
        ]
        extra_kwargs = {
            "razorpay_key_secret": {"write_only": True, "required": False, "allow_blank": True},
        }

    def get_has_razorpay_secret(self, obj):
        return bool((obj.razorpay_key_secret or "").strip())

    def get_razorpay_key_secret_masked(self, obj):
        sec = (obj.razorpay_key_secret or "").strip()
        if not sec:
            return ""
        return ("*" * max(4, len(sec) - 4)) + sec[-4:]


class AdminAnalyticsView(APIView):
    permission_classes = [IsAdminStaff]

    def get(self, request):
        total_coin_purchases_inr = CoinTransaction.objects.filter(tx_type="purchase", status="completed").aggregate(
            total=Sum("inr_amount")
        )["total"] or 0
        total_gifts_coins = GiftTransaction.objects.aggregate(total=Sum("coins"))["total"] or 0

        return Response({
            "users_total": User.objects.count(),
            "verified_blue_tick_users": User.objects.filter(is_verified_blue_tick=True).count(),
            "ujla_blue_tick_users": User.objects.filter(verification_tier="ujla_blue").count(),
            "red_tick_users": User.objects.filter(verification_tier="red").count(),
            "banned_users": User.objects.filter(is_banned=True).count(),
            "videos_total": Video.objects.count(),
            "videos_approved": Video.objects.filter(moderation_status="approved").count(),
            "videos_human_review": Video.objects.filter(moderation_status="human_review").count(),
            "videos_rejected": Video.objects.filter(moderation_status="rejected").count(),
            "pending_appeals": Appeal.objects.filter(status="pending").count(),
            "pending_blue_ticks": BlueTickRequest.objects.filter(status="pending").count(),
            "open_reports": Report.objects.filter(status="open").count(),
            "pending_withdrawals": WithdrawalRequest.objects.filter(status="pending").count(),
            "total_coin_purchases_inr": str(total_coin_purchases_inr),
            "total_gifts_coins": total_gifts_coins,
        })


class AdminUserListView(generics.ListAPIView):
    permission_classes = [IsAdminStaff]
    serializer_class = UserMeSerializer

    def get_queryset(self):
        q = self.request.query_params.get("q", "").strip()
        qs = User.objects.order_by("-date_joined")
        if q:
            qs = qs.filter(username__icontains=q)
        return qs


class AdminUserActionView(APIView):
    permission_classes = [IsAdminStaff]

    def post(self, request, user_id):
        target = get_object_or_404(User, id=user_id)
        action = request.data.get("action")
        reason = request.data.get("reason", "")

        if action == "ban":
            target.is_banned = True
            target.ban_reason = reason or "Banned by admin"
        elif action == "unban":
            target.is_banned = False
            target.ban_reason = ""
            target.suspended_until = None
        elif action == "suspend":
            days = int(request.data.get("days", 7))
            target.suspended_until = timezone.now() + timedelta(days=days)
            target.ban_reason = reason
        elif action == "block_upload":
            target.is_upload_blocked = True
        elif action == "unblock_upload":
            target.is_upload_blocked = False
            target.strike_count = 0
        else:
            return Response({"detail": "Invalid action."}, status=status.HTTP_400_BAD_REQUEST)

        target.save()
        return Response(UserMeSerializer(target).data)


class AdminSendNotificationView(APIView):
    """
    Allows Admin to send any custom notification (in-app + FCM push)
    to a specific creator or broadcast to all/verified creators.
    """
    permission_classes = [IsAdminStaff]

    def post(self, request):
        title = request.data.get("title", "").strip()
        body = request.data.get("body", "").strip()
        target = request.data.get("target", "user")  # user | all | creators | verified
        user_id = request.data.get("user_id")

        if not title or not body:
            return Response({"detail": "Both title and body are required."}, status=status.HTTP_400_BAD_REQUEST)

        if target == "user":
            if not user_id:
                return Response({"detail": "user_id is required when target='user'."}, status=status.HTTP_400_BAD_REQUEST)
            recipients = User.objects.filter(id=user_id, is_banned=False)
        elif target == "verified":
            recipients = User.objects.filter(is_banned=False).exclude(verification_tier="none")
        elif target == "creators":
            recipients = User.objects.filter(is_banned=False, videos__isnull=False).distinct()
        else:
            recipients = User.objects.filter(is_banned=False)

        sent_count = 0
        for u in recipients:
            notify_user(
                recipient=u,
                actor=request.user,
                notif_type="admin_announcement",
                title=title,
                body=body,
                data={"from_admin": True},
            )
            sent_count += 1

        return Response({"sent_count": sent_count, "title": title}, status=status.HTTP_201_CREATED)


class AdminModerationQueueView(generics.ListAPIView):
    permission_classes = [IsAdminStaff]
    serializer_class = ModerationResultSerializer

    def get_queryset(self):
        status_filter = self.request.query_params.get("status", "human_review")
        return ModerationResult.objects.filter(video__moderation_status=status_filter).select_related("video", "video__creator").order_by("-created_at")


class AdminModerationDecideView(APIView):
    permission_classes = [IsAdminStaff]

    @transaction.atomic
    def post(self, request, video_id):
        video = get_object_or_404(Video, id=video_id)
        decision = request.data.get("decision")
        notes = request.data.get("notes", "")
        prev_status = video.moderation_status

        if decision == "approve":
            video.moderation_status = "approved"
            mod_decision = "human_approved"
            notify_user(video.creator, "moderation_approved", "Reel Approved", "Your reel passed review and is now live!", data={"video_id": str(video.id)})
        elif decision == "reject":
            video.moderation_status = "rejected"
            mod_decision = "human_rejected"
            video.creator.strike_count += 1
            if video.creator.strike_count >= 3:
                video.creator.is_upload_blocked = True
            video.creator.save(update_fields=["strike_count", "is_upload_blocked"])
            notify_user(video.creator, "moderation_rejected", "Reel Rejected", notes or "Rejected after human review.", data={"video_id": str(video.id)})
        else:
            return Response({"detail": "decision must be 'approve' or 'reject'."}, status=status.HTTP_400_BAD_REQUEST)

        video.save(update_fields=["moderation_status"])
        mod_res, _ = ModerationResult.objects.get_or_create(video=video)
        mod_res.decision = mod_decision
        mod_res.reviewed_by = request.user
        mod_res.reviewer_notes = notes
        mod_res.reviewed_at = timezone.now()
        mod_res.save()

        ModerationLog.objects.create(
            video=video,
            actor=request.user,
            actor_type="admin",
            action=f"human_moderator_{decision}",
            previous_status=prev_status,
            new_status=video.moderation_status,
            risk_score=video.risk_score,
            metadata={"notes": notes},
        )
        return Response(ModerationResultSerializer(mod_res).data)


class AdminModerationLogsView(generics.ListAPIView):
    permission_classes = [IsAdminStaff]
    serializer_class = ModerationLogSerializer
    queryset = ModerationLog.objects.select_related("video", "actor").order_by("-created_at")


class AdminAppealsListView(generics.ListAPIView):
    permission_classes = [IsAdminStaff]
    serializer_class = AppealSerializer

    def get_queryset(self):
        st = self.request.query_params.get("status", "pending")
        return Appeal.objects.filter(status=st).select_related("video", "user").order_by("-created_at")


class AdminAppealDecideView(APIView):
    permission_classes = [IsAdminStaff]

    @transaction.atomic
    def post(self, request, appeal_id):
        appeal = get_object_or_404(Appeal, id=appeal_id)
        decision = request.data.get("decision")
        response_text = request.data.get("admin_response", "")
        prev_status = appeal.video.moderation_status

        if decision == "approve":
            appeal.status = "approved"
            appeal.video.moderation_status = "approved"
            appeal.video.save(update_fields=["moderation_status"])
            notify_user(appeal.user, "appeal_approved", "Appeal Approved", "Your reel has been restored and published.", data={"video_id": str(appeal.video_id)})
        elif decision == "reject":
            appeal.status = "rejected"
            notify_user(appeal.user, "appeal_rejected", "Appeal Denied", response_text or "Your appeal was reviewed and denied.", data={"video_id": str(appeal.video_id)})
        else:
            return Response({"detail": "decision must be 'approve' or 'reject'."}, status=status.HTTP_400_BAD_REQUEST)

        appeal.reviewed_by = request.user
        appeal.admin_response = response_text
        appeal.reviewed_at = timezone.now()
        appeal.save()

        ModerationLog.objects.create(
            video=appeal.video,
            actor=request.user,
            actor_type="admin",
            action=f"appeal_{decision}",
            previous_status=prev_status,
            new_status=appeal.video.moderation_status,
            risk_score=appeal.video.risk_score,
            metadata={"appeal_id": str(appeal.id), "admin_response": response_text},
        )
        return Response(AppealSerializer(appeal).data)


class AdminBlueTickListView(generics.ListAPIView):
    permission_classes = [IsAdminStaff]
    serializer_class = BlueTickRequestSerializer

    def get_queryset(self):
        st = self.request.query_params.get("status", "pending")
        return BlueTickRequest.objects.filter(status=st).select_related("user").order_by("-created_at")


class AdminBlueTickDecideView(APIView):
    permission_classes = [IsAdminStaff]

    @transaction.atomic
    def post(self, request, req_id):
        req = get_object_or_404(BlueTickRequest, id=req_id)
        decision = request.data.get("decision")
        notes = request.data.get("admin_notes", "")

        if decision == "approve":
            req.status = "approved"
            req.user.is_verified_blue_tick = True
            req.user.verification_tier = "blue"
            req.user.blue_tick_verified_at = timezone.now()
            req.user.save(update_fields=["is_verified_blue_tick", "verification_tier", "blue_tick_verified_at"])
            notify_user(req.user, "blue_tick_approved", "Blue Tick Verified!", "Congratulations! Your Blue Tick verification badge is now active.")
        elif decision == "reject":
            req.status = "rejected"
            notify_user(req.user, "blue_tick_rejected", "Blue Tick Request Declined", notes or "Your verification request was not approved.")
        else:
            return Response({"detail": "decision must be 'approve' or 'reject'."}, status=status.HTTP_400_BAD_REQUEST)

        req.reviewed_by = request.user
        req.admin_notes = notes
        req.reviewed_at = timezone.now()
        req.save()
        return Response(BlueTickRequestSerializer(req).data)


class AdminReportsListView(generics.ListAPIView):
    permission_classes = [IsAdminStaff]
    serializer_class = ReportSerializer
    queryset = Report.objects.order_by("-created_at")


class AdminReportResolveView(APIView):
    permission_classes = [IsAdminStaff]

    def post(self, request, report_id):
        report = get_object_or_404(Report, id=report_id)
        report.status = request.data.get("status", "resolved")
        report.resolved_by = request.user
        report.save(update_fields=["status", "resolved_by"])
        return Response(ReportSerializer(report).data)


class AdminVideosListView(generics.ListAPIView):
    permission_classes = [IsAdminStaff]
    serializer_class = VideoSerializer
    queryset = Video.objects.select_related("creator").order_by("-created_at")


class AdminCommentHideView(APIView):
    permission_classes = [IsAdminStaff]

    def post(self, request, comment_id):
        c = get_object_or_404(VideoComment, id=comment_id)
        c.is_hidden = True
        c.save(update_fields=["is_hidden"])
        return Response({"hidden": True})


class AdminWithdrawalsListView(generics.ListAPIView):
    permission_classes = [IsAdminStaff]
    serializer_class = WithdrawalRequestSerializer

    def get_queryset(self):
        st = self.request.query_params.get("status", "").strip()
        qs = WithdrawalRequest.objects.select_related("creator").order_by("-created_at")
        if st:
            qs = qs.filter(status=st)
        return qs


class AdminWithdrawalDecideView(APIView):
    permission_classes = [IsAdminStaff]

    @transaction.atomic
    def post(self, request, req_id):
        from apps.wallet.models import Wallet
        req = get_object_or_404(WithdrawalRequest.objects.select_for_update(), id=req_id)
        decision = (request.data.get("decision") or "").strip().lower()
        notes = (request.data.get("admin_notes") or "").strip()

        if req.status in ("paid", "rejected"):
            return Response({"detail": f"Withdrawal already {req.status}."}, status=status.HTTP_400_BAD_REQUEST)

        if decision in ("paid", "complete", "completed"):
            req.status = "paid"
            wallet, _ = Wallet.objects.select_for_update().get_or_create(user=req.creator)
            wallet.total_withdrawn_inr += req.inr_amount
            wallet.save(update_fields=["total_withdrawn_inr", "updated_at"])
            CoinTransaction.objects.filter(
                wallet=wallet, tx_type="withdrawal", metadata__withdrawal_id=str(req.id)
            ).update(status="completed")
            notify_user(
                req.creator,
                "withdrawal_paid",
                "Withdrawal Completed!",
                f"₹{req.inr_amount} ({req.coins} Coins) has been sent to {req.upi_id or 'your account'}.",
                data={"withdrawal_id": str(req.id)},
            )
        elif decision == "approve":
            req.status = "approved"
        elif decision == "reject":
            req.status = "rejected"
            wallet, _ = Wallet.objects.select_for_update().get_or_create(user=req.creator)
            wallet.coin_balance += int(req.coins)
            wallet.earned_coin_balance += int(req.coins)
            wallet.save(update_fields=["coin_balance", "earned_coin_balance", "updated_at"])
            CoinTransaction.objects.filter(
                wallet=wallet, tx_type="withdrawal", metadata__withdrawal_id=str(req.id)
            ).update(status="failed")
            notify_user(
                req.creator,
                "withdrawal_rejected",
                "Withdrawal Rejected",
                notes or f"Your withdrawal of ₹{req.inr_amount} was declined and {req.coins} Coins were refunded.",
                data={"withdrawal_id": str(req.id)},
            )
        else:
            return Response({"detail": "decision must be 'paid', 'approve', or 'reject'."}, status=status.HTTP_400_BAD_REQUEST)

        req.processed_by = request.user
        if notes:
            req.admin_notes = notes
        req.save(update_fields=["status", "processed_by", "admin_notes"])
        return Response(WithdrawalRequestSerializer(req).data)


class AdminPlatformSettingsView(APIView):
    permission_classes = [IsAdminStaff]

    def get(self, request):
        return Response(PlatformSettingSerializer(PlatformSetting.get_solo()).data)

    def patch(self, request):
        setting = PlatformSetting.get_solo()
        serializer = PlatformSettingSerializer(setting, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)
