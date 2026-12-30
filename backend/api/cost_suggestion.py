"""
Profit Helper -> suggested price in one tap.

------------------------------------------------------------------------
NOTES FOR THE TEAM (how to explain this to the panel)
------------------------------------------------------------------------
Before, a vendor computed a price in the Profit Helper and then had to open
another form, check the price, choose a reason and explain the costs. Now the
result of the Profit Helper becomes the suggested price after one question:
"Make this your suggested price?"

The vendor only gives what the system cannot know: kilos bought, buying price
and other costs. The SERVER computes the rest, so the price the LGU sees
always matches the costs shown with it:

    total cost      = kilos bought x buying price + other costs
    kilos to sell   = kilos bought x (1 - expected unsold % / 100)
                      (expected unsold %: see spoilage.py)
    cost per kg     = total cost / kilos to sell
    suggested price = cost per kg x (1 + fair markup % / 100)
                      (fair markup %: set by the Administrator, default 20%)

The reason is also picked by the system, from real records (`pick_reason`).
It names a market reason only when the price is ABOVE the latest official
price and the records show that reason; otherwise it is simply "My actual
costs". The vendor sees why it was picked and can change it.

Goals: fair pricing (price built from real costs), transparency (the LGU sees
the whole computation), better market information (less typing, so more
vendors send a price that is backed by evidence).
"""

from datetime import timedelta
from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

# Costs besides the fish itself (same keys as COST_ITEMS in ProfitHelper.jsx).
COST_KEYS = ("ice", "transport", "stall", "labor", "packaging", "utilities", "other")
WEATHER_DAYS = 2          # a storm today or yesterday counts
FUEL_DAYS = 14            # fuel is compared with the oldest price in this many days
FUEL_RISE_PERCENT = 3.0   # a rise of at least this much counts as "higher fuel"


class CostInputSerializer(serializers.Serializer):
    """What the vendor typed in the Profit Helper."""

    fish_species = serializers.IntegerField(min_value=1)
    kilos = serializers.DecimalField(max_digits=9, decimal_places=2, min_value=Decimal("0.01"))
    buy_price = serializers.DecimalField(max_digits=9, decimal_places=2, min_value=Decimal("0.01"))
    condition = serializers.ChoiceField(choices=["very_fresh", "fresh", "fair", "poor"], default="fresh")
    costs = serializers.DictField(
        child=serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0), required=False, default=dict,
    )
    other_note = serializers.CharField(max_length=60, required=False, allow_blank=True, default="")

    def validate_costs(self, value):
        unknown = set(value) - set(COST_KEYS)
        if unknown:
            raise serializers.ValidationError(f"Unknown cost: {', '.join(sorted(unknown))}.")
        return value


def compute(user, species, data):
    """The suggested price and every number behind it (saved as cost_details)."""
    from .models import SystemSetting
    from .spoilage import expected_unsold

    unsold = expected_unsold(user, species, data["condition"])
    markup = float(SystemSetting.load().fair_markup_percent)
    kilos, buy_price = float(data["kilos"]), float(data["buy_price"])
    costs = {key: float(data["costs"][key]) for key in COST_KEYS if data["costs"].get(key)}

    fish_cost = kilos * buy_price
    total = fish_cost + sum(costs.values())
    sellable = kilos * (1 - unsold["percent"] / 100)
    if sellable <= 0:
        raise serializers.ValidationError({"message": "No kilos are left to sell with this expected unsold %."})
    cost_per_kg = total / sellable
    return {
        "kilos": kilos,
        "buy_price": buy_price,
        "fish_cost": round(fish_cost, 2),
        "costs": costs,
        "other_note": data["other_note"].strip(),
        "condition": data["condition"],
        "unsold_percent": unsold["percent"],
        "sellable_kg": round(sellable, 2),
        "total_cost": round(total, 2),
        "cost_per_kg": round(cost_per_kg, 2),
        "markup_percent": markup,
        "price": round(cost_per_kg * (1 + markup / 100), 2),
    }


def pick_reason(species, municipality, price, today=None):
    """
    The reason for the price, from the system's own records.
    Returns {"category", "why", "percent"}. Checked in this order:
      1. price not above the latest official price -> "own_costs"
      2. a storm was recorded today or yesterday   -> "weather"
      3. a closed season covers this fish today    -> "closed_season"
      4. fuel rose at least FUEL_RISE_PERCENT      -> "fuel_price"
      5. nothing found                             -> "own_costs"
    """
    from .models import ClosedFishingSeason, ExternalFactor, PriceRecord

    today = today or timezone.localdate()
    own = {"category": "own_costs", "why": "costs", "percent": None}
    official = (
        PriceRecord.objects.filter(
            fish_species=species, municipality=municipality, status=PriceRecord.STATUS_PUBLISHED, recorded_date__lte=today,
        ).order_by("-recorded_date", "-id").values_list("price_per_kg", flat=True).first()
    )
    if official is None or price <= float(official):
        return own

    factors = ExternalFactor.objects.filter(date__lte=today)
    if factors.filter(date__gt=today - timedelta(days=WEATHER_DAYS), weather=ExternalFactor.WEATHER_STORMY).exists():
        return {"category": "weather", "why": "storm", "percent": None}

    if any(s.covers(today) for s in ClosedFishingSeason.objects.filter(is_active=True, species=species)):
        return {"category": "closed_season", "why": "season", "percent": None}

    fuel = [float(p) for p in factors.filter(
        date__gt=today - timedelta(days=FUEL_DAYS), fuel_price__gt=0,
    ).order_by("date").values_list("fuel_price", flat=True)]
    if len(fuel) > 1:
        # rise % = (latest - oldest) / oldest x 100
        rise = (fuel[-1] - fuel[0]) / fuel[0] * 100
        if rise >= FUEL_RISE_PERCENT:
            return {"category": "fuel_price", "why": "fuel", "percent": round(rise, 1)}
    return own
