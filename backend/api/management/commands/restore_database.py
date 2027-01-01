from pathlib import Path

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from api.backups import BackupError, find, folder, list_backups, restore_sqlite, save_current_sqlite


class Command(BaseCommand):
    """
    NOTE: puts a backup back. The database as it is now is saved first
    (before-restore-...), so a restore can also be undone. Without a file
    name, it only lists the backups.
    """

    help = "Put a database backup back. Without a file name, list the backups."

    def add_arguments(self, parser):
        parser.add_argument("file", nargs="?", help="Name from the list, or the path of a downloaded backup.")
        parser.add_argument("--yes", action="store_true", help="Do not ask for confirmation.")

    def handle(self, *args, **options):
        if not options["file"]:
            for row in list_backups():
                self.stdout.write(f"{row['name']}  ({row['size'] / 1024:,.0f} KB)")
            return
        packed = find(options["file"]) or folder() / options["file"]
        if not packed.is_file():
            packed = Path(options["file"])
        if not packed.is_file():
            raise CommandError("Backup not found. Run restore_database without a name to see the list.")
        if not packed.name.endswith(".sqlite3.gz") or connection.vendor != "sqlite":
            raise CommandError("This command restores .sqlite3.gz files into SQLite. For MySQL see docs/DEPLOYMENT.md.")
        if not options["yes"]:
            self.stdout.write(f"Everything saved after this backup was made will be replaced: {packed.name}")
            if input("Type YES to continue: ").strip() != "YES":
                raise CommandError("Stopped. Nothing was changed.")

        live = settings.DATABASES["default"]["NAME"]
        connection.close()
        try:
            saved = save_current_sqlite(live)
            self.stdout.write(f"The database as it was is saved in {saved.name}")
            restore_sqlite(packed, live)
        except BackupError as error:
            raise CommandError(f"Nothing was changed: {error}.")
        call_command("migrate", verbosity=0)  # an older backup may miss newer tables
        self.stdout.write(self.style.SUCCESS("Restored. Reload the web app. Everyone needs to log in again."))
