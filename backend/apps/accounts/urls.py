from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from .views import (
    BlueTickApplyView,
    BlueTickStatusView,
    FirebasePhoneAuthView,
    FollowersListView,
    FollowingListView,
    LoginView,
    MeProfileView,
    PhoneQuickAuthView,
    ProfileReelsTabView,
    PublicProfileView,
    RegisterFCMDeviceView,
    RegisterView,
    RequestOTPView,
    ToggleFollowView,
)

urlpatterns = [
    path("otp/request/", RequestOTPView.as_view(), name="otp-request"),
    path("register/", RegisterView.as_view(), name="register"),
    path("login/", LoginView.as_view(), name="login"),
    path("phone-auth/", PhoneQuickAuthView.as_view(), name="phone-quick-auth"),
    path("firebase-phone-auth/", FirebasePhoneAuthView.as_view(), name="firebase-phone-auth"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("me/", MeProfileView.as_view(), name="me-profile"),
    path("users/<str:username>/", PublicProfileView.as_view(), name="public-profile"),
    path("users/<str:username>/reels/", ProfileReelsTabView.as_view(), name="profile-reels"),
    path("users/<uuid:user_id>/follow/", ToggleFollowView.as_view(), name="toggle-follow"),
    path("users/<uuid:user_id>/followers/", FollowersListView.as_view(), name="user-followers"),
    path("users/<uuid:user_id>/following/", FollowingListView.as_view(), name="user-following"),
    path("blue-tick/apply/", BlueTickApplyView.as_view(), name="blue-tick-apply"),
    path("blue-tick/status/", BlueTickStatusView.as_view(), name="blue-tick-status"),
    path("devices/fcm/", RegisterFCMDeviceView.as_view(), name="register-fcm"),
]
