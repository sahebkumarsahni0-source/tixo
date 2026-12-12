from decimal import Decimal
from django.conf import settings
from django.db import transaction
from django.db.models import Sum
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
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


class WalletDetailView(APIView):
    def get(self, request):
        wallet, _ = Wallet.objects.get_or_create(user=request.user)
        return Response(WalletSerializer(wallet).data)


class CoinPackageListView(generics.ListAPIView):
    serializer_class = CoinPackageSerializer
    queryset = CoinPackage.objects.filter(is_active=True).order_by("price_inr")


class PurchaseCoinsView(APIView):
    """
    Credits purchased coins atomically (1 Coin = ₹1.00 INR).
    Accepts package_id or custom coins amount, plus payment_gateway_ref from UPI/Razorpay.
    """
    @transaction.atomic
    def post(self, request):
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
            metadata={"rate": "1 Coin = ₹1.00"},
        )
        return Response(
            {"wallet": WalletSerializer(wallet).data, "transaction": CoinTransactionSerializer(tx).data},
            status=status.HTTP_201_CREATED,
        )


class SendCoinGiftView(APIView):
    """
    Transfers coins from viewer to creator atomically.
    1 Coin = ₹1.00 INR; creator wallet reflects net coins + ₹ equivalent immediately.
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
        sender_wallet.save(update_fields=["coin_balance", "total_spent_coins", "updated_at"])

        receiver_wallet.coin_balance += creator_net
        receiver_wallet.total_earned_coins += creator_net
        receiver_wallet.save(update_fields=["coin_balance", "total_earned_coins", "updated_at"])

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
            body=f"@{request.user.username} sent you {coins} Coins (₹{net_inr_val} net credited to your wallet).",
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
        if wallet.coin_balance < coins:
            return Response({"detail": "Insufficient coin balance for withdrawal."}, status=status.HTTP_400_BAD_REQUEST)

        rate = Decimal(str(getattr(settings, "COIN_INR_RATE", "1.00")))
        inr_amount = (Decimal(coins) * rate).quantize(Decimal("0.01"))

        wallet.coin_balance -= coins
        wallet.save(update_fields=["coin_balance", "updated_at"])

        req = serializer.save(creator=request.user, inr_amount=inr_amount)
        CoinTransaction.objects.create(
            wallet=wallet,
            tx_type="withdrawal",
            coins=-coins,
            inr_amount=inr_amount,
            status="pending",
            metadata={"withdrawal_id": str(req.id)},
        )
        return Response(WithdrawalRequestSerializer(req).data, status=status.HTTP_201_CREATED)


class CreatorAnalyticsView(APIView):
    def get(self, request):
        videos = Video.objects.filter(creator=request.user)
        agg = videos.aggregate(
            total_views=Sum("views_count"),
            total_likes=Sum("likes_count"),
            total_comments=Sum("comments_count"),
            total_shares=Sum("shares_count"),
        )
        wallet, _ = Wallet.objects.get_or_create(user=request.user)
        return Response({
            "videos_count": videos.count(),
            "followers_count": request.user.followers_count,
            "is_verified_blue_tick": request.user.is_verified_blue_tick,
            "total_views": agg["total_views"] or 0,
            "total_likes": agg["total_likes"] or 0,
            "total_comments": agg["total_comments"] or 0,
            "total_shares": agg["total_shares"] or 0,
            "wallet": WalletSerializer(wallet).data,
        })
