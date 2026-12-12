from django.urls import path
from .views import (
    ChatRoomListCreateView,
    MarkNotificationsReadView,
    NotificationListView,
    RoomMessagesView,
)

urlpatterns = [
    path("rooms/", ChatRoomListCreateView.as_view(), name="chat-rooms"),
    path("rooms/<uuid:room_id>/messages/", RoomMessagesView.as_view(), name="room-messages"),
    path("notifications/", NotificationListView.as_view(), name="notifications-list"),
    path("notifications/read-all/", MarkNotificationsReadView.as_view(), name="notifications-read-all"),
]
