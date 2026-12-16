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



def _ensure_v4_schema():
    from django.db import connection
    from apps.accounts.models import UserBlock
    from apps.livestream.models import LiveGuest, LiveModeration
    from apps.videos.models import VideoCommentLike, VideoView

    existing_tables = set(connection.introspection.table_names())
    with connection.schema_editor() as editor:
        for model in (UserBlock, LiveGuest, LiveModeration, VideoView, VideoCommentLike):
            if model._meta.db_table not in existing_tables:
                try:
                    editor.create_model(model)
                except Exception:
                    pass

    alter_stmts = [
        "ALTER TABLE accounts_user ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ NULL",
        "ALTER TABLE accounts_user ADD COLUMN IF NOT EXISTS is_online BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE accounts_user ADD COLUMN IF NOT EXISTS last_location VARCHAR(120) NOT NULL DEFAULT ''",
        "ALTER TABLE accounts_user ADD COLUMN IF NOT EXISTS allow_messages_from VARCHAR(20) NOT NULL DEFAULT 'everyone'",
        "ALTER TABLE videos_video ADD COLUMN IF NOT EXISTS tagged_usernames JSONB NOT NULL DEFAULT '[]'::jsonb",
        "ALTER TABLE videos_videocomment ADD COLUMN IF NOT EXISTS likes_count INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE livestream_livestream ADD COLUMN IF NOT EXISTS beauty_filter VARCHAR(32) NOT NULL DEFAULT 'natural'",
        "ALTER TABLE livestream_livestream ADD COLUMN IF NOT EXISTS pk_active BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE livestream_livestream ADD COLUMN IF NOT EXISTS pk_opponent_id UUID NULL",
        "ALTER TABLE livestream_livestream ADD COLUMN IF NOT EXISTS pk_opponent_name VARCHAR(80) NOT NULL DEFAULT ''",
        "ALTER TABLE livestream_livestream ADD COLUMN IF NOT EXISTS pk_host_score BIGINT NOT NULL DEFAULT 0",
        "ALTER TABLE livestream_livestream ADD COLUMN IF NOT EXISTS pk_opponent_score BIGINT NOT NULL DEFAULT 0",
        "ALTER TABLE livestream_livestream ADD COLUMN IF NOT EXISTS pk_ends_at TIMESTAMPTZ NULL",
        "ALTER TABLE livestream_livecomment ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE messaging_chatroom ADD COLUMN IF NOT EXISTS disappear_seconds INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE messaging_chatroom ADD COLUMN IF NOT EXISTS typing_username VARCHAR(60) NOT NULL DEFAULT ''",
        "ALTER TABLE messaging_chatroom ADD COLUMN IF NOT EXISTS typing_at TIMESTAMPTZ NULL",
        "ALTER TABLE messaging_chatroom ADD COLUMN IF NOT EXISTS active_call_by VARCHAR(60) NOT NULL DEFAULT ''",
        "ALTER TABLE messaging_chatroom ADD COLUMN IF NOT EXISTS active_call_participants JSONB NOT NULL DEFAULT '[]'::jsonb",
        "ALTER TABLE messaging_chatparticipant ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE messaging_chatparticipant ADD COLUMN IF NOT EXISTS is_accepted BOOLEAN NOT NULL DEFAULT TRUE",
        "ALTER TABLE messaging_chatparticipant ADD COLUMN IF NOT EXISTS wallpaper VARCHAR(64) NOT NULL DEFAULT 'default'",
        "ALTER TABLE messaging_message ADD COLUMN IF NOT EXISTS msg_type VARCHAR(20) NOT NULL DEFAULT 'text'",
        "ALTER TABLE messaging_message ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb",
        "ALTER TABLE messaging_message ADD COLUMN IF NOT EXISTS reactions JSONB NOT NULL DEFAULT '{}'::jsonb",
        "ALTER TABLE messaging_message ADD COLUMN IF NOT EXISTS is_encrypted BOOLEAN NOT NULL DEFAULT TRUE",
        "ALTER TABLE messaging_message ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NULL",
    ]
    if connection.vendor == "postgresql":
        with connection.cursor() as cur:
            for stmt in alter_stmts:
                try:
                    cur.execute(stmt)
                except Exception:
                    pass


class Command(BaseCommand):
    help = "Syncs v2 schema and seeds initial Coin Packages (1 Coin = ₹1.00) and Music Tracks"

    def handle(self, *args, **options):
        _ensure_v4_schema()
        from apps.livestream.models import LiveStream
        LiveStream.objects.filter(title="Live with fans!", status="live").update(status="ended")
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
