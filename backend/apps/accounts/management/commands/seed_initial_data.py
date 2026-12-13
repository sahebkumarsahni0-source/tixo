from decimal import Decimal
from django.core.management.base import BaseCommand
from django.db import connection
from apps.videos.models import MusicTrack
from apps.wallet.models import CoinPackage


def _sync_v2_postgres_schema():
    if connection.vendor != "postgresql":
        return
    statements = [
        "ALTER TABLE accounts_user ADD COLUMN IF NOT EXISTS avatar_url varchar(1000) NOT NULL DEFAULT ''",
        "ALTER TABLE videos_musictrack ADD COLUMN IF NOT EXISTS audio_url varchar(1000) NOT NULL DEFAULT ''",
        "ALTER TABLE videos_musictrack ADD COLUMN IF NOT EXISTS cover_url varchar(1000) NOT NULL DEFAULT ''",
        "ALTER TABLE videos_musictrack ADD COLUMN IF NOT EXISTS external_id varchar(120) NOT NULL DEFAULT ''",
        "ALTER TABLE videos_video ALTER COLUMN raw_file DROP NOT NULL",
        "ALTER TABLE videos_video ADD COLUMN IF NOT EXISTS video_url varchar(1000) NOT NULL DEFAULT ''",
        "ALTER TABLE videos_video ADD COLUMN IF NOT EXISTS thumbnail_url varchar(1000) NOT NULL DEFAULT ''",
        "ALTER TABLE videos_video ADD COLUMN IF NOT EXISTS filter_name varchar(32) NOT NULL DEFAULT 'normal'",
        "ALTER TABLE videos_video ADD COLUMN IF NOT EXISTS location varchar(120) NOT NULL DEFAULT ''",
        "ALTER TABLE videos_video ADD COLUMN IF NOT EXISTS mute_original_audio boolean NOT NULL DEFAULT false",
        "ALTER TABLE videos_video ADD COLUMN IF NOT EXISTS reposts_count integer NOT NULL DEFAULT 0",
        "ALTER TABLE wallet_wallet ADD COLUMN IF NOT EXISTS earned_coin_balance bigint NOT NULL DEFAULT 0",
        "ALTER TABLE admin_panel_platformsetting ADD COLUMN IF NOT EXISTS razorpay_key_id varchar(120) NOT NULL DEFAULT ''",
        "ALTER TABLE admin_panel_platformsetting ADD COLUMN IF NOT EXISTS razorpay_key_secret varchar(120) NOT NULL DEFAULT ''",
        "ALTER TABLE admin_panel_platformsetting ADD COLUMN IF NOT EXISTS razorpay_mode varchar(16) NOT NULL DEFAULT 'test'",
        """
        CREATE TABLE IF NOT EXISTS videos_savedmusic (
            id uuid PRIMARY KEY,
            user_id uuid NOT NULL REFERENCES accounts_user(id) ON DELETE CASCADE,
            music_id uuid NOT NULL REFERENCES videos_musictrack(id) ON DELETE CASCADE,
            created_at timestamp with time zone NOT NULL DEFAULT NOW(),
            UNIQUE (user_id, music_id)
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS videos_videorepost (
            id uuid PRIMARY KEY,
            user_id uuid NOT NULL REFERENCES accounts_user(id) ON DELETE CASCADE,
            video_id uuid NOT NULL REFERENCES videos_video(id) ON DELETE CASCADE,
            created_at timestamp with time zone NOT NULL DEFAULT NOW(),
            UNIQUE (user_id, video_id)
        )
        """,
    ]
    with connection.cursor() as cur:
        for sql in statements:
            cur.execute(sql)


class Command(BaseCommand):
    help = "Syncs v2 schema and seeds initial Coin Packages (1 Coin = ₹1.00) and Music Tracks"

    def handle(self, *args, **options):
        _sync_v2_postgres_schema()

        packages = [
            ("Starter Pack", 10, Decimal("10.00"), 0),
            ("Creator Boost", 100, Decimal("100.00"), 5),
            ("Super Fan", 500, Decimal("500.00"), 30),
            ("Mega Patron", 1000, Decimal("1000.00"), 75),
        ]
        for name, coins, price, bonus in packages:
            CoinPackage.objects.get_or_create(
                name=name,
                defaults={"coins": coins, "price_inr": price, "bonus_coins": bonus, "is_active": True},
            )

        tracks = [
            ("Desi Beat Drop", "Tixo Audio", 30),
            ("Lo-Fi Chill India", "Studio Vibes", 45),
            ("Festival Rhythm", "Dhol Collective", 30),
        ]
        for title, artist, dur in tracks:
            MusicTrack.objects.get_or_create(
                title=title,
                defaults={"artist": artist, "duration_seconds": dur, "is_copyright_cleared": True},
            )
        self.stdout.write(self.style.SUCCESS("Synced v2 schema and seeded Coin Packages & Music Tracks."))
