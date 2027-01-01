import { BrandMark } from "./components/BrandLogo.jsx";
import SettingsButton from "./components/DisplaySettings.jsx";
import Icon from "./components/Icon.jsx";
import AutoTranslate from "./i18n/AutoTranslate.jsx";
import PageTabs, { firstPage, isActiveItem, itemFor } from "./components/PageTabs.jsx";
import { askConfirm } from "./components/ConfirmDialog.jsx";
import React, { useMemo, useRef, useEffect, useState, lazy, Suspense } from "react";
import NotificationList, { useNotificationState } from "./components/NotificationList.jsx";
import Messages, { useUnreadMessages } from "./components/Messages.jsx";
import "./App.css";
import "./Vendor.css";

import {
  listVendorSuggestions,
  createVendorSuggestion,
  updateVendorSuggestion,
  withdrawVendorSuggestion,
} from "./api/vendorSuggestions";
import { API_BASE_URL } from "./api/config.js";
import { ALL_HISTORY_FROM, mergeRecords, useOlderPublished, withRecentWindow } from "./api/prices.js";
import { RANGE_LABELS, countPricedDays, daysAgo, widenRange } from "./api/priceData.js";
import { mergeSameFish } from "./api/fishNames.js";
import { isNonFish } from "./api/nonFish.js";
import { fullName, useMyProfile } from "./api/account.js";
import AccountProfile, { ProfileProgress } from "./components/AccountProfile.jsx";
import ProfitHelper from "./components/ProfitHelper.jsx";
import LeftoverLog from "./components/LeftoverLog.jsx";
import KilosLeftCard from "./components/KilosLeft.jsx";
import { usePriceAlerts } from "./api/priceAlerts.js";
import { ScanFishButton } from "./components/ScanFish.jsx";
import { FISH_SCANNER } from "./features.js";
import { buildXlsx } from "./api/reportExport.js";
import CostDetails from "./components/CostDetails.jsx";
import { SUGGESTION_REASONS, reasonLabel } from "./api/suggestionReasons.js";
import { NotificationBell, UserAvatar } from "./components/UserAvatar.jsx";
import { FishPhotoView, FishPicker, FishPicture, FishThumb } from "./components/FishPhoto.jsx";
import FishMultiSelect from "./components/FishMultiSelect.jsx";
import { AnnouncementPopup, useAnnouncements } from "./components/Announcements.jsx";
import { LANGUAGES, LanguageContext, translate, useLanguageSetting, useT } from "./i18n/vendor.js";
import PagedTable from "./components/PagedTable.jsx";

// Loaded only when the forecast page opens (the chart library is large).
const ForecastView = lazy(() => import("./components/ForecastView.jsx"));
const TrendChart = lazy(() => import("./components/TrendChart.jsx"));

/* ================================================================
   HELPERS
   ================================================================ */

// Resolve the signed-in vendor rather than displaying a demo identity.
function getVendorIdentity(currentUser) {
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem("user") || "{}"); } catch { /* ignore invalid storage */ }
  const user = currentUser && typeof currentUser === "object" ? currentUser : stored;
  const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
  const name = user.full_name || user.fullName || user.name || fullName || user.username || "Fish Vendor";
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || "").join("");
  return { name, initials: initials || "FV", email: user.email || "", contact: user.contact_number || user.contact || "", municipality: user.municipality_name || user.municipality || "" };
}
const peso = (n) => {
  if (n === null || n === undefined || isNaN(n)) return "—";
  return `₱${Number(n).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/* ================================================================
   ROOT VENDOR COMPONENT
   ================================================================ */

function Vendor({ onLogout, currentUser }) {
  const account = useMyProfile();
  const identity = getVendorIdentity(account.profile ? { ...currentUser, ...account.profile, name: fullName(account.profile) } : currentUser);
  // Phones: the menu slides in from the left.
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePage, setActivePage] = useState("Dashboard");
  // Price sent from the Profit Helper ("Change it first") to
  // the Submit Suggested Price page: { speciesId, price, comment }. The page
  // copies it into its form when it opens and then clears it here, so the
  // next visit starts with an empty form.
  const [suggestionDraft, setSuggestionDraft] = useState(null);
  const [toast, setToast] = useState("");
  const [language, setLanguage] = useLanguageSetting();
  const t = (text, vars) => translate(language, text, vars);
  const [fishInfoId, setFishInfoId] = useState(null);

  const [publishedPrices, setPublishedPrices] = useState([]);
  const [municipalityOptions, setMunicipalityOptions] = useState([]);
  const [registeredFishSpecies, setRegisteredFishSpecies] = useState([]);
  const [speciesLoadError, setSpeciesLoadError] = useState("");
  const [selectedPriceMunicipality, setSelectedPriceMunicipality] = useState(identity.municipality || "");
  // Fish chosen in the pricing tools; shared, so it stays the same when the
  // vendor moves between Fair Price Calculator, Suggested Price and Profit Helper.
  const [toolSpeciesId, setToolSpeciesId] = useState("");
  const [publishedLoading, setPublishedLoading] = useState(true);
  const [publishedError, setPublishedError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadPublished() {
      setPublishedLoading(true);
      setPublishedError("");
      try {
        const base = API_BASE_URL;
        const token = localStorage.getItem("authToken");
        if (!token) throw new Error("Please log in again.");
        // Only the last 12 months; older prices are loaded when a page asks for them.
        const response = await fetch(`${base}${withRecentWindow("/prices/published/")}`, {
          headers: { Authorization: `Token ${token}` },
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.detail || data?.message || `HTTP ${response.status}`);
        const rows = Array.isArray(data) ? data : data?.results;
        if (!Array.isArray(rows)) throw new Error("Unexpected published prices response.");
        if (!cancelled) setPublishedPrices(rows.filter((r) => r.status === "published" || r.status === undefined));
      } catch (error) {
        if (!cancelled) setPublishedError(error.message);
      } finally {
        if (!cancelled) setPublishedLoading(false);
      }
    }
    loadPublished();
    return () => { cancelled = true; };
  }, []);
  // Municipality options come from the registry, not the filtered published-price results.
  useEffect(() => {
    let cancelled = false;
    async function loadMunicipalities() {
      try {
        const base = API_BASE_URL;
        const token = localStorage.getItem("authToken");
        if (!token) return;
        const response = await fetch(`${base}/municipalities/`, {
          headers: { Authorization: `Token ${token}` },
        });
        if (!response.ok) return;
        const data = await response.json();
        const rows = Array.isArray(data) ? data : data?.results;
        if (Array.isArray(rows) && !cancelled) {
          setMunicipalityOptions(rows.filter((row) => row.is_active !== false).map((row) => ({ id: row.id, name: row.name })));
        }
      } catch (_) {
        // Keep the assigned municipality and published-price locations available.
      }
    }
    loadMunicipalities();
    return () => { cancelled = true; };
  }, []);
  // Fish species are loaded from the registry independently of published price records.
  useEffect(() => {
    let cancelled = false;
    async function loadFishSpecies() {
      try {
        const base = API_BASE_URL;
        const token = localStorage.getItem("authToken");
        if (!token) return;
        const response = await fetch(`${base}/fish-species/`, { headers: { Authorization: `Token ${token}` } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        const rows = Array.isArray(data) ? data : data?.results;
        if (!Array.isArray(rows)) throw new Error("Unexpected fish species response");
        if (!cancelled) setRegisteredFishSpecies(rows.filter((r) => r.is_active !== false).map((r) => ({ ...r, id: String(r.id) })));
      } catch (err) {
        if (!cancelled) setSpeciesLoadError(err.message || "Could not load fish species registry");
      }
    }
    loadFishSpecies();
    return () => { cancelled = true; };
  }, []);
  const [communityAverages, setCommunityAverages] = useState([]);
  const [communityLoading, setCommunityLoading] = useState(true);
  const [communityError, setCommunityError] = useState("");
  const [communityRefresh, setCommunityRefresh] = useState(0);
  useEffect(() => {
    let cancelled = false;
    async function loadCommunity() {
      setCommunityLoading(true);
      setCommunityError("");
      try {
        const base = API_BASE_URL;
        const token = localStorage.getItem("authToken");
        if (!token) throw new Error("Please log in again.");
        const response = await fetch(`${base}/vendor-suggestions/community-average/`, {
          headers: { Authorization: `Token ${token}` },
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.detail || data?.message || `HTTP ${response.status}`);
        const rows = Array.isArray(data) ? data : data?.results;
        if (!Array.isArray(rows)) throw new Error("Unexpected community average response.");
        if (!cancelled) setCommunityAverages(rows);
      } catch (err) {
        if (!cancelled) setCommunityError(err.message || "Unable to load community averages.");
      } finally {
        if (!cancelled) setCommunityLoading(false);
      }
    }
    loadCommunity();
    return () => { cancelled = true; };
  }, [communityRefresh]);

  const [mySuggestions, setMySuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(true);
  const [suggestionsError, setSuggestionsError] = useState("");

useEffect(() => {
  let cancelled = false;

  async function loadSuggestions() {
    try {
      setSuggestionsLoading(true);
      setSuggestionsError("");

      const records = await listVendorSuggestions();

      if (!cancelled) {
        setMySuggestions(records);
      }
    } catch (error) {
      if (!cancelled) {
        setSuggestionsError(error.message);
      }
    } finally {
      if (!cancelled) {
        setSuggestionsLoading(false);
      }
    }
  }

  loadSuggestions();

  return () => {
    cancelled = true;
  };
}, []);


  const notify = (message) => {
    setToast(message);
    setTimeout(() => setToast(""), 2600);
  };

  // NOTE: which municipalities a vendor can choose. A municipality is listed
  // only when it is ACTIVE (Admin -> Municipality & Market) and already has a
  // published price, plus the vendor's own. So only Cebu City shows for now,
  // and a new municipality appears by itself once the Admin adds it and its
  // first price is published.
  const priceMunicipalities = useMemo(() => {
    const key = (name) => String(name || "").trim().toLowerCase();
    const priced = new Set(publishedPrices.map((r) => key(r.municipality_name)));
    const own = key(identity.municipality);
    return municipalityOptions.map((m) => m.name).filter((name) => priced.has(key(name)) || key(name) === own);
  }, [municipalityOptions, publishedPrices, identity.municipality]);
  // With one choice, that municipality is selected; a choice that is no
  // longer listed goes back to "All municipalities".
  useEffect(() => {
    if (!priceMunicipalities.length) return;
    if (priceMunicipalities.length === 1) setSelectedPriceMunicipality(priceMunicipalities[0]);
    else setSelectedPriceMunicipality((now) => (now && !priceMunicipalities.includes(now) ? "" : now));
  }, [priceMunicipalities]);

  // Fish this vendor sells, chosen at registration or in My Profile.
  const myFish = (account.profile?.verification?.species_sold || []).map((fish) => String(fish.id));
  const mineFirst = (list) => [...list].sort((a, b) =>
    Number(myFish.includes(String(b.id))) - Number(myFish.includes(String(a.id))) || a.name.localeCompare(b.name));
  const speciesForVendor = mineFirst(registeredFishSpecies);
  const openFish = (id) => setFishInfoId(String(id));

  const { announcements } = useAnnouncements(0, { live: true });
  const priceAlerts = usePriceAlerts([...myFish].sort().join(","));
  const notifications = buildVendorNotifications(mySuggestions, publishedPrices, announcements, priceAlerts, (text, vars) => translate(language, text, vars));
  // Seen / dismissed notifications are remembered per user on this device.
  const { dismissed: dismissedNotifs, setDismissed: setDismissedNotifs, seen: seenNotifs, markSeen: markNotifsSeen, unread: unread } = useNotificationState(notifications);
  // The bell opens Notifications; pressing it again goes back to the page you were on.
  const pageBeforeNotifications = useRef("Dashboard");
  const toggleNotifications = () => {
    if (activePage === "Notifications") {
      setActivePage(pageBeforeNotifications.current || "Dashboard");
    } else {
      pageBeforeNotifications.current = activePage;
      setActivePage("Notifications");
    }
  };
  // Unread private messages for the sidebar badge.
  const unreadMessages = useUnreadMessages();

  // Menu sections; only closely related pages share one item as tabs.
  // Notifications open from the bell at the top.
  const menuGroups = [
    {
      label: "PRICES",
      items: [
        { name: "Dashboard", icon: "home" },
        { name: "Fish Prices", icon: "fish", tabs: ["Current Fish Prices", "Price Trends"] },
        { name: "Price Forecast", icon: "forecast" },
      ],
    },
    {
      label: "SUGGESTIONS",
      items: [
        { name: "My Suggested Prices", icon: "list", tabs: ["My Suggested Prices", "Community Average"] },
      ],
    },
    {
      label: "TOOLS",
      items: [
        // NOTE: the three pricing tools are tabs of one menu button.
        { name: "Fair Price Calculator", icon: "calculator", tabs: ["Fair Price Calculator", "Submit Suggested Price", "Profit Helper"] },
        { name: "Export Reports", icon: "file" },
      ],
    },
    {
      label: "ACCOUNT",
      items: [
        { name: "Messages", icon: "message" },
        { name: "My Profile", icon: "user" },
        { name: "Help / How to Use", icon: "help" },
      ],
    },
  ];

  // The bottom button to highlight on phones: the open page itself, or the
  // first tab of its group when the open page has no button of its own.
  const bottomPages = ["Dashboard", "Current Fish Prices", "Submit Suggested Price", "Fair Price Calculator"];
  const openItem = itemFor(menuGroups, activePage);
  const bottomPage = bottomPages.includes(activePage) ? activePage : openItem?.tabs && firstPage(openItem);

  const renderPage = () => {
    switch (activePage) {
      case "Current Fish Prices":
        return <LivePublishedPrices records={publishedPrices} loading={publishedLoading} error={publishedError} municipality={selectedPriceMunicipality} onMunicipalityChange={setSelectedPriceMunicipality} availableMunicipalities={priceMunicipalities} defaultMunicipality={identity.municipality} species={registeredFishSpecies} myFish={myFish} onFishClick={openFish} />;
      case "Price Trends":
        return <PriceTrends registeredSpecies={registeredFishSpecies} myFish={myFish} speciesLoadError={speciesLoadError} records={publishedPrices} loading={publishedLoading} error={publishedError} municipality={selectedPriceMunicipality} onMunicipalityChange={setSelectedPriceMunicipality} availableMunicipalities={priceMunicipalities} defaultMunicipality={identity.municipality} />;
      case "Price Forecast":
        return <Suspense fallback={<div className="panel" style={{ padding: 24 }}>Loading forecast…</div>}><ForecastView species={registeredFishSpecies} municipalities={municipalityOptions.filter((m) => !priceMunicipalities.length || priceMunicipalities.includes(m.name))} defaultMunicipalityId={currentUser?.municipality_id} notify={notify} description="Short-term price estimates to help you decide when to sell." /></Suspense>;
      case "Submit Suggested Price":
        return (
          <SubmitSuggestedPrice
            draft={suggestionDraft}
            startSpeciesId={toolSpeciesId}
            onSpeciesChange={setToolSpeciesId}
            onDraftUsed={() => setSuggestionDraft(null)}
            registeredSpecies={speciesForVendor}
            myFish={myFish}
            records={publishedPrices}
            setMySuggestions={setMySuggestions}
            notify={notify}
          />
        );
      case "My Suggested Prices":
  return (
    <>
      {suggestionsLoading && (
        <p>Loading your suggestions...</p>
      )}

      {suggestionsError && (
        <div className="error-box">
          Unable to load suggestions: {suggestionsError}
        </div>
      )}

      {!suggestionsLoading && !suggestionsError && (
        <MySuggestedPrices
          mySuggestions={mySuggestions}
          setMySuggestions={setMySuggestions}
          notify={notify}
        />
      )}
    </>
  );
      case "Community Average":
        return <CommunityAverage averages={communityAverages} publishedPrices={publishedPrices} loading={communityLoading || publishedLoading} error={communityError || publishedError} municipality={selectedPriceMunicipality} onMunicipalityChange={setSelectedPriceMunicipality} availableMunicipalities={priceMunicipalities} defaultMunicipality={identity.municipality} onRefresh={() => setCommunityRefresh((n) => n + 1)} />;
      // Both tabs are the same component; "Profit Helper" shows its own part.
      case "Fair Price Calculator":
      case "Profit Helper":
        return <FairPriceCalculator view={activePage === "Profit Helper" ? "profit" : "calculator"} speciesId={toolSpeciesId} setSpeciesId={setToolSpeciesId} records={publishedPrices} registeredSpecies={speciesForVendor} myFish={myFish} speciesLoadError={speciesLoadError} loading={publishedLoading} error={publishedError} municipality={selectedPriceMunicipality} onMunicipalityChange={setSelectedPriceMunicipality} availableMunicipalities={priceMunicipalities} defaultMunicipality={identity.municipality} notify={notify}
          onSuggestPrice={(draft) => { setActivePage("Submit Suggested Price"); setSuggestionDraft(draft); }}
          onSuggestionSent={(saved) => { setMySuggestions((prev) => [saved, ...prev]); notify(translate(language, "Your suggested price was sent to the LGU.")); }}
          onOpenSuggestions={() => setActivePage("My Suggested Prices")}
          // The newest suggestion with costs; its usual costs are filled in again.
          lastBatch={mySuggestions.find((s) => s.costDetails)?.costDetails} />;
      case "Export Reports":
        return <ExportReports mySuggestions={mySuggestions} suggestionsLoading={suggestionsLoading} suggestionsError={suggestionsError} records={publishedPrices} loading={publishedLoading} error={publishedError} municipality={selectedPriceMunicipality} onMunicipalityChange={setSelectedPriceMunicipality} availableMunicipalities={priceMunicipalities} defaultMunicipality={identity.municipality} registeredSpecies={registeredFishSpecies} notify={notify} />;
      case "Messages":
        return <Messages />;
      case "Notifications":
        return <Notifications notifications={notifications} dismissedNotifs={dismissedNotifs} setDismissedNotifs={setDismissedNotifs} seen={seenNotifs} markSeen={markNotifsSeen} goTo={setActivePage} />;
      case "My Profile":
        return (
          <AccountProfile account={account} notify={notify} description="Manage your vendor details and see your recent activity.">
            <MyFishCard account={account} species={registeredFishSpecies} notify={notify} />
          </AccountProfile>
        );
      case "Help / How to Use":
        return <HelpPage />;
      default:
        return <LiveVendorDashboard records={publishedPrices} loading={publishedLoading} error={publishedError} municipality={selectedPriceMunicipality} onMunicipalityChange={setSelectedPriceMunicipality} availableMunicipalities={priceMunicipalities} defaultMunicipality={identity.municipality} vendorName={identity.name} goTo={setActivePage} mySuggestions={mySuggestions} species={registeredFishSpecies} myFish={myFish} onFishClick={openFish} announcements={announcements} notify={notify} priceAlerts={priceAlerts} />;
    }
  };

  return (
    <LanguageContext.Provider value={language}>
    <div className="app">

      <aside className={`sidebar${menuOpen ? " open" : ""}`}>
        <div className="brand">
          <div className="brand-icon brand-icon-logo"><BrandMark /></div>
          <div>
            <h2>AquaTimbang</h2>
            <span>Fish Price Transparency</span>
          </div>
        </div>

        <div className="admin-label">{t("FISH VENDOR")}</div>

        <nav>
          {menuGroups.map((group, gi) => (
            <React.Fragment key={group.label}>
              {gi > 0 && <div className="admin-label group-label">{t(group.label)}</div>}
              {group.items.map((item) => (
                <button
                  key={item.name}
                  className={`nav-item ${isActiveItem(item, activePage) ? "active" : ""}`}
                  onClick={() => { setActivePage(firstPage(item)); setMenuOpen(false); }}
                >
                  <span className="nav-icon"><Icon name={item.icon} /></span>
                  <span>{t(item.name)}</span>
                  {item.name === "Messages" && unreadMessages > 0 && (
                    <span className="nav-badge">{unreadMessages}</span>
                  )}
                  {item.name === "Notifications" && unread.length > 0 && (
                    <span className="nav-badge">{unread.length}</span>
                  )}
                </button>
              ))}
            </React.Fragment>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="admin-profile">
            <UserAvatar profile={account.profile} initials={identity.initials} />
            <div>
              <strong>{identity.name}</strong>
              <small>{t("Fish Vendor")}</small>
            </div>
          </div>

          <button className="logout-btn" onClick={onLogout}>{t("↪ Logout")}</button>
          {/* NOTE: display settings (dark theme, text size, contrast) for older users. */}
          <SettingsButton />
        </div>
      </aside>

      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} />}
      <main className="main">
        <header className="topbar">
          <button className="menu-toggle" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}>☰</button>
          <div>
            {/* NOTE: The role title (Fish Vendor) was removed from the top bar on request; the sidebar already shows who is signed in, so only today's date is shown here. */}
            <p>{new Date().toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p>
          </div>

          <div className="topbar-right">
            <label className="language-picker" title={t("Language")}>
              <span aria-hidden="true">🌐</span>
              <select aria-label={t("Language")} value={language} onChange={(e) => setLanguage(e.target.value)} data-no-translate>
                {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </label>
            <AutoTranslate language={language} />
            <NotificationBell count={unread.length} onClick={toggleNotifications} label={t("Notifications")} />
            <div className="top-profile">
              <UserAvatar profile={account.profile} initials={identity.initials} small />
              <div>
                <strong>{identity.name}</strong>
                <span>{t("Fish Vendor")}</span>
              </div>
            </div>
          </div>
        </header>

        <section className="content">
          {activePage === "Dashboard" && <ProfileProgress compact profile={account.profile} onOpen={() => setActivePage("My Profile")} />}
          <PageTabs menuGroups={menuGroups} page={activePage} onSelect={setActivePage} translate={t} />
          {renderPage()}
        </section>
        {/* Phones: the main pages as big buttons at the bottom of the screen. */}
        <nav className="bottom-nav" aria-label={t("Main menu")}>
          {[["home", "Home", "Dashboard"], ["fish", "Prices", "Current Fish Prices"], ["pencil", "Suggest", "Submit Suggested Price"], ["calculator", "Calculator", "Fair Price Calculator"], ["menu", "More", null]].map(([icon, label, page]) => (
            <button key={label} type="button"
              className={page && page === bottomPage ? "active" : ""}
              onClick={() => (page ? setActivePage(page) : setMenuOpen(true))}>
              <span className="bottom-nav-icon" aria-hidden="true"><Icon name={icon} size={20} /></span>{t(label)}
            </button>
          ))}
        </nav>
        <AnnouncementPopup announcements={announcements} />
      </main>

      {fishInfoId && (
        <FishInfoModal
          fish={registeredFishSpecies.find((f) => f.id === fishInfoId) || { id: fishInfoId, name: publishedPrices.find((r) => String(r.fish_species) === fishInfoId)?.fish_name || "" }}
          latest={latestPublishedRows(publishedPrices, selectedPriceMunicipality).find((r) => String(r.fish_species) === fishInfoId)}
          onClose={() => setFishInfoId(null)}
          onCompute={() => { setFishInfoId(null); setActivePage("Fair Price Calculator"); }}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
    </LanguageContext.Provider>
  );
}

// Photo and details of one fish species, opened by tapping its name.
function FishInfoModal({ fish, latest, onClose, onCompute }) {
  const t = useT();
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal fish-info-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="fish-info-title">
        <div className="modal-head fish-info-head">
          <h3 id="fish-info-title">{fish.name || t("Fish Details")}</h3>
          <button className="modal-close" onClick={onClose} aria-label={t("Close")}>✕</button>
        </div>
        <div className="fish-info-body">
          {fish.has_photo ? <FishPicture fish={fish} /> : <div className="fish-picture fish-picture-empty">{t("No photo of this fish yet.")}</div>}
          {fish.scientific_name && <p className="fish-info-sci"><span className="muted-text">{t("Scientific name")}:</span> <em>{fish.scientific_name}</em></p>}
          <p className="fish-info-desc">{fish.description || t("No description yet.")}</p>
          <div className="fish-info-price">
            <span>{t("Latest suggested price")}</span>
            <strong>{latest ? <>{peso(latest.price_per_kg)}<small> / kg</small></> : t("Not available")}</strong>
            {latest && <small>{latest.municipality_name} · {latest.recorded_date}</small>}
          </div>
        </div>
        <div className="button-row fish-info-actions">
          <button className="secondary-btn" onClick={onClose}>{t("Close")}</button>
          <button className="primary-btn" onClick={onCompute}>{t("Compute Price")}</button>
        </div>
      </div>
    </div>
  );
}

// Vendor's list of fish they sell, shown in My Profile.
function MyFishCard({ account, species, notify }) {
  const t = useT();
  const saved = (account.profile?.verification?.species_sold || []).map((fish) => String(fish.id));
  const [chosen, setChosen] = useState(null);
  const [saving, setSaving] = useState(false);
  const current = chosen ?? saved;
  const toggle = (id) => setChosen(current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  const save = async () => {
    setSaving(true);
    try {
      await account.save({ species_sold: current.map(Number) });
      setChosen(null);
      notify(t("Your fish list was saved."));
    } catch (err) {
      notify(err.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="config-card" id="profile-species_sold" tabIndex={-1}>
      <div className="config-header">
        <div className="config-icon green"><Icon name="fish" /></div>
        <div><h3>{t("Fish I Sell")}</h3><p>{t("These appear first on your dashboard.")}</p></div>
      </div>
      {/* NOTE: only the chosen fish are shown, as picture cards; the full list
          (over 100 fish) opens in a searchable dropdown. */}
      <div className="my-fish-picker">
        <label htmlFor="my-fish-select">{t("Add or remove fish")}</label>
        <FishMultiSelect id="my-fish-select" fish={species} selected={current} onToggle={toggle}
          placeholder={t("Select the fish you sell")} listLabel={t("Fish I Sell")} />
        {current.length === 0 && <p className="my-fish-none">{t("No fish chosen yet. Tap the box above to choose.")}</p>}
      </div>
      <button className="primary-btn full-btn" onClick={save} disabled={saving || chosen === null || current.length === 0}>
        {saving ? t("Saving…") : t("Save Fish List")}
      </button>
    </div>
  );
}

const shortDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric" });

function buildVendorNotifications(mySuggestions, publishedPrices = [], announcements = [], priceAlerts = [], t = (text) => text) {
  const notifs = [];
  let id = 1;

  announcements.filter((a) => a.is_active).forEach((a) => {
    notifs.push({ id: `announcement-${a.id}`, key: `announcement-${a.id}`, type: "info", title: `📢 ${a.title}`, detail: a.message, at: a.created_at, announcement: a });
  });

  // NOTE: a fish the vendor sells changed price a lot (see backend/api/price_alerts.py).
  // The key has the date and price, so each change is told once.
  priceAlerts.forEach((a) => {
    const key = `price-change-${a.fish_species}-${a.date}-${a.price}`;
    const up = a.percent > 0;
    const vars = { fish: a.fish_name, pct: Math.abs(a.percent), from: peso(a.from_price), to: peso(a.price), since: shortDate(a.from_date), market: a.market };
    notifs.push({
      id: key, key, type: "warning", page: "Current Fish Prices", at: a.date,
      title: up ? t("▲ {fish} is up {pct}%", vars) : t("▼ {fish} is down {pct}%", vars),
      detail: `${t("From {from} to {to} per kg since {since}.", vars)}${a.market ? ` ${a.market}.` : ""} ${t("Check your selling price.")}`,
    });
  });

  mySuggestions.forEach((s) => {
    // Only the vendors whose suggestions formed a published price are told.
    if (s.publishedPrice !== null && s.publishedPrice !== undefined) {
      notifs.push({
        id: `published-${s.id}-${s.publishedAt}`,
        key: `published-${s.id}-${s.publishedAt}`,
        type: "info",
        page: "My Suggested Prices",
        at: s.publishedAt || s.createdAt,
        title: `Your suggested price for ${s.species} was used`,
        detail: `${s.species} is now published at ${peso(s.publishedPrice)}/kg. You suggested ${peso(s.suggestedPrice)}/kg; other vendors gave the same reason.`,
      });
    }
    if (s.status === "Reviewed" || s.status === "Adopted" || s.status === "Rejected") {
      notifs.push({
        id: id++,
        key: `reviewed-${s.id}-${s.status}`,
        type: s.status === "Rejected" ? "danger" : "info",
        page: "My Suggested Prices",
        at: s.reviewedAt || s.createdAt,
        title: `Your ${s.species} suggestion was marked "${s.status}"`,
        detail: s.lguFeedback || "No additional feedback from the LGU officer.",
      });
    }
  });

  const latest = publishedPrices.reduce((max, r) => (r.recorded_date > max ? r.recorded_date : max), "");
  if (latest) {
    notifs.push({
      id: id++, key: `prices-published-${latest}`, type: "info", page: "Current Fish Prices", at: latest,
      title: "Official prices are published",
      detail: `Latest LGU-validated prices are dated ${latest}.`,
    });
  }

  return notifs;
}

/* ================================================================
   PRICE TRENDS (past)
   ================================================================ */

// The newest of several price rows (e.g. one per market).
const newestPrice = (rows) =>
  rows.reduce((best, r) => (!best || String(r.recorded_date) > String(best.recorded_date) ? r : best), null);

/*
 * NOTE: FishFeature: one wide panel with the fish's name, its latest official
 * price and the choices (children) on the left, and a large photo on the
 * right (theme.css sets the sides). Used by Price Trends and the calculator tabs, so the photo is easy
 * to see and the space is used.
 */
function FishFeature({ fish, myFish = [], latest, t, children }) {
  return (
    <div className="panel fish-feature">
      <div className="fish-feature-photo"><FishPhotoView fish={fish} /></div>
      <div className="fish-feature-main">
        <div className="fish-feature-head">
          <div>
            <h3>{fish?.name || t("Fish Species")}</h3>
            {fish?.scientific_name && <em>{fish.scientific_name}</em>}
            {fish && myFish.includes(String(fish.id)) && <span className="badge success">{t("Your fish")}</span>}
          </div>
          <div className="fish-feature-price">
            <span>{t("Latest official price")}</span>
            <strong>{latest ? <>{peso(latest.price_per_kg)}<small> / kg</small></> : t("Not available")}</strong>
            {latest && <small>{latest.municipality_name} · {String(latest.recorded_date).slice(0, 10)}</small>}
          </div>
        </div>
        <div className="fish-feature-fields">{children}</div>
        {fish?.photo_credit && <small className="fish-credit">{t("Photo")}: {fish.photo_credit}</small>}
      </div>
    </div>
  );
}

function PriceTrends({ registeredSpecies = [], myFish = [], speciesLoadError = "", records: recentRecords = [], loading: recentLoading, error: recentError, municipality, onMunicipalityChange, availableMunicipalities = [], defaultMunicipality = "" }) {
  const t = useT();
  const [speciesId, setSpeciesId] = useState("");
  const [range, setRange] = useState("30");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  // Which range is really shown: when the chosen one has fewer than two
  // prices for this fish (e.g. only today's price after imported history),
  // the next longer range with enough prices is used, up to all history.
  const speciesOptions = Array.from(new Map([
    ...recentRecords.filter((r) => r.status === "published" || r.status === undefined)
      .map((r) => [String(r.fish_species), { id: String(r.fish_species), name: r.fish_name || `Species #${r.fish_species}` }]),
    ...registeredSpecies.map((r) => [String(r.id), { ...r, id: String(r.id) }]),
  ]).values()).sort((a, b) => Number(myFish.includes(b.id)) - Number(myFish.includes(a.id)) || a.name.localeCompare(b.name));
  const selectedSpecies = speciesOptions.some((s) => s.id === speciesId) ? speciesId : (speciesOptions[0]?.id || "");
  const shownRange = range === "custom" ? "custom" : widenRange(range, (days) => countPricedDays(recentRecords, {
    species: selectedSpecies, municipality, since: daysAgo(days),
  }));
  // Custom dates or "all history" may reach back before the prices already loaded.
  const older = useOlderPublished(range === "custom" ? fromDate : shownRange === "all" ? ALL_HISTORY_FROM : "", range === "custom" ? toDate : "");
  const records = mergeRecords(recentRecords, older.records);
  const loading = recentLoading || older.loading;
  const error = recentError || older.error;

  const speciesName = speciesOptions.find((s) => s.id === selectedSpecies)?.name || "Fish species";
  const latestPrice = newestPrice(latestPublishedRows(records, municipality).filter((r) => String(r.fish_species) === selectedSpecies));
  const today = new Date();
  const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const rangeStart = shownRange === "all" ? "0000-01-01" : daysAgo(Number(shownRange));
  const firstDate = range === "custom" ? fromDate : rangeStart;
  const lastDate = range === "custom" ? toDate : localToday;
  const invalidDates = range === "custom" && (!fromDate || !toDate || fromDate > toDate);

  const filtered = invalidDates ? [] : records.filter((r) => {
    const date = String(r.recorded_date || "").slice(0, 10);
    const price = Number(r.price_per_kg);
    return (r.status === "published" || r.status === undefined)
      && String(r.fish_species) === selectedSpecies
      && (!municipality || String(r.municipality_name || "").toLowerCase() === municipality.toLowerCase())
      && date && date >= firstDate && date <= lastDate
      && Number.isFinite(price) && price > 0;
  });

  // Multiple published records on one day are averaged, not silently discarded.
  const byDate = new Map();
  filtered.forEach((r) => {
    const date = String(r.recorded_date).slice(0, 10);
    const existing = byDate.get(date) || { date, sum: 0, count: 0 };
    existing.sum += Number(r.price_per_kg);
    existing.count += 1;
    byDate.set(date, existing);
  });
  const rows = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({ date: r.date, price: r.sum / r.count, count: r.count }));
  const prices = rows.map((r) => r.price);
  const avg = prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null;
  const high = prices.length ? Math.max(...prices) : null;
  const low = prices.length ? Math.min(...prices) : null;
  const change = rows.length >= 2 ? rows[rows.length - 1].price - rows[0].price : null;

  return (
    <>
      <div className="page-title">
        <div><h2>{t("Price Trends")}</h2><p>Historical LGU-published fish prices from AquaTimbang. No simulated prices.</p></div>
      </div>
      {/* NOTE: one panel: a large photo, and beside it the choices and the latest price. */}
      <FishFeature fish={speciesOptions.find((s) => s.id === selectedSpecies)} myFish={myFish} latest={latestPrice} t={t}>
        <PriceMunicipalitySelector records={records} municipality={municipality} onMunicipalityChange={onMunicipalityChange} availableMunicipalities={availableMunicipalities} defaultMunicipality={defaultMunicipality} />
        <div className="fish-feature-field">
          <label htmlFor="trend-fish">{t("Fish Species")}</label>
          <FishPicker
            id="trend-fish"
            preview={false}
            species={speciesOptions}
            value={selectedSpecies}
            onChange={setSpeciesId}
            myFish={myFish}
            labels={{ empty: t("No fish species registered"), group: t("Fish Species") }}
          />
        </div>
        <div className="fish-feature-field">
          <label htmlFor="trend-range">{t("Date range")}</label>
          <select id="trend-range" value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="7">Last 7 days</option><option value="14">Last 14 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="180">Last 180 days</option><option value="365">Last 12 months</option><option value="all">All history</option><option value="custom">Custom dates</option>
          </select>
          {shownRange !== range && <span className="chart-note" style={{ margin: 0 }}>{t("Not enough prices in this range, so {range} is shown.", { range: RANGE_LABELS[shownRange] })}</span>}
          {range === "custom" && <div className="fish-feature-dates">
            <label>From <input type="date" className="date-input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></label>
            <label>To <input type="date" className="date-input" value={toDate} onChange={(e) => setToDate(e.target.value)} /></label>
          </div>}
        </div>
      </FishFeature>
      {speciesLoadError && <p style={{ color: "#a16207", fontSize: 13, margin: "8px 0" }}>Species registry unavailable ({speciesLoadError}). Showing species found in published prices only.</p>}
      {loading ? <div className="panel" style={{ padding: 24 }}>Loading published price history…</div>
        : error ? <div className="panel" style={{ padding: 24, color: "#b91c1c" }}>Unable to load published prices: {error}</div>
        : invalidDates ? <div className="panel" style={{ padding: 24 }}>Choose a valid start and end date (From must not be after To).</div>
        : !rows.length ? <div className="panel" style={{ padding: 24 }}>No published price history for {speciesName}{municipality ? ` in ${municipality}` : ""} during this date range. Try another municipality or a longer range.</div>
        : <>
          <div className="stats-grid">
            <div className="stat-card"><div className="stat-icon blue">₱</div><div><span>Average Daily Price</span><h2>{peso(avg)}</h2><small>Across {rows.length} recorded day(s)</small></div></div>
            <div className="stat-card"><div className="stat-icon orange">↑</div><div><span>Highest Daily Price</span><h2>{peso(high)}</h2></div></div>
            <div className="stat-card"><div className="stat-icon green">↓</div><div><span>Lowest Daily Price</span><h2>{peso(low)}</h2></div></div>
            <div className="stat-card"><div className="stat-icon purple">↗</div><div><span>First-to-Last Change</span><h2>{change === null ? "—" : `${change > 0 ? "+" : ""}${peso(change)}`}</h2><small>{rows.length < 2 ? "At least two dates required" : "Difference in daily average"}</small></div></div>
          </div>
          <div className="panel">
            <div className="panel-header"><div><h3>{speciesName} — Published Price History</h3><p>{firstDate} to {lastDate} · {filtered.length} published record(s) · {rows.length} day(s)</p></div></div>
            <div style={{ padding: "12px 10px 4px" }}>
              <Suspense fallback={<p className="chart-note">Loading chart…</p>}>
                <TrendChart rows={rows} label={speciesName} />
              </Suspense>
              <p className="chart-note" style={{ textAlign: "center" }}>{t("Hover or tap a point to see that day's price.")}</p>
            </div>
            <div style={{ overflowX: "auto", marginTop: 16 }}><PagedTable><thead><tr><th>DATE</th><th>AVERAGE PRICE / KG</th><th>PUBLISHED RECORDS</th></tr></thead><tbody>
              {rows.slice().reverse().map((r) => <tr key={r.date}><td>{r.date}</td><td><strong>{peso(r.price)}</strong></td><td>{r.count}</td></tr>)}
            </tbody></PagedTable></div>
          </div>
        </>}
    </>
  );
}

/* ================================================================
   SUBMIT SUGGESTED PRICE
   ================================================================ */

function SubmitSuggestedPrice({
  // Filled in when the vendor came from the Profit Helper's
  // "Change it first" button (cost per kg + fair markup).
  draft = null,
  onDraftUsed,
  startSpeciesId = "",
  onSpeciesChange,
  registeredSpecies = [],
  myFish = [],
  records = [],
  setMySuggestions,
  notify,
}) {
  const t = useT();
  const [speciesId, setSpeciesId] = useState(String(draft?.speciesId || startSpeciesId || ""));
  const [price, setPrice] = useState(draft?.price ? Number(draft.price).toFixed(2) : "");
  const [reason, setReason] = useState(draft?.reason || "");
  const [comment, setComment] = useState(draft?.comment || "");
  // Remember (for the note below) that this form was filled from the Profit
  // Helper, then let the vendor page forget the draft.
  const [fromProfitHelper] = useState(Boolean(draft));
  useEffect(() => { if (draft) onDraftUsed?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Suggestions are filed for the vendor's assigned municipality.
  let savedUser = null;
  try { savedUser = JSON.parse(localStorage.getItem("user") || "null"); } catch { /* ignore invalid storage */ }
  const municipalityId = savedUser?.municipality_id;

  // One choice per fish: spellings of the same fish ("Anduhaw", "Anduhao")
  // are merged into "Anduhaw (Anduhao)", kept on the name with the most prices.
  const priceTotals = records.reduce((all, r) => {
    const key = String(r.fish_species); all[key] = (all[key] || 0) + 1; return all;
  }, {});
  const fishChoices = mergeSameFish(registeredSpecies.filter((f) => !isNonFish(f.name)), { priceCount: (id) => priceTotals[id] || 0, myFish });
  const selectedSpecies = fishChoices.find((s) => s.id === speciesId || s.ids.includes(String(speciesId)));
  const selectedIds = selectedSpecies ? selectedSpecies.ids : [String(speciesId)];

  // Default to the first fish once the list loads.
  useEffect(() => {
    if (!speciesId && fishChoices.length) setSpeciesId(fishChoices[0].id);
  }, [fishChoices.length, speciesId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Latest published price for this fish (any of its spellings) in the vendor's municipality.
  const latest = records
    .filter((r) => selectedIds.includes(String(r.fish_species)) && String(r.municipality) === String(municipalityId))
    .reduce((best, r) => (!best || r.recorded_date > best.recorded_date ? r : best), null);
  const officialNow = latest ? Number(latest.price_per_kg) : null;

  // NOTE: Price guide beside the form: the official prices of this fish in the
  // vendor's municipality over the last 30 days.
  //   average = sum of the prices / how many prices
  const guide = records
    .filter((r) => selectedIds.includes(String(r.fish_species)) && String(r.municipality) === String(municipalityId)
      && String(r.recorded_date) >= daysAgo(30) && Number(r.price_per_kg) > 0)
    .map((r) => Number(r.price_per_kg));
  const guideStats = guide.length
    ? { low: Math.min(...guide), high: Math.max(...guide), avg: guide.reduce((a, b) => a + b, 0) / guide.length }
    : null;

  const parsed = Number(price);
  const valid =
    price.trim() !== "" &&
    Number.isFinite(parsed) &&
    parsed > 0;

  const diffPct =
    valid && officialNow > 0
      ? ((parsed - officialNow) / officialNow) * 100
      : 0;

  const bigDiff =
    valid &&
    officialNow > 0 &&
    Math.abs(diffPct) > 15;

  const submit = async () => {
    if (submitting) return;

    if (!valid) {
      notify("Enter a valid suggested price first.");
      return;
    }

    if (!selectedSpecies) {
      notify("Select a fish species first.");
      return;
    }

    if (!reason) {
      setError(t("Choose the reason for your suggested price."));
      return;
    }
    if (reason === "other" && comment.trim().length < 10) {
      setError(t("Explain your reason in a few words (at least 10 characters)."));
      return;
    }

    if (municipalityId === null || municipalityId === undefined) {
      setError("Your account has no assigned municipality. Please contact the administrator.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const savedSuggestion = await createVendorSuggestion({
        fish_species: Number(selectedSpecies.id),
        municipality: municipalityId,
        suggested_price: parsed.toFixed(2),
        reason_category: reason,
        comment: comment.trim(),
      });

      // Only update the UI after Django confirms the save.
      setMySuggestions((prev) => [
        savedSuggestion,
        ...prev,
      ]);

      notify(t("Suggested price submitted. It is combined with other vendors' suggestions and the price history."));

      setPrice("");
      setComment("");
      setReason("");
    } catch (err) {
      const message =
        err.message || "Unable to submit suggested price.";

      setError(message);
      notify(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="page-title">
        <div>
          <h2>{t("Submit Suggested Price")}</h2>
          <p>{t("Think the price doesn't match what you're seeing at the market? Suggest a price and tell us why. When most vendors give the same reason, their prices are used for the next published price.")}</p>
        </div>
      </div>

      <div className="config-grid suggest-grid">
        <div className="config-card">
          <div className="config-header">
            <div className="config-icon blue">✎</div>
            <div>
              <h3>{t("New Suggestion")}</h3>
              <p>{t("Your reason is grouped with other vendors' reasons.")}</p>
            </div>
          </div>

          <div className="form-group">
            <label>{t("Fish Species")}</label>
            <FishPicker
              species={fishChoices}
              value={speciesId}
              onChange={(id) => { setSpeciesId(id); onSpeciesChange?.(id); }}
              myFish={myFish}
              preview={false}
              disabled={submitting}
              labels={{ empty: t("No fish species registered"), noPhoto: t("No photo yet"), yours: t("Your fish"), group: t("Fish Species") }}
            />
          </div>

          <div className="form-group">
            <label>{t("Current Suggested Price")}</label>
            <div className="locked-field">
              {officialNow !== null ? peso(officialNow) : t("Not available")}
              {officialNow !== null && (
                <span className="badge success">
                  {t("LGU Validated")}
                </span>
              )}
            </div>
          </div>

          {fromProfitHelper && (
            <div className="info-box">
              {t("From your Profit Helper: your cost per kg plus a fair markup. Check the price, choose a reason, then submit.")}
            </div>
          )}

          <div className="form-group">
            <label>{t("Your Suggested Price per KG")}</label>
            <div className="input-with-unit">
              <span>₱</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={price}
                placeholder="0.00"
                onChange={(e) => setPrice(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          {bigDiff && (
            <div className="warn-box">
              {t(diffPct > 0
                ? "⚠ This is {pct}% above the current suggested price. Adding a comment helps the LGU officer understand why."
                : "⚠ This is {pct}% below the current suggested price. Adding a comment helps the LGU officer understand why.",
              { pct: Math.abs(diffPct).toFixed(0) })}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="suggest-reason">{t("Reason for this price")}</label>
            <select id="suggest-reason" value={reason} onChange={(e) => setReason(e.target.value)} disabled={submitting}>
              <option value="">{t("Choose a reason")}</option>
              {SUGGESTION_REASONS.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="suggest-comment">{reason === "other" ? t("Explain your reason") : t("Comment (optional)")}</label>
            <textarea
              id="suggest-comment"
              rows={3}
              value={comment}
              placeholder={t("e.g. Mahal ang krudo karon, gamay ra ang nakapalaot")}
              onChange={(e) => setComment(e.target.value)}
              disabled={submitting}
            />
            <small className="field-help">{t("You can write in English, Filipino, or Cebuano.")}</small>
          </div>

          <div className="info-box suggest-how">
            {t("How it is used: the system groups the reasons of all vendors. When enough vendors suggest (set by the Administrator) and most of them give the same reason, their median price moves the next price published by the LGU, together with the price history.")}
          </div>

          {error && (
            <div className="warn-box" role="alert">
              {error}
            </div>
          )}

          <button
            className="primary-btn full-btn"
            onClick={submit}
            disabled={submitting || !valid}
          >
            {submitting ? t("Submitting...") : t("Submit Suggestion")}
          </button>
        </div>

        <aside className="suggest-side">
          <div className="config-card suggest-photo">
            <FishPhotoView fish={selectedSpecies} />
            <div className="suggest-fish">
              <h3>{selectedSpecies?.name || t("Fish Species")}</h3>
              {selectedSpecies?.scientific_name && <em>{selectedSpecies.scientific_name}</em>}
              {selectedSpecies && myFish.includes(String(selectedSpecies.id)) && <span className="badge success">{t("Your fish")}</span>}
              {selectedSpecies?.photo_credit && <small className="fish-credit">{t("Photo")}: {selectedSpecies.photo_credit}</small>}
            </div>
          </div>

          <div className="config-card price-guide">
            <h3>{t("Price guide")}</h3>
            <p>{t("Official prices of this fish in your municipality, last 30 days.")}</p>
            {guideStats ? (
              <dl>
                <div><dt>{t("Lowest")}</dt><dd>{peso(guideStats.low)}</dd></div>
                <div className="avg"><dt>{t("Average")}</dt><dd>{peso(guideStats.avg)}</dd></div>
                <div><dt>{t("Highest")}</dt><dd>{peso(guideStats.high)}</dd></div>
              </dl>
            ) : <p className="price-guide-empty">{t("No official price in the last 30 days.")}</p>}
            {valid && officialNow > 0 && (
              <p className="price-guide-yours">
                {t("Your price")}: <strong>{peso(parsed)}</strong> <span>({diffPct >= 0 ? "+" : "−"}{Math.abs(diffPct).toFixed(1)}% {t("compared with the current price")})</span>
              </p>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}

/* ================================================================
   MY SUGGESTED PRICES
   ================================================================ */

function MySuggestedPrices({ mySuggestions, setMySuggestions, notify }) {
  const t = useT();
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState({ price: "", comment: "" });
  const [busyId, setBusyId] = useState(null);

  const statusClass = (s) => {
    if (s === "Adopted") return "success";
    if (s === "Rejected") return "deleted";
    if (s === "Reviewed") return "approved";
    if (s === "Withdrawn") return "inactive";
    return "pending";
  };

  const replace = (updated) =>
    setMySuggestions((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));

  const startEdit = (s) => {
    setEditingId(s.id);
    setDraft({ price: String(s.suggestedPrice), comment: s.comment });
  };

  const saveEdit = async (s) => {
    const price = Number(draft.price);
    if (!Number.isFinite(price) || price <= 0) {
      notify(t("Enter a price greater than zero."));
      return;
    }
    setBusyId(s.id);
    try {
      replace(await updateVendorSuggestion(s.id, { suggested_price: price.toFixed(2), comment: draft.comment.trim() }));
      setEditingId(null);
      notify(t("Suggestion updated."));
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const withdraw = async (s) => {
    if (!await askConfirm(t("Withdraw your {fish} suggestion? The LGU will no longer review it.", { fish: s.species }), { confirmLabel: t("Withdraw"), cancelLabel: t("Cancel"), danger: true, title: t("Please confirm") })) return;
    setBusyId(s.id);
    try {
      replace(await withdrawVendorSuggestion(s.id));
      notify(t("Suggestion withdrawn."));
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="page-title">
        <div>
          <h2>{t("My Suggested Prices")}</h2>
          <p>{t("Track the status of every price you've suggested to the LGU.")}</p>
        </div>
      </div>

      <div className="panel" style={{ overflowX: "auto" }}>
        <PagedTable>
          <thead>
            <tr>
              <th>{t("DATE")}</th>
              <th>{t("SPECIES")}</th>
              <th>{t("SUGGESTED PRICE")}</th>
              <th>{t("COMMENT")}</th>
              <th>{t("STATUS")}</th>
              <th>{t("LGU FEEDBACK")}</th>
              <th>{t("ACTIONS")}</th>
            </tr>
          </thead>
          <tbody>
            {mySuggestions.length === 0 ? (
              <tr><td colSpan="7" className="empty-row">{t("You haven't submitted any suggestions yet.")}</td></tr>
            ) : (
              mySuggestions.map((s) => {
                const editing = editingId === s.id;
                return (
                  <tr key={s.id}>
                    <td>{s.date}</td>
                    <td><strong>{s.species}</strong></td>
                    <td>
                      {editing ? (
                        <input
                          className="inline-input"
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={draft.price}
                          onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value }))}
                          aria-label={t("Your Suggested Price per KG")}
                          style={{ width: 110 }}
                        />
                      ) : (
                        <strong>{peso(s.suggestedPrice)}</strong>
                      )}
                    </td>
                    <td>
                      {editing ? (
                        <input
                          className="inline-input"
                          value={draft.comment}
                          maxLength={1000}
                          onChange={(e) => setDraft((d) => ({ ...d, comment: e.target.value }))}
                          placeholder={t("Explain the market conditions or price difference")}
                        />
                      ) : (
                        <>
                          {s.reasonCategory && <span className="badge pending" style={{ marginRight: 6 }}>{t(reasonLabel(s.reasonCategory))}</span>}
                          {s.comment || (!s.reasonCategory && <span className="muted-text">—</span>)}
                          <CostDetails details={s.costDetails} price={s.suggestedPrice} t={t} />
                        </>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${statusClass(s.status)}`}>{t(s.status)}</span>
                      {s.publishedPrice !== null && s.publishedPrice !== undefined && (
                        <span className="badge success" style={{ display: "inline-block", marginTop: 4 }}>{t("Used")}: {peso(s.publishedPrice)}</span>
                      )}
                    </td>
                    <td>{s.lguFeedback || <span className="muted-text">—</span>}</td>
                    <td>
                      {s.status !== "Submitted" ? (
                        <span className="muted-text">—</span>
                      ) : editing ? (
                        <div className="action-icons">
                          <button title={t("Save")} onClick={() => saveEdit(s)} disabled={busyId === s.id}>✔</button>
                          <button title={t("Cancel")} onClick={() => setEditingId(null)} disabled={busyId === s.id}>✕</button>
                        </div>
                      ) : (
                        <div className="action-icons">
                          <button title={t("Edit")} onClick={() => startEdit(s)} disabled={busyId === s.id}>✎</button>
                          <button title={t("Withdraw")} onClick={() => withdraw(s)} disabled={busyId === s.id}>↩</button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </PagedTable>
        <p className="chart-note" style={{ padding: "0 16px 12px" }}>{t("You can edit or withdraw a suggestion until the LGU reviews it.")}</p>
      </div>
    </>
  );
}

/* ================================================================
   COMMUNITY AVERAGE
   ================================================================ */

function CommunityAverage({ averages = [], publishedPrices = [], loading, error, municipality, onMunicipalityChange, availableMunicipalities = [], defaultMunicipality = "", onRefresh }) {
  const t = useT();
  const [speciesId, setSpeciesId] = useState("");
  const options = [...new Map(averages.map((row) => [String(row.fish_species), { id: String(row.fish_species), name: row.fish_name }])).values()]
    .sort((a, b) => a.name.localeCompare(b.name));
  const rows = averages.filter((row) =>
    (!municipality || String(row.municipality_name).trim().toLowerCase() === municipality.trim().toLowerCase()) &&
    (!speciesId || String(row.fish_species) === speciesId)
  );
  const latestOfficial = (row) => publishedPrices.filter((p) =>
    String(p.fish_species) === String(row.fish_species) &&
    String(p.municipality_name || "").trim().toLowerCase() === String(row.municipality_name || "").trim().toLowerCase() &&
    (p.status === "published" || p.status === undefined)
  ).sort((a, b) => String(b.recorded_date).localeCompare(String(a.recorded_date)) || Number(b.id || 0) - Number(a.id || 0))[0];
  return (
    <>
      <div className="page-title"><div><h2>{t("Community Average")}</h2>
        <p>Prices suggested by vendors in the last 30 days, grouped by municipality and fish, with the reason most of them gave. Vendor names are never shown.</p>
      </div></div>
      <div className="notice"><div className="notice-icon">!</div><div>
        <strong>Community price — not the official LGU price</strong>
        <p>Withdrawn and rejected suggestions are not counted. When enough vendors suggest a price and most give the same reason, their prices are used for the next published price.</p>
      </div></div>
      <PriceMunicipalitySelector records={publishedPrices} municipality={municipality} onMunicipalityChange={onMunicipalityChange} availableMunicipalities={availableMunicipalities} defaultMunicipality={defaultMunicipality} />
      <div className="panel" style={{ padding: 18, marginBottom: 16, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <label htmlFor="community-species">Fish species</label>
        <select id="community-species" value={speciesId} onChange={(e) => setSpeciesId(e.target.value)}>
          <option value="">All fish species</option>
          {options.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button type="button" className="secondary-btn" onClick={onRefresh}>↻ Refresh averages</button>
      </div>
      {loading ? <div className="panel" style={{ padding: 20 }}>Loading community averages...</div> :
       error ? <div className="panel" style={{ padding: 20, color: "#b91c1c" }}>Unable to load community averages: {error}</div> :
       <div className="panel" style={{ overflowX: "auto" }}>
        <PagedTable><thead><tr>
          <th>MUNICIPALITY</th><th>SPECIES</th><th>LATEST OFFICIAL PRICE / KG</th>
          <th>COMMUNITY AVERAGE / KG</th><th>DIFFERENCE</th><th>VENDORS</th><th>MAIN REASON</th>
        </tr></thead><tbody>
          {rows.length === 0 ? <tr><td colSpan={7}>No vendor suggestions in the last 30 days for these filters.</td></tr> :
            rows.map((row) => {
              const official = latestOfficial(row);
              const officialPrice = official ? Number(official.price_per_kg) : null;
              const average = Number(row.average_price);
              const difference = officialPrice !== null ? average - officialPrice : null;
              return <tr key={`${row.municipality_id}-${row.fish_species}`}>
                <td>{row.municipality_name}</td><td><strong>{row.fish_name}</strong></td>
                <td>{officialPrice === null ? "Not published" : peso(officialPrice)}</td>
                <td>{peso(average)}</td>
                <td className={difference === null ? "" : difference > 0 ? "up" : difference < 0 ? "down" : ""}>
                  {difference === null ? "—" : `${difference > 0 ? "+" : difference < 0 ? "−" : ""}${peso(Math.abs(difference))}`}
                </td>
                <td>{row.vendor_count} <small className="muted-text">({row.submission_count} {row.submission_count === 1 ? "price" : "prices"})</small></td>
                <td>{row.main_reason}{row.main_reason_share ? <small className="muted-text"> · {Math.round(row.main_reason_share * 100)}%</small> : null}</td>
              </tr>;
            })}
        </tbody></PagedTable>
      </div>}
    </>
  );
}

/* ================================================================
   FAIR PRICE CALCULATOR
   ================================================================ */

// NOTE: view = "calculator" shows Weight x Price; view = "profit" shows the
// Profit Helper and the end-of-day record. They were one long page before.
function FairPriceCalculator({ view = "calculator", speciesId, setSpeciesId, records = [], registeredSpecies = [], myFish = [], speciesLoadError = "", loading, error, municipality, onMunicipalityChange, availableMunicipalities = [], defaultMunicipality = "", notify, onSuggestPrice, onSuggestionSent, onOpenSuggestions, lastBatch }) {
  const t = useT();
  const [weight, setWeight] = useState("");
  // Goes up when an end-of-day record is saved, so the Profit Helper
  // re-computes the expected unsold %.
  const [leftoverVersion, setLeftoverVersion] = useState(0);
  // Goes up when the server remembered today's batch, so the end-of-day record asks only for the kilos left.
  const [batchVersion, setBatchVersion] = useState(0);
  // Calculations saved in the database (WeightEntries, Table 20).
  const [history, setHistory] = useState([]);
  const [historyError, setHistoryError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE_URL}/weight-entries/`, { headers: { Authorization: `Token ${localStorage.getItem("authToken")}` } })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || "Could not load your saved calculations.");
        if (!cancelled) setHistory(data);
      })
      .catch((err) => { if (!cancelled) setHistoryError(err.message); });
    return () => { cancelled = true; };
  }, []);

  const speciesOptions = Array.from(new Map([
    ...records.filter((r) => r.status === "published" || r.status === undefined)
      .map((r) => [String(r.fish_species), { id: String(r.fish_species), name: r.fish_name || `Species #${r.fish_species}` }]),
    ...registeredSpecies.map((r) => [String(r.id), { ...r, id: String(r.id) }]),
  ]).values()).sort((a, b) => Number(myFish.includes(b.id)) - Number(myFish.includes(a.id)) || a.name.localeCompare(b.name));
  const selectedSpecies = speciesOptions.some((s) => s.id === speciesId) ? speciesId : (speciesOptions[0]?.id || "");

  const speciesName = speciesOptions.find((s) => s.id === selectedSpecies)?.name || "Fish species";

  // Never combine different municipalities into a single official unit price.
  const published = (records || []).filter((r) =>
    (r.status === "published" || r.status === undefined) &&
    String(r.fish_species) === selectedSpecies &&
    (!municipality || String(r.municipality_name || "").trim().toLowerCase() === municipality.trim().toLowerCase()) &&
    /^\d{4}-\d{2}-\d{2}/.test(String(r.recorded_date || "")) &&
    Number.isFinite(Number(r.price_per_kg)) && Number(r.price_per_kg) > 0
  );
  const latest = published.slice().sort((a, b) =>
    String(b.recorded_date).localeCompare(String(a.recorded_date)) || Number(b.id || 0) - Number(a.id || 0)
  )[0] || null;
  const unit = municipality && latest ? Number(latest.price_per_kg) : null;
  const parsed = Number(weight);
  const touched = weight.trim() !== "";
  const invalid = touched && (!Number.isFinite(parsed) || parsed <= 0);
  const valid = touched && !invalid && unit !== null && !loading && !error;
  const total = valid ? parsed * unit : null;

  const save = async () => {
    if (!valid || !latest) {
      notify?.("Choose a municipality and species with a published LGU price, then enter a valid weight.");
      return;
    }
    setSaving(true);
    try {
      // The server recomputes the total from the latest published price.
      const response = await fetch(`${API_BASE_URL}/weight-entries/`, {
        method: "POST",
        headers: { Authorization: `Token ${localStorage.getItem("authToken")}`, "Content-Type": "application/json" },
        body: JSON.stringify({ fish_species: latest.fish_species, municipality: latest.municipality, weight_kg: parsed.toFixed(2) }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.message || data?.weight_kg || "Could not save the calculation.");
      setHistory((prev) => [data, ...prev]);
      notify?.(t("Calculation saved to your history."));
    } catch (err) {
      notify?.(err.message);
    } finally {
      setSaving(false);
    }
  };

  const removeEntry = async (entry) => {
    const response = await fetch(`${API_BASE_URL}/weight-entries/${entry.id}/`, {
      method: "DELETE",
      headers: { Authorization: `Token ${localStorage.getItem("authToken")}` },
    });
    if (response.ok) setHistory((prev) => prev.filter((h) => h.id !== entry.id));
    else notify?.("Could not remove the calculation.");
  };

  if (view === "profit") {
    return (
      <>
        <div className="page-title"><div>
          <h2>{t("Profit Helper")}</h2>
          <p>{t("Enter what you paid at the fish port to see your profit and a fair selling price.")}</p>
        </div></div>
        {loading && <div className="panel" style={{ padding: 16, marginBottom: 16 }}>Loading published LGU prices…</div>}
        {error && <div className="panel" style={{ padding: 16, marginBottom: 16, color: "#b91c1c" }}>Unable to load published prices: {error}</div>}
        <FishFeature fish={speciesOptions.find((s) => s.id === selectedSpecies)} myFish={myFish} latest={latest} t={t}>
          <PriceMunicipalitySelector records={records} municipality={municipality} onMunicipalityChange={onMunicipalityChange} availableMunicipalities={availableMunicipalities} defaultMunicipality={defaultMunicipality} />
          <div className="fish-feature-field">
            <label htmlFor="profit-fish">{t("Fish Species")}</label>
            <FishPicker id="profit-fish" preview={false} species={speciesOptions} value={selectedSpecies} onChange={setSpeciesId} myFish={myFish}
              labels={{ empty: t("No fish species registered"), group: t("Fish Species") }} />
          </div>
        </FishFeature>
        <ProfitHelper
          t={t}
          speciesId={selectedSpecies}
          speciesName={speciesName}
          municipalityId={latest?.municipality ? String(latest.municipality) : ""}
          municipality={municipality}
          lguPrice={unit}
          onSuggestPrice={onSuggestPrice}
          onSuggestionSent={onSuggestionSent}
          onOpenSuggestions={onOpenSuggestions}
          lastBatch={lastBatch}
          leftoverVersion={leftoverVersion}
          onBatchSaved={() => setBatchVersion((v) => v + 1)}
        />
        {selectedSpecies && (
          <LeftoverLog key={selectedSpecies} batchVersion={batchVersion} t={t} speciesId={selectedSpecies} speciesName={speciesName} notify={notify}
            onSaved={() => setLeftoverVersion((v) => v + 1)} />
        )}
      </>
    );
  }

  return (
    <>
      <div className="page-title"><div>
        <h2>{t("Fair Price Calculator")}</h2>
        <p>{t("Calculate a reference amount using the latest published LGU fish price.")}</p>
      </div></div>
      <div className="notice"><div className="notice-icon">!</div><div>
        <strong>{t("Reference calculation only")}</strong>
        <p>{t("The amount is based on the latest published LGU price for the selected municipality. Actual transactions may differ.")}</p>
      </div></div>
      <FishFeature fish={speciesOptions.find((s) => s.id === selectedSpecies)} myFish={myFish} latest={latest} t={t}>
        <PriceMunicipalitySelector records={records} municipality={municipality} onMunicipalityChange={onMunicipalityChange} availableMunicipalities={availableMunicipalities} defaultMunicipality={defaultMunicipality} />
        <div className="fish-feature-field">
          <label htmlFor="calc-fish">{t("Fish Species")}</label>
          <FishPicker id="calc-fish" preview={false} species={speciesOptions} value={selectedSpecies} onChange={setSpeciesId} myFish={myFish}
            labels={{ empty: t("No fish species registered"), group: t("Fish Species") }} />
        </div>
        {FISH_SCANNER && (
          <div className="scan-row">
            <ScanFishButton t={t} species={speciesOptions} selectedId={selectedSpecies} onPicked={setSpeciesId} />
            <small>{t("Take a photo of your fish to help build the AquaTimbang fish scanner.")}</small>
          </div>
        )}
      </FishFeature>
      {!municipality && <div className="panel" style={{ padding: 16, marginBottom: 16 }}>{t("Select a specific municipality to calculate a price.")}</div>}
      {speciesLoadError && <p style={{ color: "#a16207", fontSize: 13 }}>Species registry unavailable ({speciesLoadError}). Showing species found in published prices only.</p>}
      {loading && <div className="panel" style={{ padding: 16, marginBottom: 16 }}>Loading published LGU prices…</div>}
      {error && <div className="panel" style={{ padding: 16, marginBottom: 16, color: "#b91c1c" }}>Unable to load published prices: {error}</div>}
      <div className="config-grid">
        <div className="config-card">
          <div className="config-header"><div className="config-icon blue"><Icon name="calculator" /></div><div>
            <h3>{t("Compute Reference Amount")}</h3><p>{t("Weight × latest published price per kilogram")}</p>
          </div></div>
          <div className="form-group"><label htmlFor="calc-weight">{t("Weight in Kilograms")}</label>
            <div className="input-with-unit"><input id="calc-weight" type="number" value={weight} min="0.01" step="0.01" placeholder="0.00" onChange={(e) => setWeight(e.target.value)} /><span>kg</span></div>
          </div>
          {invalid && <div className="error-box">{t("Please enter a weight greater than zero.")}</div>}
          <div className="form-group"><label>{t("Latest Published LGU Price per KG")}</label>
            <div className="locked-field">{unit === null ? t("Not available") : peso(unit)} {unit !== null && <span className="badge success">{t("Published")}</span>}</div>
            {unit !== null && <p style={{ marginTop: 8, fontSize: 13, color: "#64748b" }}>Municipality: {municipality} · Recorded: {String(latest.recorded_date).slice(0, 10)}</p>}
            {!loading && !error && municipality && unit === null && <p style={{ marginTop: 8, fontSize: 13, color: "#9a3412" }}>{t("No published price for {fish} in {place}. Try another species or municipality.", { fish: speciesName, place: municipality })} {t("No LGU price yet? The Profit Helper can compute a fair price from your own costs.")}</p>}
          </div>
        </div>
        <div className="config-card">
          <div className="config-header"><div className="config-icon green">₱</div><div><h3>{t("Computation Result")}</h3><p>{t("Reference amount for the selected weight")}</p></div></div>
          <div className="big-result"><span>{t("REFERENCE AMOUNT")}</span>
            <strong>{total === null ? "—" : peso(total)}</strong>
            <small>{valid ? `${parsed} kg × ${peso(unit)} per kg` : t("Select a published price and enter a valid weight")}</small>
          </div>
          <div className="button-row"><button className="secondary-btn" onClick={() => setWeight("")}>{t("Clear")}</button>
            <button className="primary-btn" onClick={save} disabled={!valid || saving}>{saving ? t("Saving…") : t("Save to History")}</button></div>
          <div className="mini-head">{t("My Saved Calculations")}</div>
          {historyError && <div className="error-box">{historyError}</div>}
          {!historyError && history.length === 0 && <p style={{ fontSize: 13, color: "#64748b" }}>{t("Saved calculations appear here, so you can look back at your pricing.")}</p>}
          <div className="breakdown">{history.slice(0, 20).map((h) => <div className="breakdown-row" key={h.id}>
            <span>
              {h.fish_name} · {h.municipality_name} · {Number(h.weight_kg)} kg × {peso(h.price_per_kg)}
              <small style={{ display: "block", color: "#64748b" }}>Saved {new Date(h.created_at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}{h.price_date ? ` · price of ${h.price_date}` : ""}</small>
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <strong>{peso(h.computed_price)}</strong>
              <button className="secondary-btn" style={{ padding: "2px 8px" }} title="Remove" aria-label={`Remove ${h.fish_name} calculation`} onClick={() => removeEntry(h)}>✕</button>
            </span>
          </div>)}</div>
        </div>
      </div>
    </>
  );
}

/* ================================================================
   EXPORT REPORTS
   ================================================================ */

function ExportReports(props) {
  const t = useT();
  return <ExportReportsPage {...props} title={t("Export Reports")} />;
}

function ExportReportsPage({ title, mySuggestions = [], suggestionsLoading, suggestionsError, records: recentRecords = [], loading: recentLoading, error: recentError, municipality, onMunicipalityChange, availableMunicipalities = [], defaultMunicipality = "", registeredSpecies = [], notify }) {
  const t = useT();
  const [reportType, setReportType] = useState("Published LGU Price History");
  const [speciesId, setSpeciesId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const older = useOlderPublished(fromDate, toDate);
  const records = mergeRecords(recentRecords, older.records);
  const loading = recentLoading || older.loading;
  const error = recentError || older.error;

  const speciesOptions = [...new Map([
    ...registeredSpecies.map((s) => [String(s.id), { id: String(s.id), name: s.name }]),
    ...records.map((r) => [String(r.fish_species), { id: String(r.fish_species), name: r.fish_name }]),
  ].filter(([, value]) => value.name)).values()].sort((a, b) => a.name.localeCompare(b.name));
  const invalidDates = Boolean(fromDate && toDate && fromDate > toDate);
  const isOfficial = reportType === "Published LGU Price History";
  const matchesFilters = (row) => {
    const name = String(row.municipality_name || row.municipalityName || "").trim().toLowerCase();
    const date = String(row.recorded_date || row.date || "").slice(0, 10);
    const fishId = String(row.fish_species ?? row.speciesId ?? "");
    return (!municipality || name === municipality.trim().toLowerCase()) &&
      (!speciesId || fishId === speciesId) &&
      (!fromDate || date >= fromDate) && (!toDate || date <= toDate);
  };
  const filteredOfficial = records.filter((r) =>
    (r.status === "published" || r.status === undefined) && matchesFilters(r)
  ).sort((a, b) => String(a.recorded_date).localeCompare(String(b.recorded_date)) || Number(a.id) - Number(b.id));
  const filteredSuggestions = mySuggestions.filter(matchesFilters).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const selectedRows = isOfficial ? filteredOfficial : filteredSuggestions;
  const busy = isOfficial ? loading : suggestionsLoading;
  const loadError = isOfficial ? error : suggestionsError;

  // Formatted Excel file: prices as numbers with ₱, dates as dates.
  const exportCSV = async () => {
    if (busy || loadError || invalidDates || selectedRows.length === 0) return;
    const columns = isOfficial
      ? [t("Recorded Date"), t("Fish Species"), t("Municipality"), t("Market"), t("Price per kg"), t("Source"), t("Published At")]
      : [t("Submitted Date"), t("Fish Species"), t("Municipality"), t("Suggested Price per kg"), t("Status"), t("Comment"), t("LGU Feedback")];
    const data = isOfficial
      ? filteredOfficial.map((r) => [r.recorded_date, r.fish_name, r.municipality_name, r.market_name || "", r.price_per_kg, r.source, String(r.published_at || "").slice(0, 16).replace("T", " ")])
      : filteredSuggestions.map((s) => [s.date, s.species, s.municipalityName, s.suggestedPrice, s.status, s.comment, s.lguFeedback || s.feedback]);
    await buildXlsx({
      title: isOfficial ? t("Published LGU Prices") : t("My Suggested Prices"),
      columns,
      rows: data,
      filename: `${isOfficial ? "aquatimbang_published_lgu_prices" : "aquatimbang_my_suggestions"}_${new Date().toLocaleDateString("en-CA")}.xlsx`,
      sheetName: isOfficial ? "Published Prices" : "My Suggestions",
    });
    notify(`Exported ${selectedRows.length} ${isOfficial ? "published price" : "suggestion"} record(s) to Excel.`);
  };

  const fieldStyle = { minWidth: 180, maxWidth: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: 8, background: "white" };
  return (
    <>
      <div className="page-title"><div><h2>{title}</h2>
        <p>Download actual AquaTimbang records as formatted Excel files. No simulated prices.</p>
      </div></div>
      <div className="notice"><div className="notice-icon">!</div><div>
        <strong>Published LGU prices and vendor suggestions are separate reports</strong>
        <p>Suggestions are not official LGU prices. Exports reflect records loaded from Django in this session.</p>
      </div></div>
      <div className="panel" style={{ padding: 20 }}>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "end", marginBottom: 18 }}>
          <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Report type
            <select style={fieldStyle} value={reportType} onChange={(e) => setReportType(e.target.value)}>
              <option>Published LGU Price History</option><option>My Suggested Prices</option>
            </select>
          </label>
        </div>
        <PriceMunicipalitySelector records={records} municipality={municipality} onMunicipalityChange={onMunicipalityChange} availableMunicipalities={availableMunicipalities} defaultMunicipality={defaultMunicipality} />
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "end" }}>
          <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Fish species
            <select style={fieldStyle} value={speciesId} onChange={(e) => setSpeciesId(e.target.value)}>
              <option value="">All fish species</option>
              {speciesOptions.map((sp) => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
            </select>
          </label>
          <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Date from
            <input style={fieldStyle} type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Date to
            <input style={fieldStyle} type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
          <button className="secondary-btn" type="button" onClick={() => { setSpeciesId(""); setFromDate(""); setToDate(""); onMunicipalityChange(""); }}>Clear filters</button>
        </div>
        {invalidDates && <p style={{ color: "#b91c1c", marginTop: 14 }}>The start date must be on or before the end date.</p>}
        {busy ? <p style={{ marginTop: 18 }}>Loading records...</p> :
         loadError ? <p style={{ color: "#b91c1c", marginTop: 18 }}>Could not load report data: {loadError}</p> :
         <p style={{ marginTop: 18, color: "#64748b" }}>{selectedRows.length} matching {isOfficial ? "published LGU price" : "your suggestion"} record(s). {selectedRows.length === 0 ? "Adjust your filters to find records." : "Ready to export."}</p>}
        <button className="primary-btn" type="button" onClick={exportCSV} disabled={busy || Boolean(loadError) || invalidDates || selectedRows.length === 0} style={{ marginTop: 12 }}>
          ↓ Export {selectedRows.length} Record(s) to Excel
        </button>
      </div>
    </>
  );
}

/* ================================================================
   NOTIFICATIONS
   ================================================================ */

function Notifications(props) {
  const t = useT();
  return <NotificationList {...props} t={t} title={t("Notifications")} subtitle={t("Updates about your suggestions and today's official prices.")} />;
}

/* ================================================================
   HELP / HOW TO USE
   ================================================================ */

function HelpPage() {
  const t = useT();
  const steps = [
    { title: "Check today's prices", text: "Open Current Fish Prices to see LGU-validated rates for every species before you head to the market." },
    { title: "Compute a fair price", text: "Use the Fair Price Calculator — enter the weight you're selling and it multiplies it by the official rate automatically." },
    { title: "Suggest a correction", text: "If a price looks off, go to Submit Suggested Price. Add a comment explaining why so the LGU officer has context." },
    { title: "Track your suggestions", text: "My Suggested Prices shows the status of everything you've submitted, plus any feedback from the LGU officer." },
    { title: "Compare with other vendors", text: "Community Average shows what other vendors are suggesting, so you can see if your numbers line up." },
    { title: "Watch the forecast", text: "Price Forecast gives you a short-term projection so you can plan ahead for buying or selling." },
  ];

  return (
    <>
      <div className="page-title">
        <div>
          <h2>{t("Help / How to Use")}</h2>
          <p>{t("A quick walkthrough of everything you can do in AquaTimbang.")}</p>
        </div>
      </div>

      <div className="panel">
        {steps.map((s, i) => (
          <div className="activity" key={i}>
            <div className="activity-icon blue-bg">{i + 1}</div>
            <div>
              <strong>{t(s.title)}</strong>
              <p>{t(s.text)}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="notice" style={{ marginTop: 18 }}>
        <div className="notice-icon">?</div>
        <div>
          <strong>{t("Still need help?")}</strong>
          <p>{t("Visit your local LGU office or reach out through the market coordinator for further assistance.")}</p>
        </div>
      </div>
    </>
  );
}


// Database-backed vendor views. Other legacy pages remain unchanged.
function latestPublishedRows(records, municipality) {
  const filtered = (records || []).filter((r) =>
    (!municipality || String(r.municipality_name || "").toLowerCase() === String(municipality).toLowerCase()) &&
    Number(r.price_per_kg) > 0 && r.recorded_date
  );
  const groups = new Map();
  filtered.forEach((r) => {
    // Each market (Pasil, Carbon…) has its own price.
    const key = `${r.fish_species}|${r.municipality}|${r.market || ""}`;
    const old = groups.get(key);
    if (!old || String(r.recorded_date) > String(old.recorded_date) ||
      (r.recorded_date === old.recorded_date && r.id > old.id)) groups.set(key, r);
  });
  return [...groups.values()].sort((a, b) => String(a.fish_name).localeCompare(String(b.fish_name)));
}
function PriceMunicipalitySelector({ records, municipality, onMunicipalityChange, availableMunicipalities = [], defaultMunicipality = "" }) {
  const t = useT();
  // NOTE: the list is worked out in Vendor (active and with prices). The names in the
  // price records are used only when that list could not be loaded.
  const names = availableMunicipalities.length
    ? availableMunicipalities
    : [...(records || []).map((record) => record.municipality_name), defaultMunicipality, municipality];
  const unique = new Map();
  names.forEach((value) => {
    const name = String(value || "").trim();
    if (name && !unique.has(name.toLowerCase())) unique.set(name.toLowerCase(), name);
  });
  const options = [...unique.values()].sort((a, b) => a.localeCompare(b));
  return <div className="municipality-select">
    <label htmlFor="published-municipality">{t("Municipality")}</label>
    <select id="published-municipality" value={municipality} onChange={(e) => onMunicipalityChange(e.target.value)}>
      {options.length !== 1 && <option value="">{t("All municipalities")}</option>}
      {options.map((name) => <option key={name} value={name}>{name}</option>)}
    </select>
  </div>;
}
function PublishedState({ loading, error, records, municipality }) {
  const t = useT();
  if (loading) return <div className="panel" style={{ padding: 24 }}>{t("Loading published prices…")}</div>;
  if (error) return <div className="panel" style={{ padding: 24, color: "#b42318" }}>{t("Could not load official prices: {error}", { error })}</div>;
  if (!latestPublishedRows(records, municipality).length) return <div className="panel" style={{ padding: 24 }}>{t("No published LGU prices are available yet.")}{municipality ? ` (${municipality})` : ""}</div>;
  return null;
}

// A fish name that opens its photo and details.
function FishName({ row, species, myFish, onFishClick }) {
  const t = useT();
  const fish = species.find((f) => String(f.id) === String(row.fish_species)) || { id: row.fish_species, name: row.fish_name };
  return (
    <button type="button" className="fish-link" onClick={() => onFishClick(row.fish_species)}>
      <FishThumb fish={fish} size={32} />
      <strong>{row.fish_name || `Species #${row.fish_species}`}</strong>
      {myFish.includes(String(row.fish_species)) && <span className="badge success">{t("Your fish")}</span>}
    </button>
  );
}
function LivePublishedPrices({ records, loading, error, municipality, onMunicipalityChange, availableMunicipalities, defaultMunicipality, species = [], myFish = [], onFishClick }) {
  const t = useT();
  const rows = latestPublishedRows(records, municipality)
    .sort((a, b) => Number(myFish.includes(String(b.fish_species))) - Number(myFish.includes(String(a.fish_species))));
  return <>
    <div className="page-title"><div><h2>{t("Current Fish Prices")}</h2><p>{t("Latest official LGU prices. Tap a fish to see its photo.")}{municipality ? ` · ${municipality}` : ""}</p></div></div>
    <PriceMunicipalitySelector records={records} municipality={municipality} onMunicipalityChange={onMunicipalityChange} availableMunicipalities={availableMunicipalities} defaultMunicipality={defaultMunicipality} />
    <PublishedState loading={loading} error={error} records={records} municipality={municipality} />
    {!loading && !error && rows.length > 0 && <div className="panel" style={{ overflowX: "auto" }}><PagedTable>
      <thead><tr><th>{t("FISH SPECIES")}</th><th>{t("MUNICIPALITY")}</th><th>{t("OFFICIAL PRICE / KG")}</th><th>{t("RECORDED DATE")}</th><th>{t("STATUS")}</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={`${r.fish_species}-${r.municipality}-${r.market || ""}`}><td><FishName row={r} species={species} myFish={myFish} onFishClick={onFishClick} /></td><td>{r.municipality_name || "—"}{r.market_name ? <small className="market-tag">{r.market_name}</small> : null}</td><td><strong>{peso(r.price_per_kg)}</strong></td><td>{r.recorded_date}</td><td><span className="badge success">{t("Published")}</span></td></tr>)}</tbody>
    </PagedTable></div>}
  </>;
}
function LiveVendorDashboard({ records, loading, error, municipality, onMunicipalityChange, availableMunicipalities, defaultMunicipality, vendorName, goTo, mySuggestions, species = [], myFish = [], onFishClick, announcements = [], notify, priceAlerts = [] }) {
  const t = useT();
  const rows = latestPublishedRows(records, municipality);
  // The vendor's own fish, with the latest price in the selected municipality.
  const myFishRows = myFish.map((id) => ({
    fish: species.find((f) => String(f.id) === id) || { id, name: "" },
    price: rows.find((r) => String(r.fish_species) === id),
    alert: priceAlerts.find((a) => String(a.fish_species) === id),
  })).filter((item) => item.fish.name || item.price);
  const average = rows.length ? rows.reduce((sum, r) => sum + Number(r.price_per_kg), 0) / rows.length : null;
  const pending = mySuggestions.filter((s) => s.status === "Submitted").length;
  return <>
    <div className="welcome-card"><div><span className="eyebrow">{t("FISH VENDOR")}</span><h2>{t("Welcome, {name}!", { name: vendorName.split(" ")[0] })}</h2><p>{t("Official LGU prices for {place}.", { place: municipality || t("all municipalities") })}</p></div><div className="welcome-fish">🐟</div></div>

    <KilosLeftCard t={t} notify={notify} />

    {/* Big picture buttons: the main things a vendor does, one tap each. */}
    <div className="quick-actions" role="navigation" aria-label={t("What do you want to do?")}>
      <h3>{t("What do you want to do?")}</h3>
      <div className="quick-grid">
        {[
          ["fish", "Check fish prices", "See today's price of each fish", "Current Fish Prices"],
          ["pencil", "Suggest a price", "Tell the LGU your price and why", "Submit Suggested Price"],
          ["calculator", "Compute a fair price", "Enter the weight, get the total", "Fair Price Calculator"],
          ["forecast", "See tomorrow's prices", "Price forecast for the coming days", "Price Forecast"],
          ["list", "My suggestions", "See if your price was used", "My Suggested Prices"],
          ["message", "Message the LGU", "Ask your LGU officer", "Messages"],
        ].map(([icon, title, sub, page]) => (
          <button key={page} type="button" className="quick-card" onClick={() => goTo(page)}>
            <span className="quick-icon" aria-hidden="true"><Icon name={icon} size={24} /></span>
            <strong>{t(title)}</strong>
            <small>{t(sub)}</small>
          </button>
        ))}
      </div>
    </div>
    <PriceMunicipalitySelector records={records} municipality={municipality} onMunicipalityChange={onMunicipalityChange} availableMunicipalities={availableMunicipalities} defaultMunicipality={defaultMunicipality} />
    <div className="panel my-fish-panel">
      <div className="panel-header"><div><h3>{t("My Fish Today")}</h3><p>{t("Latest official prices of the fish you sell. Tap a fish to see its photo.")}</p></div></div>
      {myFishRows.length === 0 ? (
        <div className="my-fish-empty">
          <p>{t("You have not chosen the fish you sell. Add them in My Profile.")}</p>
          <button className="secondary-btn" onClick={() => goTo("My Profile")}>{t("Choose My Fish")}</button>
        </div>
      ) : (
        <div className="my-fish-grid">
          {myFishRows.map(({ fish, price, alert }) => (
            <button type="button" key={fish.id} className="my-fish-card" onClick={() => onFishClick(fish.id)}>
              <FishThumb fish={fish} size={56} />
              <span className="my-fish-text">
                <strong>{fish.name || price?.fish_name}</strong>
                <span className="my-fish-price">{price ? `${peso(price.price_per_kg)} / kg` : t("No published price yet")}</span>
                {/* NOTE: shown for 7 days after a big change (price_alerts.py). */}
                {alert && (
                  <span className={`price-change ${alert.percent > 0 ? "up" : "down"}`}>
                    {alert.percent > 0 ? "▲" : "▼"} {t("{pct}% since {since}", { pct: Math.abs(alert.percent), since: shortDate(alert.from_date) })}
                  </span>
                )}
                {price && <small>{t("AS OF")} {price.recorded_date}{municipality ? "" : ` · ${price.municipality_name}`}</small>}
              </span>
            </button>
          ))}
        </div>
      )}
      {/* NOTE: a fish without an LGU price can still be priced: cost per kg x (1 + fair markup). */}
      {!loading && !error && myFishRows.some(({ price }) => !price) && (
        <div className="no-price-help">
          <p>{t("No LGU price yet? The Profit Helper can compute a fair price from your own costs.")}</p>
          <button type="button" className="primary-btn" onClick={() => goTo("Profit Helper")}>{t("Compute my price")}</button>
        </div>
      )}
    </div>
    <div className="config-grid dash-stats">
      <div className="config-card"><h3>{t("Published Species")}</h3><h2>{loading ? "…" : rows.length}</h2></div>
      <div className="config-card"><h3>{t("Average Published Price / KG")}</h3><h2>{loading ? "…" : peso(average)}</h2></div>
      {/* NOTE: opens the vendor's suggestion history. */}
      <button type="button" className="config-card stat-link" onClick={() => goTo("My Suggested Prices")}>
        <h3>{t("My Pending Suggestions")}</h3><h2>{pending}</h2>
        <span className="stat-link-hint">{t("See my suggested prices")} <span aria-hidden="true">→</span></span>
      </button>
    </div>
    <PublishedState loading={loading} error={error} records={records} municipality={municipality} />
    {!loading && !error && rows.length > 0 && <div className="panel" style={{ overflowX: "auto" }}><div className="panel-header"><div><h3>{t("Latest Official Fish Prices")}</h3><p>{t("Only LGU-published records")}</p></div><button className="primary-btn" onClick={() => goTo("Current Fish Prices")}>{t("View All Prices")}</button></div><PagedTable><thead><tr><th>{t("SPECIES")}</th><th>{t("PRICE / KG")}</th><th>{t("AS OF")}</th></tr></thead><tbody>{rows.slice(0, 8).map((r) => <tr key={`${r.fish_species}-${r.municipality}-${r.market || ""}`}><td><FishName row={r} species={species} myFish={myFish} onFishClick={onFishClick} />{r.market_name ? <small className="market-tag">{r.market_name}</small> : null}</td><td><strong>{peso(r.price_per_kg)}</strong></td><td>{r.recorded_date}</td></tr>)}</tbody></PagedTable></div>}
  </>;
}

export default Vendor;