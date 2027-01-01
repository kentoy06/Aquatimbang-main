# AquaTimbang: notes for the panel

Plain-language explanations of how the main parts of AquaTimbang work, the
formulas behind them, and where they are in the code. The same notes are
written as comments in the code files listed under each section (search for
`NOTE` or `NOTES FOR THE TEAM`).

The three goals every part supports:

- **Fair pricing:** prices are based on real data (official prices, vendors'
  real costs, a fair markup), not guesses.
- **Transparency:** every number can be traced and explained, and the public
  sees the official price and where to buy.
- **Market information:** forecasts and stall locations help vendors and
  buyers decide.

---

> To find each feature in the system (which account and side menu button), see
> `docs/WHERE-TO-FIND.md`.

## 1. Price forecast (SARIMAX)

**File:** `backend/api/forecasting.py`

**Predicted (dependent) variable, Y:** the average **published** price per kg
of one fish species per day (optionally for one municipality). Only
LGU-published prices are used.

**Independent (exogenous) variables, X**, logged by the LGU in *External Factors*:

| Variable | Meaning | Type |
|---|---|---|
| `fuel_price` | Diesel price that day | Number (₱ per liter) |
| `rainy` | Rainy weather | 1 = yes, 0 = no |
| `stormy` | Stormy weather | 1 = yes, 0 = no |
| `holiday` | Holiday | 1 = yes, 0 = no |

A factor is used only if it was logged on at least half of the training days
and actually changed. Otherwise the model uses the price history alone.

**What SARIMAX(p,d,q)(P,D,Q,7) means:**

- **S**easonal: weekly pattern (7 days), e.g. Saturdays higher
- **AR** (p): today's price depends on recent prices
- **I** (d): works on price *changes* when prices drift
- **MA** (q): corrects using recent forecast errors
- e**X**ogenous: the outside factors above

**Formula:**

    φ(B) Φ(B⁷) (1−B)ᵈ (1−B⁷)ᴰ Yₜ = b₁·fuelₜ + b₂·rainyₜ + b₃·stormyₜ + b₄·holidayₜ + θ(B) Θ(B⁷) εₜ

In plain words: *price today = effect of fuel + rain + storm + holiday + the
pattern from the last few days + the pattern from the same weekday last week +
random error.*

`b₁ … b₄` are the coefficients shown with each forecast. For example, b₁ = 2.5
means +₱2.50/kg for every +₱1/liter of diesel.

**Choosing the model:** `auto_arima` (pmdarima) tries combinations and keeps
the one with the lowest **AIC** (good fit with as few terms as possible). No
person tunes it.

**Accuracy:** the last 7 days are hidden and predicted, then compared with the
real prices:

- **MAPE** = average of |actual − predicted| ÷ actual × 100 (% error)
- **RMSE** = √(average of (actual − predicted)²) (₱/kg error)

The final model is refit on all days and forecasts with a **95% confidence
interval**.

**Fallback:** with fewer than **28 days** of prices (or if SARIMAX fails), a
straight trend line is shown: price = a + b × day.

---

## 2. Recommended price and automatic publishing (vendor suggestions)

**File:** `backend/api/reason_mining.py`

- Vendors suggest a price with a reason, e.g. "Higher fuel price", optionally
  with a comment in English, Filipino or Cebuano.
- The reasons are grouped by **text clustering** (TF-IDF + k-means). Words with
  the same meaning count as one: "krudo" = "diesel" = fuel.
- **Recommended price** = (1 − weight) × history median + weight × median price
  of the agreeing vendors.
- **Weight** = 30% at the minimum number of agreeing vendors, growing to 70% at
  double the minimum.
- **Automatic publishing:** when enough vendors (default 100, 60% or more of
  all suggesters) give the same reason with prices within 15% of each other,
  the price is published **without waiting for the LGU**. The Administrator
  sets these numbers in System Configuration.

### 2a. "Where does the price come from if vendors don't use the system?"

The recommended price never depends on vendors alone. The first line that
applies is used (`price_from` in `recommend_price()`):

| What the system has | Recommended price | Who publishes |
|---|---|---|
| Price history and enough agreeing vendors | (1 − weight) × history median + weight × vendors' median | Automatic |
| Price history only, or too few vendors | Median of the latest 7 published prices | LGU |
| No history, enough agreeing vendors | Vendors' median | Automatic |
| No history, only a few vendors | Vendors' median, marked "Check before publishing" | LGU |
| Nothing yet | None: the LGU enters the price seen at the market (canvass), with a reason | LGU |

The **price history** is the DVMF price records imported by the LGU plus every
price published since. A last price older than 7 days is marked "days old".

A **vendor** whose fish has no LGU price can use the **Profit Helper**:
suggested price = cost per kg × (1 + fair markup). It uses only the vendor's
own costs, so it works without any LGU price.

The LGU sees each vendor's suggested price in Price Recommendations as soon as
it is sent. It is shown even when it is not yet counted in the recommended
price (too few vendors agree), so one vendor cannot set the official price.

### 2b. "Publish all" normal prices (`publish_check()` in `reason_mining.py`)

The LGU publishes all normal recommended prices with one button instead of
fish by fish. The system sorts the fish; the officer still presses Publish.

- **change %** = (recommended price − last price) ÷ last price × 100
- **vendor difference %** = (vendors' median − recommended price) ÷ recommended price × 100

| Group | Rule | In "Publish all" |
|---|---|---|
| Normal | Both percentages are 12% or less | Already ticked |
| Old last price | Last price is more than 7 days old | Listed, not ticked |
| Check one by one | A percentage is above 12%, the price is outside the allowed range, or it comes from only a few vendors | Not included; the reason is shown |

The 12% is the "unusual" cut-off already used for unusual prices
(`InsightSetting.unusual_percent`), so the LGU or Administrator can change it.
The server checks every fish again when it saves, so an unusual price cannot
be published in bulk. Each price is recorded in the Audit Log.

---

## 3. Fair Price Calculator: Profit Helper

**File:** `src/components/ProfitHelper.jsx` (function `computeProfit`)

| Value | Formula |
|---|---|
| Total cost | kilos bought × buying price + ice + transport + stall rent / market fee + helper + plastic bags + electricity / water + other |
| Kilos you can sell | kilos bought − expected unsold or spoiled % (see 3a) |
| **Cost per kg** (break-even) | total cost ÷ kilos you can sell |
| **Markup %** | (selling price − cost per kg) ÷ cost per kg × 100 |
| Margin % | profit ÷ sales × 100 |
| **Suggested selling price** | cost per kg × (1 + fair markup %), no higher than the LGU price |
| **Price to suggest to the LGU** | cost per kg × (1 + fair markup %), not capped |

**Markup rating** (limits set by the Administrator in *System Configuration →
Fair Markup Limits*):

| Markup | Rating |
|---|---|
| below 0% | ❌ Below your cost |
| 0 to 20% | ✅ Fair |
| 20 to 30% | ⚠ High (explain why) |
| above 30% | ⛔ Too high |

**Markup vs margin:** a 20% markup on cost equals a 16.7% margin on sales.

**Worked example:** 20 kg at ₱180, ice ₱100, transport ₱120, stall ₱80, fresh fish (5%
unsold) → total ₱3,900 ÷ 19 kg = **₱205.26/kg** → +20% = ₱246.32 → LGU price
₱240 → suggested selling price **₱240.00** (markup 16.9%, Fair).

**Basis of the 20% / 30%:** default values until the team's vendor survey. The
Administrator writes the basis, e.g. "Survey of 25 vendors, Carbon Market",
and vendors see it under the calculator. Legal context: the Price Act (RA 7581,
amended by RA 10623) lists fish as a basic necessity and prohibits prices
"grossly in excess of true worth"; it sets no fixed markup for fresh fish.

**Formulas shown to vendors:** under every result the calculator shows the
formula with the vendor's own numbers, e.g. "= 20 kg × ₱180.00 fish + ₱300.00
other costs", plus a "📐 How these numbers are calculated" list. Vendors can
check every peso themselves (transparency), in English, Filipino and Cebuano.

**"Make this your suggested price?" (one tap)**
**Files:** `backend/api/cost_suggestion.py`, `MakeSuggestedPrice` in `ProfitHelper.jsx`, `src/components/CostDetails.jsx`

The result of the Profit Helper becomes the vendor's suggested price with one
button. The full computation (every cost, cost per kg, markup) is saved and
shown to the LGU.

| Step | Before | Now |
|---|---|---|
| Ice, transport, stall rent, etc. | Typed every time | Filled in from the last batch sent |
| Price | Computed, then checked in another form | Computed by the server and sent |
| Reason | Chosen by the vendor | Picked by the system (can be changed) |
| Explanation | A comment | The whole cost table |

**How the reason is picked** (first match). A market reason is used only when
the price is **above** the latest official price:

1. a storm was recorded today or yesterday → *Bad weather*
2. a closed season covers this fish today → *Closed fishing season*
3. fuel rose 3% or more in the last 14 days → *Higher fuel price*
4. otherwise → *My actual costs*

**Why the vendor still presses a button:** a suggested price can change the
published price, so a person must agree to it. The server recomputes the price
itself, so the costs shown to the LGU always match the price.

**Limit to know:** when many vendors get the same picked reason, they count as
agreeing on it (section 2). The other checks still apply: the minimum number of
vendors, and prices within 15% of each other.

### 3a. Expected unsold or spoiled % (no more guessing)

**Files:** `backend/api/spoilage.py`, `src/components/LeftoverLog.jsx`

The vendor no longer types a guess. They choose the **condition of the fish when
bought** and the system works out the %:

    expected unsold % = total kilos left ÷ total kilos bought × 100

over the end-of-day records of the **last 60 days** for the same fish and
condition. Which records are used:

| Records available | % used |
|---|---|
| The vendor has 3 or more of their own | Their own rate ("from your N records") |
| Otherwise, 5 or more from all vendors | All vendors' average |
| Otherwise | Starting value set by the Administrator |

**Starting values** (System Configuration → Expected Unsold by Fish Condition):
very fresh 3%, fresh 5%, fair 15%, poor 30%, with a "basis" text to fill in
after the team's vendor survey.

**End-of-day record (no typing twice):** the vendor already typed the kilos
bought and the condition in the Profit Helper that morning. The system remembers
them (`DailyBatch`), so at closing it asks only **"How many kilos are left?"**,
or the vendor presses **All sold** (0 kg left).

- It appears on the vendor's Dashboard and in the Profit Helper, for fish
  computed today or yesterday that has no record yet.
- If the vendor computes the same fish again that day, the latest kilos count.
  **Not correct? Change** opens the full form.
- Without a Profit Helper computation, the vendor types everything as before.
- The remembered kilos are private to the vendor and are removed after a few days.
- **Goal:** less typing means more records, so the expected unsold %, and the
  fair price built on it, come from real data.
Rules: kilos left can't be more than
kilos bought, the date must be within the last 30 days. Each record makes the %
more accurate for that vendor (the system learns from real data, not guesses).

---

## 4. Public "Where to buy" (stall numbers)

**File:** `backend/api/views.py` (functions `public_sellers`, `public_seller_counts`)
and `src/components/FishProfileModal.jsx`

- The public fish details list the vendors in that municipality who sell the
  fish: **first name, stall number and market** only.
- Price tiles show "🏪 Sold at N stalls".
- Data comes from the vendor's registration (market, stall number, fish they
  sell). Only approved, active, not archived vendors are listed.

---

## 5. Logging out

**File:** `src/App.jsx` (function `handleLogout`)

- Pressing **Logout** now asks "Do you really want to log out?" first, on every
  dashboard (Administrator, LGU Officer, Fish Vendor).
- The **automatic logout after being idle** (default 30 minutes,
  `SESSION_IDLE_MINUTES`) stays on for security, so an unattended computer at
  the market doesn't stay logged in.

### 5-1. "Remember me for 7 days" (login)

**Files:** `backend/api/remember_device.py`, `src/api/rememberLogin.js`

1. The user logs in with the password and ticks **Remember me for 7 days**.
2. The server gives that device a long random **key**. The database keeps only
   the SHA-256 hash of the key.
3. When the session has ended (30 idle minutes, closed browser, or logout), the
   login page shows **Continue as (name)**. One press, no password.

    valid until = time of the password login + 7 days

- **The password is never saved on the device.**
- The key stops working after 7 days, when "Log in as someone else" is pressed,
  when the password is changed or reset, or when the account is disabled.
- The idle logout stays on, so an open page is still closed after 30 minutes.
- **Limit to know:** anyone holding a remembered device can press Continue, so
  the box must be ticked only on one's own phone or computer.

### 5-2. Settings for older users (bottom of the side menu)

**Files:** `src/api/displaySettings.js` (saving), `src/components/DisplaySettings.jsx`
(the window), styles in `src/theme.css` ("Display settings")

| Setting | What it does |
|---|---|
| Dark theme | Dark background, light text (photos keep their real colours). **High contrast is included.** |
| High contrast | Darker text and colours, and clear dark borders on boxes, fields, buttons and tables. Turns on by itself with the dark theme |
| Text size | Normal / Large / Extra large: the whole dashboard at 100% / 115% / 130% |

Saved on the device only (no server change). Logging out does not remove it:
the login page is dark too, and it is still dark after logging in again.
**Goal:** older vendors and staff can read prices and buttons more easily.

### 5-3. My Profile: completion circle and Save bar

**File:** `src/components/AccountProfile.jsx`

- Profile completion is shown as a **circle**:
  percent = details filled in ÷ all details × 100, and the coloured part of the
  ring = circumference × percent ÷ 100 (circumference = 2 × π × radius).
- After any change, a **"You have unsaved changes"** bar appears at the bottom
  with **Save Changes** and **Undo changes**, and the Profile Information card
  has its own Save button. Same for all three accounts.

### 5-4. Speed with a full year of prices

The dashboards download the published prices of the last 12 months, which can
be tens of thousands of records. Three fixes keep the page responsive
(no "a script is making your browser slow" warning):

- **Admin:** the price list is downloaded when the dashboard opens, after a
  change, or when it is older than 5 minutes, not on every side-menu click.
- **Admin and LGU:** lists worked out from the prices (notifications, price
  counts per fish) are computed once per download (`useMemo`), and the Fish
  Species price counts group the records by fish in one pass.
- **Server:** each price's correction history is loaded in groups of 500
  records, because SQLite allows only about 32,000 values in one query
  ("too many SQL variables" stopped the price list from loading).

### 5-5. Vendor pages arranged for older users

**File:** `src/Vendor.jsx`

- **Fair Price Calculator** holds three tabs: Fair Price Calculator, Submit
  Suggested Price, and Profit Helper. The chosen fish stays the same between
  them. The formulas did not change.
- **Municipality list:** shows a municipality only when it is Active and has a
  published price (or is the vendor's own). A new municipality appears by
  itself after the Admin adds it and its first price is published.
- **Price guide** (Submit Suggested Price): lowest, highest and average official
  price of that fish in the last 30 days.
  average = sum of the prices ÷ number of prices;
  difference % = (your price − current price) ÷ current price × 100.
  **Goal:** the vendor sees the evidence before suggesting (transparency).

### 5-6. Price change alerts for vendors (`backend/api/price_alerts.py`)

The bell tells a vendor when the official price of a fish they sell changed a
lot, so they do not have to check every price every day.

- **change %** = (new price − reference price) ÷ reference price × 100
- Alert when the change, up or down, is **12% or more**. This is the
  "Unusual price difference" setting, which the LGU and Administrator can change.
- **Reference price** = the price at the last alert (it starts at the first price
  since the 1st of last month). This also catches slow changes:
  ₱200 → ₱210 (+5%) → ₱220 (+10%) → ₱228 (**+14%, alert**). Comparing only with
  yesterday would miss it.
- Only published prices, in the vendor's municipality, for the fish in
  **My Profile → Fish I Sell**. Each market is compared with itself.
- Each change is told once; the mark on My Fish Today stays for 7 days.
- Nothing is stored, so a corrected or withdrawn price corrects the alert.
- **Limit:** the alert is inside AquaTimbang (bell and Dashboard). It is not a
  text message, so the vendor sees it when the website is open.

---

## 5a. Fish Species Management keeps your page

**Files:** `src/components/PagedTable.jsx` (prop `resetKey`), `src/Lgu.jsx`
(`LGUFishSpeciesManagement`, `loadSpecies(quiet)`), `src/Admin.jsx` (`FishSpecies`)

- Before: after **Edit**, **Activate**, **Deactivate** or **Remove** on, say,
  page 5, the list reloaded and jumped back to page 1.
- Now the officer stays on the same page. The list reloads quietly (the rows
  stay on screen), and the table only goes back to page 1 when the **search
  text, the Active/Inactive filter or the sort** changes
  (`resetKey = search + filter + sort`).
- If a removed fish makes the list one page shorter, the table shows the last
  page that still exists.

- The columns (Common name, Scientific name, Status, Actions) now have fixed
  widths (`table-layout: fixed` + `<colgroup>`: 26% / 30% / 14% / 30%), so
  they stay in the same place on every page. Before, the browser sized the
  columns from the rows on the current page only, so a long scientific name
  on page 2 moved them. A long name now wraps onto two lines instead.
  The Administrator's Fish Species table got the same fix.

**Goal:** officers can update the fish catalog faster, so the list of fish used
for prices stays correct and up to date → better market information.

---

## 5b. Fish catalog checks: "Not fish" and "Duplicate names"

**Files:** `src/components/NonFishItems.jsx`, `src/components/SimilarFishNames.jsx`,
`src/components/CatalogCheck.jsx` (card, pop-up, fish search),
`backend/api/species_tools.py` (`non_fish_reason`), `backend/api/views.py`
(`non_fish`, `confirm_fish`), field `FishSpecies.confirmed_fish` (migration 0051).

On the Fish Species page there are now two cards, **Not fish** and
**Duplicate names**. Each opens its own pop-up, like the Edit Fish pop-up.

**Not fish: how items are found.** AquaTimbang tracks fish only. Local names
are tricky (one fish has many spellings, and some fish have names that look
like shellfish words), but a **scientific name is the same everywhere**. So the
scientific name is checked first (`taxon_group()` in `species_tools.py`):

1. **Scientific name.** Its first word is the **genus** (e.g. *Penaeus* in
   *Penaeus monodon*), and every genus belongs to one group of animals. The
   system has a built-in list (no internet needed):
   - `NON_FISH_TAXA`: genera, families (ending in *-idae*) and groups that are
     not fish, e.g. *Lamarcka* (ark clam, for *Balisa*), *Penaeus* (shrimp),
     *Scylla* (mud crab), *Uroteuthis* (squid), *Caulerpa* (seaweed, *lato*),
     *Holothuria* (sea cucumber), *Bivalvia* (all clams and oysters).
     → **not a fish**.
   - `FISH_TAXA`: genera and families of fish sold in Philippine markets,
     e.g. *Siganus* (danggit), *Epinephelus* (lapu-lapu), *Chanos* (bangus).
     → **a fish**, even if its local name looks like a not-fish word.
   - Small typos are allowed: *Peneaus* is read as *Penaeus*. Rule: at most 1
     letter change (add, remove, replace, or swap two letters side by side)
     for a genus of 5–7 letters, 2 for longer ones, and only when one known
     name is clearly the closest.
   - Only the genus and capitalised names count. The species name (the
     lower-case second word) is ignored, so *Lutjanus rana* (a snapper) is not
     mistaken for *Rana* (a frog).
2. **No scientific name, or an unknown one:** the local name is checked. A
   word of the name is a not-fish word, e.g. *pusit* (squid), *hipon* (shrimp),
   *tahong* (mussel), in English, Filipino and Cebuano.
3. **Another spelling** of a not-fish word, e.g. *Aninikad* for *aninicad*.
   The words are compared after the spelling rules (o = u, e = i, ao = aw,
   double letters count once). Formula:
   `similarity = SequenceMatcher(word, not-fish word).ratio()`, listed when
   `similarity ≥ 0.86`, for words of 5 letters or more. Known fish (e.g.
   *Haluan*, which looks like *halaan*, a clam) are skipped.

**Tip for the LGU:** fill in the scientific name of each item. It is the most
reliable way for the system to tell a fish from shellfish, crabs, squid or
seaweed. Speed: about 0.25 ms per item, so all fish are checked at once.

Before, only the exact words in the name were checked, which is why only one item was found.

**What the officer can do:**
- Untick an item to keep it this time, or press **It's a fish** to keep it
  for good (`confirmed_fish = true`; the check won't list it again).
- **Select an item that is not fish**: search the whole fish list and add
  any item by hand, even one the check did not find.
- **Nothing is ticked at first**: the officer ticks each item to act on
  (or **Select all**). Items added by hand are ticked.
- **Deactivate selected**: hides the items from vendors and the public price
  board, but **keeps them and their prices** (`is_active = false`). They can
  be activated again in the fish table. Use it when unsure.
- **Remove selected**: removes the items and their prices after a
  confirmation. The Audit Log keeps what was removed.

**Duplicate names**, three tabs (the third, **Merged names**, lists past merges with Undo):
- **Suggested pairs**: found from look-alike **common names** and the same
  or nearly the same **scientific names** (`duplicate_evidence()`,
  `common_match()`, `scientific_match()` in `species_tools.py`). Each pair
  shows one line per piece of evidence:
  - **Common name**: Same spelling (after the spelling rules) / Look-alike
    (SequenceMatcher ratio ≥ 0.86) / Saved name (one is saved as another name
    of the other) / Different.
  - **Scientific name**: Same (genus and species) / Nearly the same
    (a spelling slip: ≤ 2 letters differ in the species, or 1 in the genus) /
    Same genus (species not given) / Different / Not given.
  - **Prices**: closeness = 1 − |median A − median B| ÷ larger median.
  - **Same day**: shown only when both were priced on the same day in the
    same market (a sign of two different fish).

  Rating: **Probably different** if 3+ same days, prices < 50% alike, or a
  different scientific name. **Very likely** only if the two names themselves
  are spelled the same (or ≥ 92% alike), with prices ≥ 75% alike (or too few)
  and never on the same day. Otherwise **Check**.
  A saved other name or an equal scientific name gives only **Check**, because
  a person may have typed or merged it by mistake. Example: Bodboron and
  Matambaka were rated "Very likely" for that reason, but the team checked
  that they are different fish.
  **Merge all very likely** only merges pairs whose common names match too,
  because one fish can have several local names.
- **Merge any two fish** (new): for a duplicate the system did not suggest
  (e.g. a local name and its English name). Pick (1) the fish to merge away
  and (2) the fish to keep. The prices of (1) move to (2), and the name of (1)
  becomes another name of (2), so later imports match it. If both have a price
  on the same day in the same market, the kept fish's price stays.

### Merging double names automatically (`backend/api/fish_merge.py`)

**Panel question: "Why are there two names for one fish?"** Local fish names
have no single official spelling. Two names split one fish's price history, so
the average and the forecast use only part of its prices.

The system merges a pair **without asking** only when all of these are true:

1. The names are the same after the spelling rules (o = u, e = i, ao = aw,
   double letters once): `spelling_key(A) = spelling_key(B)`.
2. The scientific names do not disagree (one may be blank).
3. Both have published prices that are at least **75% alike**:
   closeness = 1 − |median A − median B| ÷ larger median.
   Example: ₱160 and ₱158 → 1 − 2 ÷ 160 = 98.75%.
4. They were never priced on the same day in the same market, because one
   price list rarely names the same fish twice.
5. Both are active, or both are inactive.
6. No one pressed **Undo** on this pair before.

**When:** each time an LGU Officer or Administrator logs in, and after a price
import. The fish with more prices is kept. Unclear pairs wait for a person,
and the LGU and Administrator get a notification.

**Undo** (`undo_merge()`): each merge saves the ids of the records it moved
(`FishMerge.moved`), so Undo returns exactly those records. Prices added after
the merge stay with the kept fish. The system then never merges or suggests
that pair again. A merge by hand that had to remove a price (both had one on
the same day) cannot be undone.

The 75% limit is the team's setting, not from a published study.

**Remembered merges** (`remembered_target()`): after "Andohaw" is merged into
"Anduhaw" once, by a person or by the system, the answer is remembered. If
"Andohaw" is typed, imported or added again, it goes straight to "Anduhaw"
without comparing prices. Undo, or removing the other name, makes it forget.

**Not the same fish** (`mark_different()`, table `DifferentFish`): the pair is
never suggested or merged again, and a wrong "other name" link between the two
is removed. The person decides; the system remembers.

**Not fish**: shrimp, squid, shellfish and so on are only **listed**, with a
notification. Nothing is removed until an officer ticks the item and confirms.

**Goal:** only fish, each under one name, so price records and forecasts are
not split or mixed → fair pricing and better market information.

**Adding or editing a fish with a possible duplicate** (`possible_duplicate()`
in `species_tools.py`): the fish is **saved anyway**, and a note says which
fish and which name matched, so the officer decides. Only an exactly equal
name ("bangus" when "Bangus" exists) is refused. The evidence, in order:

1. **Other name**: the name is saved as another name of a fish (for example
   after an earlier merge). Example: "Timbungan" matched Hinok because Hinok
   had "Timbongan" among its other names; the note now says so.
2. **Same spelling** after the Cebuano/Filipino rules (o = u, e = i,
   ao = aw, double letters once): "Andohaw" = "Anduhaw".
3. **Look-alike**: SequenceMatcher ratio of the spelling keys ≥ 0.86
   (names of 5+ letters).
4. **Same scientific name** (genus + species) under another local name: one
   fish can have several local names, so this is only a hint to merge.

**Scientific names decide**: when both fish have a scientific name and the
**genus** (first word) differs, they are different fish. They are not
warned about and not listed in "Duplicate names", however alike the local
names look. So adding scientific names makes the check more accurate.

---

## 5c. Speed of the Fish Species page (server)

**What the server log showed (PythonAnywhere, 28 Dec 2026):** the free plan
runs the backend as **one process with one worker**, so it answers one
request at a time and the others wait in line. The fish list itself takes
about 0.1 s, but it waited behind the "Duplicate names" check, which took
3–16 s, and behind pandas loading after each Reload (12 s start-up).

**Fixes:**
- **Duplicate names is faster** (`similar_pairs()` in `species_tools.py`):
  each spelling is worked out once, and pairs that cannot reach 86% are
  skipped with two quick upper bounds before the full comparison. The result
  is the same, about 7× faster.
- **Saved results** (`_catalog_cached()` in `views.py`): the "Not fish" and
  "Duplicate names" results are kept in memory and reused until a fish or a
  price changes. The fingerprint is: number of fish + last fish change +
  number of prices + last price change.
- **The checks wait for the fish list** (`NonFishItems.jsx`,
  `SimilarFishNames.jsx`), so they no longer get ahead of it in line, and they
  load once instead of twice.
- **Faster restarts:** the forecasting libraries (pandas, numpy, statsmodels)
  load only when a forecast or a price explanation is opened, not at start-up.

**Goal:** officers get the market information faster on a free server.

---

## 5d. Fish photo thumbnails

**Files:** `backend/api/thumbnails.py`, the `photo` view in `backend/api/views.py`
(`?size=thumb`), `src/components/FishPhoto.jsx` (`FishThumb`), command
`make_fish_thumbnails`.

Tables, pickers and the public price board show a fish photo at only
28–64 pixels, but the full photos are often 300–500 KB PNG screenshots. The
server has a single worker, so every full photo it sends makes other requests
wait. A **thumbnail** is the same picture made small:

- longest side **128 px** (sharp at 64 px on HD screens, 2 × 64);
- **WebP**, quality 80 (JPEG if WebP isn't available);
- the whole fish stays visible (shrunk to fit, not cropped).

Result with 6 real photos from the server: **2,201 KB → 25 KB**, about 90×
smaller. The original photo is never changed, and the fish profile still
shows it in full.

A thumbnail is made the first time it is asked for and saved in
`species/thumbs/`, so it is made only once. Its file name includes a
fingerprint of the photo (file name + size), so a new photo gets a new
thumbnail and the old one is deleted. If a photo can't be read, the full
photo is sent instead.

**Goal:** the price board and the officers' pages load faster, even on
slow mobile data → better market information.

---

## 5e. Vendor pages design (Vendor Registrations, Vendor Management)

Design only, no formula. The emoji (📋, 🔍, 👁, ↻, ▼) were replaced with
the system's own line icons (`src/components/Icon.jsx`), and the pages now
use the same pieces as the Fish Species page: the icon tile, rounded
"pill" buttons and the theme colours (navy, aqua, orange). Added: a
friendly empty state, totals beside the title (vendors, active, online
now), the vendor's photo or initials in the registrations table, document
buttons with a file icon, and a labelled **View** button. Colours still
mean the same thing: green = approve, red = reject.

**Goal:** a consistent, easy-to-read interface helps officers check vendor
accounts carefully → trust and transparency.

---

## 6. What already runs on its own (automation)

| Task | How it is automated | File |
|---|---|---|
| Choosing the forecast model | `auto_arima` picks the best SARIMAX settings by AIC | `forecasting.py` |
| Re-forecasting when data changes | A saved forecast is reused until prices or factors change, then recomputed | `forecasting.py` (`data_signature`) |
| Publishing prices when vendors agree | Published automatically, no LGU step | `reason_mining.py` (`auto_publish`) |
| Grouping vendor reasons | Text clustering, in 3 languages | `reason_mining.py` |
| Recommended price | History + agreeing vendors, computed automatically | `reason_mining.py` |
| Flagging unusual prices | Learned anomaly detection | `insights.py` |
| Archiving unused vendor accounts | After 5 years without login, checked once a day | `archiving.py` |
| Clearing old notifications | Removed automatically after a set number of days | Vendor dashboard |
| Logging in again within 7 days | Remembered device, one press and no password (section 5-1) | `remember_device.py` |
| Suggested selling price for vendors | Computed from their own costs | `ProfitHelper.jsx` |
| Vendor's suggested price, reason and explanation | Made from the Profit Helper's result, sent with one tap (section 3) | `cost_suggestion.py` |
| Usual costs in the Profit Helper | Filled in from the last batch sent | `ProfitHelper.jsx` |
| Sorting normal prices for "Publish all" | One button publishes the normal ones; unusual ones are left for a person (section 2b) | `reason_mining.py` (`publish_check`) |
| First check of new vendor registrations | Files, reused pictures and duplicate accounts are checked when the list opens (section 6a) | `registration_checks.py` |
| Kilos bought and condition in the end-of-day record | Remembered from the Profit Helper; the vendor enters only the kilos left (section 3a) | `spoilage.py` (`remember_batch`) |
| Telling vendors about big price changes | Alert in the bell and on My Fish Today at 12% or more (section 5-6) | `price_alerts.py` |
| Weekly and monthly price reports | Made when the week or month ends; the Administrator only views or downloads (section 6b) | `auto_reports.py` |
| Looking for problems (Administrator) | One "Needs your attention" list on the dashboard (section 6c) | `attention.py` |
| Copying the database | Once a day, checked, old copies deleted (section 6d) | `backups.py` |
| Merging clear double fish names | When an officer logs in and after an import, with Undo (section 5b) | `fish_merge.py` |
| Logging out idle sessions | After 30 minutes without activity | `src/api/session.js` |
| Expected unsold % in the Profit Helper | Calculated from end-of-day records (section 3a) | `spoilage.py` |
| **External factors (holiday, weather, fuel)** | Filled in once a day (section 7) | `auto_factors.py` |

### Still done by hand (next to automate)

| Task today | Who | Idea |
|---|---|---|
| Remembering to record leftovers | Vendor | Reminder notification at closing time |
| Typing a new fuel price | LGU | Read it from an official source, if one offers data a program can read |

Decisions that affect the public (approving accounts, rejecting a price) should
keep a person in charge.

### 6a. System check of new vendor registrations (`registration_checks.py`)

| Checked by the system | How |
|---|---|
| Profile photo, stall photo, permit | Uploaded, can be opened, not blank, not very dark, at least 300 pixels on the short side |
| Reused pictures | Same file, or 4 or fewer differences out of 64 between two picture codes (difference hash) |
| Same person | Same name in any order, or same contact number (09… = +639…) |
| Same stall / permit number | Same market and stall, or same permit number, ignoring capitals, spaces and dashes |
| Public market | Is in the municipality's list of markets |

- Result: **All OK** or **Look at N**. It is a guide only: the system never
  approves or rejects. The officer still looks at the photos and ticks the checklist.
- **What it cannot do:** tell whether a face, stall or permit is real.
- A "look" is not proof: a family may share a phone or a stall.
- **Privacy:** an LGU Officer sees the name of a matching vendor only from their
  own municipality; others show as "another account". Pictures are not sent to
  any outside service; only their codes are saved (`FileCheck`).
- What was flagged is saved in the Audit Log when the account is approved.
- **Goal:** one account per real vendor, so the vendors' median price is fair.

---

### 6b. Automatic weekly and monthly reports (`backend/api/auto_reports.py`)

When a week (Monday to Sunday) or a month ends, the system makes its report and
the Administrator's bell says it is ready. For each fish and municipality, from
the **published** prices of the period:

- **average** = sum of the prices ÷ number of prices, plus the lowest and highest
- **change %** = (average − average of the period before) ÷ average of the period before × 100
- **overall change %** = average of the fish's change %, using only fish with
  prices in both periods, so a fish that was not sold last week does not
  change the result

It also counts vendor suggestions, new and approved vendors, the average fuel
price, rainy and stormy days and holidays (the independent variables of the
forecast), which help explain a change.

- **When it runs:** at the first login after the period ends, or when the
  Administrator opens the system. Missing reports of the last 4 weeks and 3
  months are made too, so none is skipped.
- **Saved numbers:** an old report does not change by itself. **Update**
  computes it again after late prices are imported.
- Downloads are PDF or Excel, and are listed under Generated Reports.
- **Goal:** regular reports with the same formula every time → transparency and
  better market information.

---

### 6c. "Needs your attention" list (`backend/api/attention.py`)

Each time the Administrator opens the dashboard, the system checks everything
and lists only what it found. **Open** goes to the right page and tab. An item
leaves the list when the problem is solved.

| Listed | When |
|---|---|
| Accounts waiting for approval | Any. Urgent after 3 days |
| Flagged prices | Any. Urgent after 3 days |
| Prices or vendor suggestions not reviewed on time | Waiting more than 3 days (urgent) |
| Municipality without new prices | Newest published price is more than 7 days old, or none |
| Municipality without an LGU Officer | It has approved vendors but no active officer (urgent) |
| Fuel price is old | Last typed more than 7 days ago |
| No weather and holiday record | Nothing saved for today |
| Username locked | Locked now after too many wrong passwords |
| Database backup failed | The last one did not work (urgent) |
| Unread messages, possible double fish names, items that may not be fish | Any |

- **days waiting** = today − the day the oldest item was sent
- The 3 and 7 days are the team's own choice (`LATE_DAYS`, `OLD_PRICE_DAYS`,
  `OLD_FUEL_DAYS` at the top of the file), not from a law or study.
- The system only points to the problem; a person still decides.
- **Goal:** late reviews and old prices are noticed sooner → fair pricing and
  better market information.

---

### 6d. Automatic database backup (`backend/api/backups.py`)

At the first login of each day the system copies the whole database:

1. **Copy** it, even while people are using the system.
2. **Clean:** remove login keys, so a backup cannot be used to get into an
   account. Passwords are in it only as one-way hashes.
3. **Check:** SQLite's integrity check, and the copy must have at least as many
   users and prices as were counted before copying. A copy that fails is not kept.
4. **Compress** it and save it in a private folder (not public, not on GitHub).

- **Kept:** the last 7 days, and the last backup of each of 3 months. Older ones
  are deleted to save space.
- **If it fails:** the Administrator sees it in "Needs your attention".
- **Download** asks for the password again and is written in the Activity Logs.
- **Putting one back** is done by a person with `restore_database` (steps in
  `docs/DEPLOYMENT.md`), because it replaces everything saved after the backup.
  The database is saved first, so a restore can be undone.
- **Limits:** the copies are on the same server, so download one now and then.
  Uploaded pictures and documents are not included. On a day when nobody logs
  in there is no backup (and no changes by users either).
- **Goal:** the price history is the base of transparency and of the forecast,
  so it must not be lost.

---

## 7. Automatic external factors (independent variables of SARIMAX)

**File:** `backend/api/auto_factors.py`

The forecast's independent variables used to need an LGU Officer to log them
every day, and a factor is only used when logged on at least half of the days.
Now, once a day (on the first login of the day), the system fills in every day
from **30 days ago to 7 days ahead**:

| Factor | How it is filled in | Source |
|---|---|---|
| `holiday` | Calculated: fixed-date holidays, Holy Week (from the date of Easter), National Heroes Day (last Monday of August) | Calendar rules, no internet |
| `rainy` / `stormy` | Daily weather turned into a category (rules below); the next 7 days use the forecast | Open-Meteo (free, no key) for the place set by the Administrator |
| `fuel_price` | The latest diesel price entered by the LGU is copied forward | LGU entry (no free official source) |

**Weather rules** (function `classify_weather`):

| Category | Rule |
|---|---|
| Stormy | strongest wind ≥ 62 km/h (PAGASA tropical storm strength), or a thunderstorm with ≥ 30 mm rain |
| Rainy | ≥ 5 mm rain, or a rain/shower weather code |
| Cloudy | cloudy, overcast, fog or drizzle |
| Sunny | otherwise |

**Keeping the data trustworthy:**
- Days saved by an LGU Officer or Administrator are **never** changed. Editing
  an automatic day (marked **Auto**) makes it a staff entry.
- If the weather can't be fetched (no internet), no new days are made, so no
  made-up weather enters the forecast. The reason shows in System
  Configuration → Automatic External Factors ("Last update").
- Every automatic day says in its notes what was filled in and from where.

**Still entered by the LGU:** new fuel prices, local fiestas (e.g. Sinulog) and
holidays set by yearly proclamation (e.g. Eid, Chinese New Year).

**Run it now:** "⟳ Update now" on the External Factors page, or
`python manage.py update_external_factors`.

**Goal:** more complete data for the forecast → better market information.
The 7-day weather forecast lets the price forecast know when a storm is coming.
