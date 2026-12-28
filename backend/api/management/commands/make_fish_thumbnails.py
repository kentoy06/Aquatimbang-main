"""
Make the small copy (thumbnail) of every fish photo at once.

NOTE: optional. Thumbnails are also made on their own the first time a page
asks for one; running this after `git pull` + Reload just means no visitor
waits for the first one. Safe to run again: existing thumbnails are kept.

    python manage.py make_fish_thumbnails
"""

from django.core.management.base import BaseCommand

from api.models import FishSpecies
from api.thumbnails import get_thumbnail


class Command(BaseCommand):
    help = "Make the small copy (thumbnail) of every fish photo."

    def handle(self, *args, **options):
        made = failed = 0
        before = after = 0
        for fish in FishSpecies.objects.exclude(photo="").exclude(photo__isnull=True).order_by("name"):
            try:
                name, _ = get_thumbnail(fish)
                before += fish.photo.size
                after += fish.photo.storage.size(name)
                made += 1
            except Exception as error:  # a missing or broken photo file
                failed += 1
                self.stdout.write(self.style.WARNING(f"{fish.name}: {error}"))
        self.stdout.write(self.style.SUCCESS(
            f"{made} thumbnail{'s' if made != 1 else ''} ready"
            + (f" ({before // 1024:,} KB of photos -> {after // 1024:,} KB of thumbnails)" if made else "")
            + (f"; {failed} photo{'s' if failed != 1 else ''} could not be read." if failed else ".")
        ))
