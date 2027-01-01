"""
Weekly and monthly reports made by the system.

------------------------------------------------------------------------
NOTES FOR THE TEAM (how to explain this to the panel)
------------------------------------------------------------------------
Before, the Administrator chose the dates, exported the prices and compared
them by hand. Now, when a week (Monday to Sunday) or a month has ended, the
system makes its report by itself and the bell tells the Administrator.

For each fish and municipality, from the PUBLISHED prices of the period:
    average   = sum of the prices / number of prices
    lowest, highest, number of prices
    change %  = (average - average of the period before)
                / average of the period before x 100
    overall change % = the average of the fish's change %
                (only fish with prices in both periods, so a fish that was
                not sold last week does not change the result)
Also counted: vendor price suggestions, vendors who sent them, new and
approved vendor accounts, the average fuel price, rainy and stormy days and
holidays (the forecast's independent variables), to help explain the change.

When it runs: at the first login after the period ended, or when the
Administrator opens the reports. The last WEEKS_BACK weeks and MONTHS_BACK
months are made if they are missing, so no report is skipped when nobody
logged in for some days.

The numbers are SAVED with the report, so an old report stays the same.
"Update" computes it again, e.g. after late prices were imported.

Goals: transparency and better market information (regular reports with the
same formula every time), and less manual work.
"""

import calendar
import logging
from datetime import timedelta

from django.core.cache import cache
from django.db import transaction
from django.db.models import Avg, Count, Max, Min
from django.utils import timezone

logger = logging.getLogger(__name__)

WEEKS_BACK = 4
MONTHS_BACK = 3


def period_before(kind, start):
    """(first day, last day) of the week or month just before `start`."""
    end = start - timedelta(days=1)
    return (end - timedelta(days=6) if kind == "weekly" else end.replace(day=1)), end


def finished_periods(today):
    """[(kind, start, end)] of the last finished weeks and months, newest first."""
    periods = []
    for kind, start, count in (
        ("weekly", today - timedelta(days=today.weekday()), WEEKS_BACK),  # Monday of this week
        ("monthly", today.replace(day=1), MONTHS_BACK),
    ):
        for _ in range(count):
            start, end = period_before(kind, start)
            periods.append((kind, start, end))
    return periods


def _price_table(start, end):
    """{(fish id, municipality id): {average, lowest, highest, prices, names}} of the published prices."""
    from .models import PriceRecord
    rows = PriceRecord.objects.filter(
        status=PriceRecord.STATUS_PUBLISHED, recorded_date__gte=start, recorded_date__lte=end,
    ).values("fish_species_id", "fish_species__name", "municipality_id", "municipality__name").annotate(
        average=Avg("price_per_kg"), lowest=Min("price_per_kg"), highest=Max("price_per_kg"), prices=Count("id"),
    ).order_by("municipality__name", "fish_species__name")
    return {(r["fish_species_id"], r["municipality_id"]): r for r in rows}


def build(kind, start, end):
    """All numbers of one report, as plain data to save."""
    from .models import ExternalFactor, UserProfile, VendorPriceSuggestion
    now, before = _price_table(start, end), _price_table(*period_before(kind, start))
    fish = []
    for key, r in now.items():
        average = float(r["average"])
        old = float(before[key]["average"]) if key in before else None
        fish.append({
            "fish": r["fish_species__name"], "municipality": r["municipality__name"],
            "average": round(average, 2), "lowest": float(r["lowest"]), "highest": float(r["highest"]), "prices": r["prices"],
            "previous_average": round(old, 2) if old else None,
            "change_percent": round((average - old) / old * 100, 1) if old else None,
        })
    compared = [f for f in fish if f["change_percent"] is not None]
    rises = [f for f in compared if f["change_percent"] > 0]
    falls = [f for f in compared if f["change_percent"] < 0]

    def short(row):
        return {k: row[k] for k in ("fish", "municipality", "change_percent")} if row else None

    days = {"date__gte": start, "date__lte": end}
    factors = list(ExternalFactor.objects.filter(**days).values_list("fuel_price", "weather", "is_holiday"))
    fuel = [float(f[0]) for f in factors if f[0]]
    suggestions = VendorPriceSuggestion.objects.filter(created_at__date__gte=start, created_at__date__lte=end)
    vendors = UserProfile.objects.filter(role__name="Fish Vendor")
    return {
        "fish": fish,
        "price_count": sum(f["prices"] for f in fish),
        "fish_count": len({key[0] for key in now}),
        "compared_count": len(compared),
        "overall_change_percent": round(sum(f["change_percent"] for f in compared) / len(compared), 1) if compared else None,
        "biggest_rise": short(max(rises, key=lambda f: f["change_percent"], default=None)),
        "biggest_fall": short(min(falls, key=lambda f: f["change_percent"], default=None)),
        "suggestions": suggestions.count(),
        "suggesting_vendors": suggestions.exclude(vendor=None).values("vendor").distinct().count(),
        "new_vendors": vendors.filter(created_at__date__gte=start, created_at__date__lte=end).count(),
        "approved_vendors": vendors.filter(account_status="approved", reviewed_at__date__gte=start, reviewed_at__date__lte=end).count(),
        "average_fuel": round(sum(fuel) / len(fuel), 2) if fuel else None,
        "rainy_days": sum(1 for f in factors if f[1] == ExternalFactor.WEATHER_RAINY),
        "stormy_days": sum(1 for f in factors if f[1] == ExternalFactor.WEATHER_STORMY),
        "holidays": sum(1 for f in factors if f[2]),
        "factor_days": len(factors),
    }


def make_missing_reports(today=None):
    """Make the reports of finished weeks and months that do not exist yet. Returns how many were made."""
    from .models import AutoReport
    periods = finished_periods(today or timezone.localdate())
    have = set(AutoReport.objects.filter(start__gte=min(p[1] for p in periods)).values_list("kind", "start"))
    made = 0
    for kind, start, end in periods:
        if (kind, start) not in have:
            # get_or_create: two people opening the page at once still make only one.
            _, created = AutoReport.objects.get_or_create(kind=kind, start=start, defaults={"end": end, "data": build(kind, start, end)})
            made += created
    return made


def make_reports_once_a_day():
    """Called at login; a problem here must never stop anyone from logging in."""
    key = f"aquatimbang-auto-reports-{timezone.localdate().isoformat()}"
    if not cache.add(key, True, timeout=60 * 60 * 26):
        return
    try:
        with transaction.atomic():
            make_missing_reports()
    except Exception:
        logger.exception("Automatic reports failed")


def period_label(kind, start, end):
    if kind == "monthly":
        return f"{calendar.month_name[start.month]} {start.year}"
    first = f"{calendar.month_abbr[start.month]} {start.day}" + (f", {start.year}" if start.year != end.year else "")
    return f"{first} – {calendar.month_abbr[end.month]} {end.day}, {end.year}"
