from decimal import Decimal
from django.conf import settings
from rest_framework import serializers
from .models import CoinPackage, CoinTransaction, GiftTransaction, Wallet, WithdrawalRequest


class CoinPackageSerializer(serializers.ModelSerializer):
    class Meta:
        model = CoinPackage
        fields = ["id", "name", "coins", "price_inr", "bonus_coins"]


class WalletSerializer(serializers.ModelSerializer):
    inr_equivalent = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    coin_to_inr_rate = serializers.SerializerMethodField()
    earned_inr_equivalent = serializers.SerializerMethodField()
    withdrawable_inr_equivalent = serializers.SerializerMethodField()
    purchased_coin_balance = serializers.SerializerMethodField()

    class Meta:
        model = Wallet
        fields = [
            "id",
            "coin_balance",
            "earned_coin_balance",
            "purchased_coin_balance",
            "inr_equivalent",
            "withdrawable_inr_equivalent",
            "coin_to_inr_rate",
            "total_earned_coins",
            "earned_inr_equivalent",
            "total_spent_coins",
            "total_withdrawn_inr",
            "updated_at",
        ]

    def get_coin_to_inr_rate(self, obj):
        return str(getattr(settings, "COIN_INR_RATE", "1.00"))

    def get_earned_inr_equivalent(self, obj):
        rate = Decimal(str(getattr(settings, "COIN_INR_RATE", "1.00")))
        return str((Decimal(obj.total_earned_coins) * rate).quantize(Decimal("0.01")))

    def get_withdrawable_inr_equivalent(self, obj):
        rate = Decimal(str(getattr(settings, "COIN_INR_RATE", "1.00")))
        return str((Decimal(obj.earned_coin_balance) * rate).quantize(Decimal("0.01")))

    def get_purchased_coin_balance(self, obj):
        return max(0, int(obj.coin_balance) - int(obj.earned_coin_balance))


class CoinTransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = CoinTransaction
        fields = ["id", "tx_type", "coins", "inr_amount", "payment_gateway_ref", "status", "metadata", "created_at"]


class GiftCreateSerializer(serializers.Serializer):
    receiver_id = serializers.UUIDField()
    coins = serializers.IntegerField(min_value=1, max_value=100000)
    video_id = serializers.UUIDField(required=False, allow_null=True)
    livestream_id = serializers.UUIDField(required=False, allow_null=True)
    message = serializers.CharField(max_length=200, required=False, allow_blank=True)


class GiftTransactionSerializer(serializers.ModelSerializer):
    sender_username = serializers.CharField(source="sender.username", read_only=True)
    receiver_username = serializers.CharField(source="receiver.username", read_only=True)

    class Meta:
        model = GiftTransaction
        fields = [
            "id",
            "sender_username",
            "receiver_username",
            "video_id",
            "livestream_id",
            "coins",
            "inr_value",
            "platform_fee_coins",
            "creator_net_coins",
            "message",
            "created_at",
        ]


class WithdrawalRequestSerializer(serializers.ModelSerializer):
    creator_username = serializers.CharField(source="creator.username", read_only=True)
    creator_full_name = serializers.CharField(source="creator.full_name", read_only=True)
    creator_phone = serializers.CharField(source="creator.phone", read_only=True)

    class Meta:
        model = WithdrawalRequest
        fields = [
            "id",
            "creator_username",
            "creator_full_name",
            "creator_phone",
            "coins",
            "inr_amount",
            "upi_id",
            "bank_account_masked",
            "ifsc_code",
            "status",
            "admin_notes",
            "created_at",
        ]
        read_only_fields = ["id", "creator_username", "creator_full_name", "creator_phone", "inr_amount", "status", "admin_notes", "created_at"]

    def validate(self, attrs):
        if attrs["coins"] < 100:
            raise serializers.ValidationError("Minimum withdrawal is 100 Coins (₹100.00).")
        if not attrs.get("upi_id") and not attrs.get("bank_account_masked"):
            raise serializers.ValidationError("Provide a UPI ID or bank account details.")
        return attrs
