"""
Automatic external factors: holidays, weather and fuel price filled in by
the system, so the LGU no longer has to log them every day.

------------------------------------------------------------------------
NOTES FOR THE TEAM (how to explain this to the panel)
------------------------------------------------------------------------
The SARIMAX forecast (forecasting.py) uses four independent variables:
fuel price, rainy, stormy and holiday. They are only used when logged on at
least half of the days, which used to need an LGU Officer every day. Now,
once a day, the system fills in each day from 30 days ago to 7 days ahead:

  holiday  CALCULATED: Philippine regular and special holidays with fixed
           dates, Holy Week (from the date of Easter) and National Heroes
           Day (last Monday of August). No internet needed. Holidays set by
           yearly proclamation (e.g. Eid, Chinese New Year) and local
           fiestas still need to be marked by the LGU.
  weather  FETCHED from Open-Meteo (free weather service, no key needed)
           for the place set by the Administrator, and turned into the
           system's categories with the rules in classify_weather():
             stormy  strongest wind >= 62 km/h (PAGASA's tropical storm
                     strength), or a thunderstorm with >= 30 mm of rain
             rainy   >= 5 mm of rain, or a rain/shower weather code
             cloudy  cloudy, overcast, fog or drizzle
             sunny   otherwise
           The next 7 days use the weather FORECAST, so the price forecast
           for those days knows if a storm is coming.
  fuel     CARRIED FORWARD: the latest diesel price entered by the LGU is
           copied to the following days (no free official source to
           fetch it from). The LGU only enters it when it changes.

Rules that keep the data trustworthy:
  - A day saved by an LGU Officer or Administrator is NEVER changed by the
    system (auto_filled = False). Editing an automatic day takes it over.
  - Without weather data (e.g. no internet) no new days are created, so no
    made-up weather enters the forecast.
  - Each automatic day's notes say what was filled in and from where.

How it runs: at most once a day, started in the background by the first
login of the day (like archiving.py), or right away with "Update now" on
the External Factors page, or `python manage.py update_external_factors`.
"""

import json
import logging
import threading
from datetime import date, timedelta
from urllib.parse import urlencode
from urllib.request import urlopen

from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

logger = logging.getLogger(__name__)

PAST_DAYS = 30
FUTURE_DAYS = 7
WEATHER_URL = "https://api.open-meteo.com/v1/forecast"
WEATHER_TIMEOUT_SECONDS = 15

# PAGASA: a tropical storm has winds of 62 to 88 km/h.
STORM_WIND_KMH = 62
STORM_RAIN_MM = 30
RAIN_MM = 5
# WMO weather codes used by Open-Meteo.
RAIN_CODES = set(range(61, 68)) | {80, 81, 82}
THUNDERSTORM_CODES = {95, 96, 99}
CLOUDY_CODES = {2, 3, 45, 48} | set(range(51, 58))


# ---------------------------------------------------------------- holidays

def easter_sunday(year):
    """Date of Easter Sunday (Anonymous Gregorian algorithm)."""
    a = year % 19
    b, c = divmod(year, 100)
    d, e = divmod(b, 4)
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    month, day = divmod(h + l - 7 * m + 114, 31)
    return date(year, month, day + 1)


def ph_holidays(year):
    """{date: name} of the Philippine holidays that can be calculated."""
    fixed = {
        (1, 1): "New Year's Day",
        (4, 9): "Araw ng Kagitingan",
        (5, 1): "Labor Day",
        (6, 12): "Independence Day",
        (8, 21): "Ninoy Aquino Day",
        (11, 1): "All Saints' Day",
        (11, 2): "All Souls' Day",
        (11, 30): "Bonifacio Day",
        (12, 8): "Feast of the Immaculate Conception",
        (12, 24): "Christmas Eve",
        (12, 25): "Christmas Day",
        (12, 30): "Rizal Day",
        (12, 31): "Last Day of the Year",
    }
    holidays = {date(year, month, day): name for (month, day), name in fixed.items()}
    easter = easter_sunday(year)
    holidays[easter - timedelta(days=3)] = "Maundy Thursday"
    holidays[easter - timedelta(days=2)] = "Good Friday"
    holidays[easter - timedelta(days=1)] = "Black Saturday"
    last_of_august = date(year, 8, 31)
    holidays[last_of_august - timedelta(days=last_of_august.weekday())] = "National Heroes Day"
    return holidays


# ----------------------------------------------------------------- weather

def classify_weather(code, rain_mm, wind_kmh):
    """Open-Meteo daily values -> "stormy", "rainy", "cloudy" or "sunny"."""
    rain_mm = rain_mm or 0
    wind_kmh = wind_kmh or 0
    if wind_kmh >= STORM_WIND_KMH or (code in THUNDERSTORM_CODES and rain_mm >= STORM_RAIN_MM):
        return "stormy"
    if rain_mm >= RAIN_MM or code in RAIN_CODES or code in THUNDERSTORM_CODES:
        return "rainy"
    if code in CLOUDY_CODES:
        return "cloudy"
    return "sunny"


def fetch_weather(latitude, longitude, past_days=PAST_DAYS, future_days=FUTURE_DAYS):
    """{date: (weather code, rain mm, max wind km/h)} from Open-Meteo."""
    query = urlencode({
        "latitude": float(latitude),
        "longitude": float(longitude),
        "daily": "weather_code,precipitation_sum,wind_speed_10m_max",
        "timezone": "Asia/Manila",
        "past_days": past_days,
        "forecast_days": future_days + 1,
    })
    with urlopen(f"{WEATHER_URL}?{query}", timeout=WEATHER_TIMEOUT_SECONDS) as response:
        data = json.loads(response.read().decode("utf-8"))
    daily = data["daily"]
    days = {}
    for i, day in enumerate(daily["time"]):
        code = daily["weather_code"][i]
        if code is None:
            continue
        days[date.fromisoformat(day)] = (int(code), daily["precipitation_sum"][i], daily["wind_speed_10m_max"][i])
    return days


# ------------------------------------------------------------------ update

def update_external_factors(today=None, fetch=None):
    """
    Fill in the days from PAST_DAYS ago to FUTURE_DAYS ahead. Returns a
    summary: {"created", "updated", "kept_manual", "holidays", "weather"}.
    """
    from .models import ExternalFactor, SystemSetting

    settings_row = SystemSetting.load()
    today = today or timezone.localdate()
    start, end = today - timedelta(days=PAST_DAYS), today + timedelta(days=FUTURE_DAYS)

    holidays = {}
    for year in {start.year, end.year}:
        holidays.update(ph_holidays(year))

    fetch = fetch or fetch_weather
    try:
        weather = fetch(settings_row.weather_latitude, settings_row.weather_longitude)
        weather_status = "ok"
    except Exception as error:  # No internet, site blocked, bad reply, ...
        logger.warning("Automatic weather update failed: %s", error)
        weather, weather_status = {}, f"unavailable ({type(error).__name__})"

    existing = {f.date: f for f in ExternalFactor.objects.filter(date__gte=start, date__lte=end)}
    # Latest fuel price on or before each day, from any day (manual first).
    fuel_rows = list(
        ExternalFactor.objects.filter(fuel_price__isnull=False, date__lte=end)
        .order_by("date").values_list("date", "fuel_price", "auto_filled")
    )
    manual_fuel = [(d, price) for d, price, auto in fuel_rows if not auto]

    def fuel_on(day):
        found = None
        for d, price in manual_fuel:
            if d <= day:
                found = (d, price)
            else:
                break
        return found

    summary = {"created": 0, "updated": 0, "kept_manual": 0, "holidays": 0, "weather": weather_status}
    with transaction.atomic():
        day = start
        while day <= end:
            row = existing.get(day)
            if row is not None and not row.auto_filled:
                summary["kept_manual"] += 1
            elif day in weather:
                code, rain, wind = weather[day]
                kind = classify_weather(code, rain, wind)
                holiday = holidays.get(day)
                fuel = fuel_on(day)
                notes = [f"Auto: {'forecast' if day > today else 'weather'} for {settings_row.weather_place}"
                         f" ({rain or 0:.0f} mm rain, wind {wind or 0:.0f} km/h)"]
                if holiday:
                    notes.append(holiday)
                    summary["holidays"] += 1
                if fuel:
                    notes.append(f"fuel from {fuel[0].isoformat()}")
                values = {
                    "weather": kind,
                    "is_holiday": bool(holiday),
                    "fuel_price": fuel[1] if fuel else None,
                    "notes": "; ".join(notes)[:200],
                    "auto_filled": True,
                }
                if row is None:
                    ExternalFactor.objects.create(date=day, **values)
                    summary["created"] += 1
                elif any(getattr(row, k) != v for k, v in values.items()):
                    for key, value in values.items():
                        setattr(row, key, value)
                    row.save()
                    summary["updated"] += 1
            day += timedelta(days=1)

    settings_row.auto_factors_last_run = timezone.now()
    settings_row.auto_factors_last_result = (
        f"{summary['created']} days added, {summary['updated']} updated, {summary['kept_manual']} kept as entered "
        f"by staff, {summary['holidays']} holidays; weather {summary['weather']}"
    )[:300]
    settings_row.save(update_fields=["auto_factors_last_run", "auto_factors_last_result"])
    return summary


def update_once_a_day():
    """
    Start the update in the background at most once per day (cheap to call
    on every login). Does nothing when the Administrator turned it off.
    """
    from django.conf import settings
    from .models import SystemSetting

    # Off while the automated tests run (no background threads or internet).
    if not getattr(settings, "AUTO_FACTORS_ON_LOGIN", True):
        return False
    if not SystemSetting.load().auto_factors_enabled:
        return False
    key = f"aquatimbang-auto-factors-{timezone.localdate().isoformat()}"
    if not cache.add(key, True, timeout=60 * 60 * 26):
        return False

    def run():
        try:
            update_external_factors()
        except Exception:
            logger.exception("Automatic external factor update failed")
        finally:
            from django.db import connection
            connection.close()

    threading.Thread(target=run, daemon=True).start()
    return True
