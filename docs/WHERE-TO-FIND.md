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

## 🐟 Fish Vendor account

**Fair Price Calculator** (side menu, under TOOLS):
- Itemized costs: ice, transport, stall rent, helper, bags, electricity, other
- Markup badge: ✅ Fair / ⚠ High / ⛔ Too high
- The formula under every result, e.g. "= 20 kg × ₱180 fish + ₱300 other costs"
- "📐 How these numbers are calculated" list
- "Condition of the fish when bought": the expected unsold % is calculated from it
- "Where your money goes" breakdown
- "Use this price" button (suggested selling price)
- "Use ₱… as my suggested price" button, which sends the price to Submit Suggested Price
- **End-of-day record** card (below the Profit Helper): kilos bought, kilos left, condition

**Submit Suggested Price** (side menu, under SUGGESTIONS):
- The form comes pre-filled with the price and cost breakdown when "Use ₱… as my suggested price" is pressed in the calculator.

**↪ Logout** (bottom of the side menu):
- Asks "Log out?" first.

---

## 🏛 LGU Officer account

**Fish Species Management** (side menu, under LGU OFFICER):
- Table of registered fish with Edit, Activate/Deactivate and Remove
- After any of these buttons, the table stays on the page you were on
  (it goes back to page 1 only when you search, filter or sort)
- The columns stay in the same place on every page

**External Factors** (side menu, under PRICES & ANALYTICS):
- "⟳ Update now" button (top right)
- Blue box explaining what is filled in automatically
- **Auto** badge on days the system filled in (holiday, weather, fuel)

**↪ Logout:**
- Asks for confirmation.

---

## ⚙ Administrator account

**System → System Configuration tab** (side menu, under SYSTEM):
- **Fair Markup Limits** card: 20% fair / 30% too high, plus the "basis" text
- **Expected Unsold by Fish Condition** card: very fresh 3%, fresh 5%, fair 15%, poor 30%, plus the basis text
- **Automatic External Factors** card: on/off switch, weather place, latitude/longitude, and the "Last update" result

**Fish Species** page (side menu): the table also stays on the same page
after editing, activating, deactivating or removing a fish.

**External Factors** (side menu, under MONITORING):
- Same as the LGU page: "Update now" and the Auto badges

**↪ Logout:**
- Asks for confirmation.
