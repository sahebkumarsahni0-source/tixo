from django.urls import path
from .views import (
    CoinPackageListView,
    CreatorAnalyticsView,
    PurchaseCoinsView,
    SendCoinGiftView,
    TransactionHistoryView,
    WalletDetailView,
    WithdrawalListCreateView,
)

urlpatterns = [
    path("", WalletDetailView.as_view(), name="wallet-detail"),
    path("packages/", CoinPackageListView.as_view(), name="coin-packages"),
    path("purchase/", PurchaseCoinsView.as_view(), name="coin-purchase"),
    path("gift/", SendCoinGiftView.as_view(), name="coin-gift"),
    path("transactions/", TransactionHistoryView.as_view(), name="wallet-transactions"),
    path("withdrawals/", WithdrawalListCreateView.as_view(), name="wallet-withdrawals"),
    path("analytics/", CreatorAnalyticsView.as_view(), name="creator-analytics"),
]
