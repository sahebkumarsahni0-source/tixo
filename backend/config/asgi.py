import os
from channels.routing import ProtocolTypeRouter, URLRouter
from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django_asgi_app = get_asgi_application()

from apps.messaging.routing import websocket_urlpatterns as msg_ws
from apps.livestream.routing import websocket_urlpatterns as live_ws

application = ProtocolTypeRouter({
    "http": django_asgi_app,
    "websocket": URLRouter(msg_ws + live_ws),
})
