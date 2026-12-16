from django.urls import path
from .views import (
    ActiveLiveStreamListView,
    EndLiveStreamView,
    JoinLiveStreamView,
    LiveBeautyFilterView,
    LiveGuestView,
    LiveModerationView,
    LivePKBattleView,
    LiveRankingView,
    LiveStreamCommentView,
    LiveVirtualGiftView,
    StartLiveStreamView,
)

urlpatterns = [
    path("active/", ActiveLiveStreamListView.as_view(), name="live-active"),
    path("ranking/", LiveRankingView.as_view(), name="live-ranking"),
    path("start/", StartLiveStreamView.as_view(), name="live-start"),
    path("<uuid:stream_id>/join/", JoinLiveStreamView.as_view(), name="live-join"),
    path("<uuid:stream_id>/end/", EndLiveStreamView.as_view(), name="live-end"),
    path("<uuid:stream_id>/comments/", LiveStreamCommentView.as_view(), name="live-comments"),
    path("<uuid:stream_id>/pk/", LivePKBattleView.as_view(), name="live-pk"),
    path("<uuid:stream_id>/guests/", LiveGuestView.as_view(), name="live-guests"),
    path("<uuid:stream_id>/gift/", LiveVirtualGiftView.as_view(), name="live-gift"),
    path("<uuid:stream_id>/moderate/", LiveModerationView.as_view(), name="live-moderate"),
    path("<uuid:stream_id>/filter/", LiveBeautyFilterView.as_view(), name="live-filter"),
]
