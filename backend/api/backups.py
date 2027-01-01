"""
Automatic database backup.

------------------------------------------------------------------------
NOTES FOR THE TEAM (how to explain this to the panel)
------------------------------------------------------------------------
Before, somebody had to remember to copy the database file by hand. Now the
system makes a copy once a day, at the first login of the day.

Each backup goes through these steps, and is kept only if all of them work:
  1. COPY     the whole database, even while people are using it.
  2. CLEAN    login keys (tokens, remembered devices, sessions) are removed
              from the copy, so nobody can use a backup to get into an
              account. Passwords are in it only as one-way hashes.
  3. CHECK    SQLite's own integrity check, and the copy must have as many
              users and prices as were counted before copying, or more.
  4. COMPRESS and save in backend/backups (not on GitHub, not public).

Which backups are kept (the rest are deleted, to save disk space):
  - the newest KEEP_DAYS days that have a backup
  - the last backup of each of the newest KEEP_MONTHS months, in case a
    problem is noticed late
One backup per day: "Back up now" replaces the one made earlier that day.

What is NOT in it: uploaded pictures and documents (the media folder).

The backups are on the same server as the system. If that server or account
is lost, they are lost too, so the Administrator should sometimes DOWNLOAD
one and keep it somewhere safe. Downloading asks for the password again and
is written in the Activity Logs, because the file has personal data.

To put a backup back: python manage.py restore_database <file name>
(steps in docs/DEPLOYMENT.md).

Files: SQLite (the online server) gives .sqlite3.gz. MySQL (development
computers) gives .json.gz, made with Django's dumpdata.

Goals: prices and their history are the base of transparency and of the
forecast, so they must not be lost.
"""

import gzip
import logging
import os
import re
import shutil
import sqlite3
import threading
import time
from datetime import datetime, timezone as dt_timezone
from pathlib import Path

from django.conf import settings
from django.core.cache import cache
from django.core.management import call_command
from django.db import connection
from django.utils import timezone

logger = logging.getLogger(__name__)

KEEP_DAYS = 7
KEEP_MONTHS = 3
NAME = re.compile(r"^aquatimbang-(\d{4}-\d{2}-\d{2})\.(sqlite3|json)\.gz$")
# Login keys: never kept in a backup.
KEY_TABLES = ["api_tokenactivity", "authtoken_token", "api_remembereddevice", "django_session"]
COUNTED_TABLES = ["auth_user", "api_pricerecord"]
# One backup at a time in this server process.
_one_at_a_time = threading.Lock()


class BackupError(Exception):
    """A backup that could not be made or used, with the reason."""


def folder():
    path = Path(settings.BACKUP_ROOT)
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    return path


def list_backups():
    """[{name, date, size, made_at}] of the backups on the server, newest first."""
    rows = []
    for path in folder().iterdir():
        match = NAME.match(path.name)
        if match:
            info = path.stat()
            rows.append({
                "name": path.name, "date": match.group(1), "size": info.st_size,
                "made_at": datetime.fromtimestamp(info.st_mtime, dt_timezone.utc),
            })
    return sorted(rows, key=lambda r: (r["date"], r["made_at"]), reverse=True)


def find(name):
    """Path of one backup; None when the name is not in the list (so no other file can be asked for)."""
    return next((folder() / r["name"] for r in list_backups() if r["name"] == name), None)


def _counts(database):
    return [database.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in COUNTED_TABLES]


def check_sqlite(path, at_least=(0, 0)):
    """Raise BackupError unless the file is a complete AquaTimbang database."""
    database = sqlite3.connect(path)
    try:
        if database.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise BackupError("the copy is damaged")
        if any(have < need for have, need in zip(_counts(database), at_least)):
            raise BackupError("the copy is missing records")
    except sqlite3.DatabaseError as error:
        raise BackupError(f"the copy cannot be read ({error})") from error
    finally:
        database.close()


def _compress(source, target):
    with open(source, "rb") as plain, gzip.open(target, "wb") as packed:
        shutil.copyfileobj(plain, packed)


def _copy_sqlite(plain):
    connection.ensure_connection()
    live = connection.connection
    expected = _counts(live)
    copy = sqlite3.connect(plain)
    try:
        live.backup(copy)  # SQLite's own safe copy, also while the system is in use
        for table in KEY_TABLES:
            copy.execute(f"DELETE FROM {table}")
        copy.commit()
        copy.execute("VACUUM")  # really remove the deleted keys from the file
    finally:
        copy.close()
    check_sqlite(plain, expected)


def _copy_json(plain):
    call_command(
        "dumpdata", "--natural-foreign", "--output", str(plain), verbosity=0,
        exclude=["contenttypes", "auth.permission", "sessions", "authtoken", "api.TokenActivity", "api.RememberedDevice"],
    )


def _delete_old():
    rows = list_backups()
    days = sorted({r["date"] for r in rows}, reverse=True)
    last_of_month = {}
    for day in days:  # newest first, so the first one seen is the month's last
        last_of_month.setdefault(day[:7], day)
    keep = set(days[:KEEP_DAYS]) | set(list(last_of_month.values())[:KEEP_MONTHS])
    for row in rows:
        if row["date"] not in keep:
            (folder() / row["name"]).unlink(missing_ok=True)


def _note_error(text):
    """Remember why the last backup failed ("" when it worked), for the Administrator's pages."""
    from .models import SystemSetting
    SystemSetting.load()
    SystemSetting.objects.filter(pk=1).update(backup_error=text[:300])


def make_backup(today=None):
    """Make today's backup and delete old ones. Returns its file name; raises BackupError."""
    today = today or timezone.localdate()
    if not _one_at_a_time.acquire(blocking=False):
        raise BackupError("A backup is already being made. Try again in a minute.")
    try:
        root = folder()
        # Leftovers of a backup that was cut off, e.g. by a Reload.
        for path in root.glob("making-*"):
            if time.time() - path.stat().st_mtime > 3600:
                path.unlink(missing_ok=True)
        sqlite = connection.vendor == "sqlite"
        name = f"aquatimbang-{today.isoformat()}.{'sqlite3' if sqlite else 'json'}.gz"
        plain = root / f"making-{os.getpid()}-{threading.get_ident()}"
        packed = Path(f"{plain}.gz")
        try:
            (_copy_sqlite if sqlite else _copy_json)(plain)
            _compress(plain, packed)
            packed.chmod(0o600)  # only the server's own account can read it
            packed.replace(root / name)  # in one step: never a half-written backup
        finally:
            plain.unlink(missing_ok=True)
            packed.unlink(missing_ok=True)
        _delete_old()
    except Exception as error:
        logger.exception("Database backup failed")
        _note_error(str(error) or type(error).__name__)
        if isinstance(error, BackupError):
            raise
        raise BackupError(f"The backup could not be made ({error}).") from error
    finally:
        _one_at_a_time.release()
    _note_error("")
    return name


def backup_once_a_day():
    """
    Called at login. Starts today's backup in the background, so login stays
    fast, unless there is one already.
    """
    if not getattr(settings, "AUTO_BACKUP_ON_LOGIN", True):
        return False
    today = timezone.localdate()
    if not cache.add(f"aquatimbang-backup-{today.isoformat()}", True, timeout=60 * 60 * 26):
        return False
    try:
        if any(r["date"] == today.isoformat() for r in list_backups()):
            return False
    except OSError:
        logger.exception("The backup folder cannot be used")

    def run():
        try:
            make_backup(today)
        except BackupError:
            pass  # already logged and shown to the Administrator
        finally:
            connection.close()

    threading.Thread(target=run, daemon=True).start()
    return True


def restore_sqlite(packed, live_path):
    """Put a .sqlite3.gz backup into the database file `live_path`, after checking it."""
    plain = folder() / f"making-restore-{os.getpid()}"
    try:
        try:
            with gzip.open(packed, "rb") as source, open(plain, "wb") as target:
                shutil.copyfileobj(source, target)
        except (OSError, EOFError) as error:
            raise BackupError(f"the file cannot be opened ({error})") from error
        check_sqlite(plain)
        source, live = sqlite3.connect(plain), sqlite3.connect(live_path, timeout=30)
        try:
            source.backup(live)  # all or nothing
        finally:
            source.close()
            live.close()
    finally:
        plain.unlink(missing_ok=True)


def save_current_sqlite(live_path):
    """Keep the database as it is now before a restore, so the restore can be undone."""
    target = folder() / f"before-restore-{timezone.localtime():%Y-%m-%d-%H%M%S}.sqlite3.gz"
    plain = folder() / f"making-before-{os.getpid()}"
    try:
        live, copy = sqlite3.connect(live_path), sqlite3.connect(plain)
        try:
            live.backup(copy)
        finally:
            live.close()
            copy.close()
        _compress(plain, target)
        target.chmod(0o600)
    finally:
        plain.unlink(missing_ok=True)
    return target
