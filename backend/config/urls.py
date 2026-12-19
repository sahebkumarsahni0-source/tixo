from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/v1/accounts/", include("apps.accounts.urls")),
    path("api/v1/videos/", include("apps.videos.urls")),
    path("api/v1/moderation/", include("apps.moderation.urls")),
    path("api/v1/messaging/", include("apps.messaging.urls")),
    path("api/v1/livestream/", include("apps.livestream.urls")),
    path("api/v1/wallet/", include("apps.wallet.urls")),
    path("api/v1/admin-api/", include("apps.admin_panel.urls")),
    path("api/v1/stories/", include("apps.stories.urls")),
    path("api/stories/", include("apps.stories.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
