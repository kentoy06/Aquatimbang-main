from django.core.management.base import BaseCommand, CommandError

from api.backups import BackupError, make_backup


class Command(BaseCommand):
    help = "Make today's database backup now (made daily on its own too)."

    def handle(self, *args, **options):
        try:
            self.stdout.write(self.style.SUCCESS(f"Backup made: {make_backup()}"))
        except BackupError as error:
            raise CommandError(str(error))
