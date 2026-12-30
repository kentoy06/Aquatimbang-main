"""
"Remember me for 7 days": log in again on the same device without a password.

------------------------------------------------------------------------
NOTES FOR THE TEAM (how to explain this to the panel)
------------------------------------------------------------------------
1. The user logs in with their password and ticks "Remember me for 7 days".
2. The server makes a long random key and gives it to that device. Only the
   SHA-256 hash of the key is saved in the database (RememberedDevice).
3. When the session has ended (30 idle minutes, closed browser, or logout),
   the login page shows "Continue as (name)". One press sends the key, and
   the server starts a new session. No password is typed.

    valid until = time of the password login + REMEMBER_DAYS

The PASSWORD itself is never saved on the device. The key stops working when:
  - the 7 days are over (pressing Continue does not extend them),
  - the user presses "Log in as someone else" on that device,
  - the password is changed or reset, or
  - the account is deactivated, rejected or archived.
"""

import hashlib
import secrets
from datetime import timedelta

from django.utils import timezone

from .models import RememberedDevice

REMEMBER_DAYS = 7


def _hash(key):
    return hashlib.sha256(str(key).encode()).hexdigest()


def remember(user):
    """Create a key for this device. Returns (key, expiry time)."""
    now = timezone.now()
    RememberedDevice.objects.filter(expires_at__lte=now).delete()  # clean up old ones
    key = secrets.token_urlsafe(32)
    device = RememberedDevice.objects.create(user=user, key_hash=_hash(key), expires_at=now + timedelta(days=REMEMBER_DAYS))
    return key, device.expires_at


def find(key):
    """The remembered device for a key that is still valid, or None."""
    if not isinstance(key, str) or not key:
        return None
    return (
        RememberedDevice.objects.select_related("user", "user__aquatimbang_profile__role", "user__aquatimbang_profile__municipality")
        .filter(key_hash=_hash(key), expires_at__gt=timezone.now()).first()
    )


def forget(key):
    if isinstance(key, str) and key:
        RememberedDevice.objects.filter(key_hash=_hash(key)).delete()
