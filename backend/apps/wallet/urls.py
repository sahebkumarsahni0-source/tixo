from django.urls import path
from .views import (
    CoinPackageListView,
    CreateRazorpayOrderView,
    CreatorAnalyticsView,
    PurchaseCoinsView,
    RazorpayCallbackView,
    RazorpayCheckoutPageView,
    RazorpayOrderStatusView,
    SendCoinGiftView,
    TransactionHistoryView,
    VerifyRazorpayPaymentView,
    WalletDetailView,
    WithdrawalListCreateView,
)

urlpatterns = [
    path("", WalletDetailView.as_view(), name="wallet-detail"),
    path("packages/", CoinPackageListView.as_view(), name="coin-packages"),
    path("purchase/", PurchaseCoinsView.as_view(), name="coin-purchase"),
    path("razorpay/create-order/", CreateRazorpayOrderView.as_view(), name="razorpay-create-order"),
    path("razorpay/checkout/<str:order_id>/", RazorpayCheckoutPageView.as_view(), name="razorpay-checkout"),
    path("razorpay/callback/", RazorpayCallbackView.as_view(), name="razorpay-callback"),
    path("razorpay/verify/", VerifyRazorpayPaymentView.as_view(), name="razorpay-verify"),
    path("razorpay/status/<str:order_id>/", RazorpayOrderStatusView.as_view(), name="razorpay-status"),
    path("gift/", SendCoinGiftView.as_view(), name="coin-gift"),
    path("transactions/", TransactionHistoryView.as_view(), name="wallet-transactions"),
    path("withdrawals/", WithdrawalListCreateView.as_view(), name="wallet-withdrawals"),
    path("analytics/", CreatorAnalyticsView.as_view(), name="creator-analytics"),
]
