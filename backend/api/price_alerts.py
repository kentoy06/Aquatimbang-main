"""
Price alerts: tell a vendor when the official price of a fish they sell
changed a lot, so they do not have to check the prices every day.

------------------------------------------------------------------------
NOTES FOR THE TEAM (how to explain this to the panel)
------------------------------------------------------------------------
    change % = (new price - reference price) / reference price x 100

An alert is made when the change, up or down, is at least `limit`%.
  limit      "Unusual price difference (%)", default 12%, the same number
             used for unusual prices everywhere else. The LGU and the
             Administrator can change it in the insight settings.
  reference  the price at the last alert. It starts at the first price since
             the 1st of last month, and moves to the new price only when an
             alert is made.

Why not simply compare with yesterday? A price that rises 5% a day for three
days would never pass 12% in one day, and the vendor would never be told.
Example with a 12% limit:  200 -> 210 (+5%) -> 220 (+10%) -> 228 (+14%, alert)

Which prices: PUBLISHED prices in the vendor's own municipality, only for the
fish in My Profile -> Fish I Sell. Each market is compared with itself. Only
the newest alert of a fish is shown, for ALERT_DAYS days.

Nothing is stored: alerts are worked out from the prices, so a corrected or
withdrawn price corrects the alert too.

Goals: transparency and better market information (vendors hear about a new
price without searching for it), and fair pricing (they update their price).
"""

from datetime import timedelta

from django.utils import timezone

ALERT_DAYS = 7


def find_changes(prices, limit):
    """
    prices: [(date, price)], oldest first. Returns the changes of at least
    `limit`%, oldest first: [{"date", "price", "from_date", "from_price", "percent"}].
    """
    changes, reference = [], None
    for date, price in prices:
        if reference is None:
            reference = (date, price)
            continue
        percent = (price - reference[1]) / reference[1] * 100
        if abs(percent) >= limit - 1e-9:
            changes.append({"date": date, "price": price, "from_date": reference[0],
                            "from_price": reference[1], "percent": round(percent, 1)})
            reference = (date, price)
    return changes


def alerts_for(profile, today=None):
    """{"limit", "results"}: the newest big change of each fish this vendor sells."""
    from .models import InsightSetting, PriceRecord
    from .reason_mining import default_market

    limit = float(InsightSetting.load().unusual_percent)
    verification = getattr(profile, "vendor_verification", None)
    fish_ids = list(verification.species_sold.values_list("pk", flat=True)) if verification else []
    if not fish_ids or profile.municipality_id is None:
        return {"limit": limit, "results": []}

    today = today or timezone.localdate()
    first_day = (today.replace(day=1) - timedelta(days=1)).replace(day=1)  # the 1st of last month
    usual = default_market(profile.municipality)
    series = {}
    records = PriceRecord.objects.filter(
        fish_species_id__in=fish_ids, fish_species__is_active=True, municipality_id=profile.municipality_id,
        status=PriceRecord.STATUS_PUBLISHED, recorded_date__gte=first_day, recorded_date__lte=today, price_per_kg__gt=0,
    ).order_by("recorded_date", "id").values_list(
        "fish_species_id", "fish_species__name", "market_id", "market__name", "recorded_date", "price_per_kg")
    for fish_id, fish, market_id, market, date, price in records:
        # Older prices without a market belong to the municipality's usual market.
        if market_id is None and usual:
            market_id, market = usual.pk, usual.name
        row = series.setdefault((fish_id, market_id), {"fish": fish, "market": market or "", "days": {}})
        row["days"][date] = float(price)

    newest = {}
    for (fish_id, _market), row in series.items():
        changes = find_changes(sorted(row["days"].items()), limit)
        if not changes or changes[-1]["date"] <= today - timedelta(days=ALERT_DAYS):
            continue
        change = {"fish_species": fish_id, "fish_name": row["fish"], "market": row["market"], **changes[-1]}
        if fish_id not in newest or change["date"] > newest[fish_id]["date"]:
            newest[fish_id] = change
    return {"limit": limit, "results": sorted(newest.values(), key=lambda c: (-c["date"].toordinal(), c["fish_name"]))}
