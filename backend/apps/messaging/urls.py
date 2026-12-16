from django.urls import path
from .views import (
    ChatGiftSendView,
    ChatRoomListCreateView,
    DirectMessageRoomView,
    MarkNotificationsReadView,
    MessageReactView,
    MessageUsersSearchView,
    NotificationListView,
    RoomDisappearingView,
    RoomMessagesView,
    RoomPinView,
    RoomRequestActionView,
    RoomTypingView,
    RoomVoiceCallView,
    RoomWallpaperView,
)

urlpatterns = [
    path("rooms/", ChatRoomListCreateView.as_view(), name="chat-rooms"),
    path("dm/<uuid:user_id>/", DirectMessageRoomView.as_view(), name="dm-room"),
    path("users/", MessageUsersSearchView.as_view(), name="message-users-search"),
    path("rooms/<uuid:room_id>/messages/", RoomMessagesView.as_view(), name="room-messages"),
    path("rooms/<uuid:room_id>/pin/", RoomPinView.as_view(), name="room-pin"),
    path("rooms/<uuid:room_id>/wallpaper/", RoomWallpaperView.as_view(), name="room-wallpaper"),
    path("rooms/<uuid:room_id>/disappearing/", RoomDisappearingView.as_view(), name="room-disappearing"),
    path("rooms/<uuid:room_id>/typing/", RoomTypingView.as_view(), name="room-typing"),
    path("rooms/<uuid:room_id>/request-action/", RoomRequestActionView.as_view(), name="room-request-action"),
    path("rooms/<uuid:room_id>/call/", RoomVoiceCallView.as_view(), name="room-call"),
    path("rooms/<uuid:room_id>/gift/", ChatGiftSendView.as_view(), name="room-gift"),
    path("messages/<uuid:msg_id>/react/", MessageReactView.as_view(), name="message-react"),
    path("notifications/", NotificationListView.as_view(), name="notifications-list"),
    path("notifications/read-all/", MarkNotificationsReadView.as_view(), name="notifications-read-all"),
]
