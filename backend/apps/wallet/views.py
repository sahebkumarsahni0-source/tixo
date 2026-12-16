import hashlib
import hmac
import html
import os
import uuid
from decimal import Decimal
import requests as http_requests
from django.conf import settings
from django.db import transaction
from django.db.models import Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.admin_panel.models import PlatformSetting
from apps.messaging.services import notify_user
from apps.videos.models import Video
from .models import CoinPackage, CoinTransaction, GiftTransaction, Wallet, WithdrawalRequest
from .serializers import (
    CoinPackageSerializer,
    CoinTransactionSerializer,
    GiftCreateSerializer,
    GiftTransactionSerializer,
    WalletSerializer,
    WithdrawalRequestSerializer,
)


def _get_razorpay_credentials():
    setting = PlatformSetting.get_solo()
    key_id = (setting.razorpay_key_id or os.getenv("RAZORPAY_KEY_ID", "")).strip()
    key_secret = (setting.razorpay_key_secret or os.getenv("RAZORPAY_KEY_SECRET", "")).strip()
    return key_id, key_secret


def _credit_razorpay_order(order_id: str, payment_id: str, signature: str, key_secret: str):
    expected = hmac.new(
        key_secret.encode("utf-8"),
        f"{order_id}|{payment_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(expected, signature):
        return None, "Invalid Razorpay payment signature."

    with transaction.atomic():
        tx = CoinTransaction.objects.select_for_update().filter(
            payment_gateway_ref=order_id, tx_type="purchase"
        ).first()
        if not tx:
            return None, "Order transaction not found."
        if tx.status == "completed":
            return tx, None

        wallet = Wallet.objects.select_for_update().get(id=tx.wallet_id)
        wallet.coin_balance += int(tx.coins)
        wallet.save(update_fields=["coin_balance", "updated_at"])

        tx.status = "completed"
        meta = dict(tx.metadata or {})
        meta["razorpay_payment_id"] = payment_id
        tx.metadata = meta
        tx.save(update_fields=["status", "metadata"])
        return tx, None


class WalletDetailView(APIView):
    def get(self, request):
        wallet, _ = Wallet.objects.get_or_create(user=request.user)
        return Response(WalletSerializer(wallet).data)


class CoinPackageListView(generics.ListAPIView):
    serializer_class = CoinPackageSerializer
    queryset = CoinPackage.objects.filter(is_active=True).order_by("price_inr")


class PurchaseCoinsView(APIView):
    """
    Direct coin purchase endpoint (used in tests or when Razorpay is not configured).
    Note: Purchased coins go into coin_balance ONLY (NOT earned_coin_balance, so they cannot be withdrawn).
    """
    @transaction.atomic
    def post(self, request):
        key_id, key_secret = _get_razorpay_credentials()
        if key_id and key_secret and not settings.DEBUG:
            return Response(
                {"detail": "Direct coin purchase is disabled. Please complete payment via Razorpay checkout."},
                status=status.HTTP_403_FORBIDDEN,
            )
        package_id = request.data.get("package_id")
        custom_coins = request.data.get("coins")
        payment_ref = request.data.get("payment_gateway_ref", "UPI_DEMO_VERIFIED")

        if package_id:
            pkg = get_object_or_404(CoinPackage, id=package_id, is_active=True)
            total_coins = pkg.coins + pkg.bonus_coins
            inr_paid = pkg.price_inr
        elif custom_coins:
            try:
                total_coins = int(custom_coins)
            except (TypeError, ValueError):
                return Response({"detail": "Invalid coin amount."}, status=status.HTTP_400_BAD_REQUEST)
            if total_coins < 1 or total_coins > 100000:
                return Response({"detail": "Coins must be between 1 and 100,000."}, status=status.HTTP_400_BAD_REQUEST)
            rate = Decimal(str(getattr(settings, "COIN_INR_RATE", "1.00")))
            inr_paid = (Decimal(total_coins) * rate).quantize(Decimal("0.01"))
        else:
            return Response({"detail": "Provide package_id or coins."}, status=status.HTTP_400_BAD_REQUEST)

        wallet, _ = Wallet.objects.select_for_update().get_or_create(user=request.user)
        wallet.coin_balance += total_coins
        wallet.save(update_fields=["coin_balance", "updated_at"])

        tx = CoinTransaction.objects.create(
            wallet=wallet,
            tx_type="purchase",
            coins=total_coins,
            inr_amount=inr_paid,
            payment_gateway_ref=payment_ref,
            status="completed",
            metadata={"rate": "1 Coin = ₹1.00", "withdrawable": False},
        )
        return Response(
            {"wallet": WalletSerializer(wallet).data, "transaction": CoinTransactionSerializer(tx).data},
            status=status.HTTP_201_CREATED,
        )


class CreateRazorpayOrderView(APIView):
    def post(self, request):
        key_id, key_secret = _get_razorpay_credentials()
        if not key_id or not key_secret:
            return Response(
                {"detail": "Razorpay API keys are not configured yet. Please add them in Admin Dashboard -> Platform Settings."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        package_id = request.data.get("package_id")
        custom_coins = request.data.get("coins")
        pkg_name = "Tixo Coins"

        if package_id:
            pkg = get_object_or_404(CoinPackage, id=package_id, is_active=True)
            total_coins = pkg.coins + pkg.bonus_coins
            inr_paid = pkg.price_inr
            pkg_name = pkg.name
        elif custom_coins:
            try:
                total_coins = int(custom_coins)
            except (TypeError, ValueError):
                return Response({"detail": "Invalid coin amount."}, status=status.HTTP_400_BAD_REQUEST)
            if total_coins < 1 or total_coins > 100000:
                return Response({"detail": "Coins must be between 1 and 100,000."}, status=status.HTTP_400_BAD_REQUEST)
            rate = Decimal(str(getattr(settings, "COIN_INR_RATE", "1.00")))
            inr_paid = (Decimal(total_coins) * rate).quantize(Decimal("0.01"))
        else:
            return Response({"detail": "Provide package_id or coins."}, status=status.HTTP_400_BAD_REQUEST)

        amount_paise = int(inr_paid * 100)
        receipt = f"tixo_{uuid.uuid4().hex[:16]}"
        try:
            rp_res = http_requests.post(
                "https://api.razorpay.com/v1/orders",
                auth=(key_id, key_secret),
                json={
                    "amount": amount_paise,
                    "currency": "INR",
                    "receipt": receipt,
                    "notes": {
                        "user_id": str(request.user.id),
                        "username": request.user.username,
                        "coins": str(total_coins),
                    },
                },
                timeout=10,
            )
            rp_data = rp_res.json()
            if rp_res.status_code not in (200, 201) or not rp_data.get("id"):
                return Response(
                    {"detail": rp_data.get("error", {}).get("description", "Failed to create Razorpay order.")},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        except Exception as exc:
            return Response({"detail": f"Razorpay connection error: {exc}"}, status=status.HTTP_502_BAD_GATEWAY)

        order_id = rp_data["id"]
        wallet, _ = Wallet.objects.get_or_create(user=request.user)
        CoinTransaction.objects.create(
            wallet=wallet,
            tx_type="purchase",
            coins=total_coins,
            inr_amount=inr_paid,
            payment_gateway_ref=order_id,
            status="pending",
            metadata={
                "package_name": pkg_name,
                "username": request.user.username,
                "phone": request.user.phone or "",
                "email": request.user.email or "",
                "withdrawable": False,
            },
        )

        checkout_url = request.build_absolute_uri(f"/api/v1/wallet/razorpay/checkout/{order_id}/")
        return Response(
            {
                "order_id": order_id,
                "key_id": key_id,
                "amount_paise": amount_paise,
                "coins": total_coins,
                "inr_amount": str(inr_paid),
                "checkout_url": checkout_url,
            },
            status=status.HTTP_201_CREATED,
        )


class RazorpayCheckoutPageView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, order_id):
        tx = CoinTransaction.objects.filter(payment_gateway_ref=order_id, tx_type="purchase").select_related("wallet__user").first()
        if not tx:
            return HttpResponse("<h2>Order not found</h2>", status=404)
        key_id, _ = _get_razorpay_credentials()
        callback_url = request.build_absolute_uri("/api/v1/wallet/razorpay/callback/")
        user = tx.wallet.user
        amount_paise = int(Decimal(tx.inr_amount) * 100)
        safe_name = html.escape(user.full_name or user.username or "Tixo Creator")
        safe_phone = html.escape(user.phone or "")
        safe_email = html.escape(user.email or "support@tixo.app")

        page = f"""<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Tixo Coin Payment</title>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <style>
    body {{ background:#09090B; color:#fff; font-family:system-ui,-apple-system,sans-serif; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; padding:20px; }}
    .card {{ background:#18181B; border:1px solid #27272A; border-radius:18px; padding:24px; max-width:380px; width:100%; text-align:center; }}
    .btn {{ background:#EC4899; color:#fff; border:none; padding:14px 20px; border-radius:12px; font-weight:800; font-size:15px; width:100%; cursor:pointer; margin-top:14px; }}
  </style>
</head>
<body>
  <div class="card">
    <h2 style="margin:0 0 8px;">🪙 Buy {int(tx.coins)} Tixo Coins</h2>
    <p style="color:#A1A1AA; margin:0 0 16px;">Amount: <strong style="color:#10B981;">₹{tx.inr_amount}</strong> (UPI / PhonePe / GPay / QR)</p>
    <button id="payBtn" class="btn">Pay ₹{tx.inr_amount} via Razorpay UPI / QR</button>
    <p style="color:#71717A; font-size:12px; margin-top:14px;">Opening Razorpay secure checkout...</p>
  </div>
  <script>
    var options = {{
      "key": "{html.escape(key_id)}",
      "amount": "{amount_paise}",
      "currency": "INR",
      "name": "Tixo Coins",
      "description": "{int(tx.coins)} Coins (1 Coin = ₹1.00)",
      "order_id": "{html.escape(order_id)}",
      "callback_url": "{html.escape(callback_url)}",
      "prefill": {{
        "name": "{safe_name}",
        "email": "{safe_email}",
        "contact": "{safe_phone}"
      }},
      "theme": {{ "color": "#EC4899" }}
    }};
    var rzp = new Razorpay(options);
    document.getElementById("payBtn").onclick = function(e) {{ rzp.open(); e.preventDefault(); }};
    window.onload = function() {{ rzp.open(); }};
  </script>
</body>
</html>"""
        return HttpResponse(page)


@method_decorator(csrf_exempt, name="dispatch")
class RazorpayCallbackView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        order_id = request.data.get("razorpay_order_id", "")
        payment_id = request.data.get("razorpay_payment_id", "")
        signature = request.data.get("razorpay_signature", "")
        _, key_secret = _get_razorpay_credentials()

        if not order_id or not payment_id or not signature or not key_secret:
            return HttpResponse("<h2 style='font-family:sans-serif;color:#ef4444;text-align:center;margin-top:40px;'>Payment verification failed.</h2>", status=400)

        tx, err = _credit_razorpay_order(order_id, payment_id, signature, key_secret)
        if err:
            return HttpResponse(f"<h2 style='font-family:sans-serif;color:#ef4444;text-align:center;margin-top:40px;'>{html.escape(err)}</h2>", status=400)

        return HttpResponse(f"""<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="background:#09090B;color:#fff;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;">
  <div style="background:#18181B;border:1px solid #10B981;border-radius:18px;padding:28px;max-width:360px;text-align:center;">
    <div style="font-size:44px;">🪙</div>
    <h2 style="color:#10B981;margin:10px 0;">Payment Successful!</h2>
    <p style="color:#E4E4E7;"><strong>+{int(tx.coins)} Coins</strong> have been added to your Tixo Wallet.</p>
    <p style="color:#A1A1AA;font-size:13px;">Return to the Tixo app to see your updated balance.</p>
  </div>
</body></html>""")


class VerifyRazorpayPaymentView(APIView):
    def post(self, request):
        order_id = request.data.get("razorpay_order_id", "").strip()
        payment_id = request.data.get("razorpay_payment_id", "").strip()
        signature = request.data.get("razorpay_signature", "").strip()
        _, key_secret = _get_razorpay_credentials()

        if not key_secret:
            return Response({"detail": "Razorpay secret not configured."}, status=status.HTTP_400_BAD_REQUEST)

        tx, err = _credit_razorpay_order(order_id, payment_id, signature, key_secret)
        if err:
            return Response({"detail": err}, status=status.HTTP_400_BAD_REQUEST)

        wallet = Wallet.objects.get(id=tx.wallet_id)
        return Response({"wallet": WalletSerializer(wallet).data, "transaction": CoinTransactionSerializer(tx).data})


class RazorpayOrderStatusView(APIView):
    def get(self, request, order_id):
        tx = get_object_or_404(CoinTransaction, payment_gateway_ref=order_id, wallet__user=request.user)
        if tx.status == "pending":
            key_id, key_secret = _get_razorpay_credentials()
            if key_id and key_secret:
                try:
                    rp_res = http_requests.get(
                        f"https://api.razorpay.com/v1/orders/{order_id}/payments",
                        auth=(key_id, key_secret),
                        timeout=6,
                    )
                    if rp_res.status_code == 200:
                        items = rp_res.json().get("items", [])
                        captured = next((p for p in items if p.get("status") in ("captured", "authorized")), None)
                        if captured:
                            with transaction.atomic():
                                locked_tx = CoinTransaction.objects.select_for_update().get(id=tx.id)
                                if locked_tx.status != "completed":
                                    w = Wallet.objects.select_for_update().get(id=locked_tx.wallet_id)
                                    w.coin_balance += int(locked_tx.coins)
                                    w.save(update_fields=["coin_balance", "updated_at"])
                                    locked_tx.status = "completed"
                                    meta = dict(locked_tx.metadata or {})
                                    meta["razorpay_payment_id"] = captured.get("id", "")
                                    locked_tx.metadata = meta
                                    locked_tx.save(update_fields=["status", "metadata"])
                                tx = locked_tx
                except Exception:
                    pass
        wallet = Wallet.objects.get(id=tx.wallet_id)
        return Response({"status": tx.status, "coins": tx.coins, "wallet": WalletSerializer(wallet).data})


class SendCoinGiftView(APIView):
    """
    Transfers coins from viewer to creator atomically.
    Only gift-received coins (earned_coin_balance) are withdrawable by the creator.
    """
    @transaction.atomic
    def post(self, request):
        serializer = GiftCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        receiver = get_object_or_404(User, id=data["receiver_id"], is_banned=False)
        if receiver.id == request.user.id:
            return Response({"detail": "Cannot gift coins to yourself."}, status=status.HTTP_400_BAD_REQUEST)

        coins = data["coins"]
        sender_wallet, _ = Wallet.objects.select_for_update().get_or_create(user=request.user)
        if sender_wallet.coin_balance < coins:
            return Response({"detail": "Insufficient coin balance. Please buy coins first."}, status=status.HTTP_400_BAD_REQUEST)

        receiver_wallet, _ = Wallet.objects.select_for_update().get_or_create(user=receiver)

        fee_pct = int(getattr(settings, "PLATFORM_GIFT_COMMISSION_PERCENT", 10))
        platform_fee = (coins * fee_pct) // 100
        creator_net = coins - platform_fee
        rate = Decimal(str(getattr(settings, "COIN_INR_RATE", "1.00")))
        inr_val = (Decimal(coins) * rate).quantize(Decimal("0.01"))
        net_inr_val = (Decimal(creator_net) * rate).quantize(Decimal("0.01"))

        sender_wallet.coin_balance -= coins
        sender_wallet.total_spent_coins += coins
        # Keep earned_coin_balance <= coin_balance
        if sender_wallet.earned_coin_balance > sender_wallet.coin_balance:
            sender_wallet.earned_coin_balance = sender_wallet.coin_balance
        sender_wallet.save(update_fields=["coin_balance", "earned_coin_balance", "total_spent_coins", "updated_at"])

        receiver_wallet.coin_balance += creator_net
        receiver_wallet.earned_coin_balance += creator_net
        receiver_wallet.total_earned_coins += creator_net
        receiver_wallet.save(update_fields=["coin_balance", "earned_coin_balance", "total_earned_coins", "updated_at"])

        gift = GiftTransaction.objects.create(
            sender=request.user,
            receiver=receiver,
            video_id=data.get("video_id"),
            livestream_id=data.get("livestream_id"),
            coins=coins,
            inr_value=inr_val,
            platform_fee_coins=platform_fee,
            creator_net_coins=creator_net,
            message=data.get("message", ""),
        )

        CoinTransaction.objects.create(
            wallet=sender_wallet,
            tx_type="gift_sent",
            coins=-coins,
            inr_amount=inr_val,
            metadata={"to": receiver.username, "gift_id": str(gift.id)},
        )
        CoinTransaction.objects.create(
            wallet=receiver_wallet,
            tx_type="gift_received",
            coins=creator_net,
            inr_amount=net_inr_val,
            metadata={"from": request.user.username, "gross_coins": coins, "platform_fee_coins": platform_fee, "rate": "1 Coin = ₹1.00"},
        )

        notify_user(
            recipient=receiver,
            actor=request.user,
            notif_type="coin_gift",
            title="New Coin Gift Received!",
            body=f"@{request.user.username} sent you {coins} Coins (₹{net_inr_val} net credited to your withdrawable balance).",
            data={"gift_id": str(gift.id), "coins": coins, "net_inr": str(net_inr_val)},
        )

        return Response(
            {
                "gift": GiftTransactionSerializer(gift).data,
                "sender_wallet": WalletSerializer(sender_wallet).data,
            },
            status=status.HTTP_201_CREATED,
        )


class TransactionHistoryView(generics.ListAPIView):
    serializer_class = CoinTransactionSerializer

    def get_queryset(self):
        wallet, _ = Wallet.objects.get_or_create(user=self.request.user)
        return CoinTransaction.objects.filter(wallet=wallet)


class WithdrawalListCreateView(generics.ListCreateAPIView):
    serializer_class = WithdrawalRequestSerializer

    def get_queryset(self):
        return WithdrawalRequest.objects.filter(creator=self.request.user).order_by("-created_at")

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        coins = serializer.validated_data["coins"]

        wallet, _ = Wallet.objects.select_for_update().get_or_create(user=request.user)
        if wallet.earned_coin_balance < coins:
            return Response(
                {
                    "detail": (
                        f"Only coins received as Gifts can be withdrawn. "
                        f"Your withdrawable gift balance is {wallet.earned_coin_balance} Coins (purchased coins cannot be withdrawn)."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        rate = Decimal(str(getattr(settings, "COIN_INR_RATE", "1.00")))
        inr_amount = (Decimal(coins) * rate).quantize(Decimal("0.01"))

        wallet.coin_balance = max(0, int(wallet.coin_balance) - coins)
        wallet.earned_coin_balance -= coins
        wallet.save(update_fields=["coin_balance", "earned_coin_balance", "updated_at"])

        req = serializer.save(creator=request.user, inr_amount=inr_amount)
        CoinTransaction.objects.create(
            wallet=wallet,
            tx_type="withdrawal",
            coins=-coins,
            inr_amount=inr_amount,
            status="pending",
            metadata={"withdrawal_id": str(req.id), "upi_id": req.upi_id},
        )
        return Response(WithdrawalRequestSerializer(req).data, status=status.HTTP_201_CREATED)


class CreatorAnalyticsView(APIView):
    def get(self, request):
        from datetime import timedelta
        from django.db.models import Count
        from django.utils import timezone
        from apps.videos.models import VideoView

        videos = Video.objects.filter(creator=request.user)
        agg = videos.aggregate(
            total_views=Sum("views_count"),
            total_likes=Sum("likes_count"),
            total_comments=Sum("comments_count"),
            total_shares=Sum("shares_count"),
        )
        wallet, _ = Wallet.objects.get_or_create(user=request.user)

        today = timezone.now().date()
        daily_views = []
        daily_income = []
        for offset in range(6, -1, -1):
            d = today - timedelta(days=offset)
            day_label = d.strftime("%d %b")
            v_cnt = VideoView.objects.filter(video__creator=request.user, created_at__date=d).count()
            inc = (
                CoinTransaction.objects.filter(
                    wallet=wallet, tx_type="gift_received", status="completed", created_at__date=d
                ).aggregate(total=Sum("coins"))["total"]
                or 0
            )
            daily_views.append({"label": day_label, "value": v_cnt})
            daily_income.append({"label": day_label, "value": int(inc)})

        loc_qs = (
            VideoView.objects.filter(video__creator=request.user)
            .exclude(location="")
            .values("location")
            .annotate(count=Count("id"))
            .order_by("-count")[:6]
        )
        viewer_locations = [{"location": row["location"], "views": row["count"]} for row in loc_qs]
        if not viewer_locations and request.user.last_location:
            viewer_locations = [{"location": request.user.last_location, "views": agg["total_views"] or 0}]

        top_videos = [
            {
                "id": str(v.id),
                "caption": v.caption[:40] or "Reel",
                "views": v.views_count,
                "likes": v.likes_count,
                "shares": v.shares_count,
            }
            for v in videos.order_by("-views_count")[:5]
        ]

        return Response({
            "videos_count": videos.count(),
            "followers_count": request.user.followers_count,
            "verification_tier": request.user.verification_tier,
            "is_verified_blue_tick": request.user.is_verified_blue_tick,
            "total_views": agg["total_views"] or 0,
            "total_likes": agg["total_likes"] or 0,
            "total_comments": agg["total_comments"] or 0,
            "total_shares": agg["total_shares"] or 0,
            "wallet": WalletSerializer(wallet).data,
            "daily_views": daily_views,
            "daily_income": daily_income,
            "viewer_locations": viewer_locations,
            "top_videos": top_videos,
        })
