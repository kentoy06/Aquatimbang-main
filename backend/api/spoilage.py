"""
Expected unsold or spoiled % for the Profit Helper (Fair Price Calculator).

Instead of the vendor typing a guess, the % is COMPUTED from:
  1. the CONDITION of the fish when bought (very fresh, fresh, fair, poor),
  2. the KILOS left over in past end-of-day records (LeftoverRecord).

------------------------------------------------------------------------
NOTES FOR THE TEAM (how to explain this to the panel)
------------------------------------------------------------------------
Formula (weighted by kilos, so a 50 kg day counts more than a 5 kg day):

    unsold % = total kilos left unsold or spoiled
               / total kilos bought  x 100
    over the records of the last RECENT_DAYS days for that fish and condition.

Which records are used, in this order (the first one with enough records):
    1. "own":         this vendor's records       (at least MIN_OWN_RECORDS)
    2. "all_vendors": all vendors' records         (at least MIN_ALL_RECORDS)
    3. "default":     the starting % for the condition, set by the
                      Administrator (System Configuration), e.g. Fresh 5%.

So a new vendor starts with the Administrator's default, and as vendors log
their end-of-day leftovers the % learns from real data automatically: no
person has to update it. The vendor sees which basis was used.

Why it matters: the cost per kg (total cost / kilos that can be sold)
depends on how much fish is lost. A realistic, data-based loss % makes the
fair price fair to both the vendor and the buyer (fair pricing), and the
basis is shown to the vendor (transparency).

Not used yet: the selling price (a higher price may leave more unsold).
Records store kilos only.
"""

from datetime import timedelta
from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone

RECENT_DAYS = 60
MIN_OWN_RECORDS = 3
MIN_ALL_RECORDS = 5

DEFAULT_FIELDS = {
    "very_fresh": "spoilage_very_fresh_percent",
    "fresh": "spoilage_fresh_percent",
    "fair": "spoilage_fair_percent",
    "poor": "spoilage_poor_percent",
}


def _rate(records):
    """(unsold %, number of records, kilos bought) for a set of records, or None."""
    totals = records.aggregate(bought=Sum("kg_bought"), left=Sum("kg_left"))
    count = records.count()
    if not count or not totals["bought"]:
        return None
    percent = totals["left"] / totals["bought"] * 100
    return round(float(percent), 1), count, float(totals["bought"])


def expected_unsold(user, species, condition, today=None):
    """
    The expected unsold or spoiled % for a fish bought in `condition`.

    Returns {"percent", "source", "records", "kg_bought", "days", "condition"}
    where source is "own", "all_vendors" or "default".
    """
    from .models import LeftoverRecord, SystemSetting

    if condition not in DEFAULT_FIELDS:
        condition = LeftoverRecord.CONDITION_FRESH
    today = today or timezone.localdate()
    recent = LeftoverRecord.objects.filter(
        fish_species=species,
        condition=condition,
        date__gte=today - timedelta(days=RECENT_DAYS - 1),
        date__lte=today,
    )
    for source, records, minimum in (
        ("own", recent.filter(user=user), MIN_OWN_RECORDS),
        ("all_vendors", recent, MIN_ALL_RECORDS),
    ):
        found = _rate(records)
        if found and found[1] >= minimum:
            percent, count, kilos = found
            return {"percent": percent, "source": source, "records": count, "kg_bought": kilos,
                    "days": RECENT_DAYS, "condition": condition}

    default = getattr(SystemSetting.load(), DEFAULT_FIELDS[condition])
    return {"percent": float(Decimal(default)), "source": "default", "records": 0, "kg_bought": 0,
            "days": RECENT_DAYS, "condition": condition}


BATCH_DAYS = 2  # today and yesterday can still be recorded from the saved batch


def remember_batch(user, species, kilos, condition):
    """
    NOTE: called each time the Profit Helper computes a price. Remembers the
    kilos bought and the condition, so the vendor does not type them again at
    closing. Written only when something changed; old batches are removed.
    """
    from .models import DailyBatch
    today = timezone.localdate()
    same = DailyBatch.objects.filter(user=user, fish_species=species, date=today, kg_bought=kilos, condition=condition)
    if same.exists():
        return
    DailyBatch.objects.update_or_create(
        user=user, fish_species=species, date=today, defaults={"kg_bought": kilos, "condition": condition})
    DailyBatch.objects.filter(user=user, date__lte=today - timedelta(days=BATCH_DAYS)).delete()


def unrecorded_batches(user):
    """Today's and yesterday's batches that have no end-of-day record yet, newest day first."""
    from .models import DailyBatch, LeftoverRecord
    first_day = timezone.localdate() - timedelta(days=BATCH_DAYS - 1)
    recorded = set(LeftoverRecord.objects.filter(user=user, date__gte=first_day).values_list("fish_species_id", "date"))
    batches = DailyBatch.objects.filter(user=user, date__gte=first_day, fish_species__is_active=True).select_related("fish_species")
    return [b for b in batches.order_by("-date", "fish_species__name") if (b.fish_species_id, b.date) not in recorded]
