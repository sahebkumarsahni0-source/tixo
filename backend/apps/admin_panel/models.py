from decimal import Decimal
from django.db import models


class PlatformSetting(models.Model):
    key = models.CharField(max_length=80, primary_key=True)
    coin_inr_rate = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("1.00"))
    gift_commission_percent = models.PositiveSmallIntegerField(default=10)
    ai_auto_reject_threshold = models.FloatField(default=0.85)
    ai_human_review_threshold = models.FloatField(default=0.45)
    min_withdrawal_coins = models.PositiveIntegerField(default=100)
    razorpay_key_id = models.CharField(max_length=120, blank=True)
    razorpay_key_secret = models.CharField(max_length=120, blank=True)
    razorpay_mode = models.CharField(max_length=16, default="test")
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(key="default")
        return obj
