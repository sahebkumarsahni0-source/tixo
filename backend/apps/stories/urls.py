from django.urls import path
from .views import (
    StoryArchiveView,
    StoryCreateView,
    StoryDeleteView,
    StoryFeedView,
    StoryHighlightListCreateView,
    StoryLikeView,
    StoryPrivacyView,
    StoryReactView,
    StoryReplyView,
    StoryViewersView,
    StoryViewRecordView,
    UserStoriesView,
)

urlpatterns = [
    path("feed/", StoryFeedView.as_view()),
    path("create/", StoryCreateView.as_view()),
    path("user/<uuid:user_id>/", UserStoriesView.as_view()),
    path("highlights/", StoryHighlightListCreateView.as_view()),
    path("highlights/create/", StoryHighlightListCreateView.as_view()),
    path("privacy/", StoryPrivacyView.as_view()),
    path("<uuid:story_id>/view/", StoryViewRecordView.as_view()),
    path("<uuid:story_id>/like/", StoryLikeView.as_view()),
    path("<uuid:story_id>/react/", StoryReactView.as_view()),
    path("<uuid:story_id>/reply/", StoryReplyView.as_view()),
    path("<uuid:story_id>/viewers/", StoryViewersView.as_view()),
    path("<uuid:story_id>/archive/", StoryArchiveView.as_view()),
    path("<uuid:story_id>/", StoryDeleteView.as_view()),
]
