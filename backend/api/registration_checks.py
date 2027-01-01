"""
Automatic pre-checks of a new Fish Vendor registration.

NOTE (what it does): before an officer opens a registration, the system
already checks what a computer can check for certain, so the officer only
looks closely at what was found. It NEVER approves or rejects an account:
a person still ticks the checklist and decides.

What is checked, for each vendor:
  files       the profile photo and stall photo are there and can be opened,
              and are not too small, too dark or blank; the permit is there
              and can be opened (a permit is optional)
  same_photo  the same picture is not used twice, or by another account
  person      no other account has the same name or contact number
  stall       no other account has the same market and stall
  permit_no   no other account has the same permit number
  market      the market is in the municipality's list of markets

Each result is {"key", "label", "status", "text"}; status is "ok" or "look"
(look = the officer should check it). A family may share a phone or a stall,
so "look" is a reason to ask, not proof of a fake account.

How pictures are compared (FileCheck model, computed once per file):
  sha256   identical files have the same code
  dhash    64 yes/no answers: "is this pixel brighter than the next one?" on a
           9 x 8 grey copy. The number of different answers (0-64) says how
           different two pictures are; 4 or fewer = the same picture, even
           when it was resized or saved again.

Goals: fair pricing and better market information depend on suggestions that
come from real vendors, one account each.
"""

import hashlib
import unicodedata

from .models import FileCheck, FishVendorVerification, Market, UserProfile

MIN_SIDE = 300        # pixels on the shorter side; smaller is hard to read
DARK_BELOW = 40       # average brightness, 0 (black) to 255 (white)
BLANK_BELOW = 8       # spread of brightness; a blank picture has almost none
SAME_PICTURE = 4      # different dhash answers, out of 64


def words(value):
    """Lower-case letters and digits only, accents removed, words separated by one space."""
    text = unicodedata.normalize("NFKD", str(value or "")).lower()
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return " ".join("".join(ch if ch.isalnum() else " " for ch in text).split())


def joined(value):
    return words(value).replace(" ", "")


def person_key(user):
    """'Santos, Maria' and 'maria santos' give the same key (words in A-Z order)."""
    return " ".join(sorted(words(f"{user.first_name} {user.last_name}").split()))


def phone_key(value):
    """0917..., 63917... and +63 917 ... are the same number: the last 10 digits."""
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    return digits[-10:] if len(digits) >= 10 else ""


def inspect_file(field):
    """Read one uploaded file once and remember what was found (FileCheck)."""
    from PIL import Image, ImageStat
    found = {"readable": False}
    try:
        with field.storage.open(field.name, "rb") as f:
            data = f.read()
            found["sha256"] = hashlib.sha256(data).hexdigest()
            if field.name.lower().endswith(".pdf"):
                found["readable"] = data.startswith(b"%PDF-")
            else:
                f.seek(0)
                with Image.open(f) as image:
                    found["width"], found["height"] = image.size
                    image.draft("L", (400, 400))  # reads a big JPEG much faster
                    grey = image.convert("L")
                stat = ImageStat.Stat(grey)
                found["brightness"], found["contrast"] = stat.mean[0], stat.stddev[0]
                small = list(grey.resize((9, 8)).tobytes())
                bits = ["1" if small[r * 9 + c] > small[r * 9 + c + 1] else "0" for r in range(8) for c in range(8)]
                found["dhash"] = f"{int(''.join(bits), 2):016x}"
                found["readable"] = True
    except Exception:  # a missing or damaged file is a finding, never a crash
        found["readable"] = False
    return FileCheck.objects.update_or_create(name=field.name, defaults=found)[0]


def same_picture(a, b):
    if a.sha256 and a.sha256 == b.sha256:
        return True
    if not (a.dhash and b.dhash) or min(a.contrast, b.contrast) < BLANK_BELOW:
        return False  # blank pictures all look alike, so they are not compared
    return bin(int(a.dhash, 16) ^ int(b.dhash, 16)).count("1") <= SAME_PICTURE


def photo_problem(check):
    if not check.readable:
        return "cannot be opened"
    if not check.width:  # a PDF
        return ""
    if check.contrast < BLANK_BELOW:
        return "looks blank"
    if check.brightness < DARK_BELOW:
        return "is very dark"
    if min(check.width, check.height) < MIN_SIDE:
        return f"is very small ({check.width} × {check.height} pixels)"
    return ""


def check_vendors(profiles, viewer_municipality_id=None):
    """
    {profile id: [results]} for pending Fish Vendor profiles.

    viewer_municipality_id: for an LGU Officer. Accounts outside their
    municipality are described without a name, because an officer may only
    see vendors of their own municipality. None = Administrator, sees names.
    """
    profiles = [p for p in profiles if p.role.name == "Fish Vendor"]
    if not profiles:
        return {}
    everyone = list(UserProfile.objects.select_related("user", "role", "municipality"))
    verifications = {v.profile_id: v for v in FishVendorVerification.objects.all()}
    markets = {}
    for municipality_id, name in Market.objects.filter(is_active=True).values_list("municipality_id", "name"):
        markets.setdefault(municipality_id, set()).add(joined(name))

    def files(profile):
        v = verifications.get(profile.pk)
        pairs = [("Profile photo", profile.profile_photo)]
        if v:
            pairs += [("Stall photo", v.stall_photo), ("Permit", v.permit_document)]
        return {label: field for label, field in pairs if field}

    # Every file is read only once; later visits use the saved result.
    all_files = {p.pk: files(p) for p in everyone}
    known = {c.name: c for c in FileCheck.objects.all()}
    for per_person in all_files.values():
        for field in per_person.values():
            if field.name not in known:
                known[field.name] = inspect_file(field)

    def who(other):
        hidden = viewer_municipality_id is not None and (
            other.municipality_id != viewer_municipality_id or other.role.name != "Fish Vendor")
        place = other.municipality.name if other.municipality else "no municipality"
        state = {"pending": "waiting for approval", "rejected": "rejected before"}.get(
            other.account_status, "approved" if other.is_active else "deactivated")
        name = f"another account ({place})" if hidden else f"{other.user.get_full_name().strip() or other.user.username} (@{other.user.username})"
        return f"{name}, {state}"

    def listed(texts):
        return "; ".join(texts[:3]) + (f"; and {len(texts) - 3} more" if len(texts) > 3 else "")

    result = {}
    for p in profiles:
        rows = []

        def add(key, label, problems, fine):
            rows.append({"key": key, "label": label, "status": "look" if problems else "ok",
                         "text": listed(problems) if problems else fine})

        v, mine = verifications.get(p.pk), all_files[p.pk]
        others = [o for o in everyone if o.pk != p.pk]

        for label in ("Profile photo", "Stall photo", "Permit"):
            if label not in mine:
                problem = "Not uploaded. Confirm the stall another way (market office or a phone call)." if label == "Permit" else "Not uploaded."
            else:
                bad = photo_problem(known[mine[label].name])
                problem = f"The file {bad}." if bad else ""
            add(joined(label), label, [problem] if problem else [], "Uploaded and can be opened.")

        # The same picture, within this registration or in another account.
        copies = []
        photos = [(label, known[f.name]) for label, f in mine.items()]
        for i, (label, a) in enumerate(photos):
            copies += [f"{label} and {other.lower()} are the same picture" for other, b in photos[i + 1:] if same_picture(a, b)]
        for o in others:
            if any(same_picture(a, known[f.name]) for _, a in photos for f in all_files[o.pk].values()):
                copies.append(f"Same picture as {who(o)}")
        add("same_photo", "Reused pictures", copies, "Not used by any other account.")

        name, phone = person_key(p.user), phone_key(p.contact_number)
        same = []
        for o in others:
            shared = []
            if name and person_key(o.user) == name:
                shared.append("name")
                if p.date_of_birth and p.date_of_birth == o.date_of_birth:
                    shared.append("birth date")
            if phone and phone_key(o.contact_number) == phone:
                shared.append("contact number")
            if shared:
                same.append(f"Same {' and '.join(shared)} as {who(o)}")
        add("person", "Same person", same, "No other account with this name or contact number.")

        market, stall = joined(v.market_name if v else ""), joined(v.stall_number if v else "")
        permit = joined(v.permit_number if v else "")
        neighbours = [(o, verifications[o.pk]) for o in others if o.pk in verifications]
        add("stall", "Same stall", [
            f"Same stall as {who(o)}" for o, w in neighbours
            if market and stall and o.municipality_id == p.municipality_id
            and joined(w.market_name) == market and joined(w.stall_number) == stall
        ], "No other account with this stall.")
        if permit:
            add("permit_no", "Permit number", [f"Same permit number as {who(o)}" for o, w in neighbours if joined(w.permit_number) == permit],
                "No other account with this permit number.")

        # "Pasil" and "Pasil Fish Market" are the same market.
        listed_markets = markets.get(p.municipality_id, set())
        match = market and any(market in m or m in market for m in listed_markets)
        add("market", "Public market", [] if match else [f"“{v.market_name if v else ''}” is not in this municipality's list of markets."],
            "In this municipality's list of markets.")
        result[p.pk] = rows
    return result
