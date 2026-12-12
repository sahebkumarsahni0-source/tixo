from django.urls import path
from .views import (
    ExploreView,
    MusicListView,
    ReportCreateView,
    ToggleVideoLikeView,
    ToggleVideoSaveView,
    VideoCommentListCreateView,
    VideoDetailView,
    VideoFeedView,
    VideoShareView,
    VideoUploadView,
)

urlpatterns = [
    path("feed/", VideoFeedView.as_view(), name="video-feed"),
    path("explore/", ExploreView.as_view(), name="video-explore"),
    path("upload/", VideoUploadView.as_view(), name="video-upload"),
    path("music/", MusicListView.as_view(), name="music-list"),
    path("reports/", ReportCreateView.as_view(), name="report-create"),
    path("<uuid:pk>/", VideoDetailView.as_view(), name="video-detail"),
    path("<uuid:pk>/like/", ToggleVideoLikeView.as_view(), name="video-like"),
    path("<uuid:pk>/save/", ToggleVideoSaveView.as_view(), name="video-save"),
    path("<uuid:pk>/share/", VideoShareView.as_view(), name="video-share"),
    path("<uuid:pk>/comments/", VideoCommentListCreateView.as_view(), name="video-comments"),
]
