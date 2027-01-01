"""
The Administrator's "Needs your attention" list.

------------------------------------------------------------------------
NOTES FOR THE TEAM (how to explain this to the panel)
------------------------------------------------------------------------
Before, the Administrator opened every page to look for problems. Now the
system checks them all and the dashboard shows only what it found, with a
button that opens the right page. It only points to the problem; a person
still decides what to do.

What is checked, and when it is listed:
  1. registrations  any account waiting for approval
  2. flagged        any flagged price
  3. late reviews   prices in review, and vendor suggestions, that waited
                    more than LATE_DAYS days (the LGU's work, so it is only
                    shown here when it is late)
  4. old prices     a municipality whose newest published price is more than
                    OLD_PRICE_DAYS days old, or that has none. Only places
                    that use the system (with an LGU Officer or vendor).
  5. no officer     approved vendors but no active LGU Officer
  6. fuel           the last fuel price typed by a person is more than
                    OLD_FUEL_DAYS days old (the system only copies it forward)
  7. weather        today has no weather and holiday record
  8. locked         a username locked now after too many wrong passwords
  9. backup         the last database backup failed

    days waiting = today - the day the oldest item was sent
    "Urgent" = days waiting > LATE_DAYS for 1 and 2; always for 3, 5 and 9.
    Urgent items come first.

The website adds unread messages and fish names to check, which it has
already loaded (src/components/NeedsAttention.jsx).

Goals: fair pricing and better market information (late reviews and old
prices are noticed sooner), and less manual work.
"""

from datetime import timedelta

from django.db.models import Count, Max, Min
from django.utils import timezone

LATE_DAYS = 3
OLD_PRICE_DAYS = 7
OLD_FUEL_DAYS = 7


def _days(count):
    return f"{count} day{'' if count == 1 else 's'}"


def _names(names, limit=3):
    """First names of a list, e.g. "Argao, Bogo, Carcar and 2 more"."""
    names = list(names)
    more = len(names) - limit
    return ", ".join(names[:limit]) + (f" and {more} more" if more > 0 else "")


def _waiting(rows, today):
    """(how many, days the oldest has waited, "Cebu City (3), Argao (1)") of the waiting rows."""
    total = rows.aggregate(count=Count("id"), oldest=Min("created_at"))
    if not total["count"]:
        return 0, 0, ""
    places = rows.order_by().values("municipality__name").annotate(n=Count("id")).order_by("-n", "municipality__name")
    names = _names(f"{p['municipality__name'] or 'No municipality'} ({p['n']})" for p in places)
    return total["count"], (today - timezone.localdate(total["oldest"])).days, names


def find_items(now=None):
    """[{key, urgent, title, detail, page, tab}] of what was found, urgent first."""
    from .models import (
        ExternalFactor, LoginLockout, Municipality, PriceRecord, SystemSetting, UserProfile, VendorPriceSuggestion,
    )
    now = now or timezone.now()
    today = timezone.localdate(now)
    items = []

    def add(key, title, detail, page, tab=None, urgent=False):
        items.append({"key": key, "urgent": urgent, "title": title, "detail": detail, "page": page, "tab": tab})

    def s(count):
        return "" if count == 1 else "s"

    # 1. Accounts waiting for approval.
    count, days, places = _waiting(UserProfile.objects.filter(account_status=UserProfile.STATUS_PENDING, is_active=False), today)
    if count:
        add("registrations", f"{count} account{s(count)} waiting for approval", f"Oldest: {_days(days) if days else 'today'}. {places}",
            "User Management", "Pending", days > LATE_DAYS)

    # 2. Flagged prices.
    count, days, places = _waiting(PriceRecord.objects.filter(status=PriceRecord.STATUS_FLAGGED), today)
    if count:
        add("flagged", f"{count} flagged price{s(count)}", f"Oldest: {_days(days) if days else 'today'}. {places}",
            "Price Records", "Flagged / Rejected", days > LATE_DAYS)

    # 3. Work of the LGU that is late.
    before = now - timedelta(days=LATE_DAYS)
    count, days, places = _waiting(PriceRecord.objects.filter(
        status__in=[PriceRecord.STATUS_PENDING, PriceRecord.STATUS_APPROVED], created_at__lt=before), today)
    if count:
        add("late-prices", f"{count} price{s(count)} not reviewed on time", f"Oldest: {_days(days)}. Remind the LGU of {places}",
            "Price Records", "In Review", True)
    count, days, places = _waiting(VendorPriceSuggestion.objects.filter(
        status=VendorPriceSuggestion.STATUS_PENDING, created_at__lt=before), today)
    if count:
        add("late-suggestions", f"{count} vendor suggestion{s(count)} not reviewed on time",
            f"Oldest: {_days(days)}. Remind the LGU of {places}", "Vendor Suggestions", None, True)

    # 4 and 5. Municipalities that use the system.
    active = UserProfile.objects.filter(
        account_status=UserProfile.STATUS_APPROVED, is_active=True, user__is_active=True, municipality__is_active=True)
    officers = set(active.filter(role__name="LGU Officer").values_list("municipality_id", flat=True))
    vendors = set(active.filter(role__name="Fish Vendor").values_list("municipality_id", flat=True))
    names = dict(Municipality.objects.filter(pk__in=officers | vendors).order_by("name").values_list("pk", "name"))
    newest = dict(PriceRecord.objects.filter(status=PriceRecord.STATUS_PUBLISHED, municipality_id__in=names)
                  .order_by().values_list("municipality_id").annotate(Max("recorded_date")))
    limit = today - timedelta(days=OLD_PRICE_DAYS)
    old = [f"{name} ({_days((today - newest[pk]).days) + ' old' if pk in newest else 'none yet'})"
           for pk, name in names.items() if pk not in newest or newest[pk] < limit]
    if old:
        add("old-prices", f"{len(old)} municipalit{'y' if len(old) == 1 else 'ies'} without new prices",
            f"Newest published price: {_names(old)}", "Price Records", "Published")
    alone = [name for pk, name in names.items() if pk in vendors and pk not in officers]
    if alone:
        add("no-officer", f"{len(alone)} municipalit{'y' if len(alone) == 1 else 'ies'} without an LGU Officer",
            f"Vendors there have nobody to review their prices: {_names(alone)}", "User Management", None, True)

    # 6. The fuel price a person typed last.
    fuel = ExternalFactor.objects.filter(auto_filled=False, fuel_price__isnull=False, date__lte=today).order_by("-date").first()
    if fuel is None:
        add("fuel", "No fuel price entered yet", "The price forecast uses it", "External Factors")
    elif fuel.date < today - timedelta(days=OLD_FUEL_DAYS):
        add("fuel", f"Fuel price is {_days((today - fuel.date).days)} old",
            f"₱{fuel.fuel_price} per liter since {fuel.date:%b} {fuel.date.day}. Enter the new price if it changed", "External Factors")

    # 7. Weather and holidays of today.
    if not ExternalFactor.objects.filter(date=today).exists():
        on = SystemSetting.load().auto_factors_enabled
        add("weather", "No weather and holiday record for today",
            "Press Update now" if on else "Automatic filling is turned off in System Configuration", "External Factors")

    # 8. Usernames locked right now.
    locked = list(LoginLockout.objects.filter(locked_until__gt=now).order_by("username").values_list("username", flat=True))
    if locked:
        add("locked", f"{len(locked)} username{s(len(locked))} locked after wrong passwords", _names(locked), "User Management")

    # 9. The daily database backup (backups.py).
    problem = SystemSetting.load().backup_error
    if problem:
        add("backup", "The last database backup failed", problem, "Database Backup", None, True)

    return sorted(items, key=lambda item: not item["urgent"])
