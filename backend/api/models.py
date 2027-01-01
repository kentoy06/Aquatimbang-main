# Django provides the Model classes and database field types.

from django.db import models

class Role(models.Model):

    """

    Stores the different user roles available in AquaTimbang.

    """

    # Name of the role.

    name = models.CharField(max_length=50, unique=True)

    # Optional description of the role.

    description = models.TextField(blank=True)

    def __str__(self):

        # Display the role name in Django Admin.

        return self.name

class Municipality(models.Model):

    """

    Stores municipalities covered by AquaTimbang.

    """

    name = models.CharField(max_length=100, unique=True)

    province = models.CharField(max_length=100)

    is_active = models.BooleanField(default=True)

    def __str__(self):

        return self.name

class UserProfile(models.Model):

    """

    Stores AquaTimbang-specific information for each Django user.

    """

    # Connect this profile to Django's built-in User account.

    user = models.OneToOneField(

        "auth.User",

        on_delete=models.CASCADE,

        related_name="aquatimbang_profile",

    )

    # AquaTimbang role assigned to this user.

    role = models.ForeignKey(

        Role,

        on_delete=models.PROTECT,

        related_name="users",

    )

    # Municipality assigned to the user.

    municipality = models.ForeignKey(

        Municipality,

        on_delete=models.SET_NULL,

        null=True,

        blank=True,

        related_name="users",

    )

    # Optional contact number.

    contact_number = models.CharField(

        max_length=20,

        blank=True,

    )

        # User's date of birth

    date_of_birth = models.DateField(

        null=True,

        blank=True

    )

    # User's sex

    sex = models.CharField(

        max_length=20,

        blank=True,

        default=""

    )

    # Photo of the account holder's face, checked against their ID
    # when the registration is reviewed.
    profile_photo = models.ImageField(
        upload_to="verification/photos/",
        blank=True,
        null=True,
    )

    # Why the person is registering, written at sign-up.
    registration_reason = models.TextField(blank=True, default="")

    # Controls whether this AquaTimbang profile is active.

     # Registration review workflow.

    STATUS_PENDING = "pending"

    STATUS_APPROVED = "approved"

    STATUS_REJECTED = "rejected"

    ACCOUNT_STATUS_CHOICES = [

        (STATUS_PENDING, "Pending"),

        (STATUS_APPROVED, "Approved"),

        (STATUS_REJECTED, "Rejected"),

    ]

    account_status = models.CharField(

        max_length=20,

        choices=ACCOUNT_STATUS_CHOICES,

        default=STATUS_PENDING,

    )

    # Whether the account can access AquaTimbang.

    is_active = models.BooleanField(default=False)

    # Administrator who reviewed the registration.

    reviewed_by = models.ForeignKey(

        "auth.User",

        on_delete=models.SET_NULL,

        null=True,

        blank=True,

        related_name="reviewed_aquatimbang_accounts",

    )

    # Date and time of the Administrator's decision.

    reviewed_at = models.DateTimeField(

        null=True,

        blank=True,

    )

    # Explanation provided when registration is rejected.

    rejection_reason = models.TextField(

        blank=True,

        default="",

    )

    # True after an Administrator gives a temporary password: the user must
    # choose their own password before using the system.
    must_change_password = models.BooleanField(default=False)

    # Set when the system archived the account after years without a login
    # (see api/archiving.py). Cleared when an Administrator reactivates it.
    archived_at = models.DateTimeField(null=True, blank=True)

    # Automatically records when the profile was created.

    created_at = models.DateTimeField(auto_now_add=True)

    # Automatically records when the profile was last updated.

    updated_at = models.DateTimeField(auto_now=True)


    # When this account last used AquaTimbang (any API request while
    # logged in). Used to show Online / Offline.
    last_seen = models.DateTimeField(null=True, blank=True)
    # Notifications and announcements this user has read or cleared, so they
    # stay read on every device: {"seen": [...], "dismissed": [...], "announcements": [...]}.
    notification_state = models.JSONField(default=dict, blank=True)

    def __str__(self):

        # Display the username in Django Admin.

        return self.user.username

    # ============================================================

# FISH VENDOR VERIFICATION

# ============================================================

class FishVendorVerification(models.Model):

    """

    Stores verification details submitted by Fish Vendors.

    """

    # Connect verification information to one user profile.

    profile = models.OneToOneField(

        UserProfile,

        on_delete=models.CASCADE,

        related_name="vendor_verification",

    )

    # Public market where the vendor operates.

    market_name = models.CharField(

        max_length=150,

    )

    # Vendor's assigned stall number.

    stall_number = models.CharField(

        max_length=50,

    )

    # Vendor permit or registration number, if available.

    permit_number = models.CharField(

        max_length=100,

        blank=True,

    )

    # Supporting permit or market certification.

    permit_document = models.FileField(

        upload_to="verification/vendors/permits/",

        blank=True,

        null=True,

    )

    # Photo showing the vendor's market stall.

    stall_photo = models.ImageField(

        upload_to="verification/vendors/stalls/",

        blank=True,

        null=True,

    )

    # Fish species the vendor sells; shown first on their dashboard.
    species_sold = models.ManyToManyField(
        "FishSpecies",
        blank=True,
        related_name="vendors",
    )

    # When the verification information was submitted.

    created_at = models.DateTimeField(

        auto_now_add=True,

    )

    # When the verification information was last updated.

    updated_at = models.DateTimeField(

        auto_now=True,

    )

    def __str__(self):

        return f"Vendor Verification - {self.profile.user.username}"

# ============================================================

# LGU OFFICER VERIFICATION

# ============================================================

class LGUOfficerVerification(models.Model):

    """

    Stores verification information submitted by LGU Officers.

    """

    # Connect verification details to one user profile.

    profile = models.OneToOneField(

        UserProfile,

        on_delete=models.CASCADE,

        related_name="lgu_verification",

    )

    # Government department or office.

    department = models.CharField(

        max_length=150,

    )

    # Official job position.

    position = models.CharField(

        max_length=150,

    )

    # Official government or work email.

    official_email = models.EmailField(

        blank=True,

    )

    # Employee ID or reference number, if applicable.

    employee_id = models.CharField(

        max_length=100,

        blank=True,

    )

    # Proof of employment or authorization.

    authorization_document = models.FileField(

        upload_to="verification/lgu/authorization/",

        blank=True,

        null=True,

    )

    # Automatically record submission date.

    created_at = models.DateTimeField(

        auto_now_add=True,

    )

    # Automatically record updates.

    updated_at = models.DateTimeField(

        auto_now=True,

    )

    def __str__(self):

        return f"LGU Verification - {self.profile.user.username}"

class FishSpecies(models.Model):

    """

    Stores fish species recognized by AquaTimbang.

    """

    # Common/local name of the fish.

    name = models.CharField(max_length=100, unique=True)

    # Price class: first-class fish (e.g. Lapu-lapu, Maya-maya) and common
    # fish (e.g. Galunggong, Tamban) have different allowed price ranges.
    CLASS_COMMON = "common"
    CLASS_FIRST = "first_class"
    PRICE_CLASS_CHOICES = [(CLASS_COMMON, "Common fish"), (CLASS_FIRST, "First-class fish")]
    price_class = models.CharField(max_length=20, choices=PRICE_CLASS_CHOICES, default=CLASS_COMMON)

    # Scientific name, if available.

    scientific_name = models.CharField(

        max_length=150,

        blank=True,

    )

    # Optional description of the species.

    description = models.TextField(blank=True)

    # Picture shown to vendors so they can recognise the fish.
    photo = models.ImageField(
        upload_to="species/",
        blank=True,
        null=True,
    )

    # Who took the photo and its licence, shown under the picture.
    photo_credit = models.CharField(max_length=200, blank=True, default="")
    # Other spellings of the same fish (e.g. "Andohaw" for "Anduhaw"). Imports
    # and searches match them to this fish. Filled in automatically when a
    # misspelled fish is merged into this one.
    aliases = models.JSONField(default=list, blank=True)

    # NOTE: set when the LGU or Administrator presses "It's a fish" in the
    # "Not fish" check, so an item the automatic check flagged by mistake
    # (e.g. a fish whose name looks like a shellfish word) is not listed again.
    confirmed_fish = models.BooleanField(default=False)

    # Determines whether the species can currently be used.

    is_active = models.BooleanField(default=True)

    # Automatically records when the species was created.

    created_at = models.DateTimeField(auto_now_add=True)

    # Automatically records when the species was last updated.

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):

        # Display the fish name in Django Admin.

        return self.name

class PriceImportBatch(models.Model):
    """
    One CSV import of price history. Remembers which prices came from it,
    so a wrong file can be undone.
    """

    batch_key = models.CharField(max_length=40, unique=True)
    file_name = models.CharField(max_length=200, blank=True)
    source = models.CharField(max_length=150, blank=True)
    imported_by = models.ForeignKey(
        "auth.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="price_imports"
    )
    # True: the prices went to Review & Publish instead of being published.
    sent_to_review = models.BooleanField(default=False)
    record_count = models.PositiveIntegerField(default=0)
    first_date = models.DateField(null=True, blank=True)
    last_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    undone_at = models.DateTimeField(null=True, blank=True)
    undone_by = models.ForeignKey(
        "auth.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="undone_price_imports"
    )

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.file_name or self.source} ({self.record_count} prices)"


class PriceRecord(models.Model):

    """

    Stores AquaTimbang fish price records.

    Workflow:

    Draft

     ↓

    Pending Review

     ↓

    Approved

     ↓

    Published

A pending record may also be flagged or rejected.

"""

    # All of these lines use exactly 4 spaces of indentation.

    STATUS_DRAFT = "draft"

    STATUS_PENDING = "pending"

    STATUS_APPROVED = "approved"

    STATUS_PUBLISHED = "published"

    STATUS_FLAGGED = "flagged"

    STATUS_REJECTED = "rejected"

    # A published price removed on the day it was encoded (a mistake).
    # It is kept, with the reason, but no longer shown as an official price.
    STATUS_WITHDRAWN = "withdrawn"

    # Available workflow statuses for a price record.

    STATUS_CHOICES = [

        (STATUS_DRAFT, "Draft"),

        (STATUS_PENDING, "Pending Review"),

        (STATUS_APPROVED, "Approved"),

        (STATUS_PUBLISHED, "Published"),

        (STATUS_FLAGGED, "Flagged"),

        (STATUS_REJECTED, "Rejected"),

        (STATUS_WITHDRAWN, "Withdrawn"),

    ]

    # ---------------------------------------------------------

    # BASIC PRICE INFORMATION

    # ---------------------------------------------------------

    # Fish species associated with this price.

    fish_species = models.ForeignKey(

        FishSpecies,

        on_delete=models.PROTECT,

        related_name="price_records",

    )

    # Municipality where the price was recorded.

    municipality = models.ForeignKey(

        Municipality,

        on_delete=models.PROTECT,

        related_name="price_records",

    )

    # Price per kilogram.

    price_per_kg = models.DecimalField(

        max_digits=10,

        decimal_places=2,

    )

    # Date when the price applies.

    recorded_date = models.DateField()

    # Optional source of the price information.

    source = models.CharField(

        max_length=150,

        blank=True,

    )

    # Optional remarks entered by the LGU officer.

    remarks = models.TextField(

        blank=True,

    )

    # Market where the price was taken (e.g. Pasil Fish Market). Each market
    # has its own official price; empty only on older records.
    market = models.ForeignKey(
        "Market", on_delete=models.PROTECT, null=True, blank=True, related_name="price_records",
    )
    # Vendors whose agreeing suggestions formed this price (name, price,
    # reason), shown on the public fish profile and to the LGU.
    suggested_by = models.JSONField(default=list, blank=True)

    # Prices checked at randomly chosen stalls; the official price is their
    # median. Empty when one price was typed directly or imported.
    sampled_prices = models.JSONField(default=list, blank=True)

    # ---------------------------------------------------------

    # WORKFLOW STATUS

    # ---------------------------------------------------------

    # New records start as Draft instead of immediately

    # becoming Pending Review.

    status = models.CharField(

        max_length=20,

        choices=STATUS_CHOICES,

        default=STATUS_DRAFT,

    )

    # Optional reason when a record is flagged.

    flag_reason = models.TextField(

        blank=True,

    )

    # Optional reason when a record is rejected.

    rejection_reason = models.TextField(

        blank=True,

    )

    # True once a published price has been corrected; the original and
    # every later change are kept in PriceCorrection (Table 19).
    is_correction = models.BooleanField(default=False)

    # The CSV import this price came from, if any (so it can be undone).
    import_batch = models.ForeignKey(
        "PriceImportBatch", on_delete=models.SET_NULL, null=True, blank=True, related_name="records"
    )

    # ---------------------------------------------------------

    # USER TRACKING

    # ---------------------------------------------------------

    # User who originally entered the price.

    recorded_by = models.ForeignKey(

        "auth.User",

        on_delete=models.SET_NULL,

        null=True,

        blank=True,

        related_name="recorded_fish_prices",

    )

    # User who reviewed the price.

    reviewed_by = models.ForeignKey(

        "auth.User",

        on_delete=models.SET_NULL,

        null=True,

        blank=True,

        related_name="reviewed_fish_prices",

    )

    # Time when the record was reviewed.

    reviewed_at = models.DateTimeField(

        null=True,

        blank=True,

    )

    # User who published the official price.

    published_by = models.ForeignKey(

        "auth.User",

        on_delete=models.SET_NULL,

        null=True,

        blank=True,

        related_name="published_fish_prices",

    )

    # Time when the official price was published.

    published_at = models.DateTimeField(

        null=True,

        blank=True,

    )

    # ---------------------------------------------------------

    # AUTOMATIC TIMESTAMPS

    # ---------------------------------------------------------

    # Automatically records when this record was created.

    created_at = models.DateTimeField(auto_now_add=True)

    # Automatically records the latest modification.

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:

        # Display newest price records first.

        ordering = [

            "-recorded_date",

            "-created_at",

        ]

        # Prevent duplicate records for the same fish, municipality and
        # date. Rejected and withdrawn records don't count, so the right
        # price can be entered after a mistake was removed.

        constraints = [

            # One price per fish, market and day (Pasil and Carbon differ).
            models.UniqueConstraint(
                fields=["fish_species", "municipality", "market", "recorded_date"],
                condition=~models.Q(status__in=["rejected", "withdrawn"]) & models.Q(market__isnull=False),
                name="unique_daily_fish_price_per_market",
            ),
            # Prices without a market (older records): one per municipality and day.
            models.UniqueConstraint(
                fields=["fish_species", "municipality", "recorded_date"],
                condition=~models.Q(status__in=["rejected", "withdrawn"]) & models.Q(market__isnull=True),
                name="unique_daily_fish_price_no_market",
            ),

        ]

    def __str__(self):

        # Make records readable inside Django Admin.

        return (

            f"{self.fish_species.name} - "

            f"{self.municipality.name} - "

            f"{self.recorded_date} - "

            f"₱{self.price_per_kg}/kg - "

            f"{self.get_status_display()}"

        )

class ActivityLog(models.Model):
    """Server-created audit trail for fish species changes."""

    actor = models.ForeignKey(
        "auth.User", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="aquatimbang_activity_logs",
    )
    actor_username = models.CharField(max_length=150)
    actor_role = models.CharField(max_length=50)
    action = models.CharField(max_length=30)
    target_type = models.CharField(max_length=50, default="FishSpecies")
    target_id = models.PositiveIntegerField()
    target_name = models.CharField(max_length=150)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.actor_username}: {self.action} {self.target_name}"

class VendorPriceSuggestion(models.Model):
    STATUS_PENDING = "pending"
    STATUS_REVIEWED = "reviewed"
    STATUS_ADOPTED = "adopted"
    STATUS_REJECTED = "rejected"
    STATUS_WITHDRAWN = "withdrawn"
    STATUS_CHOICES = [
        (STATUS_PENDING, "Pending Review"),
        (STATUS_REVIEWED, "Reviewed"),
        (STATUS_ADOPTED, "Adopted"),
        (STATUS_REJECTED, "Rejected"),
        (STATUS_WITHDRAWN, "Withdrawn"),
    ]

    # Kept when the vendor's account is deleted (shown as "Deleted vendor"),
    # so the suggested price stays in the price history.
    vendor = models.ForeignKey(
        "auth.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="fish_price_suggestions",
    )
    # The published price this suggestion helped form, so the vendor is told.
    published_record = models.ForeignKey(
        "PriceRecord", on_delete=models.SET_NULL, null=True, blank=True, related_name="contributing_suggestions",
    )
    published_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    fish_species = models.ForeignKey(
        FishSpecies,
        on_delete=models.PROTECT,
        related_name="vendor_suggestions",
    )
    municipality = models.ForeignKey(
        Municipality,
        on_delete=models.PROTECT,
        related_name="vendor_suggestions",
    )
    # Why the vendor suggests this price; used with the comment for the
    # reason clustering that guides the LGU's recommended price.
    REASON_FUEL = "fuel_price"
    REASON_WEATHER = "weather"
    REASON_LOW_CATCH = "low_catch"
    REASON_HIGH_DEMAND = "high_demand"
    REASON_TRANSPORT = "transport_ice"
    REASON_CLOSED_SEASON = "closed_season"
    REASON_QUALITY = "quality_size"
    REASON_OVERSUPPLY = "oversupply"
    REASON_OWN_COSTS = "own_costs"
    REASON_OTHER = "other"
    REASON_CHOICES = [
        (REASON_FUEL, "Higher fuel (diesel) price"),
        (REASON_WEATHER, "Bad weather, fewer boats went out"),
        (REASON_LOW_CATCH, "Low catch or fewer fish arriving"),
        (REASON_HIGH_DEMAND, "More buyers (holiday, fiesta, weekend)"),
        (REASON_TRANSPORT, "Higher transport or ice cost"),
        (REASON_CLOSED_SEASON, "Closed fishing season"),
        (REASON_QUALITY, "Size or quality of the fish"),
        (REASON_OVERSUPPLY, "Too much supply, fish not selling"),
        (REASON_OWN_COSTS, "My actual costs (fish, ice, transport)"),
        (REASON_OTHER, "Other reason"),
    ]
    reason_category = models.CharField(max_length=20, choices=REASON_CHOICES, default=REASON_OTHER)
    suggested_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
    )
    comment = models.TextField(blank=True)
    # NOTE: filled in when the price came from the Profit Helper: kilos,
    # buying price, each cost, cost per kg, markup % and the resulting price,
    # computed by the server (cost_suggestion.py). Empty for typed prices.
    cost_details = models.JSONField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default=STATUS_PENDING,
    )
    lgu_feedback = models.TextField(blank=True)
    reviewed_by = models.ForeignKey(
        "auth.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_vendor_suggestions",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.vendor.username if self.vendor_id else 'Deleted vendor'} - {self.fish_species.name}" 


# ============================================================
# PREDICTIVE ANALYTICS — EXTERNAL FACTORS AND FORECASTS
# ============================================================

class ExternalFactor(models.Model):
    """
    Daily market conditions used as SARIMAX exogenous regressors:
    fuel price, weather and local holidays.
    """

    WEATHER_SUNNY = "sunny"
    WEATHER_CLOUDY = "cloudy"
    WEATHER_RAINY = "rainy"
    WEATHER_STORMY = "stormy"

    WEATHER_CHOICES = [
        (WEATHER_SUNNY, "Sunny"),
        (WEATHER_CLOUDY, "Cloudy"),
        (WEATHER_RAINY, "Rainy"),
        (WEATHER_STORMY, "Stormy"),
    ]

    # One record per calendar day.
    date = models.DateField(unique=True)

    # Diesel price per liter, which drives fishing trip costs.
    fuel_price = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)

    weather = models.CharField(max_length=10, choices=WEATHER_CHOICES, default=WEATHER_SUNNY)

    is_holiday = models.BooleanField(default=False)

    notes = models.CharField(max_length=200, blank=True)

    # True when the system filled this day in by itself (api/auto_factors.py:
    # weather, holidays, fuel carried forward). A day an LGU Officer or
    # Administrator saved by hand is never overwritten by the system.
    auto_filled = models.BooleanField(default=False)

    recorded_by = models.ForeignKey(
        "auth.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recorded_external_factors",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-date"]

    def __str__(self):
        return f"{self.date} - {self.get_weather_display()}"


class ClosedFishingSeason(models.Model):
    """
    A yearly closed fishing season set by BFAR / DA (for example the
    Visayan Sea, Nov 15 - Feb 15). Catching the listed species is banned
    in that area so fish can spawn, which usually lowers supply and
    raises market prices. Used to explain price changes.
    """

    name = models.CharField(max_length=120)
    area = models.CharField(max_length=120)
    # Month and day, so the same season repeats every year. A season may
    # cross the new year (start in November, end in February).
    start_month = models.PositiveSmallIntegerField()
    start_day = models.PositiveSmallIntegerField()
    end_month = models.PositiveSmallIntegerField()
    end_day = models.PositiveSmallIntegerField()
    # Species covered by the ban. Empty means it is shown for every fish.
    species = models.ManyToManyField("FishSpecies", blank=True, related_name="closed_seasons")
    # Legal basis or source, e.g. "BFAR Fisheries Administrative Order 167-3".
    source = models.CharField(max_length=200, blank=True)
    notes = models.CharField(max_length=300, blank=True)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["start_month", "start_day", "name"]

    def __str__(self):
        return f"{self.name} ({self.area})"

    def _key(self, month, day):
        return month * 100 + day

    def covers(self, day):
        """True when the date falls inside the season (in any year)."""
        start = self._key(self.start_month, self.start_day)
        end = self._key(self.end_month, self.end_day)
        today = self._key(day.month, day.day)
        if start <= end:
            return start <= today <= end
        return today >= start or today <= end


class ForecastRun(models.Model):
    """
    One generated forecast for a fish species (and optionally a
    municipality), with the fitted model and its accuracy.
    """

    MODEL_SARIMAX = "sarimax"
    MODEL_TREND = "trend"

    MODEL_TYPE_CHOICES = [
        (MODEL_SARIMAX, "SARIMAX"),
        (MODEL_TREND, "Linear trend (fallback)"),
    ]

    fish_species = models.ForeignKey(FishSpecies, on_delete=models.CASCADE, related_name="forecast_runs")

    # Empty means the forecast covers all municipalities.
    municipality = models.ForeignKey(
        Municipality,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="forecast_runs",
    )

    horizon_days = models.PositiveSmallIntegerField()

    model_type = models.CharField(max_length=10, choices=MODEL_TYPE_CHOICES)

    # e.g. "SARIMAX(1,0,0)(1,0,1,7)"
    model_used = models.CharField(max_length=60)

    # Exogenous regressors used and their fitted effect on price.
    exogenous = models.JSONField(default=list, blank=True)
    coefficients = models.JSONField(default=dict, blank=True)

    # Accuracy on the hold-out days (Mean Absolute Percentage Error, Root Mean Square Error).
    mape = models.FloatField(null=True, blank=True)
    rmse = models.FloatField(null=True, blank=True)
    holdout_days = models.PositiveSmallIntegerField(default=0)

    training_start = models.DateField(null=True, blank=True)
    training_end = models.DateField(null=True, blank=True)
    observations = models.PositiveIntegerField(default=0)

    warnings = models.JSONField(default=list, blank=True)

    # Latest change to the input data when this run was made; a newer
    # change means the run is out of date.
    data_signature = models.CharField(max_length=100)

    created_by = models.ForeignKey(
        "auth.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="forecast_runs",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.fish_species.name} - {self.model_used} - {self.created_at:%Y-%m-%d}"


class Prediction(models.Model):
    """One forecast day: predicted price per kg with a 95% confidence interval."""

    run = models.ForeignKey(ForecastRun, on_delete=models.CASCADE, related_name="predictions")

    fish_species = models.ForeignKey(FishSpecies, on_delete=models.CASCADE, related_name="predictions")

    municipality = models.ForeignKey(
        Municipality,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="predictions",
    )

    forecast_date = models.DateField()

    forecast_price = models.DecimalField(max_digits=10, decimal_places=2)
    lower_bound = models.DecimalField(max_digits=10, decimal_places=2)
    upper_bound = models.DecimalField(max_digits=10, decimal_places=2)

    model_used = models.CharField(max_length=60)

    class Meta:
        ordering = ["forecast_date"]

    def __str__(self):
        return f"{self.fish_species.name} {self.forecast_date}: {self.forecast_price}"


# ============================================================
# LOGIN SECURITY (UC-1 3d, Tables 24 and 41)
# ============================================================

class LoginLockout(models.Model):
    """
    Failed login attempts per username. After too many failures the
    username is locked for a while, even with the right password.
    """

    # Stored in lowercase so "Admin" and "admin" share one counter.
    username = models.CharField(max_length=150, unique=True)
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    last_failed_at = models.DateTimeField(null=True, blank=True)
    locked_until = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.username}: {self.failed_attempts} failed"


class RememberedDevice(models.Model):
    """
    NOTE: "Remember me for 7 days". One row per phone or computer where the
    user ticked the box. The device keeps a long random key; only its SHA-256
    hash is stored here, so the database alone cannot be used to log in.
    See remember_device.py.
    """

    user = models.ForeignKey("auth.User", on_delete=models.CASCADE, related_name="remembered_devices")
    key_hash = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    def __str__(self):
        return f"{self.user.username} until {self.expires_at}"


class TokenActivity(models.Model):
    """When a login token was last used, so idle sessions can expire."""

    token = models.OneToOneField(
        "authtoken.Token",
        on_delete=models.CASCADE,
        primary_key=True,
        related_name="activity",
    )
    last_seen = models.DateTimeField()

    def __str__(self):
        return f"{self.token.user.username} last seen {self.last_seen}"



# ============================================================
# PRICE CORRECTIONS AND SYSTEM CONFIGURATION
# ============================================================

class PriceCorrection(models.Model):
    """
    One correction to a published price. Keeps the price before and
    after, so the original value is never lost (audit trail).
    """

    price_record = models.ForeignKey(PriceRecord, on_delete=models.CASCADE, related_name="corrections")
    # Why a published price was changed (a detailed reason is also required).
    REASON_CHOICES = [
        ("encoding_error", "Encoding error (wrong digit or decimal)"),
        ("wrong_fish", "Recorded under the wrong fish"),
        ("wrong_market_or_date", "Wrong market or date"),
        ("dvmf_correction", "Corrected by the DVMF official record"),
        ("market_change", "Market price changed sharply the same day"),
        # NOTE: the LGU's own market check (canvass), for a fish with no recommended price yet.
        ("market_canvass", "Price seen at the market (LGU canvass)"),
    ]
    reason_category = models.CharField(max_length=30, choices=REASON_CHOICES, blank=True, default="")
    previous_price = models.DecimalField(max_digits=10, decimal_places=2)
    new_price = models.DecimalField(max_digits=10, decimal_places=2)
    # Set when the correction also fixed a wrong fish species.
    previous_species = models.ForeignKey(
        "FishSpecies", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    new_species = models.ForeignKey(
        "FishSpecies", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    reason = models.TextField()
    corrected_by = models.ForeignKey(
        "auth.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="price_corrections",
    )
    corrected_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["corrected_at", "id"]

    def __str__(self):
        return f"{self.price_record_id}: {self.previous_price} -> {self.new_price}"


class SystemSetting(models.Model):
    """
    System-wide parameters set by the Administrator (one row).
    """

    # Prices per kg outside this range are rejected (UC-4 step 4).
    # Range for common fish (and fish without a class).
    min_price_per_kg = models.DecimalField(max_digits=10, decimal_places=2, default=50)
    max_price_per_kg = models.DecimalField(max_digits=10, decimal_places=2, default=1000)
    # Range for first-class fish.
    first_class_min_price_per_kg = models.DecimalField(max_digits=10, decimal_places=2, default=50)
    first_class_max_price_per_kg = models.DecimalField(max_digits=10, decimal_places=2, default=1000)
    # Public price board: a fish's price counts as current when it was checked
    # within this many days of the LGU's latest update; older prices move to
    # "Older prices".
    landing_fresh_days = models.PositiveSmallIntegerField(default=15)
    # Automatic price publishing from vendor suggestions: a fish's price is
    # published when at least `auto_publish_min_vendors` vendors give the same
    # reason with prices within `auto_publish_price_spread_percent` of each
    # other, and they are at least `auto_publish_agreement_percent` of all
    # vendors who suggested a price for that fish.
    auto_publish_enabled = models.BooleanField(default=True)
    auto_publish_min_vendors = models.PositiveSmallIntegerField(default=100)
    auto_publish_agreement_percent = models.PositiveSmallIntegerField(default=60)
    auto_publish_price_spread_percent = models.PositiveSmallIntegerField(default=15)
    # Fair Price Calculator markup limits. Markup = (selling price - cost per
    # kg) / cost per kg. Up to `fair_markup_percent` is rated fair (and is the
    # markup used for the suggested price); above `high_markup_percent` is
    # rated too high. `markup_basis` says where the numbers come from (e.g. a
    # vendor survey); while it is blank they are shown as default values.
    fair_markup_percent = models.DecimalField(max_digits=5, decimal_places=2, default=20)
    high_markup_percent = models.DecimalField(max_digits=5, decimal_places=2, default=30)
    markup_basis = models.CharField(max_length=300, blank=True, default="")
    # Starting spoilage % (fish left unsold or spoiled) for each condition of
    # the fish when bought, used by the Profit Helper until there are enough
    # end-of-day records (see api/spoilage.py). Default values until replaced
    # by the team's survey; `spoilage_basis` says where they come from.
    spoilage_very_fresh_percent = models.DecimalField(max_digits=5, decimal_places=2, default=3)
    spoilage_fresh_percent = models.DecimalField(max_digits=5, decimal_places=2, default=5)
    spoilage_fair_percent = models.DecimalField(max_digits=5, decimal_places=2, default=15)
    spoilage_poor_percent = models.DecimalField(max_digits=5, decimal_places=2, default=30)
    spoilage_basis = models.CharField(max_length=300, blank=True, default="")
    # Automatic external factors (api/auto_factors.py): once a day the system
    # fills in holidays and weather (for the place below) and carries the
    # last fuel price forward, so the LGU doesn't have to log them daily.
    auto_factors_enabled = models.BooleanField(default=True)
    weather_place = models.CharField(max_length=100, default="Cebu City")
    weather_latitude = models.DecimalField(max_digits=8, decimal_places=4, default=10.3157)
    weather_longitude = models.DecimalField(max_digits=8, decimal_places=4, default=123.8854)
    auto_factors_last_run = models.DateTimeField(null=True, blank=True)
    auto_factors_last_result = models.CharField(max_length=300, blank=True, default="")

    # NOTE: merge two spellings of one fish without asking, when the evidence
    # is clear (the rules are at the top of api/fish_merge.py).
    auto_merge_names_enabled = models.BooleanField(default=True)

    # NOTE: why the last database backup failed (api/backups.py); empty when
    # it worked. Shown to the Administrator.
    backup_error = models.CharField(max_length=300, blank=True, default="")

    updated_by = models.ForeignKey(
        "auth.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    updated_at = models.DateTimeField(auto_now=True)

    def bounds_for(self, species=None):
        """(lowest, highest, label) allowed for this fish's price class."""
        if species is not None and getattr(species, "price_class", "") == "first_class":
            return self.first_class_min_price_per_kg, self.first_class_max_price_per_kg, "first-class fish"
        return self.min_price_per_kg, self.max_price_per_kg, "common fish"

    @classmethod
    def load(cls):
        """The single settings row, created with defaults if missing."""
        settings, _ = cls.objects.get_or_create(pk=1)
        return settings

    def __str__(self):
        return f"Price range {self.min_price_per_kg}-{self.max_price_per_kg}"


class InsightSetting(models.Model):
    """
    The cut-offs used by learned anomaly detection and Market Insights (one
    row). LGU Officers and Administrators can preview and change them; every
    change is logged with a reason.
    """

    DEFAULTS = {
        "window_days": 90,
        "unusual_percent": 12.0,
        "very_unusual_percent": 25.0,
        "usual_window_days": 28,
        "level_percent": 4.0,
        "min_days": 5,
        "min_confidence_percent": 40.0,
        "min_lift": 1.25,
    }

    # Learned anomaly detection
    window_days = models.PositiveSmallIntegerField(default=90)
    unusual_percent = models.DecimalField(max_digits=5, decimal_places=1, default=12)
    very_unusual_percent = models.DecimalField(max_digits=5, decimal_places=1, default=25)
    # Market Insights (association rules)
    usual_window_days = models.PositiveSmallIntegerField(default=28)
    level_percent = models.DecimalField(max_digits=4, decimal_places=1, default=4)
    min_days = models.PositiveSmallIntegerField(default=5)
    min_confidence_percent = models.DecimalField(max_digits=4, decimal_places=1, default=40)
    min_lift = models.DecimalField(max_digits=4, decimal_places=2, default=1.25)

    last_reason = models.CharField(max_length=300, blank=True)
    updated_by = models.ForeignKey(
        "auth.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+",
    )
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def load(cls):
        row, _ = cls.objects.get_or_create(pk=1)
        return row

    def values(self):
        """The cut-offs as plain numbers."""
        return {
            key: (int(getattr(self, key)) if isinstance(default, int) else float(getattr(self, key)))
            for key, default in self.DEFAULTS.items()
        }

    def __str__(self):
        return "Insight settings"


# ============================================================
# FAIR PRICE CALCULATIONS AND GENERATED REPORTS
# ============================================================

class WeightEntry(models.Model):
    """
    A fair price calculation a Fish Vendor saved to their history
    (Table 20): weight × the LGU-validated price per kg.
    """

    user = models.ForeignKey("auth.User", on_delete=models.CASCADE, related_name="weight_entries")
    fish_species = models.ForeignKey(FishSpecies, on_delete=models.PROTECT, related_name="weight_entries")
    municipality = models.ForeignKey(Municipality, on_delete=models.PROTECT, related_name="weight_entries")

    # The published price the calculation used.
    price_record = models.ForeignKey(
        PriceRecord,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="weight_entries",
    )
    weight_kg = models.DecimalField(max_digits=10, decimal_places=2)
    price_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    computed_price = models.DecimalField(max_digits=12, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.user.username}: {self.weight_kg} kg {self.fish_species.name} = {self.computed_price}"


class LeftoverRecord(models.Model):
    """
    A Fish Vendor's end-of-day record: how many kilos of a fish they bought
    and how many were left unsold or spoiled. The Profit Helper learns each
    fish's expected unsold % from these records (api/spoilage.py), instead
    of the vendor guessing.
    """

    CONDITION_VERY_FRESH = "very_fresh"
    CONDITION_FRESH = "fresh"
    CONDITION_FAIR = "fair"
    CONDITION_POOR = "poor"
    # Condition of the fish when bought, judged by look and touch.
    CONDITION_CHOICES = [
        (CONDITION_VERY_FRESH, "Very fresh (bright eyes, red gills, firm)"),
        (CONDITION_FRESH, "Fresh"),
        (CONDITION_FAIR, "Fair (soft, dull eyes)"),
        (CONDITION_POOR, "Poor"),
    ]

    user = models.ForeignKey("auth.User", on_delete=models.CASCADE, related_name="leftover_records")
    fish_species = models.ForeignKey(FishSpecies, on_delete=models.PROTECT, related_name="leftover_records")
    date = models.DateField()
    condition = models.CharField(max_length=12, choices=CONDITION_CHOICES, default=CONDITION_FRESH)
    kg_bought = models.DecimalField(max_digits=10, decimal_places=2)
    # Kilos not sold by the end of the day, or thrown away.
    kg_left = models.DecimalField(max_digits=10, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]

    def __str__(self):
        return f"{self.user.username} {self.date}: {self.kg_left}/{self.kg_bought} kg {self.fish_species.name} left"


class DailyBatch(models.Model):
    """
    NOTE: the fish a vendor bought today, remembered from the Profit Helper
    (kilos and condition), so the end-of-day record asks only "How many kilos
    are left?". One row per vendor, fish and day: the latest computation of
    the day counts. Only the vendor sees it; removed after a few days
    (see spoilage.remember_batch).
    """

    user = models.ForeignKey("auth.User", on_delete=models.CASCADE, related_name="daily_batches")
    fish_species = models.ForeignKey(FishSpecies, on_delete=models.CASCADE, related_name="daily_batches")
    date = models.DateField()
    kg_bought = models.DecimalField(max_digits=10, decimal_places=2)
    condition = models.CharField(max_length=12, choices=LeftoverRecord.CONDITION_CHOICES, default=LeftoverRecord.CONDITION_FRESH)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "fish_species", "date"], name="one_batch_per_fish_per_day")]

    def __str__(self):
        return f"{self.user.username} {self.date}: {self.kg_bought} kg {self.fish_species.name}"


class ReportLog(models.Model):
    """Every report exported by an LGU Officer or Administrator (Table 22)."""

    FORMAT_PDF = "PDF"
    FORMAT_CSV = "CSV"
    FORMAT_XLSX = "XLSX"
    FORMAT_CHOICES = [(FORMAT_PDF, "PDF"), (FORMAT_CSV, "CSV"), (FORMAT_XLSX, "Excel")]

    generated_by = models.ForeignKey(
        "auth.User",
        on_delete=models.SET_NULL,
        null=True,
        related_name="generated_reports",
    )
    report_type = models.CharField(max_length=100)
    # Filters used, e.g. {"species": "Galunggong", "from": "2026-10-01"}.
    parameters = models.JSONField(default=dict, blank=True)
    format = models.CharField(max_length=4, choices=FORMAT_CHOICES)
    row_count = models.PositiveIntegerField(default=0)
    generated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-generated_at", "-id"]

    def __str__(self):
        return f"{self.report_type} ({self.format}) by {self.generated_by_id}"


# ============================================================
# SYSTEM ANNOUNCEMENTS AND MARKETS
# ============================================================

class Announcement(models.Model):
    """A message from an Administrator shown on users' dashboards."""

    AUDIENCE_ALL = "all"
    AUDIENCE_VENDORS = "vendors"
    AUDIENCE_LGU = "lgu"
    AUDIENCE_CHOICES = [
        (AUDIENCE_ALL, "Everyone"),
        (AUDIENCE_VENDORS, "Fish Vendors"),
        (AUDIENCE_LGU, "LGU Officers"),
    ]

    title = models.CharField(max_length=150)
    message = models.TextField(max_length=2000)
    audience = models.CharField(max_length=10, choices=AUDIENCE_CHOICES, default=AUDIENCE_ALL)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        "auth.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="announcements",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.title


class Market(models.Model):
    """A public market where fish vendors sell, kept by Administrators."""

    name = models.CharField(max_length=150)
    municipality = models.ForeignKey(
        Municipality,
        on_delete=models.PROTECT,
        related_name="markets",
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["municipality__name", "name"]
        constraints = [
            models.UniqueConstraint(fields=["municipality", "name"], name="unique_market_per_municipality"),
        ]

    def __str__(self):
        return f"{self.name} ({self.municipality.name})"


class FishScanPhoto(models.Model):
    """
    A photo of a fish taken by a user, labelled with its species.
    Phase 1 of the fish scanner: these photos are collected and checked
    by the LGU, then used to train the image recognition model.
    """

    STATUS_PENDING = "pending"
    STATUS_APPROVED = "approved"
    STATUS_REJECTED = "rejected"
    STATUS_CHOICES = [
        (STATUS_PENDING, "Waiting for review"),
        (STATUS_APPROVED, "Approved for training"),
        (STATUS_REJECTED, "Rejected"),
    ]

    fish_species = models.ForeignKey("FishSpecies", on_delete=models.PROTECT, related_name="scan_photos")
    # Stored shrunk to 640 px, re-saved as JPEG without location data.
    image = models.ImageField(upload_to="fish_scans/%Y/%m/")
    uploaded_by = models.ForeignKey(
        "auth.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="fish_scan_photos"
    )
    municipality = models.ForeignKey("Municipality", on_delete=models.SET_NULL, null=True, blank=True)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default=STATUS_PENDING)
    reviewed_by = models.ForeignKey(
        "auth.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="reviewed_fish_scans"
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_note = models.CharField(max_length=200, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.fish_species} photo #{self.pk} ({self.status})"


# ============================================================
# MESSAGES (Vendor <-> LGU Officer, LGU Officer <-> Administrator,
# Vendor <-> Administrator; never vendor to vendor)
# ============================================================

class Conversation(models.Model):
    """A private conversation between two accounts."""

    # Stored with the smaller user id first so each pair has one conversation.
    user_low = models.ForeignKey("auth.User", on_delete=models.CASCADE, related_name="+")
    user_high = models.ForeignKey("auth.User", on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    last_message_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-last_message_at", "-id"]
        constraints = [
            models.UniqueConstraint(fields=["user_low", "user_high"], name="one_conversation_per_pair"),
        ]

    def other(self, user):
        return self.user_high if user.pk == self.user_low_id else self.user_low

    def has(self, user):
        return user.pk in (self.user_low_id, self.user_high_id)

    def __str__(self):
        return f"{self.user_low_id} <-> {self.user_high_id}"


class Message(models.Model):
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey("auth.User", on_delete=models.CASCADE, related_name="+")
    body = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["conversation", "created_at"])]

    def __str__(self):
        return f"{self.sender_id}: {self.body[:30]}"


class FishMerge(models.Model):
    """
    NOTE: one merge of two fish names, with what is needed to undo it.
    `moved` holds the ids of the records that went to the kept fish.
    """

    source_id_before = models.PositiveIntegerField()
    source_name = models.CharField(max_length=100)
    # The merged fish's own details (scientific name, photo, ...), for Undo.
    source_data = models.JSONField(default=dict)
    target = models.ForeignKey(FishSpecies, on_delete=models.SET_NULL, null=True, blank=True, related_name="merges")
    target_name = models.CharField(max_length=100)
    moved = models.JSONField(default=dict)
    prices_moved = models.PositiveIntegerField(default=0)
    prices_removed = models.PositiveIntegerField(default=0)
    # True when the system merged it, False when a person did.
    automatic = models.BooleanField(default=False)
    reason = models.CharField(max_length=300, blank=True)
    merged_by = models.ForeignKey("auth.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    merged_at = models.DateTimeField(auto_now_add=True)
    undone_at = models.DateTimeField(null=True, blank=True)
    undone_by = models.ForeignKey("auth.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        ordering = ["-merged_at", "-id"]

    def __str__(self):
        return f"{self.source_name} into {self.target_name}"


class DifferentFish(models.Model):
    """
    NOTE: two names a person said are NOT the same fish ("Not the same fish"
    button, or Undo). The system never suggests or merges the pair again.
    Stored by name (letters only, in A-Z order), so the decision still counts
    if one of the fish is removed and added again.
    """

    key_a = models.CharField(max_length=100)
    key_b = models.CharField(max_length=100)
    names = models.CharField(max_length=210)
    decided_by = models.ForeignKey("auth.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    decided_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["key_a", "key_b"], name="unique_different_fish")]

    def __str__(self):
        return self.names


class FileCheck(models.Model):
    """
    NOTE: what the system found in one uploaded registration file (can it be
    opened, its size, brightness, and codes to recognise the same picture).
    Saved so each file is read only once. See registration_checks.py.
    """

    name = models.CharField(max_length=255, unique=True)
    readable = models.BooleanField(default=False)
    sha256 = models.CharField(max_length=64, blank=True)
    dhash = models.CharField(max_length=16, blank=True)
    width = models.PositiveIntegerField(default=0)
    height = models.PositiveIntegerField(default=0)
    brightness = models.FloatField(default=0)
    contrast = models.FloatField(default=0)
    checked_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class AutoReport(models.Model):
    """
    NOTE: a weekly or monthly report made by the system (auto_reports.py).
    The numbers are saved, so an old report does not change by itself.
    """

    KIND_CHOICES = [("weekly", "Weekly"), ("monthly", "Monthly")]

    kind = models.CharField(max_length=10, choices=KIND_CHOICES)
    start = models.DateField()
    end = models.DateField()
    data = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-end", "kind"]
        constraints = [models.UniqueConstraint(fields=["kind", "start"], name="one_auto_report_per_period")]

    def __str__(self):
        return f"{self.kind} {self.start} to {self.end}"
