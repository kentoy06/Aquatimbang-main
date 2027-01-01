# Where to find each feature

A quick map for demos and the panel: **which account to log in with**, then
**which side menu button to press**, and what is on that page. Most of these
were added after the panel's revisions. See `docs/PANEL-NOTES.md` for how
each one works and its formulas.

Website: https://aquatimbang.pages.dev

---

## 🌐 Public website (no login)

**Home page → "See Today's Prices":**
- Each fish shows "🏪 Sold at N stalls".

**Home page → tap a fish:**
- The fish details window has a "Where to buy in (municipality)" list. It shows the vendor's first name and stall number only.

---

## 👥 Every account (Fish Vendor, LGU Officer, Administrator)

**Login form:**
- **Remember me for 7 days** (beside Forgot password?): next time press **Continue as (your name)**, no password needed

**⚙ Settings** (very bottom of the side menu, under Logout):
- Dark theme (turns on high contrast by itself, stays on after logging out), High contrast right below it, Text size (Normal / Large / Extra large), Reset to default

**My Profile / Admin Profile** (side menu):
- Completion shown as a circle with the percentage
- After a change: "You have unsaved changes" bar with **Save Changes** / **Undo changes**

**Top right profile picture:** white and aqua ring, so a photo with a white background stands out

---

## 🐟 Fish Vendor account

**Dashboard** (side menu):
- Municipality list shows only active municipalities with prices (Cebu City for now)
- **End-of-day record** card (top): one line for each fish you computed today or yesterday: enter the kilos left, or press **All sold**. Hidden when nothing is waiting
- **Price change alerts**: the **bell** (top right) tells when a fish you sell is up or down 12% or more; **My Fish Today** marks it ▲ or ▼ for 7 days. Choose your fish in My Profile → Fish I Sell
- **My Fish Today**: when a fish has no LGU price, **Compute my price** opens the Profit Helper
- **My Pending Suggestions** card: press it to open My Suggested Prices

**Fish Prices** (side menu) → **Price Trends** tab:
- Large photo on the right (same in the Fair Price Calculator and Profit Helper), latest official price, and the municipality / fish / date range choices in one panel

**Fair Price Calculator** (side menu, under TOOLS), three tabs:
- **Fair Price Calculator**: weight × latest official price, and your saved calculations
- **Submit Suggested Price**: the form, a large fish photo, and a **Price guide**
  (lowest, average, highest official price in the last 30 days). It comes
  pre-filled when "Change it first" is pressed in the Profit Helper.
- **Profit Helper**:
  - The form has three steps: 1 Fish you bought, 2 Other costs (with their total), 3 Selling price
  - Itemized costs: ice, transport, stall rent, helper, bags, electricity, other
  - Markup badge: ✅ Fair / ⚠ High / ⛔ Too high
  - The formula under every result, and "📐 How these numbers are calculated"
  - "Condition of the fish when bought": the expected unsold % is calculated from it
  - Your usual costs are filled in from your last batch
  - **"Make this your suggested price?"** box: price, all costs, markup and a reason picked for you. Press **Yes, make it my suggested price** to send it, or **Change it first** to edit
  - "Where your money goes" breakdown, "Use this price"
  - **End-of-day record** card (bottom): asks only "How many kilos are left?" after you compute a price; **All sold**; **Not correct? Change**

**My Suggested Prices** (side menu, under SUGGESTIONS): your history ("See the costs" opens the computation), and the Community Average tab

**My Profile** (side menu) → **Fish I Sell**: chosen fish as picture cards; add or remove with the searchable dropdown

**↪ Logout** (bottom of the side menu):
- Asks "Log out?" first.

---

## 🏛 LGU Officer account

**Price Recommendations** (side menu, under LGU OFFICER):
- **Vendors' suggested price** column: each vendor's price and name, as soon as they send it
- Under **Recommended**: where the price comes from (history, vendors, or both)
- Buttons above the table: **All fish**, **With vendor prices**, **No price yet**
- **Publish all** (top right of the table): normal prices are already ticked;
  prices with an old last price can be ticked; unusual ones are listed with the reason
- **Enter price**: gives a first price to a fish that has none (price seen at the market)
- **Why?** beside a fish → "See the costs": the computation behind a price sent from the Profit Helper
  (Administrator: **Vendor Suggestions**, in the Reason column)

**Vendor Registrations** (side menu, under FISH VENDORS):
- **System check** column: **All OK** or **Look at N** (files, reused pictures,
  duplicate accounts); press **Approve** or **Reject** to read each result
  (Administrator: the same list is in the approval window)
- **Refresh** button (top right); **Approval guidelines** bar → **Show** / **Hide**
- Table of pending vendors with photo or initials, document buttons
  (Profile photo, Vendor permit, Stall photo), **Approve** and **Reject**

**Vendor Management** (side menu, under FISH VENDORS):
- Totals beside the title: vendors, active, online now
- Search box; the vendor's photo beside each name; **View** opens the profile:
  contact, permit, market stall and its photo, fish they sell, and recent suggestions

**Fish Species Management** (side menu, under LGU OFFICER):
- Table of registered fish with Edit, Activate/Deactivate and Remove
- After any of these buttons, the table stays on the page you were on
  (it goes back to page 1 only when you search, filter or sort)
- The columns stay in the same place on every page
- **Not fish** card (top) → **Review**: pop-up listing items that are not fish,
  with why each was found, **It's a fish**, **Select an item that is not fish**
  (search any fish), **Deactivate selected** (prices kept) and **Remove selected**;
  nothing is ticked until you tick it
- **Duplicate names** card (top) → **Review**: pop-up with three tabs,
  **Suggested pairs**, **Merge any two fish** (pick the fish to merge away
  and the fish to keep); each suggested pair shows **Common name**, **Scientific name**,
  **Prices** (and **Same day** when it happened) with how sure each one is.
  **Not the same fish** (beside the Keep buttons) hides a wrong pair for good.
  The third tab, **Merged names**, lists the latest merges with an **Undo** button
- Clear double names are merged automatically when you log in and after an
  import; the **bell** (top right) says what was merged, how many
  pairs to check, and how many items may not be fish
- A name merged before is matched to the same fish when it is added again
- **Add / Edit Fish Species**: a possible duplicate no longer stops the save;
  a note at the bottom of the screen (shown above the pop-up) says which fish
  and which name matched

**External Factors** (side menu, under PRICES & ANALYTICS):
- "⟳ Update now" button (top right)
- Blue box explaining what is filled in automatically
- **Auto** badge on days the system filled in (holiday, weather, fuel)

**↪ Logout:**
- Asks for confirmation.

---

## ⚙ Administrator account

**Dashboard** (side menu, under ADMINISTRATION):
- **Needs your attention** (below the welcome card): everything waiting or late,
  urgent first; **Open** goes to the right page and tab

**System → Database Backup tab** (side menu, under SYSTEM):
- The daily backups, **Back up now**, and **Download** (asks for your password)

**System → System Configuration tab** (side menu, under SYSTEM):
- **Fair Markup Limits** card: 20% fair / 30% too high, plus the "basis" text
- **Expected Unsold by Fish Condition** card: very fresh 3%, fresh 5%, fair 15%, poor 30%, plus the basis text
- **Automatic Fish Names** card: on/off switch for merging clear double names
- **Automatic External Factors** card: on/off switch, weather place, latitude/longitude, and the "Last update" result

**Fish Species** page (side menu): the table also stays on the same page
after editing, activating, deactivating or removing a fish.
The same **Not fish** and **Duplicate names** cards and pop-ups are at the top.

**External Factors** (side menu, under MONITORING):
- Same as the LGU page: "Update now" and the Auto badges
- **Add Closed Fishing Season → Fish Covered**: a searchable dropdown (chosen fish as small chips); the seasons table shows 2 fish and "+N more"

**Reports Management** (side menu, under REPORTS):
- **Automatic Reports** (top): weekly and monthly reports made by the system.
  **View** (with **Update**), **PDF**, **Excel**; buttons for All, Weekly, Monthly
- The **bell** tells when a new weekly or monthly report is ready
- **Other Reports**: the reports exported by hand; **Generated Reports**: every download

**User Management** (side menu): tabs are **All Users**, **Inactive**, then **Pending Approval** last (opens on All Users)

**Fish Species** (side menu): long descriptions are cut to 2 lines (full text on hover or with the 👁 eye button, which opens a window with larger text); shorter card text

**Municipality & Market** (side menu): "+ Add Municipality" and "+ Add Market" line up

**Market Insights** (side menu): the **Market Insights** / **Data Monitoring** tabs look like buttons (same on every page with tabs)

**↪ Logout:**
- Asks for confirmation.
