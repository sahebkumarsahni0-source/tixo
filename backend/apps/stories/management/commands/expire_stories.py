from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.stories.models import Story


class Command(BaseCommand):
    help = "Marks stories older than 24 hours as expired without deleting archived stories."

    def handle(self, *args, **options):
        now = timezone.now()
        updated = Story.objects.filter(is_expired=False, expires_at__lte=now).update(is_expired=True)
        self.stdout.write(self.style.SUCCESS(f"Expired {updated} story(ies)."))
