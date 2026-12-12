from django.urls import path
from .views import AppealListCreateView, MyModerationVideosView

urlpatterns = [
    path("my-videos/", MyModerationVideosView.as_view(), name="my-moderation-videos"),
    path("appeals/", AppealListCreateView.as_view(), name="moderation-appeals"),
]
