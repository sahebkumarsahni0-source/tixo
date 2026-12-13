import uuid
from decimal import Decimal
from django.conf import settings
from django.db import models


class CoinPackage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=80)
    coins = models.PositiveIntegerField()
    price_inr = models.DecimalField(max_digits=10, decimal_places=2)  # 1 Coin = ₹1.00
    bonus_coins = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.name} ({self.coins} Coins = ₹{self.price_inr})"


class Wallet(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, related_name="wallet", on_delete=models.CASCADE)
    coin_balance = models.PositiveBigIntegerField(default=0)
    earned_coin_balance = models.PositiveBigIntegerField(default=0)  # Only gift-earned coins can be withdrawn
    total_earned_coins = models.PositiveBigIntegerField(default=0)
    total_spent_coins = models.PositiveBigIntegerField(default=0)
    total_withdrawn_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def inr_equivalent(self) -> Decimal:
        rate = Decimal(str(getattr(settings, "COIN_INR_RATE", "1.00")))
        return (Decimal(self.coin_balance) * rate).quantize(Decimal("0.01"))


class CoinTransaction(models.Model):
    TX_TYPE_CHOICES = [
        ("purchase", "Coin Purchase"),
        ("gift_sent", "Gift Sent"),
        ("gift_received", "Gift Received"),
        ("withdrawal", "Creator Withdrawal"),
        ("refund", "Refund"),
    ]
    STATUS_CHOICES = [("pending", "Pending"), ("completed", "Completed"), ("failed", "Failed")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    wallet = models.ForeignKey(Wallet, related_name="transactions", on_delete=models.CASCADE)
    tx_type = models.CharField(max_length=20, choices=TX_TYPE_CHOICES, db_index=True)
    coins = models.BigIntegerField()
    inr_amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_gateway_ref = models.CharField(max_length=120, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="completed")
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]


class GiftTransaction(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="gifts_sent", on_delete=models.CASCADE)
    receiver = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="gifts_received", on_delete=models.CASCADE)
    video_id = models.UUIDField(null=True, blank=True)
    livestream_id = models.UUIDField(null=True, blank=True)
    coins = models.PositiveIntegerField()
    inr_value = models.DecimalField(max_digits=10, decimal_places=2)  # 1 Coin = ₹1.00
    platform_fee_coins = models.PositiveIntegerField(default=0)
    creator_net_coins = models.PositiveIntegerField()
    message = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class WithdrawalRequest(models.Model):
    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("approved", "Approved"),
        ("paid", "Paid"),
        ("rejected", "Rejected"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    creator = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="withdrawals", on_delete=models.CASCADE)
    coins = models.PositiveBigIntegerField()
    inr_amount = models.DecimalField(max_digits=10, decimal_places=2)
    upi_id = models.CharField(max_length=120, blank=True)
    bank_account_masked = models.CharField(max_length=40, blank=True)
    ifsc_code = models.CharField(max_length=20, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending", db_index=True)
    processed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, related_name="processed_withdrawals", on_delete=models.SET_NULL
    )
    admin_notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
