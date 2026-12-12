import os
from django.conf import settings
from apps.accounts.models import UserDevice
from .models import Notification


def send_fcm_push(user, title: str, body: str, data: dict | None = None) -> int:
    """
    Dispatches Firebase Cloud Messaging push notifications to all active Android devices.
    """
    tokens = list(UserDevice.objects.filter(user=user, is_active=True).values_list("fcm_token", flat=True))
    if not tokens:
        return 0
    creds_path = getattr(settings, "FCM_CREDENTIALS_PATH", "")
    if not creds_path or not os.path.exists(creds_path):
        return 0
    try:
        import firebase_admin
        from firebase_admin import credentials, messaging

        if not firebase_admin._apps:
            firebase_admin.initialize_app(credentials.Certificate(creds_path))

        msg = messaging.MulticastMessage(
            notification=messaging.Notification(title=title, body=body),
            data={k: str(v) for k, v in (data or {}).items()},
            tokens=tokens,
        )
        resp = messaging.send_each_for_multicast(msg)
        return resp.success_count
    except Exception:
        return 0


def notify_user(recipient, notif_type: str, title: str, body: str, actor=None, data: dict | None = None):
    notif = Notification.objects.create(
        recipient=recipient,
        actor=actor,
        notif_type=notif_type,
        title=title,
        body=body,
        data=data or {},
    )
    send_fcm_push(recipient, title, body, data)
    return notif
