from django.urls import path
from .views import (
    ExploreView,
    MusicListView,
    MusicSearchView,
    ReportCreateView,
    ToggleSaveMusicView,
    ToggleVideoLikeView,
    ToggleVideoRepostView,
    ToggleVideoSaveView,
    UploadConfigView,
    VideoCommentListCreateView,
    VideoDetailView,
    VideoFeedView,
    VideoShareView,
    VideoUploadView,
)

urlpatterns = [
    path("feed/", VideoFeedView.as_view(), name="video-feed"),
    path("explore/", ExploreView.as_view(), name="video-explore"),
    path("upload-config/", UploadConfigView.as_view(), name="video-upload-config"),
    path("upload/", VideoUploadView.as_view(), name="video-upload"),
    path("music/", MusicListView.as_view(), name="music-list"),
    path("music/search/", MusicSearchView.as_view(), name="music-search"),
    path("music/save/", ToggleSaveMusicView.as_view(), name="music-save"),
    path("reports/", ReportCreateView.as_view(), name="report-create"),
    path("<uuid:pk>/", VideoDetailView.as_view(), name="video-detail"),
    path("<uuid:pk>/like/", ToggleVideoLikeView.as_view(), name="video-like"),
    path("<uuid:pk>/save/", ToggleVideoSaveView.as_view(), name="video-save"),
    path("<uuid:pk>/repost/", ToggleVideoRepostView.as_view(), name="video-repost"),
    path("<uuid:pk>/share/", VideoShareView.as_view(), name="video-share"),
    path("<uuid:pk>/comments/", VideoCommentListCreateView.as_view(), name="video-comments"),
]
