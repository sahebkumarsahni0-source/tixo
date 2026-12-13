from django.urls import path
from .views import (
    ChatRoomListCreateView,
    DirectMessageRoomView,
    MarkNotificationsReadView,
    MessageUsersSearchView,
    NotificationListView,
    RoomMessagesView,
)

urlpatterns = [
    path("rooms/", ChatRoomListCreateView.as_view(), name="chat-rooms"),
    path("dm/<uuid:user_id>/", DirectMessageRoomView.as_view(), name="dm-room"),
    path("users/", MessageUsersSearchView.as_view(), name="message-users-search"),
    path("rooms/<uuid:room_id>/messages/", RoomMessagesView.as_view(), name="room-messages"),
    path("notifications/", NotificationListView.as_view(), name="notifications-list"),
    path("notifications/read-all/", MarkNotificationsReadView.as_view(), name="notifications-read-all"),
]
