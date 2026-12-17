"""
Shared helpers for fish species: merging two records of the same fish, and
the scientific names of fish commonly sold in Cebu markets.

merge_species() takes the model classes as arguments so the same code runs
in views and in data migrations (which use historical models).
"""

import re
import unicodedata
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


def similar_pairs(fishes):
    """Pairs of different fish whose names look like spellings of one name."""
    pairs = []
    fishes = list(fishes)
    for i, a in enumerate(fishes):
        for b in fishes[i + 1:]:
            ratio = max(similarity(x, y) for x in names_of(a) for y in names_of(b))
            if spelling_key(a.name) == spelling_key(b.name) or ratio >= SIMILAR_RATIO:
                pairs.append((a, b, round(ratio, 2)))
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
                  FishScanPhoto, FishVendorVerification, ClosedFishingSeason):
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


def duplicate_evidence(pairs, PriceRecord):
    """
    How likely each similar-name pair is the same fish, from the names and
    the published prices:
      - spelling: the names are the same after the Cebuano/Filipino spelling
        rules (o = u, e = i, ao = aw, double letters once);
      - prices: the same fish sells at a similar price, so the medians of the
        two names should be close;
      - same day: a price list never names one fish twice, so two names that
        were both priced on the same day in the same market are most likely
        different fish.
    Returns [(a, b, ratio, info)], info = {confidence, score, reasons, ...}.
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
        same_spelling = any(spelling_key(x) == spelling_key(y) for x in names_of(a) for y in names_of(b))
        ma = median(prices[a.pk]) if prices.get(a.pk) else None
        mb = median(prices[b.pk]) if prices.get(b.pk) else None
        closeness = (1 - abs(ma - mb) / max(ma, mb)) if ma and mb else None
        overlap = len(days.get(a.pk, set()) & days.get(b.pk, set()))
        reasons = []
        if same_spelling:
            reasons.append("Same name after the spelling rules (o = u, e = i, ao = aw)")
        else:
            reasons.append(f"Names are {round(ratio * 100)}% alike")
        if closeness is not None:
            reasons.append(f"Typical prices \u20b1{ma:,.2f} and \u20b1{mb:,.2f} ({round(closeness * 100)}% alike)")
        else:
            reasons.append("Not enough prices to compare")
        if overlap:
            reasons.append(f"Both were priced on {overlap} same day{'s' if overlap != 1 else ''} in the same market, so they may be different fish")
        else:
            reasons.append("Never priced on the same day in the same market")
        name_ok = same_spelling or ratio >= 0.92
        price_ok = closeness is None or closeness >= 0.75
        if overlap >= 3 or (closeness is not None and closeness < 0.5):
            confidence = "low"
        elif name_ok and price_ok and overlap == 0:
            confidence = "high"
        else:
            confidence = "medium"
        score = {"high": 2, "medium": 1, "low": 0}[confidence] + ratio
        out.append((a, b, ratio, {
            "confidence": confidence, "score": round(score, 3), "reasons": reasons,
            "same_spelling": same_spelling, "price_closeness": round(closeness, 2) if closeness is not None else None,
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

# NOTE: genus (first word of a scientific name) of sea products that are not
# fish. "Balisa" (Lamarcka ventricosa, an ark clam) has no not-fish word in
# its name, but its scientific name shows it is a shellfish.
NON_FISH_GENERA = {
    "shrimp or prawn": {"penaeus", "metapenaeus", "litopenaeus", "fenneropenaeus", "marsupenaeus", "parapenaeopsis",
                        "macrobrachium", "acetes", "squilla", "harpiosquilla", "oratosquilla", "lysiosquilla", "odontodactylus"},
    "crab or lobster": {"scylla", "portunus", "charybdis", "ranina", "thalamita", "sesarma", "episesarma", "cardisoma",
                        "birgus", "panulirus", "thenus", "ibacus", "homarus", "limulus", "tachypleus", "carcinoscorpius"},
    "squid or octopus": {"loligo", "uroteuthis", "photololigo", "sepioteuthis", "sepia", "sepiella", "octopus",
                         "amphioctopus", "cistopus", "thysanoteuthis", "nautilus"},
    "shellfish": {"perna", "mytilus", "modiolus", "crassostrea", "saccostrea", "magallana", "ostrea", "anadara",
                  "tegillarca", "arca", "lamarcka", "barbatia", "paphia", "meretrix", "venerupis", "katelysia",
                  "gafrarium", "mercenaria", "tridacna", "hippopus", "placuna", "amusium", "pecten", "pinna", "atrina",
                  "polymesoda", "geloina", "batissa", "corbicula", "donax", "haliotis", "trochus", "tectus", "turbo",
                  "strombus", "conomurex", "lambis", "cerithidea", "telescopium", "terebralia", "nerita", "pomacea",
                  "pila", "babylonia", "chicoreus", "cypraea", "monetaria"},
    "seaweed or other sea product": {"tripneustes", "diadema", "echinometra", "holothuria", "stichopus", "bohadschia",
                                     "actinopyga", "thelenota", "eucheuma", "kappaphycus", "caulerpa", "gracilaria",
                                     "halymenia", "sargassum", "ulva", "codium", "rhopilema", "aurelia", "lobophytum"},
    "not seafood": {"chelonia", "eretmochelys", "rana", "hoplobatrachus", "fejervarya", "gallus", "sus", "bos"},
}

# Words this similar (after the spelling rules) count as another spelling of a
# not-fish word, e.g. "Aninikad" for "aninicad" or "Tahung" for "tahong".
NON_FISH_SIMILAR_RATIO = 0.86


def non_fish_reason(name, scientific_name=""):
    """
    Why this item looks like it is not a fish, or None when it looks like a fish.

    NOTE: three checks, in order:
      1. a word of the name is a not-fish word ("Pusit" -> squid or octopus);
      2. a word of the name is another spelling of a not-fish word
         ("Aninikad" -> spelled like "aninicad"); words of 5+ letters only,
         compared with spelling_key() and SequenceMatcher (ratio >= 0.86);
      3. the scientific name is a not-fish genus ("Lamarcka ventricosa" -> shellfish).
    Returns {"kind": ..., "why": ...}. The import still uses is_non_fish()
    (exact words only), so a real fish is never skipped by a guess.
    """
    from difflib import SequenceMatcher
    words = re.findall(r"[a-z]+", unicodedata.normalize("NFKD", str(name or "")).lower())
    for word in words:
        for kind, group in NON_FISH_KINDS.items():
            if word in group:
                return {"kind": kind, "why": f'The name has "{word}" ({kind}).'}
    # NOTE: the spelling guess (check 2) is skipped for a known fish (e.g.
    # "Haluan", a fish, looks like "halaan", a clam) and for an item whose
    # scientific name is already filled in with a fish genus.
    genera = re.findall(r"\b([A-Z][a-z]+)\b", unicodedata.normalize("NFKD", str(scientific_name or "")))
    all_genera = set().union(*NON_FISH_GENERA.values())
    identified_fish = bool(genera) and not any(g.lower() in all_genera for g in genera)
    known_fish = name_key(name) in KNOWN_SCIENTIFIC_NAMES or any(spelling_key(name) == spelling_key(n) for n, _ in KNOWN_FISH)
    for word in ([] if identified_fish or known_fish else words):
        if len(word) < 5:
            continue
        folded = spelling_key(word)
        for kind, group in NON_FISH_KINDS.items():
            for known in group:
                if len(known) >= 5 and (folded == spelling_key(known) or
                                        SequenceMatcher(None, folded, spelling_key(known)).ratio() >= NON_FISH_SIMILAR_RATIO):
                    return {"kind": kind, "why": f'"{word.capitalize()}" is spelled like "{known}" ({kind}).'}
    # Capitalised words of the scientific name are genus names ("Lamarcka ventricosa (formerly Arca ventricosa)").
    for genus in genera:
        for kind, group in NON_FISH_GENERA.items():
            if genus.lower() in group:
                return {"kind": kind, "why": f"The scientific name {genus} is a {kind}, not a fish."}
    return None
