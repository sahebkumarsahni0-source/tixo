from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.messaging.models import Notification
from apps.wallet.models import Wallet


@override_settings(DEBUG=True)
class TixoCoreTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="adminuser", email="admin@tiki.in", password="StrongPassword123!", is_staff=True
        )
        Wallet.objects.create(user=self.admin)

    def _register_user(self, username, identifier):
        otp_resp = self.client.post("/api/v1/accounts/otp/request/", {"identifier": identifier, "purpose": "register"})
        self.assertEqual(otp_resp.status_code, status.HTTP_200_OK)
        otp = otp_resp.data["debug_otp"]
        reg_resp = self.client.post(
            "/api/v1/accounts/register/",
            {"username": username, "identifier": identifier, "otp": otp, "password": "Password@123", "full_name": username},
        )
        self.assertEqual(reg_resp.status_code, status.HTTP_201_CREATED)
        return reg_resp.data["user"], reg_resp.data["tokens"]["access"]

    def test_guest_can_watch_reels_but_like_requires_phone_login(self):
        _, creator_token = self._register_user("reels_star", "9876543210")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {creator_token}")
        v_file = SimpleUploadedFile("reel.mp4", b"fake-mp4", content_type="video/mp4")
        up = self.client.post("/api/v1/videos/upload/", {"video_file": v_file, "caption": "Guest watchable reel"})
        video_id = up.data["video"]["id"]

        # Guest (no auth) can watch feed
        self.client.credentials()
        feed = self.client.get("/api/v1/videos/feed/")
        self.assertEqual(feed.status_code, status.HTTP_200_OK)
        self.assertEqual(len(feed.data["results"]), 1)

        # Guest trying to Like gets 401 -> triggers Phone OTP login
        like_unauth = self.client.post(f"/api/v1/videos/{video_id}/like/")
        self.assertEqual(like_unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # Phone Quick Auth
        otp_r = self.client.post("/api/v1/accounts/otp/request/", {"identifier": "9123456789", "purpose": "login"})
        auth_r = self.client.post("/api/v1/accounts/phone-auth/", {"phone": "9123456789", "otp": otp_r.data["debug_otp"]})
        self.assertEqual(auth_r.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {auth_r.data['tokens']['access']}")
        like_auth = self.client.post(f"/api/v1/videos/{video_id}/like/")
        self.assertEqual(like_auth.status_code, status.HTTP_201_CREATED)

    def test_automatic_tiered_verification_badges(self):
        creator = User.objects.create_user(username="tier_creator", email="tier@tiki.in", password="Password@123")
        self.assertEqual(creator.sync_verification_tier(), "none")

        creator.followers_count = 1000
        self.assertEqual(creator.sync_verification_tier(), "ujla_blue")

        creator.followers_count = 5000
        self.assertEqual(creator.sync_verification_tier(), "red")

        creator.followers_count = 10000
        self.assertEqual(creator.sync_verification_tier(), "blue")
        self.assertTrue(creator.is_verified_blue_tick)

    def test_admin_custom_notification_to_creator(self):
        creator_data, _ = self._register_user("notif_creator", "notif@example.com")
        self.client.force_authenticate(user=self.admin)
        res = self.client.post(
            "/api/v1/admin-api/notifications/send/",
            {
                "target": "user",
                "user_id": creator_data["id"],
                "title": "Bonus Unlocked!",
                "body": "Admin sent you a custom creator announcement.",
            },
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Notification.objects.filter(recipient_id=creator_data["id"], title="Bonus Unlocked!").exists())

    def test_coin_purchase_gift_and_1_coin_1_inr(self):
        _, fan_token = self._register_user("fan1", "fan1@example.com")
        creator_data, creator_token = self._register_user("creator1", "creator1@example.com")

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {fan_token}")
        buy_resp = self.client.post("/api/v1/wallet/purchase/", {"coins": 100})
        self.assertEqual(buy_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(buy_resp.data["wallet"]["coin_balance"], 100)
        self.assertEqual(buy_resp.data["wallet"]["inr_equivalent"], "100.00")

        gift_resp = self.client.post(
            "/api/v1/wallet/gift/",
            {"receiver_id": creator_data["id"], "coins": 50, "message": "Great reel!"},
        )
        self.assertEqual(gift_resp.status_code, status.HTTP_201_CREATED)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {creator_token}")
        w_resp = self.client.get("/api/v1/wallet/")
        self.assertEqual(w_resp.data["coin_balance"], 45)
        self.assertEqual(w_resp.data["inr_equivalent"], "45.00")
