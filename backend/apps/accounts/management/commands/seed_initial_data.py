from decimal import Decimal
from django.core.management.base import BaseCommand
from apps.videos.models import MusicTrack
from apps.wallet.models import CoinPackage


class Command(BaseCommand):
    help = "Seeds initial Coin Packages (1 Coin = ₹1.00) and copyright-cleared Music Tracks"

    def handle(self, *args, **options):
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
        self.stdout.write(self.style.SUCCESS("Seeded Coin Packages (1 Coin = ₹1.00) and Music Tracks."))
