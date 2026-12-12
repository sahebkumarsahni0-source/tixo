from django.urls import path
from .views import ActiveLiveStreamListView, EndLiveStreamView, LiveStreamCommentView, StartLiveStreamView

urlpatterns = [
    path("active/", ActiveLiveStreamListView.as_view(), name="live-active"),
    path("start/", StartLiveStreamView.as_view(), name="live-start"),
    path("<uuid:stream_id>/end/", EndLiveStreamView.as_view(), name="live-end"),
    path("<uuid:stream_id>/comments/", LiveStreamCommentView.as_view(), name="live-comments"),
]
