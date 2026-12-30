"""
Shared helpers for fish species: merging two records of the same fish, and
the scientific names of fish commonly sold in Cebu markets.

merge_species() takes the model classes as arguments so the same code runs
in views and in data migrations (which use historical models).
"""

import re
import unicodedata
from functools import lru_cache
from django.db.models import Q


def name_key(value):
    """'Lapu-Lapu', 'lapu lapu' and 'LAPULAPU' all become 'lapulapu'."""
    return "".join(ch for ch in str(value or "").lower() if ch.isalnum())


# Fish commonly sold in Cebu City markets: (common name, scientific name).
# Offered as choices when adding a fish, and used to fill the scientific name
# when it is left blank; the LGU or Administrator can still edit it.
KNOWN_FISH = [
    ("Galunggong", "Decapterus macrosoma"),
    ("Budloy", "Decapterus macrosoma"),
    ("Bangus", "Chanos chanos"),
    ("Tilapia", "Oreochromis niloticus"),
    ("Tulingan", "Auxis thazard"),
    ("Alumahan", "Rastrelliger kanagurta"),
    ("Anduhaw", "Rastrelliger kanagurta"),
    ("Hasa-Hasa", "Rastrelliger brachysoma"),
    ("Tamban", "Sardinella lemuru"),
    ("Tunsoy", "Sardinella fimbriata"),
    ("Matambaka", "Selar crumenophthalmus"),
    ("Salay-Salay", "Selaroides leptolepis"),
    ("Dilis", "Stolephorus spp."),
    ("Bolinaw", "Stolephorus spp."),
    ("Lapu-Lapu", "Epinephelus spp."),
    ("Pugapo", "Epinephelus spp."),
    ("Maya-Maya", "Lutjanus spp."),
    ("Tambakol", "Thunnus albacares"),
    ("Bariles", "Thunnus albacares"),
    ("Tanigue", "Scomberomorus commerson"),
    ("Tangigue", "Scomberomorus commerson"),
    ("Danggit", "Siganus spp."),
    ("Samaral", "Siganus spp."),
    ("Dalagang Bukid", "Caesio cuning"),
    ("Sapsap", "Leiognathus spp."),
    ("Talakitok", "Caranx spp."),
    ("Mamsa", "Caranx spp."),
    ("Bisugo", "Nemipterus spp."),
    ("Pampano", "Trachinotus blochii"),
    ("Espada", "Trichiurus lepturus"),
    ("Hito", "Clarias batrachus"),
    ("Dalag", "Channa striata"),
    ("Haluan", "Channa striata"),
    ("Bilong-Bilong", "Mene maculata"),
    ("Kitang", "Scatophagus argus"),
    ("Labahita", "Acanthurus spp."),
    ("Molmol", "Scarus spp."),
    ("Dorado", "Coryphaena hippurus"),
]

KNOWN_SCIENTIFIC_NAMES = {name_key(name): scientific for name, scientific in KNOWN_FISH}


def spelling_key(value):
    """
    Key that ignores common Cebuano/Filipino spelling differences, so that
    "Anduhaw" and "Andohaw", "Bisugo" and "Bisogo", or "Tulingan" and
    "Tolingan", or "Lagao" and "Lagaw" are recognized as the same fish: a
    final or inner "ao" is read as "aw", o as u, e as i, and repeated letters
    count once.
    """
    key = name_key(value).replace("ao", "aw").replace("o", "u").replace("e", "i")
    out = []
    for ch in key:
        if not out or out[-1] != ch:
            out.append(ch)
    return "".join(out)


def similarity(a, b):
    from difflib import SequenceMatcher
    return SequenceMatcher(None, spelling_key(a), spelling_key(b)).ratio()


# Names this similar (after spelling_key) are probably the same fish.
SIMILAR_RATIO = 0.86


def names_of(fish):
    return [fish.name, *[a for a in (fish.aliases or []) if a]]


def find_same_fish(name, fishes):
    """
    The existing fish that `name` most likely refers to, and how it matched:
    ("exact" | "alias" | "spelling" | "similar", fish), or (None, None).
    """
    key = name_key(name)
    if not key:
        return None, None
    for fish in fishes:
        if name_key(fish.name) == key:
            return "exact", fish
    for fish in fishes:
        if any(name_key(a) == key for a in (fish.aliases or [])):
            return "alias", fish
    folded = spelling_key(name)
    same = [f for f in fishes if any(spelling_key(n) == folded for n in names_of(f))]
    if same:
        # When duplicates already exist, use the oldest record rather than
        # adding a third spelling of the same fish.
        return "spelling", min(same, key=lambda f: (f.pk is None, f.pk or 0))
    if len(key) >= 5:
        scored = sorted(
            ((max(similarity(name, n) for n in names_of(f)), f) for f in fishes),
            key=lambda pair: -pair[0],
        )
        if scored and scored[0][0] >= SIMILAR_RATIO and (len(scored) == 1 or scored[1][0] < scored[0][0]):
            return "similar", scored[0][1]
    return None, None


def genus_of(scientific_name):
    """
    NOTE: the genus is the first word of a scientific name ("Siganus" in
    "Siganus guttatus"). Returns "" when the name is blank or only says "sp.".
    """
    words = re.findall(r"[a-z]+", (scientific_name or "").lower())
    return words[0] if words and words[0] not in ("sp", "spp", "unknown") else ""


def species_of(scientific_name):
    """NOTE: "genus species" in lower case ("siganus guttatus"), or "" if the species is not given."""
    words = re.findall(r"[a-z]+", (scientific_name or "").lower())
    if len(words) < 2 or words[1] in ("sp", "spp") or not genus_of(scientific_name):
        return ""
    return f"{words[0]} {words[1]}"


def different_genus(a_scientific, b_scientific):
    """
    NOTE: True when both fish have a scientific name and the genus differs.
    Two fish of different genera are different fish, however alike their
    local names look ("Bariles" Thunnus and "Barilis" another genus).
    """
    a, b = genus_of(a_scientific), genus_of(b_scientific)
    return bool(a and b and a != b)


def possible_duplicate(name, scientific_name, fishes):
    """
    NOTE (duplicate check when a fish is added or edited). Looks for another
    fish in the list that may be the same fish, and says WHY, so the officer
    can decide. It never stops the save (except an exactly equal name, which
    is checked separately).

    Evidence, in order:
      1. "alias"      the name is saved as another name of a fish
                      (for example after an earlier merge).
      2. "spelling"   the same name after the Cebuano/Filipino spelling rules
                      (o = u, e = i, ao = aw, double letters once).
      3. "similar"    look-alike spelling: SequenceMatcher ratio of the
                      spelling keys >= SIMILAR_RATIO (0.86) and the name is at
                      least 5 letters long.
      4. "scientific" the same scientific name (genus + species) under
                      another local name. One fish can have several local
                      names, so this is only a hint to merge.
    Spelling and look-alike matches are ignored when both fish have a
    scientific name of a DIFFERENT genus: those are different fish.

    Returns {"fish", "how", "matched"} or None. `matched` is the name of the
    other fish (its common name or one of its other names) that matched.
    """
    key = name_key(name)
    if not key:
        return None
    for fish in fishes:
        for other in (fish.aliases or []):
            if name_key(other) == key:
                return {"fish": fish, "how": "alias", "matched": other}
    folded = spelling_key(name)
    for fish in sorted(fishes, key=lambda f: (f.pk is None, f.pk or 0)):
        if different_genus(scientific_name, fish.scientific_name):
            continue
        for other in names_of(fish):
            if spelling_key(other) == folded:
                return {"fish": fish, "how": "spelling", "matched": other}
    if len(key) >= 5:
        best = None
        for fish in fishes:
            if different_genus(scientific_name, fish.scientific_name):
                continue
            for other in names_of(fish):
                ratio = similarity(name, other)
                if ratio >= SIMILAR_RATIO and (best is None or ratio > best[0]):
                    best = (ratio, fish, other)
        if best:
            return {"fish": best[1], "how": "similar", "matched": best[2]}
    species = species_of(scientific_name)
    if species:
        for fish in fishes:
            if species_of(fish.scientific_name) == species:
                return {"fish": fish, "how": "scientific", "matched": fish.scientific_name}
    return None


def duplicate_message(name, found):
    """NOTE: the plain-language warning shown after saving, for possible_duplicate()'s result."""
    fish, matched = found["fish"].name, found["matched"]
    if found["how"] == "alias":
        return (f'Saved. Note: "{matched}" is also saved as another name of {fish}. If they are different fish, '
                f'edit {fish} and remove "{matched}" from its other names. If they are the same fish, merge them.')
    if found["how"] == "scientific":
        return (f"Saved. Note: {fish} has the same scientific name ({matched}). It may be another local name of "
                f"the same fish; if so, merge them.")
    via = fish if matched == fish else f'{fish} (other name "{matched}")'
    return (f'Saved. Note: "{name}" looks like another spelling of {via}. If they are the same fish, merge them; '
            f"adding scientific names also helps tell different fish apart.")


def similar_pairs(fishes):
    """
    Pairs of different fish whose names look like spellings of one name.

    NOTE (speed): each name's spelling key is worked out once, and two cheap
    upper bounds of the similarity (real_quick_ratio, quick_ratio) skip pairs
    that cannot reach SIMILAR_RATIO before the full SequenceMatcher.ratio()
    is computed. Same result as comparing every pair in full, but much
    faster: with 170 fish there are about 14,000 pairs to check.
    """
    from difflib import SequenceMatcher
    fishes = list(fishes)
    keys = [[spelling_key(n) for n in names_of(f)] for f in fishes]
    pairs = []
    matcher = SequenceMatcher(None)
    for i, a in enumerate(fishes):
        for j in range(i + 1, len(fishes)):
            b = fishes[j]
            # NOTE: different genus in the scientific names = different fish, never a duplicate pair.
            if different_genus(a.scientific_name, b.scientific_name):
                continue
            if keys[i][0] == keys[j][0]:
                # Same name after the spelling rules: similarity is 1.0.
                pairs.append((a, b, 1.0))
                continue
            best = 0.0
            for y in keys[j]:
                matcher.set_seq2(y)  # same order as similarity(x, y): a = x, b = y
                for x in keys[i]:
                    matcher.set_seq1(x)
                    if matcher.real_quick_ratio() < SIMILAR_RATIO or matcher.quick_ratio() < SIMILAR_RATIO:
                        continue
                    best = max(best, matcher.ratio())
            if best >= SIMILAR_RATIO:
                pairs.append((a, b, round(best, 2)))
    return sorted(pairs, key=lambda p: -p[2])


def add_alias(fish, *names):
    """Remember other spellings of a fish (no duplicates, not its own name)."""
    current = list(fish.aliases or [])
    keys = {name_key(fish.name), *(name_key(a) for a in current)}
    for name in names:
        if name and name_key(name) not in keys:
            current.append(name)
            keys.add(name_key(name))
    fish.aliases = current


def known_scientific_name(common_name):
    return KNOWN_SCIENTIFIC_NAMES.get(name_key(common_name), "")


def merge_species(source, target, PriceRecord, VendorPriceSuggestion, WeightEntry,
                  FishScanPhoto, FishVendorVerification, ClosedFishingSeason, LeftoverRecord=None):
    """
    Move everything recorded under `source` to `target`. When both have a
    price for the same municipality, market and day, the target's price is
    kept and the source's is removed. The caller deletes `source` afterwards.
    """
    live = ~Q(status__in=["rejected", "withdrawn"])
    taken = set(
        PriceRecord.objects.filter(live, fish_species=target)
        .values_list("municipality_id", "market_id", "recorded_date")
    )
    duplicates = [
        record.pk for record in PriceRecord.objects.filter(live, fish_species=source)
        if (record.municipality_id, record.market_id, record.recorded_date) in taken
    ]
    PriceRecord.objects.filter(pk__in=duplicates).delete()
    moved = PriceRecord.objects.filter(fish_species=source).update(fish_species=target)
    suggestions = VendorPriceSuggestion.objects.filter(fish_species=source).update(fish_species=target)
    WeightEntry.objects.filter(fish_species=source).update(fish_species=target)
    FishScanPhoto.objects.filter(fish_species=source).update(fish_species=target)
    # NOTE: end-of-day records (left out by an old migration, made before they existed).
    if LeftoverRecord is not None:
        LeftoverRecord.objects.filter(fish_species=source).update(fish_species=target)
    for vendor in FishVendorVerification.objects.filter(species_sold=source):
        vendor.species_sold.add(target)
    for season in ClosedFishingSeason.objects.filter(species=source):
        season.species.add(target)
    changed = ["aliases"]
    add_alias(target, source.name, *(source.aliases or []))
    if not target.scientific_name and source.scientific_name:
        target.scientific_name = source.scientific_name
        changed.append("scientific_name")
    if not target.photo and source.photo:
        target.photo = source.photo
        changed.append("photo")
    if changed:
        target.save(update_fields=changed)
    return {"prices_moved": moved, "duplicate_prices_removed": len(duplicates), "suggestions_moved": suggestions}


def scientific_match(a_scientific, b_scientific):
    """
    NOTE: compares two scientific names (genus + species). Returns
    (level, text):
      "same"      the same genus and species ("Caranx ignobilis" twice);
      "close"     nearly the same, a spelling slip: at most 2 letters differ
                  in the species word (typo_distance), or 1 in the genus;
      "genus"     the same genus, but one name gives only the genus
                  ("Caranx spp." and "Caranx ignobilis");
      "different" a different species or genus: probably different fish;
      None        one or both fish have no scientific name.
    """
    ga, gb = genus_of(a_scientific), genus_of(b_scientific)
    if not ga or not gb:
        return None, ""
    sa, sb = species_of(a_scientific).split(" ")[1:] or [""], species_of(b_scientific).split(" ")[1:] or [""]
    sa, sb = sa[0], sb[0]
    shown = f"{a_scientific.strip()} and {b_scientific.strip()}"
    if ga != gb:
        if sa and sa == sb and typo_distance(ga, gb, 1) <= 1:
            return "close", f"{shown} differ by one letter"
        return "different", f"{shown} are different genera"
    if sa and sb:
        if sa == sb:
            return "same", f"both are {ga.capitalize()} {sa}"
        if min(len(sa), len(sb)) >= 5 and typo_distance(sa, sb, 2) <= 2:
            return "close", f"{shown} differ by a letter or two"
        return "different", f"{shown} are different species"
    return "genus", f"both are genus {ga.capitalize()}, but the species is not given for both"


def common_match(a, b):
    """
    NOTE: compares the common (local) names of two fish, including their
    saved other names. Returns (level, text, ratio):
      "same"      the same name, or the same name spelled another way
                  (o/u, e/i, ao/aw, double letters);
      "alias"     one fish has the other's name saved as another name. That is
                  only what someone typed or merged before, so it is NOT proof;
      "close"     look-alike: SequenceMatcher ratio >= SIMILAR_RATIO (0.86);
      "different" the names do not look alike (one fish can still have
                  several local names).
    """
    if spelling_key(a.name) == spelling_key(b.name):
        return "same", f'"{a.name}" and "{b.name}" are the same name spelled differently', 1.0
    best = (0.0, a.name, b.name)
    for x in names_of(a):
        for y in names_of(b):
            if spelling_key(x) == spelling_key(y):
                if y != b.name:
                    text = f'{b.name} has "{y}" saved as another name'
                else:
                    text = f'{a.name} has "{x}" saved as another name'
                return "alias", f"{text}. This could have been saved by mistake", similarity(a.name, b.name)
            ratio = similarity(x, y)
            if ratio > best[0]:
                best = (ratio, x, y)
    ratio, x, y = best
    if ratio >= SIMILAR_RATIO:
        return "close", f'"{x}" and "{y}" are {round(ratio * 100)}% alike', ratio
    return "different", "the names are different (one fish can have several local names)", ratio


def scientific_pairs(fishes):
    """
    NOTE: pairs of fish whose scientific names are the same or nearly the
    same (scientific_match "same" or "close"), whatever their common names.
    """
    fishes = [f for f in fishes if species_of(f.scientific_name)]
    pairs = []
    for i, a in enumerate(fishes):
        for b in fishes[i + 1:]:
            level, _ = scientific_match(a.scientific_name, b.scientific_name)
            if level in ("same", "close"):
                pairs.append((a, b, round(common_match(a, b)[2], 2)))
    return pairs


def all_duplicate_pairs(fishes):
    """NOTE: look-alike common names (similar_pairs) plus same/close scientific names, each pair once."""
    fishes = list(fishes)
    pairs = similar_pairs(fishes)
    seen = {frozenset((a.pk, b.pk)) for a, b, _ in pairs}
    for a, b, ratio in scientific_pairs(fishes):
        if frozenset((a.pk, b.pk)) not in seen:
            pairs.append((a, b, ratio))
    return pairs


# NOTE: these words say what was COMPARED, not how sure the system is; the
# overall rating (Very likely / Check / Probably different) says that.
NAME_WORDS = {"same": "Same spelling", "close": "Look-alike", "alias": "Saved name", "different": "Different"}
SCIENTIFIC_WORDS = {"same": "Same", "close": "Nearly the same", "genus": "Same genus", "different": "Different", None: "Not given"}


def duplicate_evidence(pairs, PriceRecord):
    """
    NOTE: how likely each pair is the same fish. Four kinds of evidence,
    each shown as its own line:
      - common name:     the same / close / different (common_match);
      - scientific name: the same / close / same genus / different / not
                         given (scientific_match);
      - prices:          the same fish sells at a similar price, so the
                         medians of the two should be close:
                         closeness = 1 - |median A - median B| / larger median;
      - same day:        a price list never names one fish twice, so two
                         fish priced on the same day in the same market are
                         most likely different fish (shown only when it
                         happened).
    Rating ("confidence"):
      low    priced on 3+ same days, prices less than 50% alike, or a
             different scientific name;
      high   the same common name (or 92%+ alike), with prices at least 75% alike (or too few to
             compare) and never on the same day;
      medium anything else.
    "Merge all very likely" only merges high pairs whose common names also
    match (auto_merge), because one fish may have several local names.
    Returns [(a, b, ratio, info)].
    """
    from statistics import median
    ids = {f.pk for a, b, _ in pairs for f in (a, b)}
    prices, days = {}, {}
    rows = (PriceRecord.objects.filter(fish_species_id__in=ids, status="published")
            .values_list("fish_species_id", "price_per_kg", "recorded_date", "market_id", "municipality_id"))
    for fid, price, day, market, place in rows:
        prices.setdefault(fid, []).append(float(price))
        days.setdefault(fid, set()).add((day, market or 0, place))
    out = []
    for a, b, ratio in pairs:
        name_level, name_text, name_ratio = common_match(a, b)
        sci_level, sci_text = scientific_match(a.scientific_name, b.scientific_name)
        if sci_level is None:
            missing = [f.name for f in (a, b) if not genus_of(f.scientific_name)]
            sci_text = f"not given for {' and '.join(missing)}"
        ma = median(prices[a.pk]) if prices.get(a.pk) else None
        mb = median(prices[b.pk]) if prices.get(b.pk) else None
        closeness = (1 - abs(ma - mb) / max(ma, mb)) if ma and mb else None
        overlap = len(days.get(a.pk, set()) & days.get(b.pk, set()))
        evidence = [
            {"topic": "Common name", "level": NAME_WORDS[name_level], "tone": name_level, "text": name_text},
            {"topic": "Scientific name", "level": SCIENTIFIC_WORDS[sci_level], "tone": sci_level or "none", "text": sci_text},
        ]
        if closeness is not None:
            evidence.append({"topic": "Prices", "level": f"{round(closeness * 100)}% alike", "tone": "info",
                             "text": f"typical \u20b1{ma:,.2f} and \u20b1{mb:,.2f}"})
        else:
            evidence.append({"topic": "Prices", "level": "Not enough", "tone": "none", "text": "too few prices to compare"})
        if overlap:
            evidence.append({"topic": "Same day", "level": "Different", "tone": "different",
                             "text": f"both priced on {overlap} same day{'s' if overlap != 1 else ''} in the same market"})
        # NOTE: only the two names themselves count here. A saved other name or
        # an equal scientific name may have been typed or copied by mistake, so
        # alone they give "Check": a person who knows the fish decides.
        name_ok = name_level == "same" or similarity(a.name, b.name) >= 0.92
        sci_ok = sci_level in ("same", "close")
        price_ok = closeness is None or closeness >= 0.75
        if overlap >= 3 or (closeness is not None and closeness < 0.5) or sci_level == "different":
            confidence = "low"
        elif name_ok and price_ok and overlap == 0:
            confidence = "high"
        else:
            confidence = "medium"
        score = {"high": 2, "medium": 1, "low": 0}[confidence] + max(ratio, 1.0 if sci_ok else 0)
        out.append((a, b, ratio, {
            "confidence": confidence, "score": round(score, 3), "evidence": evidence,
            "reasons": [f"{e['topic']}: {e['level']} ({e['text']})" for e in evidence],
            "same_spelling": name_level == "same", "same_scientific": sci_ok,
            "auto_merge": confidence == "high" and name_level in ("same", "close"),
            "price_closeness": round(closeness, 2) if closeness is not None else None,
            "same_days": overlap,
        }))
    return sorted(out, key=lambda row: -row[3]["score"])


# Seafood and other items that are not fish, in English, Filipino and
# Cebuano. AquaTimbang tracks fish only, so these are left out of imports
# and can be removed from Fish Species in one step.
NON_FISH_WORDS = {
    # shrimp and prawns
    "shrimp", "shrimps", "prawn", "prawns", "hipon", "pasayan", "sugpo", "uyabang", "lukon", "alamang",
    # crabs and lobsters
    "crab", "crabs", "alimango", "alimasag", "kasag", "lambay", "kagang", "kuyom", "curacha", "lobster",
    "lobsters", "banagan", "pitik",
    # squid and octopus
    "squid", "squids", "pusit", "nukos", "nokus", "cuttlefish", "octopus", "kugita", "pugita",
    # shellfish
    "shellfish", "shell", "shells", "mussel", "mussels", "tahong", "oyster", "oysters", "talaba", "clam",
    "clams", "halaan", "tuway", "imbaw", "imbao", "litob", "sisi", "kinhason", "scallop", "scallops",
    "kapis", "abalone", "kuhol", "snail", "snails",
    # other sea products
    "seaweed", "seaweeds", "guso", "gamet", "lato", "urchin", "tuyom", "salawaki", "cucumber",
    # not seafood
    "annicad", "anicad", "aninicad",
    "frog", "palaka", "turtle", "pawikan", "egg", "eggs", "itlog", "chicken", "manok", "pork", "baboy",
    "beef", "baka", "rice", "bugas", "vegetable", "vegetables", "gulay", "ice", "yelo",
}


def is_non_fish(name):
    """True when a name is a seafood or product that is not a fish (e.g. "Pusit", "Hipon")."""
    words = re.findall(r"[a-z]+", unicodedata.normalize("NFKD", str(name or "")).lower())
    return any(word in NON_FISH_WORDS for word in words)


# NOTE: what each not-fish word means, so the LGU sees WHY an item was
# flagged (e.g. "Pusit" -> "squid or octopus"). Same words as NON_FISH_WORDS.
NON_FISH_KINDS = {
    "shrimp or prawn": {"shrimp", "shrimps", "prawn", "prawns", "hipon", "pasayan", "sugpo", "uyabang", "lukon", "alamang"},
    "crab or lobster": {"crab", "crabs", "alimango", "alimasag", "kasag", "lambay", "kagang", "kuyom", "curacha",
                        "lobster", "lobsters", "banagan", "pitik"},
    "squid or octopus": {"squid", "squids", "pusit", "nukos", "nokus", "cuttlefish", "octopus", "kugita", "pugita"},
    "shellfish": {"shellfish", "shell", "shells", "mussel", "mussels", "tahong", "oyster", "oysters", "talaba", "clam",
                  "clams", "halaan", "tuway", "imbaw", "imbao", "litob", "sisi", "kinhason", "scallop", "scallops",
                  "kapis", "abalone", "kuhol", "snail", "snails", "annicad", "anicad", "aninicad"},
    "seaweed or other sea product": {"seaweed", "seaweeds", "guso", "gamet", "lato", "urchin", "tuyom", "salawaki", "cucumber"},
    "not seafood": {"frog", "palaka", "turtle", "pawikan", "egg", "eggs", "itlog", "chicken", "manok", "pork", "baboy",
                    "beef", "baka", "rice", "bugas", "vegetable", "vegetables", "gulay", "ice", "yelo"},
}

# ---------------------------------------------------------------------------
# NOTE: SCIENTIFIC NAMES DECIDE FIRST.
# Local names are tricky (one fish has many spellings, and some fish have
# names that look like shellfish words), but a scientific name is the same
# everywhere. Its first word is the GENUS ("Penaeus monodon" -> Penaeus), and
# every genus belongs to one group of animals. So the system checks:
#   1. genus / family / group in NON_FISH_TAXA  -> not a fish (e.g. Lamarcka = ark clam)
#   2. genus / family / group in FISH_TAXA      -> a fish, even if the local
#      name looks like a not-fish word
#   3. no scientific name, or an unknown one   -> fall back to the name checks
# Small typos in the scientific name are allowed ("Peneaus" -> Penaeus).
# Everything is built in (no internet needed) and the lists are read once.
# ---------------------------------------------------------------------------

# Genera (first word), families (end in -idae) and larger groups of animals
# and plants that are NOT fish, grouped by what they are.
NON_FISH_TAXA = {
    "shrimp or prawn": {
        "penaeus", "metapenaeus", "litopenaeus", "fenneropenaeus", "marsupenaeus", "melicertus", "farfantepenaeus",
        "parapenaeopsis", "parapenaeus", "trachypenaeus", "trachysalambria", "solenocera", "macrobrachium", "palaemon",
        "exopalaemon", "acetes", "sergestes", "caridina", "neocaridina", "atyopsis", "heterocarpus", "plesionika",
        "squilla", "harpiosquilla", "oratosquilla", "miyakella", "lysiosquilla", "lysiosquillina", "odontodactylus",
        "penaeidae", "palaemonidae", "sergestidae", "atyidae", "solenoceridae", "squillidae", "stomatopoda",
        "caridea", "dendrobranchiata",
    },
    "crab or lobster": {
        "scylla", "portunus", "charybdis", "thalamita", "callinectes", "podophthalmus", "ranina", "sesarma",
        "episesarma", "parasesarma", "cardisoma", "discoplax", "birgus", "coenobita", "ocypode", "uca", "varuna",
        "matuta", "calappa", "lophozozymus", "atergatis", "zosimus", "eriphia", "menippe", "panulirus", "thenus",
        "ibacus", "scyllarides", "parribacus", "homarus", "nephrops", "metanephrops", "cherax", "procambarus",
        "limulus", "tachypleus", "carcinoscorpius",
        "portunidae", "raninidae", "sesarmidae", "gecarcinidae", "ocypodidae", "palinuridae", "scyllaridae",
        "nephropidae", "xanthidae", "coenobitidae", "limulidae", "brachyura", "anomura", "achelata", "astacidea",
        "decapoda", "malacostraca", "crustacea", "xiphosura",
    },
    "squid or octopus": {
        "loligo", "uroteuthis", "photololigo", "sepioteuthis", "doryteuthis", "loliolus", "todarodes", "ommastrephes",
        "sthenoteuthis", "dosidicus", "thysanoteuthis", "sepia", "sepiella", "metasepia", "euprymna", "idiosepius",
        "octopus", "amphioctopus", "callistoctopus", "abdopus", "cistopus", "hapalochlaena", "nautilus",
        "loliginidae", "ommastrephidae", "sepiidae", "sepiolidae", "octopodidae", "nautilidae", "thysanoteuthidae",
        "cephalopoda", "teuthida", "octopoda", "sepiida",
    },
    "shellfish": {
        # mussels, oysters, clams, scallops, cockles
        "perna", "mytilus", "modiolus", "septifer", "crassostrea", "saccostrea", "magallana", "ostrea", "isognomon",
        "pinctada", "anadara", "tegillarca", "arca", "lamarcka", "barbatia", "trisidos", "paphia", "meretrix",
        "venerupis", "ruditapes", "katelysia", "gafrarium", "mercenaria", "periglypta", "tapes", "marcia", "tridacna",
        "hippopus", "placuna", "amusium", "ylistrum", "pecten", "mimachlamys", "chlamys", "pinna", "atrina",
        "polymesoda", "geloina", "batissa", "corbicula", "donax", "tellina", "solen", "siliqua", "fragum", "vasticardium",
        "anomalocardia", "mactra", "spondylus", "codakia",
        # snails, abalone, conches, sea shells
        "haliotis", "trochus", "tectus", "rochia", "turbo", "lunella", "strombus", "conomurex", "canarium", "lambis",
        "cerithidea", "telescopium", "terebralia", "nerita", "neritina", "pomacea", "pila", "babylonia", "chicoreus",
        "murex", "cypraea", "monetaria", "mauritia", "conus", "melo", "cymbiola", "tonna", "charonia", "cassis",
        "bufonaria", "littoraria", "planaxis", "vittina", "thiara", "melanoides", "tarebia", "achatina", "lissachatina",
        # sea hares (soft sea snails); "lukot" is the egg strand of Dolabella
        "dolabella", "aplysia", "aplysiidae",
        "mytilidae", "ostreidae", "arcidae", "veneridae", "tridacnidae", "cardiidae", "pectinidae", "pinnidae",
        "placunidae", "cyrenidae", "corbiculidae", "donacidae", "tellinidae", "solenidae", "mactridae", "pteriidae",
        "haliotidae", "trochidae", "tegulidae", "turbinidae", "strombidae", "potamididae", "neritidae", "ampullariidae",
        "babyloniidae", "muricidae", "cypraeidae", "conidae", "volutidae", "tonnidae", "thiaridae", "achatinidae",
        "bivalvia", "gastropoda", "mollusca", "polyplacophora", "chiton", "laevistrombus",
    },
    "sea urchin, sea cucumber or jellyfish": {
        "tripneustes", "diadema", "echinometra", "echinothrix", "salmacis", "holothuria", "stichopus", "bohadschia",
        "actinopyga", "thelenota", "pearsonothuria", "acanthaster", "protoreaster", "rhopilema", "aurelia", "catostylus",
        "lobonema", "toxopneustidae", "diadematidae", "holothuriidae", "stichopodidae", "echinoidea", "holothuroidea",
        "asteroidea", "echinodermata", "scyphozoa", "cnidaria", "porifera", "ascidiacea", "sipunculus", "sipuncula",
    },
    "seaweed": {
        "eucheuma", "kappaphycus", "caulerpa", "gracilaria", "gracilariopsis", "halymenia", "sargassum", "ulva",
        "enteromorpha", "codium", "porphyra", "pyropia", "betaphycus", "gelidiella", "gelidium", "hypnea", "acanthophora",
        "laurencia", "padina", "turbinaria", "spirulina", "arthrospira",
        "rhodophyta", "chlorophyta", "phaeophyceae", "ochrophyta", "caulerpaceae", "solieriaceae", "gracilariaceae",
    },
    "not seafood": {
        "chelonia", "eretmochelys", "lepidochelys", "caretta", "dermochelys", "pelodiscus", "cuora", "rana",
        "hoplobatrachus", "fejervarya", "rhinella", "lithobates", "crocodylus", "gallus", "anas", "sus", "bos",
        "bubalus", "capra", "oryza", "testudines", "anura", "amphibia", "reptilia", "aves", "mammalia",
    },
}

# Genera, families and groups of fish (bony fish, sharks and rays) commonly
# sold in Philippine markets. A scientific name found here is a fish.
FISH_TAXA = {
    "chanos", "oreochromis", "tilapia", "coptodon", "sarotherodon", "decapterus", "auxis", "rastrelliger", "sardinella",
    "amblygaster", "sardinops", "selar", "selaroides", "stolephorus", "encrasicholina", "thryssa", "setipinna", "coilia",
    "epinephelus", "plectropomus", "cephalopholis", "variola", "cromileptes", "anyperodon", "lutjanus", "pristipomoides",
    "etelis", "aprion", "aphareus", "pinjalo", "symphorus", "thunnus", "katsuwonus", "euthynnus", "sarda",
    "gymnosarda", "scomberomorus", "scomber", "acanthocybium", "siganus", "caesio", "pterocaesio", "leiognathus",
    "gazza", "secutor", "equulites", "eubleekeria", "photopectoralis", "nuchequula", "caranx", "carangoides",
    "gnathanodon", "alepes", "atule", "megalaspis", "scomberoides", "seriola", "seriolina", "elagatis", "naucrates",
    "trachinotus", "alectis", "uraspis", "ulua", "parastromateus", "nemipterus", "scolopsis", "pentapodus",
    "trichiurus", "lepturacanthus", "eupleurogrammus", "clarias", "channa", "mene", "scatophagus", "selenotoca",
    "acanthurus", "naso", "ctenochaetus", "zebrasoma", "scarus", "chlorurus", "hipposcarus", "bolbometopon",
    "cheilinus", "choerodon", "coryphaena", "mugil", "planiliza", "chelon", "crenimugil", "moolgarda", "osteomugil",
    "liza", "valamugil", "ellochelon", "ablennes", "tylosurus", "strongylura", "hemiramphus", "hyporhamphus",
    "zenarchopterus", "cypselurus", "cheilopogon", "exocoetus", "hirundichthys", "monodactylus", "sphyraena",
    "lethrinus", "gymnocranius", "monotaxis", "plectorhinchus", "pomadasys", "diagramma", "gerres", "sillago",
    "upeneus", "parupeneus", "mulloidichthys", "priacanthus", "psettodes", "cynoglossus", "paraplagusia",
    "pseudorhombus", "platycephalus", "terapon", "leiopotherapon", "kuhlia", "lates", "psammoperca", "elops",
    "megalops", "albula", "arius", "netuma", "plicofollis", "plotosus", "anguilla", "muraenesox", "gymnothorax",
    "chirocentrus", "dussumieria", "spratelloides", "herklotsichthys", "escualosa", "tenualosa", "nematalosa",
    "anodontostoma", "ilisha", "pellona", "opisthopterus", "ambassis", "glossogobius", "sicyopterus", "gobiopterus",
    "rhabdosargus", "acanthopagrus", "argyrops", "polydactylus", "eleutheronema", "johnius", "otolithes", "nibea",
    "pennahia", "drepane", "platax", "lobotes", "rachycentron", "istiophorus", "makaira", "xiphias", "kajikia",
    "istiompax", "arothron", "lagocephalus", "abalistes", "balistoides", "sufflamen", "pseudobalistes", "zanclus",
    "pempheris", "apogon", "pterois", "synanceia", "scorpaenopsis", "saurida", "trachinocephalus", "harpadon",
    "fistularia", "pampus", "stromateus", "ariomma", "kyphosus", "cyprinus", "carassius", "hypophthalmichthys",
    "ctenopharyngodon", "puntius", "barbonymus", "anabas", "trichogaster", "trichopodus", "pangasius",
    "pangasianodon", "mystus", "oxyeleotris", "butis", "carcharhinus", "sphyrna", "rhizoprionodon", "galeocerdo",
    "chiloscyllium", "stegostoma", "rhynchobatus", "neotrygon", "himantura", "pateobatis", "maculabatis", "taeniura",
    "aetobatus", "mobula", "rhina", "glaucostegus", "dasyatis",
    # families and larger groups
    "chanidae", "cichlidae", "carangidae", "scombridae", "clupeidae", "engraulidae", "serranidae", "epinephelidae",
    "lutjanidae", "siganidae", "caesionidae", "leiognathidae", "nemipteridae", "trichiuridae", "clariidae",
    "channidae", "acanthuridae", "scaridae", "labridae", "mugilidae", "belonidae", "hemiramphidae", "exocoetidae",
    "lethrinidae", "haemulidae", "mullidae", "sphyraenidae", "gerreidae", "sillaginidae", "latidae", "ariidae",
    "anguillidae", "sciaenidae", "polynemidae", "stromateidae", "cyprinidae", "pangasiidae", "carcharhinidae",
    "dasyatidae", "actinopterygii", "teleostei", "osteichthyes", "chondrichthyes", "elasmobranchii", "pisces",
}

# Words in a scientific name that are not genus names.
_NOT_TAXON_WORDS = {"spp", "sp", "ssp", "subsp", "var", "cf", "aff", "formerly", "syn", "and", "or", "family",
                    "genus", "species", "group", "complex", "unidentified", "mixed", "the", "of", "sa", "ug", "ng"}
_NON_FISH_TAXON_KIND = {taxon: kind for kind, group in NON_FISH_TAXA.items() for taxon in group}
_ALL_TAXA = {**{t: ("fish", None) for t in FISH_TAXA}, **{t: ("not fish", k) for t, k in _NON_FISH_TAXON_KIND.items()}}

# Old name kept for code that imports it.
NON_FISH_GENERA = NON_FISH_TAXA

# Words this similar (after the spelling rules) count as another spelling of a
# not-fish word, e.g. "Aninikad" for "aninicad" or "Tahung" for "tahong".
NON_FISH_SIMILAR_RATIO = 0.86

# Spelling keys of the not-fish words, worked out once.
_NON_FISH_SPELLINGS = [(known, spelling_key(known), kind)
                       for kind, group in NON_FISH_KINDS.items() for known in group if len(known) >= 5]


def _plain_words(text):
    return re.findall(r"[a-z]+", unicodedata.normalize("NFKD", str(text or "")).lower())


@lru_cache(maxsize=2048)
def taxon_group(scientific_name):
    """
    What a scientific name says the item is.

    NOTE: returns ("fish" | "not fish", kind, matched word, typo_of) or None
    when the scientific name is blank or not in the built-in lists. Every
    word is looked at (genus, family, and "formerly ..." names); words like
    "spp." are skipped. A genus of 5+ letters that is a close typo of exactly
    one known name also counts: at most 1 letter change for 5-7 letters,
    2 for longer names (see typo_distance).
    """
    # The genus is the first word; other capitalised words are families,
    # groups or older genus names ("Lamarcka ventricosa (formerly Arca ventricosa)").
    # Lower-case words after the genus are species names and are not used
    # ("Siganus canaliculatus"), so they can never match a genus by accident.
    tokens = re.findall(r"[A-Za-z]+", unicodedata.normalize("NFKD", str(scientific_name or "")))
    tokens = [t for t in tokens if len(t) >= 3 and t.lower() not in _NOT_TAXON_WORDS]
    words = [t.lower() for i, t in enumerate(tokens) if i == 0 or t[0].isupper()]
    if not words:
        return None
    # Exact names first; a not-fish word wins over a fish word ("Arca" in "... (formerly Arca ...)").
    exact = [(w, _ALL_TAXA[w]) for w in words if w in _ALL_TAXA]
    for word, (group, kind) in exact:
        if group == "not fish":
            return ("not fish", kind, word, None)
    if exact:
        return ("fish", None, exact[0][0], None)
    # Then typos, only for the genus (the first word): "Peneaus monodon".
    genus = words[0]
    if len(genus) >= 5:
        allowed = 1 if len(genus) <= 7 else 2
        close = [(typo_distance(genus, taxon, allowed), taxon) for taxon in _ALL_TAXA if abs(len(taxon) - len(genus)) <= allowed]
        close = sorted((d, t) for d, t in close if d <= allowed)
        # Only when exactly one known name is that close (no guessing between two).
        if close and (len(close) == 1 or close[1][0] > close[0][0]):
            group, kind = _ALL_TAXA[close[0][1]]
            return (group, kind, genus, close[0][1])
    return None


def typo_distance(a, b, limit=2):
    """
    NOTE: number of single-letter changes (add, remove, replace, or swap two
    letters side by side) that turn a into b; stops early above `limit`.
    "peneaus" -> "penaeus" is 1 (one swap). Used to read a mistyped genus.
    """
    if abs(len(a) - len(b)) > limit:
        return limit + 1
    prev2, prev = None, list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        cur = [i] + [0] * len(b)
        for j in range(1, len(b) + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
            if prev2 is not None and i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                cur[j] = min(cur[j], prev2[j - 2] + 1)
        if min(cur) > limit:
            return limit + 1
        prev2, prev = prev, cur
    return prev[-1]


def non_fish_reason(name, scientific_name=""):
    """
    Why this item looks like it is not a fish, or None when it looks like a fish.

    NOTE: checks, in order:
      1. the SCIENTIFIC NAME (see taxon_group): a not-fish genus or family
         -> not a fish; a fish genus or family -> a fish (stop here, even if
         the local name looks like a not-fish word);
      2. a word of the name, or of the scientific-name field, is a not-fish
         word ("Pusit" -> squid or octopus; "Shrimp" typed as the scientific name);
      3. a word of the name is another spelling of a not-fish word
         ("Aninikad" -> spelled like "aninicad"); words of 5+ letters,
         compared with spelling_key() and SequenceMatcher (ratio >= 0.86).
         Skipped for known fish (e.g. "Haluan", a fish, looks like "halaan", a clam).
    Returns {"kind": ..., "why": ...}. The import still uses is_non_fish()
    (exact words only), so a real fish is never skipped by a guess.
    """
    from difflib import SequenceMatcher
    found = taxon_group(scientific_name)
    if found:
        group, kind, word, typo_of = found
        if group == "fish":
            return None
        shown = (typo_of or word).capitalize()
        typo = f' ("{word.capitalize()}" looks like a typo of {shown})' if typo_of else ""
        return {"kind": kind, "why": f"The scientific name {shown} is a {kind}, not a fish{typo}."}

    words = _plain_words(name)
    for source, source_words in (("name", words), ("scientific name", _plain_words(scientific_name))):
        for word in source_words:
            for kind, group in NON_FISH_KINDS.items():
                if word in group:
                    return {"kind": kind, "why": f'The {source} has "{word}" ({kind}).'}

    known_fish = name_key(name) in KNOWN_SCIENTIFIC_NAMES or any(spelling_key(name) == spelling_key(n) for n, _ in KNOWN_FISH)
    if known_fish:
        return None
    for word in words:
        if len(word) < 5:
            continue
        folded = spelling_key(word)
        for known, known_key, kind in _NON_FISH_SPELLINGS:
            if folded == known_key or SequenceMatcher(None, folded, known_key).ratio() >= NON_FISH_SIMILAR_RATIO:
                return {"kind": kind, "why": f'"{word.capitalize()}" is spelled like "{known}" ({kind}).'}
    return None
