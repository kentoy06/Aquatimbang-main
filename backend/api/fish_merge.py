"""
NOTE: merging two names of one fish ("Andohaw" into "Anduhaw"), automatic
merging, and undoing a merge.

Why it matters: when one fish is saved under two names, its price history is
split in two. The average and the forecast then use only part of the prices.
One name per fish gives fairer prices and better market information.

Automatic merging (auto_merge_names) runs when an LGU Officer or Administrator
logs in and after prices are imported. A pair is merged without asking ONLY
when every rule below is true; otherwise a person decides:
  1. Same name after the Cebuano/Filipino spelling rules (o = u, e = i,
     ao = aw, double letters once): spelling_key(A) == spelling_key(B).
  2. The scientific names do not disagree (one may be blank).
  3. Both have published prices, and they are close:
        closeness = 1 - |median A - median B| / larger median  >=  75%
  4. Never priced on the same day in the same market. A price list does not
     name one fish twice, so a same-day pair may be two different fish. It
     also means no price is ever removed by an automatic merge.
  5. Both are active, or both are inactive.
  6. No one said they are different (Undo, or "Not the same fish").
The fish with more prices is kept; the other spelling becomes its other name.

Remembered merges (remembered_target): once "Andohaw" was merged into
"Anduhaw", by a person or by the system, that answer is remembered. If
"Andohaw" is added again it goes straight to "Anduhaw", without comparing
prices. It is not merged when the scientific names disagree or when both have
a price on the same day (a price would be lost); a person decides those.

Not the same fish (DifferentFish): the "Not the same fish" button or Undo.
The pair is then never suggested or merged again.

Undo: every merge saves the ids of the records it moved (FishMerge.moved), so
Undo puts exactly those records back and leaves newer ones alone.
"""

import logging

from django.db import transaction
from django.db.models import Count
from django.utils import timezone

from .species_tools import different_genus, duplicate_evidence, merge_species, name_key, names_of, spelling_key

logger = logging.getLogger(__name__)

AUTO_ACTOR = "AquaTimbang (automatic)"
SOURCE_FIELDS = ["name", "price_class", "scientific_name", "description", "photo_credit",
                 "aliases", "confirmed_fish", "is_active"]
CHUNK = 500  # ids per query (SQLite limits how many fit in one)


def _linked_records():
    """NOTE: every table whose rows point at a fish, as {label: (model, field)}."""
    from . import models as m
    return {
        "prices": (m.PriceRecord, "fish_species"),
        "suggestions": (m.VendorPriceSuggestion, "fish_species"),
        "calculations": (m.WeightEntry, "fish_species"),
        "leftovers": (m.LeftoverRecord, "fish_species"),
        "scan_photos": (m.FishScanPhoto, "fish_species"),
        "corrections_from": (m.PriceCorrection, "previous_species"),
        "corrections_to": (m.PriceCorrection, "new_species"),
    }


def _live_days(fish):
    """The (municipality, market, date) of every price that is not rejected or withdrawn."""
    from .models import PriceRecord
    return set(PriceRecord.objects.filter(fish_species=fish)
               .exclude(status__in=["rejected", "withdrawn"])
               .values_list("municipality_id", "market_id", "recorded_date"))


def _log(user, action, fish, details):
    from .models import ActivityLog
    profile = getattr(user, "aquatimbang_profile", None) if user else None
    ActivityLog.objects.create(
        actor=user, actor_username=user.username if user else AUTO_ACTOR,
        actor_role=(profile.role.name if profile and profile.role else "Unknown") if user else "System",
        action=action, target_type="FishSpecies", target_id=fish.pk, target_name=fish.name, details=details,
    )


@transaction.atomic
def merge_fish(source, target, user=None, reason="", automatic=False):
    """Merge `source` into `target`, delete `source`, and save what is needed for Undo."""
    from .models import (ClosedFishingSeason, DailyBatch, DifferentFish, FishMerge, FishScanPhoto, FishVendorVerification,
                         LeftoverRecord, PriceRecord, VendorPriceSuggestion, WeightEntry)

    moved = {label: list(model.objects.filter(**{field: source}).values_list("pk", flat=True))
             for label, (model, field) in _linked_records().items()}
    vendors = FishVendorVerification.objects.filter(species_sold=source)
    seasons = ClosedFishingSeason.objects.filter(species=source)
    moved["vendors"] = list(vendors.values_list("pk", flat=True))
    moved["vendors_added"] = list(vendors.exclude(species_sold=target).values_list("pk", flat=True))
    moved["seasons"] = list(seasons.values_list("pk", flat=True))
    moved["seasons_added"] = list(seasons.exclude(species=target).values_list("pk", flat=True))
    before = {"aliases": list(target.aliases or []), "scientific_name": target.scientific_name,
              "photo": target.photo.name or ""}
    saved = {field: getattr(source, field) for field in SOURCE_FIELDS}
    saved["photo"] = source.photo.name or ""
    source_id = source.pk

    for label in ("corrections_from", "corrections_to"):
        model, field = _linked_records()[label]
        model.objects.filter(**{field: source}).update(**{field: target})
    counts = merge_species(source, target, PriceRecord, VendorPriceSuggestion, WeightEntry, FishScanPhoto,
                           FishVendorVerification, ClosedFishingSeason, LeftoverRecord)
    moved["target_filled"] = {
        "aliases": [a for a in (target.aliases or []) if a not in before["aliases"]],
        "scientific_name": target.scientific_name if target.scientific_name != before["scientific_name"] else "",
        "photo": (target.photo.name or "") if (target.photo.name or "") != before["photo"] else "",
    }
    # Kilos bought today under the old name; kept unless the same vendor also has the other name that day.
    for batch in DailyBatch.objects.filter(fish_species=source):
        if not DailyBatch.objects.filter(user=batch.user, fish_species=target, date=batch.date).exists():
            DailyBatch.objects.filter(pk=batch.pk).update(fish_species=target)
    # A person who merges two names they once separated has changed their mind.
    DifferentFish.objects.filter(**_pair_keys(source.name, target.name)).delete()
    # An earlier merge into `source` now belongs to `target`.
    FishMerge.objects.filter(target=source).update(target=target)
    details = {"merged_into": target.name, "merged_into_id": target.pk, **counts, "reason": reason}
    _log(user, "merged", source, details)
    record = FishMerge.objects.create(
        source_id_before=source_id, source_name=source.name, source_data=saved,
        target=target, target_name=target.name, moved=moved,
        prices_moved=counts["prices_moved"], prices_removed=counts["duplicate_prices_removed"],
        automatic=automatic, reason=reason[:300], merged_by=user,
    )
    source.delete()
    return {**details, "merge_id": record.pk}


class CannotUndo(Exception):
    """Why a merge cannot be undone, in plain words."""


def undo_problem(merge):
    """NOTE: "" when the merge can be undone, otherwise the reason."""
    if merge.undone_at:
        return "This merge was already undone."
    if merge.prices_removed:
        return "Prices recorded twice on the same day were removed in this merge, so it cannot be undone."
    if merge.target_id is None:
        return f"{merge.target_name} is no longer in the fish list."
    return ""


@transaction.atomic
def undo_merge(merge, user):
    """Bring the merged fish back with the records it had. Returns the fish."""
    from .models import ClosedFishingSeason, FishSpecies, FishVendorVerification
    problem = undo_problem(merge)
    if problem:
        raise CannotUndo(problem)
    key = name_key(merge.source_name)
    if FishSpecies.objects.filter(pk=merge.source_id_before).exists() or any(
            name_key(name) == key for name in FishSpecies.objects.values_list("name", flat=True)):
        raise CannotUndo(f"{merge.source_name} is already in the fish list again.")

    target, moved = merge.target, merge.moved
    fish = FishSpecies.objects.create(pk=merge.source_id_before, **merge.source_data)
    returned = 0
    for label, (model, field) in _linked_records().items():
        ids = moved.get(label, [])
        for start in range(0, len(ids), CHUNK):
            # Only records still under the kept fish: anything corrected since then stays where it is.
            n = model.objects.filter(pk__in=ids[start:start + CHUNK], **{field: target}).update(**{field: fish})
            returned += n if label == "prices" else 0
    for label, model, field in (("vendors", FishVendorVerification, "species_sold"),
                                ("seasons", ClosedFishingSeason, "species")):
        added = set(moved.get(f"{label}_added", []))
        for row in model.objects.filter(pk__in=moved.get(label, [])):
            getattr(row, field).add(fish)
            if row.pk in added:
                getattr(row, field).remove(target)

    filled = moved.get("target_filled", {})
    drop = {name_key(a) for a in [*filled.get("aliases", []), merge.source_name]}
    target.aliases = [a for a in (target.aliases or []) if name_key(a) not in drop]
    if filled.get("scientific_name") and target.scientific_name == filled["scientific_name"]:
        target.scientific_name = ""
    if filled.get("photo") and target.photo.name == filled["photo"]:
        target.photo = ""
    target.save()
    merge.undone_at, merge.undone_by = timezone.now(), user
    merge.save(update_fields=["undone_at", "undone_by"])
    _remember_different(fish, target, user)
    _log(user, "undid merge", fish, {"separated_from": target.name, "prices_returned": returned})
    return fish


def _pair_keys(name_a, name_b):
    a, b = sorted((name_key(name_a), name_key(name_b)))
    return {"key_a": a, "key_b": b}


def _remember_different(a, b, user):
    from .models import DifferentFish
    DifferentFish.objects.update_or_create(**_pair_keys(a.name, b.name),
                                           defaults={"names": f"{a.name} / {b.name}", "decided_by": user})


def kept_apart():
    """NOTE: the pairs a person said are different fish, as a set of frozenset({name key, name key})."""
    from .models import DifferentFish
    return {frozenset(pair) for pair in DifferentFish.objects.values_list("key_a", "key_b")}


def is_apart(a, b, apart):
    return frozenset((name_key(a.name), name_key(b.name))) in apart


@transaction.atomic
def mark_different(a, b, user):
    """
    NOTE: "Not the same fish". Remembers the decision and removes the wrong
    link: b's name (any spelling) is taken out of a's other names, and the
    other way around, so imports no longer put one fish's prices under the
    other. The scientific names are left for a person to correct.
    """
    for fish, other in ((a, b), (b, a)):
        keys = {spelling_key(n) for n in names_of(other)}
        kept = [n for n in (fish.aliases or []) if spelling_key(n) not in keys]
        if kept != list(fish.aliases or []):
            fish.aliases = kept
            fish.save(update_fields=["aliases", "updated_at"])
    _remember_different(a, b, user)
    _log(user, "not the same fish", a, {"different_from": b.name, "different_from_id": b.pk})


def remembered_target(name, scientific_name=""):
    """
    NOTE: the fish that `name` was merged into before, or None. The merge
    counts while it is not undone and the kept fish still has the old name
    among its other names (removing it there also makes the system forget).
    """
    from .models import FishMerge
    key = spelling_key(name)
    if not key:
        return None
    for merge in FishMerge.objects.filter(undone_at__isnull=True, target__isnull=False).select_related("target"):
        target = merge.target
        if (spelling_key(merge.source_name) == key
                and any(name_key(a) == name_key(merge.source_name) for a in (target.aliases or []))
                and not different_genus(scientific_name, target.scientific_name)
                and frozenset((name_key(name), name_key(target.name))) not in kept_apart()):
            return target
    return None


def _next_remembered_pair():
    """A fish in the list whose name was merged before: (keep, other), or None."""
    from .models import FishMerge, FishSpecies
    keys = {spelling_key(n) for n in FishMerge.objects.filter(undone_at__isnull=True).values_list("source_name", flat=True)}
    if not keys:
        return None
    for fish in FishSpecies.objects.all():
        if spelling_key(fish.name) not in keys:
            continue
        target = remembered_target(fish.name, fish.scientific_name)
        if target and target.pk != fish.pk and not (_live_days(fish) & _live_days(target)):
            return target, fish
    return None


def _next_clear_pair():
    """The next (keep, other, info) that passes every rule at the top of this file, or None."""
    from .models import FishSpecies, PriceRecord
    groups = {}
    for fish in FishSpecies.objects.all():
        groups.setdefault(spelling_key(fish.name), []).append(fish)
    apart = kept_apart()
    pairs = [(a, b, 1.0) for key, group in groups.items() if key
             for i, a in enumerate(group) for b in group[i + 1:]
             if a.is_active == b.is_active and not is_apart(a, b, apart)]
    if not pairs:
        return None
    for a, b, _, info in duplicate_evidence(pairs, PriceRecord):
        # confidence "high" already means: prices at least 75% alike, never on
        # the same day, and no disagreeing scientific name.
        if info["confidence"] != "high" or info["price_closeness"] is None:
            continue
        if _live_days(a) & _live_days(b):
            continue
        totals = dict(FishSpecies.objects.filter(pk__in=[a.pk, b.pk]).annotate(n=Count("price_records"))
                      .values_list("pk", "n"))
        keep, other = (a, b) if (totals[a.pk], -a.pk) >= (totals[b.pk], -b.pk) else (b, a)
        return keep, other, info
    return None


def auto_merge_names():
    """
    Merge every clear pair (rules at the top). Quick when there is nothing to
    do, because only names with the same spelling key are compared. A problem
    here must never stop a login or an import, so it is only written to the log.
    Returns the names merged: [{"from", "into"}].
    """
    from .models import SystemSetting
    merged = []
    try:
        if not SystemSetting.load().auto_merge_names_enabled:
            return merged
        while True:
            again = _next_remembered_pair()
            if not again:
                break
            keep, other = again
            merge_fish(other, keep, reason=f"Automatic: {other.name} was merged into {keep.name} before", automatic=True)
            merged.append({"from": other.name, "into": keep.name})
        while True:
            # Looked up again after each merge: a third spelling is compared with the combined prices.
            found = _next_clear_pair()
            if not found:
                break
            keep, other, info = found
            merge_fish(other, keep, reason="Automatic: " + "; ".join(info["reasons"]), automatic=True)
            merged.append({"from": other.name, "into": keep.name})
    except Exception:
        logger.exception("Automatic merging of fish names failed")
    return merged
