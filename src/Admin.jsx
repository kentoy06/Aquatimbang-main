import { BrandMark } from "./components/BrandLogo.jsx";
import CostDetails from "./components/CostDetails.jsx";
import SettingsButton from "./components/DisplaySettings.jsx";
import Icon from "./components/Icon.jsx";
import { LANGUAGES, useLanguageSetting } from "./i18n/vendor.js";
import AutoTranslate from "./i18n/AutoTranslate.jsx";
import PageTabs, { firstPage, isActiveItem } from "./components/PageTabs.jsx";
import { askConfirm, askText } from "./components/ConfirmDialog.jsx";
import CorrectRecordDialog from "./components/CorrectRecordDialog.jsx";
import { LearnedOutliers } from "./components/PriceInsights.jsx";
import MarketInsights from "./components/MarketInsights.jsx";
import { useRemoveFish } from "./components/RemoveFish.jsx";
import Presence from "./components/Presence.jsx";
import { FishCell, PriceCell, RECORD_DETAIL_KEYS, logRecordParts, useFishLookup } from "./components/AuditRecord.jsx";
import React, { useRef, useState, useEffect, useMemo, useDeferredValue, lazy, Suspense } from "react";
import NotificationList, { useNotificationState } from "./components/NotificationList.jsx";
import Messages, { useUnreadMessages } from "./components/Messages.jsx";
import "./App.css";
import "./Admin.css";
import { API_BASE_URL, apiUrl, authHeaders, fetchAll } from "./api/config.js";
import { fullName as profileName, useMyProfile } from "./api/account.js";
import { listVendorSuggestions } from "./api/vendorSuggestions.js";
import { getForecastHistory, listExternalFactors } from "./api/forecast.js";
import { buildXlsx, describeFilters, exportReport } from "./api/reportExport.js";
import AccountProfile, { ProfileProgress } from "./components/AccountProfile.jsx";
import { NotificationBell, UserAvatar } from "./components/UserAvatar.jsx";
import PriceImport from "./components/PriceImport.jsx";
import { withRecentWindow } from "./api/prices.js";
import ExternalFactorsPage from "./components/ExternalFactorsPage.jsx";
import FishScanReview from "./components/FishScanReview.jsx";
import { FISH_SCANNER } from "./features.js";
import { ApplicantSummary, ApprovalGuidelines, VerificationChecklist, criteriaFor } from "./components/ApplicantReview.jsx";
import { useProtectedImage } from "./api/images.js";
import { FishPhotoPanel, FishPhotoView, FishPicture, FishThumb, uploadSpeciesPhoto } from "./components/FishPhoto.jsx";
import { AnnouncementsManager } from "./components/Announcements.jsx";
import PagedTable from "./components/PagedTable.jsx";
import FishNameField from "./components/FishNameField.jsx";
import SimilarFishNames from "./components/SimilarFishNames.jsx";
import { fishMergeNotifications, useFishMerges } from "./api/fishMerges.js";
import DatabaseBackups from "./components/DatabaseBackups.jsx";
import NeedsAttention from "./components/NeedsAttention.jsx";
import AutoReports from "./components/AutoReports.jsx";
import { autoReportNotifications, useAutoReports } from "./api/autoReports.js";
import NonFishItems from "./components/NonFishItems.jsx";
import SpeciesFilterBar, { sortSpecies } from "./components/SpeciesFilterBar.jsx";
import { OtherNamesField, splitNames } from "./components/FishNameField.jsx";

// Loaded only when the forecast page opens (the chart library is large).
const ForecastView = lazy(() => import("./components/ForecastView.jsx"));


// Read-only audit records supplied by Django. This endpoint enforces role visibility.
// reloadSignal: any value; the logs reload whenever it changes.
function useDjangoActivityLogs(reloadSignal) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const token = localStorage.getItem("authToken");
        if (!token) throw new Error("Please log in again to view activity logs.");
        let next = `${API_BASE_URL}/activity-logs/`;
        const all = [];
        const visited = new Set();
        while (next && !visited.has(next)) {
          visited.add(next);
          const response = await fetch(next, { headers: { Authorization: `Token ${token}` } });
          if (!response.ok) throw new Error(`Unable to load activity logs (HTTP ${response.status}).`);
          const data = await response.json();
          if (Array.isArray(data)) {
            all.push(...data);
            next = null;
          } else if (Array.isArray(data.results)) {
            all.push(...data.results);
            next = data.next ? new URL(data.next, next).href : null;
          } else {
            throw new Error("Unexpected activity logs response.");
          }
        }
        if (!cancelled) setRecords(all);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [refreshKey, reloadSignal]);
  return { records, loading, error, refresh: () => setRefreshKey(k => k + 1) };
}

function formatAuditTimestamp(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}
function formatAuditDetails(details) {
  if (!details || (typeof details === "object" && Object.keys(details).length === 0)) return "—";
  if (typeof details === "string") return details;
  return Object.entries(details).map(([key, value]) => `${key.replaceAll("_", " ")}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`).join(" · ");
}

// Presentation-only helpers; the audit records remain unchanged in Django.
function auditLabel(key) {
  return String(key).replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase());
}
function auditValue(value) {
  if (value === true) return "Active";
  if (value === false) return "Inactive";
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.map(auditValue).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
function auditDetailLines(details) {
  if (!details) return [];
  if (typeof details === "string") return [{ key: "Details", value: details }];
  return Object.entries(details).filter(([key]) => !RECORD_DETAIL_KEYS.includes(key)).flatMap(([key, value]) => {
    if (key === "changes" && value && typeof value === "object" && !Array.isArray(value)) {
      return Object.entries(value).map(([field, change]) => ({
        key: auditLabel(field),
        value: change && typeof change === "object" && ("from" in change || "to" in change)
          ? `${auditValue(change.from)} → ${auditValue(change.to)}` : auditValue(change),
      }));
    }
    return [{ key: auditLabel(key), value: auditValue(value) }];
  });
}
function auditSummary(log) {
  const lines = auditDetailLines(log.details);
  return lines.length ? lines.slice(0, 2).map(item => `${item.key}: ${item.value}`).join(" · ") : "No additional details";
}
function AuditActionBadge({ action }) {
  const type = String(action || "").toLowerCase();
  const palette = type.includes("deactivat") || type.includes("delet") || type.includes("reject")
    ? { bg: "#fff1f2", fg: "#be123c", border: "#fecdd3" }
    : type.includes("activat") || type.includes("creat") || type.includes("approv")
      ? { bg: "#dcfce7", fg: "#166534", border: "#86efac" }
      : { bg: "#e0f2fe", fg: "#075985", border: "#7dd3fc" };
  return <span style={{ display: "inline-block", padding: "5px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: palette.bg, color: palette.fg, border: `1px solid ${palette.border}`, whiteSpace: "nowrap" }}>{auditLabel(action || "Unknown")}</span>;
}
function auditModule(log) {
  const type = String(log.target_type || "").toLowerCase().replaceAll("_", " ");
  if (type.includes("authentication")) return "Authentication";
  if (type.includes("suggestion")) return "Vendor Suggestions";
  if (type.includes("price")) return "Price Records";
  if (type.includes("species") || type.includes("fishspecies")) return "Fish Species";
  if (type.includes("user") || type.includes("profile") || type.includes("account")) return "User Management";
  if (type.includes("municipality") || type.includes("market")) return "Municipality & Market";
  if (type.includes("suggestion")) return "Vendor Suggestions";
  if (type.includes("announcement")) return "System Announcements";
  return log.target_type ? auditLabel(log.target_type) : "Other";
}

function AuditDetailsDialog({ log, onClose }) {
  useEffect(() => {
    if (!log) return;
    const onKey = event => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [log, onClose]);
  if (!log) return null;
  const items = auditDetailLines(log.details);
  const parts = logRecordParts(log);
  return <div role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, zIndex: 99999, background: "rgba(15,23,42,.6)", display: "flex", justifyContent: "center", alignItems: "center", padding: 16 }}>
    <section role="dialog" aria-modal="true" aria-labelledby="audit-detail-heading" style={{ background: "#fff", color: "#172033", borderRadius: 16, width: "min(100%, 560px)", maxHeight: "85vh", overflowY: "auto", boxShadow: "0 20px 65px rgba(0,0,0,.24)", padding: 24 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div><h3 id="audit-detail-heading" style={{ margin: "0 0 10px" }}>Activity Details</h3><AuditActionBadge action={log.action}/></div>
        <button type="button" onClick={onClose} aria-label="Close activity details" style={{ border: "1px solid #d5dce5", borderRadius: 8, background: "#fff", padding: "6px 12px", cursor: "pointer", color: "#172033" }}>✕</button>
      </div>
      <dl style={{ display: "grid", gridTemplateColumns: "minmax(100px, 140px) minmax(0, 1fr)", gap: "12px 16px", marginTop: 24, overflowWrap: "anywhere" }}>
        {[["Date & Time", formatAuditTimestamp(log.created_at)], ["User", log.actor_username || "—"], ["Role", log.actor_role || "—"], ["Module", auditModule(log)], ["Record Type", log.target_type || "—"], ...(parts.fish ? [["Fish", parts.fish], ["Municipality", parts.municipality || "—"], ["Price per kg", parts.price !== null && parts.price !== "" ? `₱${Number(parts.price).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"], ...(parts.date ? [["Price Date", parts.date]] : [])] : [["Affected Record", log.target_name || "—"]]), ...items.map(item => [item.key, item.value])].map(([key, value], index) => <React.Fragment key={`${key}-${index}`}><dt style={{ color: "#64748b", fontWeight: 600 }}>{key}</dt><dd style={{ margin: 0, whiteSpace: "pre-wrap" }}>{value}</dd></React.Fragment>)}
      </dl>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 24 }}><button type="button" className="secondary-btn" onClick={onClose}>Close</button></div>
    </section>
  </div>;
}

async function exportAuditCsv(records, filename) {
  await buildXlsx({
    title: "Activity Logs",
    columns: ["Date & Time", "User", "Role", "Module", "Action", "Affected Record", "Details"],
    rows: records.map((l) => [formatAuditTimestamp(l.created_at), l.actor_username, l.actor_role, auditModule(l), l.action, l.target_name, formatAuditDetails(l.details)]),
    filename,
    sheetName: "Activity Logs",
  });
}

/* ================================================================
   CONSTANTS & DATA ADAPTERS
   ================================================================ */

const peso = (n) => {
  if (n === null || n === undefined || isNaN(n)) return "—";
  return `₱${Number(n).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const mapDatabaseSpecies = (fish) => ({
  id: fish.id,
  name: fish.name,
  scientific: fish.scientific_name || "",
  price_class: fish.price_class || "common",
  priceClassLabel: fish.price_class === "first_class" ? "First-class" : "Common",
  description: fish.description || "",
  status: fish.is_active ? "Active" : "Inactive",
  hasPhoto: Boolean(fish.has_photo),
  photo_credit: fish.photo_credit || "",
  aliases: Array.isArray(fish.aliases) ? fish.aliases.join(", ") : "",
  photoVersion: fish.updated_at || "",
  dateAdded: fish.created_at
    ? new Date(fish.created_at).toLocaleDateString("en-PH")
    : "—",
  createdAt: fish.created_at || "",
});

const fmtDate = (isoStr) => {
  const d = new Date(isoStr + "T00:00:00");
  return d.toLocaleDateString("en-PH", { month: "2-digit", day: "2-digit", year: "numeric" });
};

const PRICE_STATUS_LABELS = {
  draft: "Draft",
  pending: "Pending Review",
  approved: "Approved",
  published: "Published",
  flagged: "Flagged",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

// Django PriceRecord → row shape used by the dashboard tables.
const toPriceRow = (r) => ({
  id: r.id,
  date: r.recorded_date,
  species: r.fish_name,
  speciesId: r.fish_species,
  municipality: r.municipality_name,
  market: r.market_name || "",
  price: Number(r.price_per_kg),
  previousPrice: r.previous_price === null || r.previous_price === undefined ? null : Number(r.previous_price),
  enteredBy: r.recorded_by_name || "—",
  status: PRICE_STATUS_LABELS[r.status] || r.status,
  isCorrection: Boolean(r.is_correction),
  corrections: r.corrections || [],
  createdAt: r.created_at,
});

// Django user (from /auth/users/) → row shape used by the dashboard tables.
const toUserRow = (account) => ({
  id: account.id,
  name: `${account.first_name || ""} ${account.last_name || ""}`.trim() || account.username,
  username: account.username,
  email: account.email,
  role: account.role,
  municipality: account.municipality || "",
  status:
    account.account_status === "rejected"
      ? "Rejected"
      : account.account_status === "pending"
      ? "Pending"
      : account.is_active
      ? "Active"
      : account.archived_at
      ? "Archived"
      : "Inactive",
  lastLogin: account.last_login,
});

// Django activity log → row shape used by reports.
const toLogRow = (log) => ({
  id: log.id,
  date: formatAuditTimestamp(log.created_at),
  user: log.actor_username,
  role: log.actor_role,
  module: auditModule(log),
  action: `${auditLabel(log.action)} ${log.target_name || ""}`.trim(),
});

function generateRecommendations(records) {
  const active = records.filter((r) => r.status !== "Deleted");
  const today = active.length ? active[0].date : null;
  if (!today) return [];

  const weekAgo = new Date(today + "T00:00:00");
  weekAgo.setDate(weekAgo.getDate() - 7);
  const twoWeeksAgo = new Date(today + "T00:00:00");
  twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);

  const avgFor = (species, from, to) => {
    const rows = active.filter(
      (r) => r.species === species && r.date >= from && r.date < to
    );
    if (!rows.length) return null;
    return rows.reduce((s, r) => s + r.price, 0) / rows.length;
  };

  const recs = [];
  [...new Set(active.map((r) => r.species))].forEach((sp) => {
    const thisWeek = avgFor(sp, weekAgo.toISOString().slice(0, 10), today);
    const lastWeek = avgFor(
      sp,
      twoWeeksAgo.toISOString().slice(0, 10),
      weekAgo.toISOString().slice(0, 10)
    );
    if (thisWeek === null || lastWeek === null) return;

    const pct = ((thisWeek - lastWeek) / lastWeek) * 100;

    if (pct >= 5) {
      recs.push({
        species: sp, type: "rising", pct,
        message: `${sp} is up ${pct.toFixed(1)}% this week — worth flagging to vendors and checking for a supply shortage.`,
      });
    } else if (pct <= -5) {
      recs.push({
        species: sp, type: "falling", pct,
        message: `${sp} eased ${Math.abs(pct).toFixed(1)}% this week — a good window for buyers, and worth confirming supply has recovered.`,
      });
    }
  });

  if (recs.length === 0) {
    recs.push({
      species: "All species", type: "stable", pct: 0,
      message: "Prices across all tracked species are stable this week — no unusual movement detected.",
    });
  }

  return recs.slice(0, 3);
}

function suggestionStats(suggestions, species, from, to) {
  const rows = suggestions.filter(
    (s) => (species === "All Species" || s.species === species) && s.date >= from && s.date <= to
  );
  if (!rows.length) {
    return { count: 0, avg: null, min: null, max: null, participants: 0 };
  }
  const prices = rows.map((r) => r.suggestedPrice);
  return {
    count: rows.length,
    avg: prices.reduce((a, b) => a + b, 0) / prices.length,
    min: Math.min(...prices),
    max: Math.max(...prices),
    participants: new Set(rows.map((r) => r.submittedBy)).size,
  };
}

// Newest id in a list, so a "N waiting" notification counts as new only
// when a newer item arrives, not every time the number changes.
const newestId = (items) => items.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);

// Reload the year of prices at most every 5 minutes when switching pages.
const PRICES_FRESH_MS = 5 * 60 * 1000;

function buildNotifications(users, priceRecords, species, municipalities, suggestions) {
  const notifs = [];
  let nid = 1;

  const pending = users.filter((u) => u.status === "Pending");
  if (pending.length > 0) {
    notifs.push({
      id: nid++, key: `admin-registrations:${newestId(pending)}`, type: "warning", page: "User Management",
      title: `${pending.length} pending user registration${pending.length > 1 ? "s" : ""}`,
      detail: pending.map((u) => u.name).join(", "),
    });
  }

  const flagged = priceRecords.filter((r) => r.status === "Flagged");
  if (flagged.length > 0) {
    notifs.push({
      id: nid++, key: `admin-flagged:${newestId(flagged)}`, type: "info", page: "Price Records",
      title: `${flagged.length} flagged price record${flagged.length > 1 ? "s" : ""}`,
      detail: flagged.slice(0, 3).map((r) => `${r.species} · ${r.municipality}`).join(", "),
    });
  }

  const pendingSuggestions = suggestions.filter((s) => s.status === "Submitted");
  if (pendingSuggestions.length > 0) {
    notifs.push({
      id: nid++, key: `admin-suggestions:${newestId(pendingSuggestions)}`, type: "info", page: "Vendor Suggestions",
      title: `${pendingSuggestions.length} vendor suggested price${pendingSuggestions.length > 1 ? "s" : ""} submitted`,
      detail: pendingSuggestions.slice(0, 3).map((s) => s.species).join(", "),
    });
  }

  return notifs;
}


// "March 4, 1990 (36 years old)" for the reviewer.
function formatBirthDate(iso) {
  if (!iso) return "Not provided";
  const born = new Date(`${iso}T00:00:00`);
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  if (now < new Date(now.getFullYear(), born.getMonth(), born.getDate())) age -= 1;
  return `${born.toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric" })} (${age} years old)`;
}
const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : "");

/* ================================================================
   ROOT ADMIN COMPONENT
   ================================================================ */

function Admin({ onLogout }) {
  // Phones: the menu slides in from the left.
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePage, setActivePage] = useState("Dashboard");
  // NOTE: the tab a "Needs your attention" item opens. Forgotten when the
  // admin leaves that page, so the side menu opens the usual first tab.
  const [startAt, setStartAt] = useState(null);
  const openAt = (page, tab) => { setStartAt(tab ? { page, tab } : null); setActivePage(page); };
  const startTab = startAt?.page === activePage ? startAt.tab : undefined;
  useEffect(() => { setStartAt((s) => (s && s.page !== activePage ? null : s)); }, [activePage]);
  const [toast, setToast] = useState("");

  // Tracks whether user accounts are loading from Django.
  const [usersLoading, setUsersLoading] = useState(false);

    // Pending registrations retrieved from Django.
  const [pendingRegistrations, setPendingRegistrations] = useState([]);

  // Stores registered users retrieved from Django.
  const [databaseUsers, setDatabaseUsers] = useState([]);

  // Tracks loading and errors for registered users.
  const [databaseUsersLoading, setDatabaseUsersLoading] = useState(false);
  const [databaseUsersError, setDatabaseUsersError] = useState("");

  // Stores any error while loading pending accounts.
  const [usersError, setUsersError] = useState("");

    // Load pending registrations from the Django backend.
  useEffect(() => {
    const fetchPendingRegistrations = async () => {
      const token = localStorage.getItem("authToken");

      if (!token) {
        setUsersError("Administrator session not found. Please log in again.");
        return;
      }

      setUsersLoading(true);
      setUsersError("");

      try {
        const response = await fetch(
          `${API_BASE_URL}/auth/users/pending/`,
          {
            method: "GET",
            headers: {
              Authorization: `Token ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error(
            response.status === 403
              ? "Administrator access is required."
              : response.status === 401
              ? "Your session has expired. Please log in again."
              : "Failed to load pending registrations."
          );
        }

               const data = await response.json();

        // Django may return a paginated response.
        const users = Array.isArray(data)
          ? data
          : data.results;

        if (!Array.isArray(users)) {
          throw new Error(
            "The server returned an unexpected registration format."
          );
        }

        setPendingRegistrations(users);
        setUsersError("");

        console.log(
          "Pending registrations loaded:",
          users.length
        );
      } catch (err) {
        setUsersError(err.message);
        console.error("Pending registrations error:", err);
      } finally {
        setUsersLoading(false);
      }
    };

    fetchPendingRegistrations();
  }, []);

  // Load registered AquaTimbang users from Django.
useEffect(() => {
  const fetchDatabaseUsers = async (quiet = false) => {
    const token = localStorage.getItem("authToken");

    if (!token) {
      setDatabaseUsersError("Administrator session not found.");
      return;
    }

    if (!quiet) setDatabaseUsersLoading(true);
    setDatabaseUsersError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/users/`,
        {
          method: "GET",
          headers: {
            Authorization: `Token ${token}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error(
          response.status === 403
            ? "Administrator access is required."
            : response.status === 401
            ? "Your session has expired."
            : "Failed to load registered users."
        );
      }

      const data = await response.json();

      // Supports both plain arrays and paginated responses.
      const accounts = Array.isArray(data)
        ? data
        : data.results;

      if (!Array.isArray(accounts)) {
        throw new Error("Unexpected user list format.");
      }

      setDatabaseUsers(accounts);


    } catch (error) {
      console.error("Registered users error:", error);
      setDatabaseUsersError(error.message);

    } finally {
      setDatabaseUsersLoading(false);
    }
  };

  fetchDatabaseUsers();
  // Refresh every minute so Online / Offline stays current.
  const timer = setInterval(() => fetchDatabaseUsers(true), 60 * 1000);
  return () => clearInterval(timer);
}, []);

  /* ---------- SHARED STATE (loaded from Django) ---------- */

  const account = useMyProfile();
  const adminName = (account.profile && profileName(account.profile)) || "Administrator";
  const adminInitials = adminName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  const users = useMemo(() => databaseUsers.map(toUserRow), [databaseUsers]);

  const [species, setSpecies] = useState([]);
  const [apiPriceRecords, setApiPriceRecords] = useState([]);
  const [priceRecordsError, setPriceRecordsError] = useState("");
  const [apiMunicipalities, setApiMunicipalities] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsError, setSuggestionsError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const reloadData = () => setReloadKey((k) => k + 1);
  // NOTE: the year of price records is large (thousands of rows). It used to
  // be downloaded again on EVERY page switch, which made slow computers show
  // "a script is making the page slow". Now it is downloaded when the
  // dashboard opens, after a change (reloadData), or when it is older than
  // PRICES_FRESH_MS (5 minutes); small lists still reload on each page switch.
  const pricesLoaded = useRef({ at: 0, key: -1 });

  // Reload shared data whenever the admin switches pages so counts stay current.
  useEffect(() => {
    let cancelled = false;
    fetchAll("/fish-species/")
      .then((rows) => { if (!cancelled) setSpecies(rows.map(mapDatabaseSpecies)); })
      .catch((error) => console.error("Fish species loading error:", error));
    // Published prices from the last 12 months (plus everything still in review).
    const stale = Date.now() - pricesLoaded.current.at > PRICES_FRESH_MS;
    if (stale || pricesLoaded.current.key !== reloadKey) {
      // NOTE: this download is kept even when the admin opens another page
      // before it finishes; only a newer download replaces it.
      const mine = { at: Date.now(), key: reloadKey };
      pricesLoaded.current = mine;
      fetchAll(withRecentWindow("/prices/"))
        .then((rows) => { if (pricesLoaded.current === mine) { setApiPriceRecords(rows); setPriceRecordsError(""); } })
        .catch((error) => {
          if (pricesLoaded.current !== mine) return;
          pricesLoaded.current = { at: 0, key: -1 }; // try again on the next page switch
          setPriceRecordsError(error.message);
        });
    }
    fetchAll("/municipalities/")
      .then((rows) => { if (!cancelled) setApiMunicipalities(rows); })
      .catch((error) => console.error("Municipalities loading error:", error));
    listVendorSuggestions()
      .then((rows) => { if (!cancelled) { setSuggestions(rows.map((row) => ({ ...row, market: row.municipality }))); setSuggestionsError(""); } })
      .catch((error) => { if (!cancelled) setSuggestionsError(error.message); });
    return () => { cancelled = true; };
  }, [activePage, reloadKey]);

  // NOTE: worked out once per download (useMemo), not on every screen update.
  const priceRecords = useMemo(() => apiPriceRecords.map(toPriceRow), [apiPriceRecords]);
  const publishedRecords = useMemo(() => priceRecords.filter((r) => r.status === "Published"), [priceRecords]);

  const municipalities = useMemo(() => apiMunicipalities.map((m) => ({
    id: m.id,
    name: m.name,
    province: m.province,
    status: m.is_active ? "Active" : "Inactive",
  })), [apiMunicipalities]);

  const { records: activityLogs } = useDjangoActivityLogs(`${activePage}-${reloadKey}`);
  const logs = activityLogs.map(toLogRow);


  /* ---------- HELPERS ---------- */

  // NOTE: long messages stay longer: about 60 ms per letter, from 2.6 s up to 9 s.
  const toastTimer = useRef(null);
  const notify = (message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), Math.min(9000, Math.max(2600, String(message).length * 60)));
  };

  // Menu sections; only closely related pages share one item as tabs.
  // Notifications open from the bell at the top.
  const menuGroups = [
    {
      label: "ADMINISTRATION",
      items: [
        { name: "Dashboard", icon: "home" },
        { name: "User Management", icon: "users" },
        { name: "Fish Species", icon: "fish" },
        ...(FISH_SCANNER ? [{ name: "Fish Scanner Photos", icon: "camera" }] : []),
        { name: "Municipality & Market", icon: "store" },
      ],
    },
    {
      label: "PRICES",
      items: [
        { name: "Price Records", icon: "tag" },
        { name: "Vendor Suggestions", icon: "message" },
        { name: "Import Price History", icon: "upload" },
      ],
    },
    {
      label: "MONITORING",
      items: [
        { name: "Predictive Analytics", icon: "forecast" },
        { name: "Market Insights", icon: "chart", tabs: ["Market Insights", "Data Monitoring"] },
        { name: "External Factors", icon: "cloud" },
      ],
    },
    {
      label: "REPORTS",
      items: [
        { name: "Reports Management", icon: "file" },
        { name: "Activity Logs", icon: "history" },
      ],
    },
    {
      label: "SYSTEM",
      items: [
        { name: "System", icon: "settings", tabs: ["System Configuration", "System Announcements", "Database Backup"] },
        { name: "Messages", icon: "message" },
        { name: "Admin Profile", icon: "user" },
      ],
    },
  ];

  const fishMerges = useFishMerges(species.length > 0, species.length);
  const autoReports = useAutoReports(species.length > 0);
  const notifications = useMemo(
    () => [...buildNotifications(users, priceRecords, species, municipalities, suggestions), ...fishMergeNotifications(fishMerges, "Fish Species"), ...autoReportNotifications(autoReports.reports, "Reports Management")],
    [users, priceRecords, species, municipalities, suggestions, fishMerges, autoReports.reports],
  );
  // Seen / dismissed notifications are remembered per user on this device.
  const { dismissed: dismissedNotifs, setDismissed: setDismissedNotifs, seen: seenNotifs, markSeen: markNotifsSeen, unread: unreadNotifs } = useNotificationState(notifications);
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
  // Display language (English, Filipino, Cebuano), remembered on this device.
  const [language, setLanguage] = useLanguageSetting();

  const renderPage = () => {
    switch (activePage) {
      case "User Management":
        return (
          <UserManagement
            notify={notify} startTab={startTab}
            municipalities={municipalities.filter((m) => m.status === "Active")}
            loading={usersLoading || databaseUsersLoading}
            loadError={usersError || databaseUsersError}
            activityLogs={activityLogs}
            pendingRegistrations={pendingRegistrations}
            setPendingRegistrations={setPendingRegistrations}
            databaseUsers={databaseUsers}
            setDatabaseUsers={setDatabaseUsers}
          />
        );
      case "Fish Scanner Photos":
        return <FishScanReview notify={notify} />;
      case "Fish Species":
        return (
          <FishSpecies
            species={species} setSpecies={setSpecies}
            priceRecords={priceRecords}
            notify={notify}
          />
        );
      case "Municipality & Market":
        return (
          <MunicipalityMarket
            municipalities={municipalities}
            onChanged={reloadData} notify={notify}
          />
        );
      case "Import Price History":
        return <PriceImport notify={notify} onImported={reloadData} />;
      case "Price Records":
        return (
          <PriceRecords
            startTab={startTab}
            priceRecords={priceRecords} error={priceRecordsError}
            species={species} municipalities={municipalities}
            onChanged={reloadData} notify={notify}
          />
        );
      case "System Configuration":
        return <SystemConfiguration notify={notify} />;
      case "Vendor Suggestions":
        return (
          <FisherfolkSuggestions
            suggestions={suggestions} error={suggestionsError}
            onChanged={reloadData} notify={notify}
          />
        );
      case "Market Insights":
        return <MarketInsights />;
      case "Predictive Analytics":
        return (
          <PredictiveAnalytics
            species={species} municipalities={municipalities}
            defaultMunicipalityId={account.profile?.municipality_id}
            notify={notify}
          />
        );
      case "External Factors":
        return <ExternalFactorsPage notify={notify} />;
      case "Data Monitoring":
        return (
          <DataMonitoring
            species={species} municipalities={municipalities} priceRecords={priceRecords}
            goTo={setActivePage}
          />
        );
      case "Messages":
        return <Messages />;
      case "Notifications":
        return (
          <Notifications
            notifications={notifications} dismissedNotifs={dismissedNotifs}
            setDismissedNotifs={setDismissedNotifs} seen={seenNotifs} markSeen={markNotifsSeen} goTo={setActivePage}
          />
        );
      case "Reports Management":
        return (
          <ReportsManagement
            users={users} species={species} logs={logs} priceRecords={priceRecords}
            notify={notify} autoReports={autoReports}
          />
        );
      case "Activity Logs":
        return <ActivityLogs notify={notify} />;
      case "Database Backup":
        return <DatabaseBackups notify={notify} />;
      case "System Announcements":
        return <AnnouncementsManager notify={notify} />;
      case "Admin Profile":
        return <AccountProfile account={account} notify={notify} description="Your administrator account details and recent activity." />;
      default:
        return (
          <Dashboard
            users={users}
            species={species}
            publishedRecords={publishedRecords}
            municipalities={municipalities}
            logs={logs}
            goTo={setActivePage} openAt={openAt} unread={unreadMessages} fishMerges={fishMerges}
            adminName={adminName}
            pendingRegistrations={pendingRegistrations}
            usersLoading={usersLoading}
            usersError={usersError}
            databaseUsers={databaseUsers}
          />
        );
    }
  };

  return (
    <div className="app">

      {/* SIDEBAR */}
      <aside className={`sidebar${menuOpen ? " open" : ""}`}>
        <div className="brand">
          <div className="brand-icon brand-icon-logo"><BrandMark /></div>
          <div>
            <h2>AquaTimbang</h2>
            <span>Fish Price Transparency</span>
          </div>
        </div>

        <div className="admin-label">ADMINISTRATION</div>

        <nav>
          {menuGroups.map((group, gi) => (
            <React.Fragment key={group.label}>
              {gi > 0 && <div className="admin-label group-label">{group.label}</div>}
              {group.items.map((item) => (
                <button
                  key={item.name}
                  className={`nav-item ${isActiveItem(item, activePage) ? "active" : ""}`}
                  onClick={() => { setActivePage(firstPage(item)); setMenuOpen(false); }}
                >
                  <span className="nav-icon"><Icon name={item.icon} /></span>
                  <span>{item.name}</span>
                  {item.name === "Messages" && unreadMessages > 0 && (
                    <span className="nav-badge">{unreadMessages}</span>
                  )}
                  {item.name === "Notifications" && unreadNotifs.length > 0 && (
                    <span className="nav-badge">{unreadNotifs.length}</span>
                  )}
                </button>
              ))}
            </React.Fragment>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="admin-profile">
            <UserAvatar profile={account.profile} initials={adminInitials} />
            <div>
              <strong>{adminName}</strong>
              <small>Administrator</small>
            </div>
          </div>

          <button className="logout-btn" onClick={onLogout}>
            ↪ Logout
          </button>
          {/* NOTE: display settings (dark theme, text size, contrast) for older users. */}
          <SettingsButton />
        </div>
      </aside>

      {/* MAIN */}
      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} />}
      <main className="main">

        <header className="topbar">
          <button className="menu-toggle" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}>☰</button>
          <div>
            {/* NOTE: The role title (Administrator Panel) was removed from the top bar on request; the sidebar already shows who is signed in, so only today's date is shown here. */}
            <p>{new Date().toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p>
          </div>

          <div className="topbar-right">
            <label className="language-picker" title="Language">
              <span aria-hidden="true">🌐</span>
              <select aria-label="Language" value={language} onChange={(e) => setLanguage(e.target.value)} data-no-translate>
                {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </label>
            <AutoTranslate language={language} />
            <NotificationBell count={unreadNotifs.length} onClick={toggleNotifications} />
            <div className="top-profile">
              <UserAvatar profile={account.profile} initials={adminInitials} small />
              <div>
                <strong>{adminName}</strong>
                <span>Administrator</span>
              </div>
            </div>
          </div>
        </header>

        <section className="content">
          {activePage === "Dashboard" && <ProfileProgress compact profile={account.profile} onOpen={() => setActivePage("Admin Profile")} />}
          <PageTabs menuGroups={menuGroups} page={activePage} onSelect={setActivePage} />
          {renderPage()}
        </section>

      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

/* ================================================================
   DASHBOARD
   ================================================================ */

function Dashboard({
  users,
  species,
  publishedRecords,
  municipalities,
  logs,
  goTo,
  openAt,
  unread,
  fishMerges,
  adminName,
  pendingRegistrations,
  databaseUsers,
  usersLoading,
  usersError,
}) {
  const pending = users.filter((u) => u.status === "Pending");
  const activeUsers = users.filter((u) => u.status === "Active");
  const activeSpecies = species.filter((s) => s.status === "Active");
  const activeMunicipalities = municipalities.filter((m) => m.status === "Active");

  // Highest published prices for today, the last 7 days and the last 30 days.
  const today = new Date().toLocaleDateString("en-CA");
  const daysAgo = (n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toLocaleDateString("en-CA");
  };
  const highestOf = (rows) => (rows.length ? rows.reduce((a, b) => (b.price > a.price ? b : a)) : null);
  const highestToday = highestOf(publishedRecords.filter((r) => r.date === today));
  const highestWeek = highestOf(publishedRecords.filter((r) => r.date >= daysAgo(7)));
  const highestMonth = highestOf(publishedRecords.filter((r) => r.date >= daysAgo(30)));

  // Most recently active accounts first.
  const recentLogins = users
    .filter((u) => u.lastLogin)
    .sort((a, b) => (a.lastLogin < b.lastLogin ? 1 : -1))
    .slice(0, 5);

  const speciesWithPrices = new Set(publishedRecords.map((r) => r.species)).size;

  const recommendations = generateRecommendations(publishedRecords);

  return (
    <>
      <div className="welcome-card">
        <div>
          <span className="eyebrow">SYSTEM ADMINISTRATOR</span>
          <h2>Welcome back, {adminName}</h2>
          <p>Monitor AquaTimbang users, fish species, prices, and system activity.</p>
        </div>
        <div className="welcome-fish">🐟</div>
      </div>

      <NeedsAttention unread={unread} fishMerges={fishMerges} onOpen={openAt} />

      <div className="stats-grid">
        <div className="stat-card clickable" onClick={() => goTo("User Management")}>
          <div className="stat-icon blue">♙</div>
          <div>
            <span>Total Users</span>
            <h2>{databaseUsers.length}</h2>
            <small>Registered accounts</small>
          </div>
        </div>

        <div className="stat-card clickable" onClick={() => goTo("User Management")}>
  <div className="stat-icon orange">⏳</div>
  <div>
    <span>Pending Approvals</span>
    <h2>{usersLoading ? "..." : usersError ? "—" : pendingRegistrations.length}</h2>
    <small>Awaiting review</small>
  </div>
</div>

        <div className="stat-card clickable" onClick={() => goTo("User Management")}>
          <div className="stat-icon green">●</div>
          <div>
            <span>Active Accounts</span>
            <h2>{activeUsers.length}</h2>
            <small>Approved and able to log in</small>
          </div>
        </div>

        <div className="stat-card clickable" onClick={() => goTo("Fish Species")}>
          <div className="stat-icon purple">🐟</div>
          <div>
            <span>Species With Prices</span>
            <h2>{speciesWithPrices}</h2>
            <small>of {activeSpecies.length} active species</small>
          </div>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card clickable" onClick={() => goTo("Price Records")}>
          <div className="stat-icon blue">₱</div>
          <div>
            <span>Highest Price Today</span>
            <h2>{highestToday ? peso(highestToday.price) : "—"}</h2>
            <small>{highestToday ? `${highestToday.species} · ${highestToday.municipality}` : "No published prices today"}</small>
          </div>
        </div>

        <div className="stat-card clickable" onClick={() => goTo("Price Records")}>
          <div className="stat-icon orange">📈</div>
          <div>
            <span>Highest This Week</span>
            <h2>{highestWeek ? peso(highestWeek.price) : "—"}</h2>
            <small>{highestWeek ? `${highestWeek.species} · ${fmtDate(highestWeek.date)}` : "—"}</small>
          </div>
        </div>

        <div className="stat-card clickable" onClick={() => goTo("Price Records")}>
          <div className="stat-icon green">📊</div>
          <div>
            <span>Highest This Month</span>
            <h2>{highestMonth ? peso(highestMonth.price) : "—"}</h2>
            <small>{highestMonth ? `${highestMonth.species} · ${fmtDate(highestMonth.date)}` : "—"}</small>
          </div>
        </div>

        <div className="stat-card clickable" onClick={() => goTo("Municipality & Market")}>
          <div className="stat-icon purple">⚑</div>
          <div>
            <span>Active Municipalities</span>
            <h2>{activeMunicipalities.length}</h2>
            <small>of {municipalities.length} registered</small>
          </div>
        </div>
      </div>

      <div className="dashboard-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>Price Recommendations</h3>
              <p>Auto-generated from this week's price movement</p>
            </div>
          </div>

          <div className="recommend-list">
            {recommendations.map((r, i) => (
              <div className="recommend-item" key={i}>
                <div className={`recommend-icon ${r.type}`}>
                  {r.type === "rising" ? "▲" : r.type === "falling" ? "▼" : "●"}
                </div>
                <p>{r.message}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>Login Activity</h3>
              <p>Most recent logins across all users</p>
            </div>
            <button className="text-button" onClick={() => goTo("User Management")}>
              View Users →
            </button>
          </div>

          <PagedTable>
            <thead>
              <tr>
                <th>USER</th>
                <th>ROLE</th>
                <th>LAST LOGIN</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {recentLogins.length === 0 ? (
                <tr><td colSpan="4" className="empty-row">No logins recorded yet.</td></tr>
              ) : recentLogins.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.name}</strong></td>
                  <td>{u.role}</td>
                  <td>{formatAuditTimestamp(u.lastLogin)}</td>
                  <td>
                    <span className={`badge ${u.status === "Active" ? "success" : "inactive"}`}>
                      {u.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </PagedTable>
        </div>
      </div>

      <div className="dashboard-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>Pending User Registrations</h3>
              <p>Users waiting for administrator approval</p>
            </div>
            <button className="text-button" onClick={() => goTo("User Management")}>
              View All →
            </button>
          </div>

          <PagedTable>
            <thead>
              <tr>
                <th>NAME</th>
                <th>USERNAME</th>
                <th>MUNICIPALITY</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {pending.length === 0 ? (
                <tr>
                  <td colSpan="4" className="empty-row">No pending registrations.</td>
                </tr>
              ) : (
                pending.slice(0, 3).map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong></td>
                    <td>{u.username}</td>
                    <td>{u.municipality}</td>
                    <td><span className="badge pending">Pending</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </PagedTable>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>Recent Activities</h3>
              <p>Latest activity recorded across the system</p>
            </div>
          </div>

          {logs.length === 0 && <p className="empty-row">No activity recorded yet.</p>}
          {logs.slice(0, 3).map((l) => (
            <div className="activity" key={l.id}>
              <div className="activity-icon blue-bg">◷</div>
              <div>
                <strong>{l.action}</strong>
                <p>{l.module}</p>
                <small>{l.date}</small>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

/* ---------------- USER ACCOUNT FORMS ---------------- */

const ACCOUNT_ROLES = ["Fish Vendor", "LGU Officer", "Administrator"];

// Send JSON to the API; throws an Error with the server's message(s).
async function sendJson(path, method, body) {
  const response = await fetch(apiUrl(path), {
    method,
    headers: authHeaders(body ? { "Content-Type": "application/json" } : {}),
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(
      data?.message || data?.detail ||
      (data && typeof data === "object" ? Object.values(data).flat().map(String).join(" ") : "") ||
      `Request failed (HTTP ${response.status}).`
    );
    error.fields = data && typeof data === "object" && !data.message ? data : {};
    throw error;
  }
  return data;
}

// Add or edit an account (UC-7). `account` is null when adding.
function UserFormModal({ account, municipalities, onClose, onSaved, notify }) {
  const editing = Boolean(account);
  const [form, setForm] = useState(() => ({
    first_name: account?.firstName || "",
    last_name: account?.lastName || "",
    username: account?.username || "",
    email: account?.email || "",
    contact_number: account?.contact || "",
    role: account?.role || "LGU Officer",
    municipality: account?.municipalityId ? String(account.municipalityId) : String(municipalities[0]?.id ?? ""),
    password: "",
  }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // A role change must be checked and explained before it is saved.
  const [roleReason, setRoleReason] = useState("");
  const [roleVerified, setRoleVerified] = useState(false);
  const roleChanging = editing && form.role !== account.role;
  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    if (roleChanging && (!roleVerified || roleReason.trim().length < 10)) {
      setErrors({
        role_change_reason: !roleVerified
          ? "Confirm that you verified this role change first."
          : "Write why the role is changing (at least 10 characters).",
      });
      return;
    }

    const body = {
      first_name: form.first_name,
      last_name: form.last_name,
      username: form.username,
      email: form.email,
      contact_number: form.contact_number,
      role: form.role,
      municipality: form.role === "Administrator" && !form.municipality ? null : form.municipality || null,
    };
    if (!editing) body.password = form.password;
    if (roleChanging) body.role_change_reason = roleReason.trim();

    setSaving(true);
    setErrors({});
    try {
      const row = editing
        ? await sendJson(`/auth/users/${account.id}/`, "PATCH", body)
        : await sendJson("/auth/users/", "POST", body);
      notify(editing ? `${row.username} updated.` : `${row.username} created.`);
      onSaved(row);
    } catch (error) {
      setErrors(error.fields || {});
      if (!error.fields || !Object.keys(error.fields).length) notify(error.message);
    } finally {
      setSaving(false);
    }
  };

  const field = (key, label, props = {}) => (
    <div className="form-group">
      <label htmlFor={`user-${key}`}>{label}</label>
      <input id={`user-${key}`} value={form[key]} onChange={(e) => update(key, e.target.value)} {...props} />
      {errors[key] && <small className="field-error">{errors[key]}</small>}
    </div>
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="user-form-title">
        <div className="modal-head">
          <h3 id="user-form-title">{editing ? `Edit ${account.name}` : "Add New User"}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="form-row">
          {field("first_name", "First Name")}
          {field("last_name", "Last Name")}
        </div>
        <div className="form-row">
          {field("username", "Username", { autoComplete: "off" })}
          {field("contact_number", "Contact Number")}
        </div>
        {field("email", "Email Address", { type: "email" })}

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="user-role">Role</label>
            <select id="user-role" value={form.role} onChange={(e) => update("role", e.target.value)}>
              {ACCOUNT_ROLES.map((role) => <option key={role}>{role}</option>)}
            </select>
            {errors.role && <small className="field-error">{errors.role}</small>}
          </div>
          <div className="form-group">
            <label htmlFor="user-municipality">Municipality</label>
            <select id="user-municipality" value={form.municipality} onChange={(e) => update("municipality", e.target.value)}>
              {form.role === "Administrator" && <option value="">None</option>}
              {municipalities.map((m) => <option key={m.id} value={String(m.id)}>{m.name}</option>)}
            </select>
            {errors.municipality && <small className="field-error">{errors.municipality}</small>}
          </div>
        </div>

        {roleChanging && (
          <div className="role-change-box">
            <strong>⚠ Changing role: {account.role} → {form.role}</strong>
            <p>
              A role decides what this person can do. As {form.role}, {account.name} will{" "}
              {form.role === "Administrator" ? "manage every account and the system settings"
                : form.role === "LGU Officer" ? "enter, approve and publish official prices and approve vendors"
                : "only view prices and send suggestions"}.
              They are logged out now, get the new access at their next login, and receive an email about the change.
            </p>
            <div className="form-group">
              <label htmlFor="role-change-reason">Why is the role changing?</label>
              <textarea
                id="role-change-reason"
                rows={2}
                maxLength={300}
                value={roleReason}
                placeholder="e.g. Transferred to the City Agriculture Office as price encoder (memo dated Nov 5, 2026)."
                onChange={(e) => setRoleReason(e.target.value)}
              />
            </div>
            <label className="role-change-check">
              <input type="checkbox" checked={roleVerified} onChange={(e) => setRoleVerified(e.target.checked)} />
              <span>I verified this change with the person's office or documents.</span>
            </label>
            {errors.role_change_reason && <small className="field-error">{errors.role_change_reason}</small>}
          </div>
        )}

        {!editing && field("password", "Initial Password", { type: "password", autoComplete: "new-password", placeholder: "At least 8 characters" })}
        {!editing && <p className="muted-text" style={{ marginTop: -6, marginBottom: 12 }}>The account is active right away. Tell the user this password privately; they must choose their own when they first log in.</p>}

        <div className="button-row">
          <button className="secondary-btn" onClick={onClose}>Cancel</button>
          <button className="primary-btn" onClick={save} disabled={saving}>{saving ? "Saving…" : editing ? "Save Changes" : "Create Account"}</button>
        </div>
      </div>
    </div>
  );
}

// Shows a temporary password once, after an Administrator resets it.
// Two ways to help a user who forgot their password.
function ResetPasswordChoice({ user, onEmail, onTemporary, onClose }) {
  const [busy, setBusy] = useState("");
  const run = async (kind, action) => { setBusy(kind); await action(user); setBusy(""); };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal reset-choice" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="reset-choice-title">
        <div className="modal-head">
          <h3 id="reset-choice-title">Reset password for {user.name}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="muted-text">
          Use this when {user.name} forgot their password. Either way, they are logged out everywhere and choose
          their own new password. The Administrator never needs to know it.
        </p>
        <button type="button" className="reset-option" disabled={!user.email || busy !== ""} onClick={() => run("email", onEmail)}>
          <span className="reset-option-icon" aria-hidden="true">📧</span>
          <span>
            <strong>{busy === "email" ? "Sending…" : "Email a reset link"} <em>Recommended</em></strong>
            <small>{user.email ? `Sends a link to ${user.email}. They open it and choose a new password. The link works for 1 hour.` : "This account has no email address, so use a temporary password."}</small>
          </span>
        </button>
        <button type="button" className="reset-option" disabled={busy !== ""} onClick={() => run("temp", onTemporary)}>
          <span className="reset-option-icon" aria-hidden="true">🔑</span>
          <span>
            <strong>{busy === "temp" ? "Creating…" : "Give a temporary password"}</strong>
            <small>For users without email. You get an easy password like "Bangus-Lambat-4821" to tell them in person or by text. When they log in with it, they must choose their own password.</small>
          </span>
        </button>
        <div className="button-row"><button className="secondary-btn" onClick={onClose}>Cancel</button></div>
      </div>
    </div>
  );
}

function TemporaryPasswordModal({ result, onClose }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result.password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="temp-password-title">
        <div className="modal-head">
          <h3 id="temp-password-title">Temporary Password for {result.name}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="muted-text">Tell this password to {result.name} in person or send it by private message. It is shown only once. When they log in with it, AquaTimbang asks them to choose their own new password right away.</p>
        <div className="temp-password">
          <code>{result.password}</code>
          <button className="secondary-btn" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
        </div>
        <div className="button-row">
          <button className="primary-btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   USER MANAGEMENT
   ================================================================ */

// Account photo in the profile window, or initials when there is none.
// Small photo for the user tables; initials when no photo was uploaded.
function TableUserPhoto({ account }) {
  const hasPhoto = Boolean(account.verification?.documents?.profile_photo);
  const photo = useProtectedImage(hasPhoto ? `/auth/users/${account.id}/verification/profile-photo/` : "");
  return (
    <div className="table-avatar user-avatar">
      {photo ? <img src={photo} alt="" /> : String(account.name || "?").split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
    </div>
  );
}

function ProfilePhoto({ account, fallback }) {
  const hasPhoto = Boolean(account.verification?.documents?.profile_photo);
  const photo = useProtectedImage(hasPhoto ? `/auth/users/${account.id}/verification/profile-photo/` : "");
  return (
    <div className="table-avatar profile-avatar" style={photo ? { padding: 0, overflow: "hidden" } : undefined}>
      {photo ? <img src={photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : fallback}
    </div>
  );
}

function UserManagement({
  notify,
  municipalities,
  loading,
  loadError,
  activityLogs,
  pendingRegistrations,
  setPendingRegistrations,
  databaseUsers,
  setDatabaseUsers,
  startTab = "All Users",
}) {
  // NOTE: tabs are All Users, Inactive, then Pending Approval last (on request);
  // the page opens on All Users. The red number still shows pending sign-ups.
  const [tab, setTab] = useState(startTab);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All Roles");
  const [viewing, setViewing] = useState(null);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [reviewingUser, setReviewingUser] = useState(null);
  const [reviewAction, setReviewAction] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reviewChecks, setReviewChecks] = useState([]);
  const reviewConfirmed = Boolean(reviewingUser) && reviewChecks.length === criteriaFor(reviewingUser.role).length;
  const [formAccount, setFormAccount] = useState(undefined); // undefined: closed, null: add, object: edit
  const [tempPassword, setTempPassword] = useState(null);
  const [resetFor, setResetFor] = useState(null);
  const openVerificationDocument = async (userId, documentType) => {
  const token = localStorage.getItem("authToken");

  if (!token) {
    notify("Please log in again.");
    return;
  }

  // Open a blank tab immediately so browsers don't block it.
  const newTab = window.open("", "_blank");

  if (!newTab) {
    notify("Please allow pop-ups to view verification documents.");
    return;
  }

  newTab.document.title = "Loading verification document";
  newTab.document.body.textContent = "Loading document securely...";

  setDocumentLoading(true);

  try {
    const response = await fetch(
      `${API_BASE_URL}/auth/users/${userId}/verification/${documentType}/`,
      {
        headers: {
          Authorization: `Token ${token}`,
        },
      }
    );

    if (!response.ok) {
  let errorMessage = `Document request failed (HTTP ${response.status}).`;

  if (response.status === 401) {
    errorMessage = "Your login session is invalid or has expired.";
  } else if (response.status === 403) {
    errorMessage = "Administrator permission denied.";
  } else if (response.status === 404) {
    errorMessage = "Verification document or API endpoint not found.";
  } else if (response.status === 500) {
    errorMessage = "Django encountered a server error while opening the document.";
  }

  throw new Error(errorMessage);
}

    const blob = await response.blob();
    const fileUrl = URL.createObjectURL(blob);

    newTab.location.replace(fileUrl);

    // Allow the browser time to load the document.
    setTimeout(() => URL.revokeObjectURL(fileUrl), 60000);
  } catch (error) {
    newTab.close();
    notify(error.message);
  } finally {
    setDocumentLoading(false);
  }
};

  // Convert Django pending registrations into the format
  // expected by the existing User Management table.
  const databasePendingUsers = pendingRegistrations.map((account) => ({
    id: account.id,
    name: `${account.first_name || ""} ${account.last_name || ""}`.trim(),
    username: account.username,
    email: account.email,
    role: account.role,
    municipality: account.municipality || "",
    contact: account.contact_number || "",
    status: "Pending",
    online: false,
    source: "database",
    verification: account.verification,
    registeredDate: account.registered_at
    ? new Date(account.registered_at).toLocaleDateString("en-PH")
    : "—",
    lastLogin: "Never",
  }));

  // Every registered account from Django.
  const combinedUsers = databaseUsers.map((account) => ({
  id: account.id,
  name: `${account.first_name || ""} ${account.last_name || ""}`.trim(),
  username: account.username,
  email: account.email,
  role: account.role,
  firstName: account.first_name || "",
  lastName: account.last_name || "",
  municipalityId: account.municipality_id,
  municipality: account.municipality || "",
  contact: account.contact_number || "",
  status:
  account.account_status === "rejected"
    ? "Rejected"
    : account.account_status === "pending"
    ? "Pending"
    : account.is_active
    ? "Active"
    : account.archived_at
      ? "Archived"
      : "Inactive",
  online: Boolean(account.is_online),
  lastSeen: account.last_seen || null,
  source: "database",
  verification: account.verification,
  registeredDate: account.registered_at
  ? new Date(account.registered_at).toLocaleDateString("en-PH")
  : "—",
  lastLogin: account.last_login
  ? new Date(account.last_login).toLocaleString("en-PH")
  : "Never",
  accountStatus: account.account_status,
  rejectionReason: account.rejection_reason || "",
  reviewedAt: account.reviewed_at || null,
  reviewedBy: account.reviewed_by || null,
}));

  const pendingCount = pendingRegistrations.length;
  const activeCount = combinedUsers.filter((u) => u.status === "Active").length;
  const rejectedCount = combinedUsers.filter((u) => ["Rejected", "Inactive", "Archived"].includes(u.status)).length;

  const visible = (
  tab === "Pending"
    ? databasePendingUsers
    : tab === "Inactive"
    ? combinedUsers.filter(
        (u) => ["Inactive", "Rejected", "Archived"].includes(u.status)
      )
    : combinedUsers
)
    .filter((u) => roleFilter === "All Roles" || u.role === roleFilter)
    .filter((u) =>
      [u.name, u.username, u.email, u.municipality].join(" ").toLowerCase().includes(search.toLowerCase())
    );

    const approve = (u) => {
  setReviewingUser(u);
  setReviewAction("approve");
  setReviewChecks([]);
  setRejectionReason("");
};

const reject = (u) => {
  setReviewingUser(u);
  setReviewAction("reject");
  setRejectionReason("");
};

const submitReview = async () => {
  if (!reviewingUser || reviewSaving) return;

  const reason = rejectionReason.trim();

  if (reviewAction === "approve" && !reviewConfirmed) {
  notify("Tick every item in the approval checklist first.");
  return;
}

  if (reviewAction === "reject" && !reason) {
    notify("Please provide a reason for rejection.");
    return;
  }

  const token = localStorage.getItem("authToken");

  if (!token) {
    notify("Your session has expired. Please log in again.");
    return;
  }

  setReviewSaving(true);

  try {
    const response = await fetch(
      `${API_BASE_URL}/auth/users/${reviewingUser.id}/${reviewAction}/`,
      {
        method: "POST",
        headers: {
          Authorization: `Token ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          reviewAction === "reject"
            ? { reason: reason }
            : { verification_confirmed: true }
        ),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      notify(
        data.message ||
        data.detail ||
        `Unable to ${reviewAction} this account.`
      );
      return;
    }

    setPendingRegistrations((prev) =>
      prev.filter((account) => account.id !== reviewingUser.id)
    );

    setDatabaseUsers((prev) =>
      prev.map((account) =>
        account.id === reviewingUser.id
          ? {
              ...account,
              is_active: reviewAction === "approve",
              account_status:
                reviewAction === "approve" ? "approved" : "rejected",
              rejection_reason:
                reviewAction === "reject" ? reason : "",
                reviewed_at: data.reviewed_at || null,
            }
          : account
      )
    );

    notify(
      `${reviewingUser.name} ${
        reviewAction === "approve" ? "approved" : "rejected"
      } successfully.`
    );

    setReviewingUser(null);
    setReviewAction("");
    setRejectionReason("");
    setReviewChecks([]);
  } catch (error) {
    console.error("Account review failed:", error);
    notify("Unable to connect to the Django server.");
  } finally {
    setReviewSaving(false);
  }
};
  // Activity log entries made by or about this account.
  const userHistory = (u) =>
    activityLogs
      .filter((l) => l.actor_username === u.username || l.target_name === u.username)
      .map((l) => ({
        id: l.id,
        action: `${auditLabel(l.action)} ${l.target_name || ""}`.trim(),
        module: `${auditModule(l)} · by ${l.actor_username}`,
        date: formatAuditTimestamp(l.created_at),
      }));

  const initials = (name) => name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();
  const roleClass = (role) => (role === "Fish Vendor" ? "vendor" : role === "LGU Officer" ? "lgu" : "admin");

  /* ---- account actions (UC-7) ---- */

  // Your own account is changed from Admin Profile, not here.
  let currentUserId = null;
  try { currentUserId = JSON.parse(localStorage.getItem("user") || "null")?.id ?? null; } catch { /* ignore invalid storage */ }

  // Replace an account row with the server's copy (or add it).
  const upsertAccount = (row) =>
    setDatabaseUsers((prev) => (prev.some((a) => a.id === row.id) ? prev.map((a) => (a.id === row.id ? row : a)) : [row, ...prev]));

  const toggleActive = async (u) => {
    const activate = u.status !== "Active";
    if (!activate && !await askConfirm(`Deactivate ${u.name}? They will be logged out and cannot log in until reactivated.`)) return;
    try {
      upsertAccount(await sendJson(`/auth/users/${u.id}/status/`, "POST", { active: activate }));
      notify(`${u.name} ${activate ? "reactivated" : "deactivated"}.`);
    } catch (error) {
      notify(error.message);
    }
  };

  const resetPassword = (u) => setResetFor(u);

  const emailResetLink = async (u) => {
    try {
      const data = await sendJson(`/auth/users/${u.id}/send-reset-link/`, "POST");
      setResetFor(null);
      notify(data.message);
    } catch (error) {
      notify(error.message);
    }
  };

  const giveTemporaryPassword = async (u) => {
    try {
      const data = await sendJson(`/auth/users/${u.id}/reset-password/`, "POST");
      setResetFor(null);
      setTempPassword({ name: u.name, password: data.temporary_password });
    } catch (error) {
      notify(error.message);
    }
  };

  const deleteAccount = async (u) => {
    if (!await askConfirm(`Permanently delete ${u.name}'s account? ${u.role === "Fish Vendor" ? "Their suggested prices are kept and shown as \"Deleted vendor\". " : ""}This cannot be undone.`)) return;
    try {
      const data = await sendJson(`/auth/users/${u.id}/`, "DELETE");
      setDatabaseUsers((prev) => prev.filter((a) => a.id !== u.id));
      setViewing(null);
      notify(data.message);
    } catch (error) {
      notify(error.message);
    }
  };

  return (
    <>
      <div className="page-title">
        <div>
          <h2>User Management</h2>
          <p>Manage user accounts, approvals, roles, and access.</p>
        </div>
        <button className="primary-btn" onClick={() => setFormAccount(null)}>+ Add User</button>
      </div>

      {formAccount !== undefined && (
        <UserFormModal
          account={formAccount}
          municipalities={municipalities}
          notify={notify}
          onClose={() => setFormAccount(undefined)}
          onSaved={(row) => { upsertAccount(row); setFormAccount(undefined); setViewing(null); }}
        />
      )}

      {resetFor && <ResetPasswordChoice user={resetFor} onEmail={emailResetLink} onTemporary={giveTemporaryPassword} onClose={() => setResetFor(null)} />}
      {tempPassword && <TemporaryPasswordModal result={tempPassword} onClose={() => setTempPassword(null)} />}

      {loading && <div className="info-box">Loading accounts…</div>}
      {loadError && <div className="warn-box" role="alert">{loadError}</div>}

      <div className="log-summary">
        <div className="mini-stat">
          <span>Total Users</span>
          <strong>{databaseUsers.length}</strong>
        </div>
        <div className="mini-stat">
          <span>Pending Approval</span>
          <strong>{pendingCount}</strong>
        </div>
        <div className="mini-stat">
          <span>Active</span>
          <strong>{activeCount}</strong>
        </div>
        <div className="mini-stat">
          <span>Rejected / Inactive</span>
          <strong>{rejectedCount}</strong>
        </div>
      </div>

      {tab === "Pending" && <ApprovalGuidelines />}

      {pendingCount > 0 && (
        <div className="notice">
          <div className="notice-icon">!</div>
          <div>
            <strong>{pendingCount} pending registrations</strong>
            <p>Review requested roles carefully — LGU Officer requests must be identity-verified before you approve them.</p>
          </div>
        </div>
      )}

{reviewingUser && (
  <div
    className="modal-backdrop"
    onClick={() => !reviewSaving && setReviewingUser(null)}
  >
    <div
      className="modal"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="modal-head">
        <h3>
          {reviewAction === "approve"
            ? "Approve Registration"
            : "Reject Registration"}
        </h3>

        <button
          className="modal-close"
          disabled={reviewSaving}
          onClick={() => setReviewingUser(null)}
        >
          ✕
        </button>
      </div>

      <p>
        <strong>{reviewingUser.name}</strong>
      </p>

      <p>
        {reviewingUser.role} · {reviewingUser.municipality}
      </p>

      <ApplicantSummary
        account={reviewingUser}
        onOpenPhoto={() => openVerificationDocument(reviewingUser.id, "profile-photo")}
        onOpenStall={() => openVerificationDocument(reviewingUser.id, "vendor-stall")}
      />

      {reviewAction === "approve" ? (
        <VerificationChecklist
          role={reviewingUser.role}
          checked={reviewChecks}
          onChange={setReviewChecks}
          disabled={reviewSaving}
        />
      ) : (
        <div className="form-group">
          <label>Reason for Rejection *</label>

          <textarea
            value={rejectionReason}
            onChange={(e) =>
              setRejectionReason(e.target.value)
            }
            placeholder="Explain why this registration is being rejected..."
            rows={4}
            disabled={reviewSaving}
            style={{ width: "100%", resize: "vertical" }}
          />
        </div>
      )}

      <div className="button-row">
        <button
          className="secondary-btn"
          disabled={reviewSaving}
          onClick={() => setReviewingUser(null)}
        >
          Cancel
        </button>

        <button
          className="primary-btn"
          disabled={
            reviewSaving ||
            (reviewAction === "approve" && !reviewConfirmed) ||
            (reviewAction === "reject" && !rejectionReason.trim())
          }
          onClick={submitReview}
        >
          {reviewSaving
            ? "Saving..."
            : reviewAction === "approve"
            ? "Confirm Approval"
            : "Confirm Rejection"}
        </button>
      </div>
    </div>
  </div>
)}

      {viewing && (
        <div className="modal-backdrop" onClick={() => setViewing(null)}>
          <div className="modal profile-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>User Profile</h3>
              <button className="modal-close" onClick={() => setViewing(null)}>✕</button>
            </div>

            <div className="pm-body">
            <aside className="pm-side">
            <div className="profile-head">
              <ProfilePhoto account={viewing} fallback={initials(viewing.name)} />
              <div>
                <strong>{viewing.name}</strong>
                <p>{viewing.email}</p>
                <div className="profile-badges">
                  <span className={`role ${roleClass(viewing.role)}`}>{viewing.role}</span>
                  <span className={`badge ${viewing.status.toLowerCase()}`}>{viewing.status}</span>
                  <Presence online={viewing.online} lastSeen={viewing.lastSeen} />
                </div>
              </div>
            </div>

            </aside>
            <div className="pm-main">
            <div className="profile-grid">
              <div className="profile-field">
                <span>Username</span>
                <strong>{viewing.username}</strong>
              </div>
              <div className="profile-field">
                <span>Contact</span>
                <strong>{viewing.contact}</strong>
              </div>
              <div className="profile-field">
                <span>Date of Birth</span>
                <strong>{formatBirthDate(viewing.verification?.personal?.date_of_birth)}</strong>
              </div>
              <div className="profile-field">
                <span>Sex</span>
                <strong>{capitalize(viewing.verification?.personal?.sex) || "Not provided"}</strong>
              </div>
              <div className="profile-field">
                <span>Municipality</span>
                <strong>{viewing.municipality}</strong>
              </div>
              <div className="profile-field">
                <span>Registered Date</span>
                <strong>{viewing.registeredDate}</strong>
              </div>
              <div className="profile-field">
                <span>Approved Date</span>
                <strong>{viewing.approvedDate || "—"}</strong>
              </div>
              <div className="profile-field">
                <span>Last Login</span>
                <strong>{viewing.lastLogin}</strong>
              </div>
              <div className="profile-field">
                <span>Total Logins</span>
                <strong>{viewing.loginCount}</strong>
              </div>
              <div className="profile-field">
                <span>Total Logouts</span>
                <strong>{viewing.logoutCount}</strong>
              </div>
            </div>

{viewing.verification?.type && (
  <>
    <div className="mini-head">Registration Verification</div>

    <div className="profile-grid">
      {Object.entries(viewing.verification.details || {}).map(
        ([key, value]) => (
          <div className="profile-field" key={key}>
            <span>
              {key.replaceAll("_", " ").replace(/\b\w/g, (c) =>
                c.toUpperCase()
              )}
            </span>
            <strong>{value || "Not provided"}</strong>
          </div>
        )
      )}
    </div>

    <div className="mini-head">Reason, Stall and Fish Sold</div>
    <ApplicantSummary
      showDetails={false}
      account={viewing}
      onOpenPhoto={() => openVerificationDocument(viewing.id, "profile-photo")}
      onOpenStall={() => openVerificationDocument(viewing.id, "vendor-stall")}
    />

    <div className="mini-head">Submitted Documents</div>

    <div className="button-row">
      {viewing.verification.documents?.profile_photo && (
        <button
          className="secondary-btn"
          disabled={documentLoading}
          onClick={() =>
            openVerificationDocument(viewing.id, "profile-photo")
          }
        >
          View Profile Photo
        </button>
      )}
      {viewing.verification.documents?.permit && (
        <button
          className="secondary-btn"
          disabled={documentLoading}
          onClick={() =>
            openVerificationDocument(viewing.id, "vendor-permit")
          }
        >
          View Vendor Permit
        </button>
      )}

      {viewing.verification.documents?.stall_photo && (
        <button
          className="secondary-btn"
          disabled={documentLoading}
          onClick={() =>
            openVerificationDocument(viewing.id, "vendor-stall")
          }
        >
          View Stall Photo
        </button>
      )}

      {viewing.verification.documents?.authorization && (
        <button
          className="secondary-btn"
          disabled={documentLoading}
          onClick={() =>
            openVerificationDocument(viewing.id, "lgu-authorization")
          }
        >
          View LGU Authorization
        </button>
      )}
    </div>

    {!Object.values(viewing.verification.documents || {}).some(Boolean) && (
      <p>No verification documents were uploaded.</p>
    )}
  </>
)}

{viewing.status === "Rejected" && (
  <>
    <div className="mini-head">Rejection Details</div>

    <div className="profile-grid">
      <div className="profile-field">
        <span>Rejection Reason</span>
        <strong>
          {viewing.rejectionReason || "Not provided"}
        </strong>
      </div>
    </div>
  </>
)}

            <div className="mini-head">Account History</div>
            <div className="history-list">
              {userHistory(viewing).length === 0 ? (
                <p className="empty-row">No recorded activity for this account yet.</p>
              ) : (
                userHistory(viewing).map((l) => (
                  <div className="history-item" key={l.id}>
                    <div>
                      <strong>{l.action}</strong>
                      <p>{l.module}</p>
                    </div>
                    <small>{l.date}</small>
                  </div>
                ))
              )}
            </div>

            </div>
            </div>

            <div className="button-row pm-actions">
              {viewing.status !== "Pending" && viewing.status !== "Rejected" && viewing.id !== currentUserId && (
                <>
                  <button className="secondary-btn" onClick={() => setFormAccount(viewing)}>✎ Edit User</button>
                  <button className="secondary-btn" onClick={() => resetPassword(viewing)}>🔑 Reset Password</button>
                  <button className="secondary-btn" onClick={() => { toggleActive(viewing); setViewing(null); }}>
                    {viewing.status === "Active" ? "⏸ Deactivate" : "▶ Activate"}
                  </button>
                </>
              )}
              <button className="primary-btn" onClick={() => setViewing(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="tabs">
          {["All Users", "Inactive", "Pending"].map((t) => (
            <button
              key={t}
              className={tab === t ? "tab active-tab" : "tab"}
              onClick={() => setTab(t)}
            >
              {t === "Pending" ? "Pending Approval" : t}
              {t === "Pending" && pendingCount > 0 && <span className="tab-count">{pendingCount}</span>}
            </button>
          ))}
        </div>

        <div className="table-tools">
          <div className="search-box">
            🔍
            <input
              type="text"
              placeholder="Search users..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option>All Roles</option>
            {ACCOUNT_ROLES.map((role) => <option key={role}>{role}</option>)}
          </select>
        </div>

        <div className="users-table-wrap">
        <PagedTable className="users-table">
          <thead>
            <tr>
              <th>USER</th>
              <th>USERNAME</th>
              <th>ROLE</th>
              <th>MUNICIPALITY</th>
              <th>ONLINE</th>
              <th>LAST LOGIN</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan="8" className="empty-row">No users found.</td>
              </tr>
            ) : (
              visible.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div className="user-cell">
                      <TableUserPhoto account={u} />
                      <div>
                        <strong>{u.name}</strong>
                        <small>{u.email}</small>
                      </div>
                    </div>
                  </td>
                  <td>{u.username}</td>
                  <td>
                    <span className={`role ${roleClass(u.role)}`}>{u.role}</span>
                    {u.status === "Pending" && u.role === "LGU Officer" && (
                      <small className="verify-flag">⚠ Needs identity verification</small>
                    )}
                  </td>
                  <td>{u.municipality}</td>
                  <td><Presence online={u.online} lastSeen={u.lastSeen} /></td>
                  <td>{u.lastLogin}</td>
                  <td>
                    <span className={`badge ${u.status.toLowerCase()}`}>{u.status}</span>
                  </td>
                  <td>
                    {u.status === "Pending" ? (
                      <div className="action-buttons">
                        <button className="approve" onClick={() => approve(u)}>Approve</button>
                        <button className="reject" onClick={() => reject(u)}>Reject</button>
                        <div className="action-icons inline-icons">
                          <button title="View Profile" onClick={() => setViewing(u)}>👁</button>
                        </div>
                      </div>
                    ) : (
                      <div className="action-icons user-actions">
                        <button title="View Profile" aria-label={`View ${u.name}`} onClick={() => setViewing(u)}>👁</button>
                        {u.id === currentUserId ? (
                          <small className="muted-text">You</small>
                        ) : u.status !== "Rejected" && (
                          <>
                            <button title="Edit" aria-label={`Edit ${u.name}`} onClick={() => setFormAccount(u)}>✎</button>
                            <button title="Reset Password" aria-label={`Reset password for ${u.name}`} onClick={() => resetPassword(u)}>🔑</button>
                            <button
                              title={u.status === "Active" ? "Deactivate" : "Activate"}
                              aria-label={`${u.status === "Active" ? "Deactivate" : "Activate"} ${u.name}`}
                              onClick={() => toggleActive(u)}
                            >
                              {u.status === "Active" ? "⏸" : "▶"}
                            </button>
                          </>
                        )}
                        {u.id !== currentUserId && (
                          <button title="Delete" aria-label={`Delete ${u.name}`} onClick={() => deleteAccount(u)}>✕</button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </PagedTable>
        </div>
      </div>
    </>
  );
}

/* ================================================================
   FISH SPECIES
   ================================================================ */

function FishSpecies({ species, setSpecies, priceRecords, notify }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [form, setForm] = useState({ name: "", scientific: "", price_class: "common", description: "", photo_credit: "" });
  const [photoFile, setPhotoFile] = useState(null);
  const [speciesSaving, setSpeciesSaving] = useState(false);
  // NOTE: price records are grouped by fish ONCE (one pass over all records),
  // instead of searching all records again for every fish on every key press.
  const recordsByFish = useMemo(() => {
    const groups = new Map();
    for (const r of priceRecords) {
      if (r.status === "Deleted") continue;
      if (!groups.has(r.species)) groups.set(r.species, []);
      groups.get(r.species).push(r);
    }
    return groups;
  }, [priceRecords]);
  const recordsFor = (name) => recordsByFish.get(name) || [];
  const priceCount = Object.fromEntries(species.map((s) => [s.name, recordsFor(s.name).length]));
  // Typing stays smooth: the list is filtered a moment after the key press.
  const deferredSearch = useDeferredValue(search);
  const visible = sortSpecies(
    species.filter((s) =>
      (statusFilter === "all" || s.status === statusFilter) &&
      [s.name, s.scientific, s.description].join(" ").toLowerCase().includes(deferredSearch.toLowerCase())
    ),
    sortBy,
    { name: (s) => s.name, created: (s) => s.createdAt, prices: (s) => priceCount[s.name] || 0 },
  );

  const openAdd = () => {
    setEditing(null);
    setForm({ name: "", scientific: "", price_class: "common", description: "", photo_credit: "" });
    setPhotoFile(null);
    setShowForm(true);
  };

  const openEdit = (s) => {
    setEditing(s);
    setForm({ ...s });
    setPhotoFile(null);
    setShowForm(true);
  };

  const speciesRequest = async (url, method, body = null) => {
  const token = localStorage.getItem("authToken");

  if (!token) {
    throw new Error("Your session has expired. Please log in again.");
  }

  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Token ${token}`,
      ...(body !== null ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== null ? { body: JSON.stringify(body) } : {}),
  });

  if (response.ok) {
    return response.status === 204 ? null : response.json();
  }

  let details = null;

  try {
    details = await response.json();
  } catch {
    // The server may return an HTML error page.
  }

  const message =
    details?.message ||
    details?.detail ||
    (details && Object.entries(details)
      .map(([field, errors]) =>
        `${field}: ${Array.isArray(errors) ? errors.join(", ") : errors}`
      )
      .join("; ")) ||
    `Request failed (${response.status}).`;

  throw new Error(message);
};

  const save = async () => {
  if (speciesSaving) return;

  const name = form.name.trim();

  if (!name) {
    notify("Species name is required.");
    return;
  }

  const payload = {
    name,
    scientific_name: form.scientific.trim(),
    price_class: form.price_class || "common",
    description: form.description.trim(),
    photo_credit: (form.photo_credit || "").trim(),
    aliases: splitNames(form.aliases),
  };

  setSpeciesSaving(true);

  try {
    const url = editing
      ? `${API_BASE_URL}/fish-species/${editing.id}/`
      : `${API_BASE_URL}/fish-species/`;

    let result = await speciesRequest(
      url,
      editing ? "PATCH" : "POST",
      payload
    );

    // NOTE: the server's note: a possible duplicate, maybe not a fish, or a name
    // merged before (already_merged: nothing was added, so no photo is uploaded).
    const warning = result?.duplicate_warning;
    const known = Boolean(result?.already_merged);
    if (photoFile && !known) {
      result = await uploadSpeciesPhoto(result.id, photoFile);
    }

    const updated = mapDatabaseSpecies(result);

    setSpecies((prev) =>
      editing
        ? prev.map((item) =>
            item.id === editing.id ? updated : item
          )
        : known
          ? prev.map((item) => (item.id === updated.id ? updated : item))
          : [...prev, updated]
    );


    notify(warning || (editing ? "Species updated successfully." : "Species added successfully."));
    setShowForm(false);
    setEditing(null);
  } catch (error) {
    console.error("Fish species save error:", error);
    notify(error.message);
  } finally {
    setSpeciesSaving(false);
  }
};

const toggleStatus = async (s) => {
  if (speciesSaving) return;

  const nextActive = s.status !== "Active";

  if (
    !nextActive &&
    !await askConfirm(`Deactivate ${s.name}? It will no longer be available for new price entries.`)
  ) {
    return;
  }

  setSpeciesSaving(true);

  try {
    const result = await speciesRequest(
      `${API_BASE_URL}/fish-species/${s.id}/`,
      "PATCH",
      { is_active: nextActive }
    );

    const updated = mapDatabaseSpecies(result);

    setSpecies((prev) =>
      prev.map((item) => item.id === s.id ? updated : item)
    );


    notify(`${s.name} is now ${nextActive ? "active" : "inactive"}.`);
  } catch (error) {
    console.error("Species status error:", error);
    notify(error.message);
  } finally {
    setSpeciesSaving(false);
  }
};

 // Remove a mistaken fish: delete it, or merge it into the correct fish when it has prices.
 const remover = useRemoveFish({
  notify,
  species,
  onDone: () => fetchAll("/fish-species/").then((rows) => setSpecies(rows.map(mapDatabaseSpecies))).catch(() => {}),
 });
 const remove = (s) => remover.start(s);


  return (
    <>
      {remover.dialog}
      <div className="page-title">
        <div>
          <h2>Fish Species</h2>
          <p>Fish tracked by the system.</p>
        </div>
        <button className="primary-btn" onClick={openAdd}>+ Add Species</button>
      </div>

      {/* NOTE: two catalog checks side by side; each opens its own pop-up. */}
      <div className="catalog-checks">
        <NonFishItems notify={notify} species={species} refreshKey={species.length}
          onRemoved={() => fetchAll("/fish-species/").then((rows) => setSpecies(rows.map(mapDatabaseSpecies))).catch(() => {})} />
        <SimilarFishNames notify={notify} species={species} refreshKey={species.length}
          onMerged={() => fetchAll("/fish-species/").then((rows) => setSpecies(rows.map(mapDatabaseSpecies))).catch(() => {})} />
      </div>

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <div className="modal profile-modal fish-form-modal" role="dialog" aria-modal="true" aria-labelledby="admin-species-title" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h3 id="admin-species-title">{editing ? "Edit Species" : "Add New Species"}</h3>
                <p>Changes are saved directly to AquaTimbang's database.</p>
              </div>
              <button className="modal-close" onClick={() => setShowForm(false)} aria-label="Close">✕</button>
            </div>

            <div className="pm-body">
              <div className="pm-side">
                <FishPhotoPanel
                  fish={editing}
                  name={form.name}
                  file={photoFile}
                  onChange={setPhotoFile}
                  credit={form.photo_credit}
                  onCreditChange={(value) => setForm((old) => ({ ...old, photo_credit: value }))}
                />
              </div>

              <div className="pm-main">
                <div className="form-group">
                  <label htmlFor="admin-species-name">Common Name</label>
                  <FishNameField id="admin-species-name" value={form.name} currentName={editing?.name}
                    onChange={(name) => setForm((old) => ({ ...old, name }))}
                    onPick={(fish) => setForm((old) => ({ ...old, scientific: fish.scientific_name || old.scientific }))} />
                </div>

                <OtherNamesField id="admin-species-aliases" value={form.aliases || ""}
                  onChange={(aliases) => setForm((old) => ({ ...old, aliases }))} />

                <div className="form-group">
                  <label htmlFor="admin-species-scientific">Scientific Name</label>
                  <input id="admin-species-scientific" value={form.scientific} placeholder="Leave blank to fill in automatically for known fish" onChange={(e) => setForm({ ...form, scientific: e.target.value })} />
                </div>

                <div className="form-group">
                  <label htmlFor="admin-species-class">Price class</label>
                  <select id="admin-species-class" value={form.price_class || "common"} onChange={(e) => setForm({ ...form, price_class: e.target.value })}>
                    <option value="common">Common fish</option>
                    <option value="first_class">First-class fish</option>
                  </select>
                  <small className="field-help">Decides which allowed price range in System Configuration is used.</small>
                </div>

                <div className="form-group">
                  <label htmlFor="admin-species-description">Description</label>
                  <textarea id="admin-species-description" rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
              </div>
            </div>

            <div className="button-row pm-actions">
              <button className="secondary-btn" onClick={() => setShowForm(false)}>Cancel</button>
              <button className="primary-btn" onClick={save} disabled={speciesSaving}>{speciesSaving ? "Saving..." : editing ? "Save Changes" : "Add Species"}</button>
            </div>
          </div>
        </div>
      )}

      {viewing && (
        <div className="modal-backdrop" onClick={() => setViewing(null)}>
          <div className="modal profile-modal fish-form-modal species-view" role="dialog" aria-modal="true" aria-labelledby="species-details-title" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 id="species-details-title">Species Details</h3>
              <button className="modal-close" onClick={() => setViewing(null)} aria-label="Close">✕</button>
            </div>

            <div className="pm-body">
              <aside className="pm-side">
                <FishPhotoView fish={viewing} />
                <div className="species-side-info">
                  <strong>{viewing.name}</strong>
                  {viewing.scientific && <em>{viewing.scientific}</em>}
                  <div className="profile-badges">
                    <span className={`badge ${viewing.status === "Active" ? "success" : "inactive"}`}>{viewing.status}</span>
                    {viewing.price_class === "first_class" && <span className="badge pending">First-class</span>}
                  </div>
                  {viewing.photo_credit && <small className="fish-credit">Photo: {viewing.photo_credit}</small>}
                </div>
              </aside>

              <div className="pm-main">
                <div className="mini-head" style={{ marginTop: 0 }}>Description</div>
                <div className="info-box">{viewing.description || "No description yet."}</div>

                <div className="profile-grid" style={{ marginTop: 14 }}>
                  <div className="profile-field">
                    <span>Date Added</span>
                    <strong>{viewing.dateAdded}</strong>
                  </div>
                  <div className="profile-field">
                    <span>Price Records</span>
                    <strong>{recordsFor(viewing.name).length}</strong>
                  </div>
                </div>

                <div className="mini-head">Recent Price History</div>
                <div className="history-list">
                  {recordsFor(viewing.name).slice(0, 6).length === 0 ? (
                    <p className="empty-row">No price records for this species yet.</p>
                  ) : (
                    recordsFor(viewing.name).slice(0, 6).map((r) => (
                      <div className="history-item" key={r.id}>
                        <div>
                          <strong>{peso(r.price)} / kg</strong>
                          <p>{r.municipality}{r.market ? ` · ${r.market}` : ""}{r.status === "Corrected" ? " · corrected" : ""}</p>
                        </div>
                        <small>{fmtDate(r.date)}</small>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="button-row pm-actions">
              <button className="secondary-btn" onClick={() => { setViewing(null); openEdit(viewing); }}>
                Edit Species
              </button>
              <button className="primary-btn" onClick={() => setViewing(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="table-tools">
          <div className="search-box">
            🔍
            <input
              type="text"
              placeholder="Search species..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <SpeciesFilterBar status={statusFilter} onStatus={setStatusFilter} sort={sortBy} onSort={setSortBy}
            counts={{ all: species.length, Active: species.filter((s) => s.status === "Active").length, Inactive: species.filter((s) => s.status === "Inactive").length }} />
        </div>

        {/* NOTE: stay on the same page after Edit / Activate / Deactivate / Remove;
            go back to page 1 only when the search, filter or sort changes. */}
        {/* NOTE: fixed column widths, so the columns stay in the same place on
            every page (before, a long description on one page moved them). */}
        <PagedTable style={{ tableLayout: "fixed", minWidth: 900 }} resetKey={`${search}|${statusFilter}|${sortBy}`}>
          <colgroup><col style={{ width: "24%" }} /><col style={{ width: "28%" }} /><col style={{ width: "12%" }} /><col style={{ width: "11%" }} /><col style={{ width: "10%" }} /><col style={{ width: "15%" }} /></colgroup>
          <thead>
            <tr>
              <th>SPECIES</th>
              <th>DESCRIPTION</th>
              <th>DATE ADDED</th>
              <th>PRICE RECORDS</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan="6" className="empty-row">No species found.</td>
              </tr>
            ) : (
              visible.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="species-cell">
                      <FishThumb fish={s} size={38} />
                      <div>
                        <strong>{s.name}</strong>
                        <small>{s.scientific}</small>
                      </div>
                    </div>
                  </td>
                  {/* NOTE: long descriptions are cut to 2 lines; the full text shows on hover and in View. */}
                  <td><span className="desc-clamp" title={s.description || ""}>{s.description || "—"}</span></td>
                  <td>{s.dateAdded}</td>
                  <td>{recordsFor(s.name).length}</td>
                  <td><span className={`badge ${s.status === "Active" ? "success" : "inactive"}`}>{s.status}</span></td>
                  <td>
                    <div className="action-icons">
                      <button title="View Details" onClick={() => setViewing(s)}>👁</button>
                      <button title="Edit" onClick={() => openEdit(s)}>✎</button>
                      <button
                        title={s.status === "Active" ? "Deactivate" : "Reactivate"}
                        onClick={() => toggleStatus(s)}
                      >
                        ◉
                      </button>
                      <button title="Delete" onClick={() => remove(s)}>✕</button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </PagedTable>
      </div>
    </>
  );
}

/* ================================================================
   MUNICIPALITY & MARKET MANAGEMENT
   ================================================================ */

// Public markets per municipality, stored in the database. Vendors pick
// from this list when they register.
function MarketsCard({ municipalities, notify }) {
  const [markets, setMarkets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [form, setForm] = useState(null); // null: closed; { id?, name, municipality }
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchAll("/markets/")
      .then((rows) => { if (!cancelled) { setMarkets(rows); setError(""); } })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const send = async (path, method, body) => {
    const response = await fetch(apiUrl(path), {
      method,
      headers: authHeaders(body ? { "Content-Type": "application/json" } : {}),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = data && typeof data === "object" ? Object.values(data).flat().map(String).join(" ") : "";
      throw new Error(message || `Request failed (HTTP ${response.status}).`);
    }
    return data;
  };

  const save = async () => {
    if (!form.name.trim() || !form.municipality) {
      notify("Enter the market name and choose its municipality.");
      return;
    }
    setSaving(true);
    try {
      const body = { name: form.name.trim(), municipality: Number(form.municipality) };
      if (form.id) await send(`/markets/${form.id}/`, "PATCH", body);
      else await send("/markets/", "POST", body);
      notify(form.id ? "Market updated." : "Market added.");
      setForm(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      notify(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (m) => {
    try {
      await send(`/markets/${m.id}/`, "PATCH", { is_active: !m.is_active });
      notify(`${m.name} ${m.is_active ? "deactivated" : "activated"}.`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      notify(err.message);
    }
  };

  const activeMunicipalities = municipalities.filter((m) => m.status === "Active");

  return (
    <div className="config-card">
      <div className="config-header">
        <div className="config-icon orange">▤</div>
        <div>
          <h3>Markets</h3>
          <p>{markets.filter((m) => m.is_active).length} active · vendors choose from this list when registering</p>
        </div>
      </div>

      {form && (
        <div className="info-box" style={{ display: "grid", gap: 10, marginBottom: 12 }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label htmlFor="market-name">Market name</label>
            <input id="market-name" maxLength={150} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Carbon Market" />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label htmlFor="market-municipality">Municipality</label>
            <select id="market-municipality" value={form.municipality} onChange={(e) => setForm({ ...form, municipality: e.target.value })}>
              <option value="">Choose…</option>
              {activeMunicipalities.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="button-row" style={{ margin: 0 }}>
            <button className="secondary-btn" onClick={() => setForm(null)}>Cancel</button>
            <button className="primary-btn" onClick={save} disabled={saving}>{saving ? "Saving…" : form.id ? "Save Changes" : "Add Market"}</button>
          </div>
        </div>
      )}

      <PagedTable className="inner-table">
        <thead>
          <tr>
            <th>MARKET</th>
            <th>MUNICIPALITY</th>
            <th>VENDORS</th>
            <th>STATUS</th>
            <th>ACTIONS</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr><td colSpan="5" className="empty-row">Loading markets…</td></tr>
          ) : error ? (
            <tr><td colSpan="5" className="empty-row">{error}</td></tr>
          ) : markets.length === 0 ? (
            <tr><td colSpan="5" className="empty-row">No markets yet. Add the public markets in your area.</td></tr>
          ) : markets.map((m) => (
            <tr key={m.id}>
              <td><strong>{m.name}</strong></td>
              <td>{m.municipality_name}</td>
              <td>{m.vendor_count}</td>
              <td><span className={`badge ${m.is_active ? "success" : "inactive"}`}>{m.is_active ? "Active" : "Inactive"}</span></td>
              <td>
                <div className="action-icons">
                  <button title="Edit" onClick={() => setForm({ id: m.id, name: m.name, municipality: String(m.municipality) })}>✎</button>
                  <button title={m.is_active ? "Deactivate" : "Activate"} onClick={() => toggle(m)}>◉</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </PagedTable>

      {!form && (
        <button className="primary-btn full-btn card-bottom-btn" onClick={() => setForm({ name: "", municipality: "" })}>+ Add Market</button>
      )}
    </div>
  );
}

function MunicipalityMarket({ municipalities, onChanged, notify }) {
  const [muniForm, setMuniForm] = useState({ name: "", province: "" });
  const [showMuniForm, setShowMuniForm] = useState(false);
  const [editingMuni, setEditingMuni] = useState(null);
  const [saving, setSaving] = useState(false);

  const sendMunicipality = async (url, method, body) => {
    const response = await fetch(url, {
      method,
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = data && typeof data === "object" ? Object.values(data).flat().map(String).join(" ") : "";
      throw new Error(message || `Request failed (HTTP ${response.status}).`);
    }
    return data;
  };

  const openAddMuni = () => {
    setEditingMuni(null);
    setMuniForm({ name: "", province: "" });
    setShowMuniForm(true);
  };

  const openEditMuni = (m) => {
    setEditingMuni(m);
    setMuniForm({ name: m.name, province: m.province || "" });
    setShowMuniForm(true);
  };

  const saveMuni = async () => {
    if (!muniForm.name.trim() || !muniForm.province.trim()) {
      notify("Municipality name and province are required.");
      return;
    }
    setSaving(true);
    try {
      const body = { name: muniForm.name.trim(), province: muniForm.province.trim() };
      if (editingMuni) {
        await sendMunicipality(apiUrl(`/municipalities/${editingMuni.id}/`), "PATCH", body);
        notify("Municipality updated.");
      } else {
        await sendMunicipality(apiUrl("/municipalities/"), "POST", { ...body, is_active: true });
        notify("Municipality added.");
      }
      setShowMuniForm(false);
      onChanged();
    } catch (error) {
      notify(error.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleMuni = async (m) => {
    const activate = m.status !== "Active";
    try {
      await sendMunicipality(apiUrl(`/municipalities/${m.id}/`), "PATCH", { is_active: activate });
      notify(`${m.name} is now ${activate ? "active" : "inactive"}.`);
      onChanged();
    } catch (error) {
      notify(error.message);
    }
  };

  return (
    <>
      <div className="page-title">
        <div>
          <h2>Municipality &amp; Market Management</h2>
          <p>Manage municipalities and the public markets where fish vendors sell.</p>
        </div>
      </div>

      {showMuniForm && (
        <div className="modal-backdrop" onClick={() => setShowMuniForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{editingMuni ? "Edit Municipality" : "Add Municipality"}</h3>
              <button className="modal-close" onClick={() => setShowMuniForm(false)}>✕</button>
            </div>

            <div className="form-group">
              <label>Municipality Name</label>
              <input value={muniForm.name} onChange={(e) => setMuniForm({ ...muniForm, name: e.target.value })} />
            </div>

            <div className="form-group">
              <label>Province</label>
              <input value={muniForm.province} onChange={(e) => setMuniForm({ ...muniForm, province: e.target.value })} />
            </div>

            <div className="button-row">
              <button className="secondary-btn" onClick={() => setShowMuniForm(false)}>Cancel</button>
              <button className="primary-btn" onClick={saveMuni} disabled={saving}>
                {saving ? "Saving…" : editingMuni ? "Save Changes" : "Add Municipality"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="config-grid">

        <div className="config-card">
          <div className="config-header">
            <div className="config-icon blue">⚑</div>
            <div>
              <h3>Municipalities</h3>
              <p>Areas covered by AquaTimbang</p>
            </div>
          </div>

          <PagedTable className="inner-table">
            <thead>
              <tr>
                <th>NAME</th>
                <th>PROVINCE</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {municipalities.length === 0 ? (
                <tr><td colSpan="4" className="empty-row">No municipalities yet.</td></tr>
              ) : municipalities.map((m) => (
                <tr key={m.id}>
                  <td><strong>{m.name}</strong></td>
                  <td>{m.province || "—"}</td>
                  <td><span className={`badge ${m.status === "Active" ? "success" : "inactive"}`}>{m.status}</span></td>
                  <td>
                    <div className="action-icons">
                      <button title="Edit" onClick={() => openEditMuni(m)}>✎</button>
                      <button
                        title={m.status === "Active" ? "Deactivate" : "Reactivate"}
                        onClick={() => toggleMuni(m)}
                      >
                        ◉
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </PagedTable>

          {/* NOTE: same spacing as "+ Add Market", and both sit at the bottom of their cards, so they line up. */}
          <button className="primary-btn full-btn card-bottom-btn" onClick={openAddMuni}>+ Add Municipality</button>
        </div>

        <MarketsCard municipalities={municipalities} notify={notify} />

      </div>
    </>
  );
}

/* ================================================================
   PRICE RECORDS
   ================================================================ */

function PriceRecords({ priceRecords, error, species, municipalities, onChanged, notify, startTab = "Latest Day" }) {
  const [tab, setTab] = useState(startTab);
  const [search, setSearch] = useState("");
  const [speciesFilter, setSpeciesFilter] = useState("All Species");
  const [municipalityFilter, setMunicipalityFilter] = useState("All Municipalities");
  const [dateFilter, setDateFilter] = useState("");

  const latestDay = priceRecords.reduce((max, r) => (r.date > max ? r.date : max), "");
  const today = new Date().toLocaleDateString("en-CA");

  const base = priceRecords.filter((r) => {
    if (tab === "Latest Day") return r.date === latestDay;
    if (tab === "Published") return r.status === "Published";
    if (tab === "In Review") return ["Draft", "Pending Review", "Approved"].includes(r.status);
    if (tab === "Flagged / Rejected") return r.status === "Flagged" || r.status === "Rejected";
    if (tab === "Corrected") return r.isCorrection;
    return true;
  });

  const visible = base
    .filter((r) => speciesFilter === "All Species" || r.species === speciesFilter)
    .filter((r) => municipalityFilter === "All Municipalities" || r.municipality === municipalityFilter)
    .filter((r) => !dateFilter || r.date === dateFilter)
    .filter((r) =>
      [r.species, r.municipality, r.enteredBy].join(" ").toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));

  // Active species × municipality pairs with no price recorded today.
  const missing = [];
  species.filter((s) => s.status === "Active").forEach((sp) => {
    municipalities.filter((m) => m.status === "Active").forEach((mk) => {
      if (!priceRecords.some((r) => r.species === sp.name && r.municipality === mk.name && r.date === today)) {
        missing.push({ species: sp.name, municipality: mk.name });
      }
    });
  });

  const send = async (r, method, body) => {
    const response = await fetch(apiUrl(`/prices/${r.id}/`), {
      method,
      headers: authHeaders(body ? { "Content-Type": "application/json" } : {}),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      const message = data && typeof data === "object" ? Object.values(data).flat().map(String).join(" ") : "";
      throw new Error(message || `Request failed (HTTP ${response.status}).`);
    }
  };

  const deleteRecord = async (r) => {
    if (!await askConfirm(`Permanently delete this ${r.species} record (${peso(r.price)}, ${fmtDate(r.date)})?`)) return;
    try {
      await send(r, "DELETE");
      notify("Record deleted.");
      onChanged();
    } catch (err) {
      notify(err.message);
    }
  };

  // Fix a record's fish and/or price (published ones need a reason).
  const [correcting, setCorrecting] = useState(null);
  const correctRecord = (r) => setCorrecting(r);

  // A price published by mistake today can be removed (withdrawn) with a reason.
  const encodedToday = (r) =>
    r.createdAt && new Date(r.createdAt).toLocaleDateString("en-CA") === new Date().toLocaleDateString("en-CA");
  const withdrawRecord = async (r) => {
    const reason = await askText(
      `Remove the published ${r.species} price (${peso(r.price)}/kg, ${fmtDate(r.date)})?\n\nIt will no longer show as an official price. The record and your reason stay in the Activity Logs.`,
      "",
      { title: "Remove today's price", confirmLabel: "Remove price", numeric: false },
    );
    if (reason === null) return;
    if (reason.trim().length < 5) { notify("Write why this price is being removed."); return; }
    try {
      const data = await sendJson(`/prices/${r.id}/withdraw/`, "POST", { reason: reason.trim() });
      notify(data.message);
      onChanged();
    } catch (err) {
      notify(err.message);
    }
  };

  const exportCSV = async () => {
    await buildXlsx({
      title: "Price Records",
      columns: ["Date", "Fish Species", "Municipality", "Price per kg", "Entered By", "Status"],
      rows: visible.map((r) => [r.date, r.species, r.municipality, r.price, r.enteredBy, r.status]),
      filename: `aquatimbang_price_records_${new Date().toLocaleDateString("en-CA")}.xlsx`,
      sheetName: "Price Records",
    });
    notify("Price records exported to Excel.");
  };

  const badgeFor = (status) => ({ Published: "success", Flagged: "flagged", Rejected: "deleted", Approved: "approved" }[status] || "pending");

  return (
    <>
      {correcting && (
        <CorrectRecordDialog
          record={{
            id: correcting.id, fishId: correcting.speciesId, fishName: correcting.species,
            municipality: correcting.municipality, date: fmtDate(correcting.date), price: correcting.price,
            published: correcting.status === "Published",
          }}
          onClose={() => setCorrecting(null)}
          onSaved={(message) => { setCorrecting(null); notify(message); onChanged(); }}
        />
      )}
      <div className="page-title">
        <div>
          <h2>Price Records</h2>
          <p>View, filter, and audit price entries. Published prices from the last 12 months are shown; older history appears in Price Trends and Reports when you choose an older date range.</p>
        </div>
        <button className="secondary-btn" onClick={exportCSV} disabled={!visible.length}>↓ Export Excel</button>
      </div>

      {error && <div className="warn-box" role="alert">{error}</div>}

      {missing.length > 0 && (
        <div className="notice">
          <div className="notice-icon">!</div>
          <div>
            <strong>{missing.length} missing price record{missing.length > 1 ? "s" : ""} for today</strong>
            <p>
              {missing.slice(0, 8).map((m) => `${m.species} in ${m.municipality}`).join(", ")}
              {missing.length > 8 ? `, and ${missing.length - 8} more` : ""} —
              not yet encoded by any LGU officer.
            </p>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="tabs">
          {["Latest Day", "All", "Published", "In Review", "Corrected", "Flagged / Rejected"].map((t) => (
            <button
              key={t}
              className={tab === t ? "tab active-tab" : "tab"}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="table-tools">
          <div className="search-box">
            🔍
            <input
              type="text"
              placeholder="Search species, municipality, or encoder..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select value={speciesFilter} onChange={(e) => setSpeciesFilter(e.target.value)}>
            <option>All Species</option>
            {species.map((s) => <option key={s.id}>{s.name}</option>)}
          </select>

          <select value={municipalityFilter} onChange={(e) => setMunicipalityFilter(e.target.value)}>
            <option>All Municipalities</option>
            {municipalities.map((m) => <option key={m.id}>{m.name}</option>)}
          </select>

          <input
            className="date-input"
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />
        </div>

        <PagedTable>
          <thead>
            <tr>
              <th>DATE</th>
              <th>SPECIES</th>
              <th>MUNICIPALITY</th>
              <th>PRICE / KG</th>
              <th>ENTERED BY</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan="7" className="empty-row">No records match these filters.</td>
              </tr>
            ) : (
              visible.slice(0, 1000).map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.date)}</td>
                  <td><strong>{r.species}</strong></td>
                  <td>{r.municipality}{r.market ? <small className="market-tag">{r.market}</small> : null}</td>
                  <td>
                    <strong>{peso(r.price)}</strong>
                    {r.isCorrection && r.corrections.length > 0 && (
                      <small className="muted-text" style={{ display: "block" }} title={r.corrections.map((c) => `${c.previous_fish ? `${c.previous_fish} → ${c.new_fish}, ` : ""}${peso(c.previous_price)} → ${peso(c.new_price)}: ${c.reason} (${c.corrected_by || "—"})`).join("\n")}>
                        Corrected · was {peso(r.corrections[0].previous_price)}
                      </small>
                    )}
                  </td>
                  <td>{r.enteredBy}</td>
                  <td>
                    <span className={`badge ${badgeFor(r.status)}`}>{r.status}</span>
                  </td>
                  <td>
                    <div className="action-icons">
                      {r.status !== "Withdrawn" && <button title={r.status === "Published" ? "Correct record (fish or price)" : "Edit record"} onClick={() => correctRecord(r)}>✎</button>}
                      {r.status !== "Published" && r.status !== "Withdrawn" && <button title="Delete" onClick={() => deleteRecord(r)}>✕</button>}
                      {r.status === "Published" && encodedToday(r) && <button title="Remove (encoded today by mistake)" onClick={() => withdrawRecord(r)}>✕</button>}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </PagedTable>
        {visible.length > 1000 && <p className="empty-row">Showing the 1,000 most recent of {visible.length} records — export for the full list.</p>}
      </div>
    </>
  );
}

/* ================================================================
   SYSTEM CONFIGURATION
   ================================================================ */

function SystemConfiguration({ notify }) {
  const [saved, setSaved] = useState(null);
  const RANGE_KEYS = ["min_price_per_kg", "max_price_per_kg", "first_class_min_price_per_kg", "first_class_max_price_per_kg"];
  const [form, setForm] = useState({ min_price_per_kg: "", max_price_per_kg: "", first_class_min_price_per_kg: "", first_class_max_price_per_kg: "" });
  const [errors, setErrors] = useState({});
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [freshDays, setFreshDays] = useState("");
  const [savingDays, setSavingDays] = useState(false);
  const AUTO_KEYS = ["auto_publish_enabled", "auto_publish_min_vendors", "auto_publish_agreement_percent", "auto_publish_price_spread_percent"];
  const [auto, setAuto] = useState(null);
  const [savingAuto, setSavingAuto] = useState(false);
  const autoChanged = auto && saved && AUTO_KEYS.some((k) => String(auto[k]) !== String(saved[k]));
  const MARKUP_KEYS = ["fair_markup_percent", "high_markup_percent", "markup_basis"];
  const [markup, setMarkup] = useState(null);
  const [savingMarkup, setSavingMarkup] = useState(false);
  const markupChanged = markup && saved && MARKUP_KEYS.some((k) => String(markup[k] ?? "") !== String(saved[k] ?? ""));

  // Starting expected unsold % per fish condition (Profit Helper). NOTE: used
  // only until there are enough end-of-day records (backend/api/spoilage.py).
  const SPOIL_KEYS = ["spoilage_very_fresh_percent", "spoilage_fresh_percent", "spoilage_fair_percent", "spoilage_poor_percent", "spoilage_basis"];
  const [spoil, setSpoil] = useState(null);
  const [savingSpoil, setSavingSpoil] = useState(false);
  const spoilChanged = spoil && saved && SPOIL_KEYS.some((k) => String(spoil[k] ?? "") !== String(saved[k] ?? ""));
  const saveSpoil = async () => {
    setSavingSpoil(true);
    setErrors({});
    try {
      const data = await sendJson("/system-settings/", "PATCH", Object.fromEntries(SPOIL_KEYS.map((k) => [k, k === "spoilage_basis" ? spoil[k] : Number(spoil[k])])));
      setSaved(data);
      setSpoil(Object.fromEntries(SPOIL_KEYS.map((k) => [k, data[k] ?? ""])));
      notify("Saved. The Profit Helper uses these until vendors have enough end-of-day records.");
    } catch (error) {
      setErrors(error.fields || {});
      if (!error.fields || !Object.keys(error.fields).length) notify(error.message);
    } finally {
      setSavingSpoil(false);
    }
  };

  // NOTE: Automatic external factors (backend/api/auto_factors.py): the
  // place whose weather is fetched each day, and an on/off switch.
  const WX_KEYS = ["auto_factors_enabled", "weather_place", "weather_latitude", "weather_longitude"];
  const [wx, setWx] = useState(null);
  const [savingWx, setSavingWx] = useState(false);
  const wxChanged = wx && saved && WX_KEYS.some((k) => String(wx[k] ?? "") !== String(saved[k] ?? ""));
  const saveWx = async () => {
    setSavingWx(true);
    setErrors({});
    try {
      const data = await sendJson("/system-settings/", "PATCH", {
        auto_factors_enabled: wx.auto_factors_enabled,
        weather_place: wx.weather_place,
        weather_latitude: Number(wx.weather_latitude),
        weather_longitude: Number(wx.weather_longitude),
      });
      setSaved(data);
      setWx(Object.fromEntries(WX_KEYS.map((k) => [k, data[k] ?? ""])));
      notify("Saved. The next daily update uses these settings.");
    } catch (error) {
      setErrors(error.fields || {});
      if (!error.fields || !Object.keys(error.fields).length) notify(error.message);
    } finally {
      setSavingWx(false);
    }
  };

  // NOTE: Automatic merging of double fish names (backend/api/fish_merge.py):
  // an on/off switch that saves as soon as it is pressed.
  const [savingMerge, setSavingMerge] = useState(false);
  const saveMergeSwitch = async (on) => {
    setSavingMerge(true);
    try {
      const data = await sendJson("/system-settings/", "PATCH", { auto_merge_names_enabled: on });
      setSaved(data);
      notify(on ? "Saved. Clear double fish names are merged automatically." : "Saved. Double fish names now wait for a person to merge them.");
    } catch (error) {
      notify(error.message);
    } finally {
      setSavingMerge(false);
    }
  };

  const saveMarkup = async () => {
    setSavingMarkup(true);
    setErrors({});
    try {
      const data = await sendJson("/system-settings/", "PATCH", {
        fair_markup_percent: Number(markup.fair_markup_percent),
        high_markup_percent: Number(markup.high_markup_percent),
        markup_basis: markup.markup_basis,
      });
      setSaved(data);
      setMarkup(Object.fromEntries(MARKUP_KEYS.map((k) => [k, data[k]])));
      notify(`Saved. Vendors' markups up to ${Number(data.fair_markup_percent)}% are rated fair, and above ${Number(data.high_markup_percent)}% too high.`);
    } catch (error) {
      setErrors(error.fields || {});
      if (!error.fields || !Object.keys(error.fields).length) notify(error.message);
    } finally {
      setSavingMarkup(false);
    }
  };

  const saveAuto = async () => {
    setSavingAuto(true);
    setErrors({});
    try {
      const data = await sendJson("/system-settings/", "PATCH", {
        auto_publish_enabled: Boolean(auto.auto_publish_enabled),
        auto_publish_min_vendors: Number(auto.auto_publish_min_vendors),
        auto_publish_agreement_percent: Number(auto.auto_publish_agreement_percent),
        auto_publish_price_spread_percent: Number(auto.auto_publish_price_spread_percent),
      });
      setSaved(data);
      setAuto(Object.fromEntries(AUTO_KEYS.map((k) => [k, data[k]])));
      notify(data.auto_publish_enabled
        ? `Saved. Prices are published automatically when at least ${data.auto_publish_min_vendors} vendors (${data.auto_publish_agreement_percent}% or more) give the same reason with prices within ${data.auto_publish_price_spread_percent}%.`
        : "Saved. Automatic publishing is off; the LGU publishes every price.");
    } catch (error) {
      setErrors(error.fields || {});
      if (!error.fields || !Object.keys(error.fields).length) notify(error.message);
    } finally {
      setSavingAuto(false);
    }
  };

  const saveDays = async () => {
    setSavingDays(true);
    setErrors({});
    try {
      const data = await sendJson("/system-settings/", "PATCH", { landing_fresh_days: Number(freshDays) });
      setSaved(data);
      notify(`Saved. The public price board now shows prices checked within ${data.landing_fresh_days} days of the latest update.`);
    } catch (error) {
      setErrors(error.fields || {});
      if (!error.fields || !Object.keys(error.fields).length) notify(error.message);
    } finally {
      setSavingDays(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    sendJson("/system-settings/", "GET")
      .then((data) => {
        if (cancelled) return;
        setSaved(data);
        setForm(Object.fromEntries(RANGE_KEYS.map((key) => [key, data[key]])));
        setFreshDays(String(data.landing_fresh_days ?? 15));
        setAuto(Object.fromEntries(AUTO_KEYS.map((k) => [k, data[k]])));
        setMarkup(Object.fromEntries(MARKUP_KEYS.map((k) => [k, data[k] ?? ""])));
        setSpoil(Object.fromEntries(SPOIL_KEYS.map((k) => [k, data[k] ?? ""])));
        setWx(Object.fromEntries(WX_KEYS.map((k) => [k, data[k] ?? ""])));
      })
      .catch((error) => { if (!cancelled) setLoadError(error.message); });
    return () => { cancelled = true; };
  }, []);

  const save = async () => {
    setSaving(true);
    setErrors({});
    try {
      const data = await sendJson("/system-settings/", "PATCH", form);
      setSaved(data);
      notify("Price range saved. New and corrected prices must now fall within it.");
    } catch (error) {
      setErrors(error.fields || {});
      if (!error.fields || !Object.keys(error.fields).length) notify(error.message);
    } finally {
      setSaving(false);
    }
  };

  const changed = saved && RANGE_KEYS.some((key) => String(form[key]) !== String(saved[key]));
  const rangeInput = (key, id, label) => (
    <div className="form-group">
      <label htmlFor={id}>{label}</label>
      <div className="input-with-unit"><span>₱</span>
        <input id={id} type="number" min="0.01" step="0.01" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      </div>
      {errors[key] && <small className="field-error">{errors[key]}</small>}
    </div>
  );

  return (
    <>
      <div className="page-title">
        <div>
          <h2>System Configuration</h2>
          <p>System-wide parameters that control how AquaTimbang validates data.</p>
        </div>
      </div>

      {loadError && <div className="warn-box" role="alert">{loadError}</div>}

      <div className="config-grid">
        <div className="config-card">
          <div className="config-header">
            <div className="config-icon blue">₱</div>
            <div>
              <h3>Price Validation Range</h3>
              <p>Prices per kg outside the range for the fish's class are rejected when entered, imported or corrected</p>
            </div>
          </div>

          <h4 className="cfg-sub">Common fish <small>(e.g. Galunggong, Tamban, Tulingan)</small></h4>
          <div className="form-row">
            {rangeInput("min_price_per_kg", "cfg-min", "Minimum per kg")}
            {rangeInput("max_price_per_kg", "cfg-max", "Maximum per kg")}
          </div>

          <h4 className="cfg-sub">First-class fish <small>(e.g. Lapu-lapu, Maya-maya, Tanigue)</small></h4>
          <div className="form-row">
            {rangeInput("first_class_min_price_per_kg", "cfg-first-min", "Minimum per kg")}
            {rangeInput("first_class_max_price_per_kg", "cfg-first-max", "Maximum per kg")}
          </div>

          <div className="info-box">
            Each fish is set as Common or First-class in Fish Species. Existing prices are not changed.
            The LGU's Price Anomalies page uses the common fish range.
          </div>

          <button className="primary-btn full-btn" style={{ marginTop: 14 }} onClick={save} disabled={saving || !changed}>
            {saving ? "Saving…" : "Save Price Range"}
          </button>
          {saved?.updated_by_name && (
            <p className="muted-text" style={{ marginTop: 10 }}>
              Last changed by {saved.updated_by_name} on {formatAuditTimestamp(saved.updated_at)}.
            </p>
          )}
        </div>

        <div className="config-card">
          <div className="config-header">
            <div className="config-icon blue">🗓</div>
            <div>
              <h3>Public Price Board</h3>
              <p>How long a fish's price stays under Current prices on the public landing page</p>
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="cfg-fresh-days">Show prices checked within</label>
            <div className="input-with-unit input-with-unit-after">
              <input id="cfg-fresh-days" type="number" min="1" max="365" step="1" value={freshDays} onChange={(e) => setFreshDays(e.target.value)} />
              <span>days of the latest update</span>
            </div>
            {errors.landing_fresh_days && <small className="field-error">{errors.landing_fresh_days}</small>}
          </div>
          <div className="info-box">
            Counted from the day of the LGU's latest published price, not from today, so the board never goes empty
            when prices are not encoded for a while. Fish not checked within this time move to Older prices, with their date.
          </div>
          <button className="primary-btn full-btn" style={{ marginTop: 14 }} onClick={saveDays}
            disabled={savingDays || !saved || String(freshDays) === String(saved.landing_fresh_days) || !(Number(freshDays) >= 1)}>
            {savingDays ? "Saving…" : "Save"}
          </button>
        </div>

        <div className="config-card">
          <div className="config-header">
            <div className="config-icon green">✔</div>
            <div>
              <h3>Automatic Price Publishing</h3>
              <p>When vendors agree on a reason and a price, the fish's price is published without waiting for the LGU</p>
            </div>
          </div>
          {auto && (
            <>
              <label className="check-row" style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}>
                <input type="checkbox" checked={Boolean(auto.auto_publish_enabled)}
                  onChange={(e) => setAuto((a) => ({ ...a, auto_publish_enabled: e.target.checked }))} />
                Publish prices automatically when vendors agree
              </label>
              <div className="form-group">
                <label htmlFor="cfg-auto-min">Minimum agreeing vendors</label>
                <div className="input-with-unit input-with-unit-after">
                  <input id="cfg-auto-min" type="number" min="2" max="200" step="1" value={auto.auto_publish_min_vendors}
                    disabled={!auto.auto_publish_enabled} onChange={(e) => setAuto((a) => ({ ...a, auto_publish_min_vendors: e.target.value }))} />
                  <span>vendors (2 to 200)</span>
                </div>
                {errors.auto_publish_min_vendors && <small className="field-error">{errors.auto_publish_min_vendors}</small>}
              </div>
              <div className="form-group">
                <label htmlFor="cfg-auto-share">Share of vendors that must agree</label>
                <div className="input-with-unit input-with-unit-after">
                  <input id="cfg-auto-share" type="number" min="50" max="90" step="5" value={auto.auto_publish_agreement_percent}
                    disabled={!auto.auto_publish_enabled} onChange={(e) => setAuto((a) => ({ ...a, auto_publish_agreement_percent: e.target.value }))} />
                  <span>% or more (50 to 90)</span>
                </div>
                {errors.auto_publish_agreement_percent && <small className="field-error">{errors.auto_publish_agreement_percent}</small>}
              </div>
              <div className="form-group">
                <label htmlFor="cfg-auto-spread">Prices count as the same within</label>
                <div className="input-with-unit input-with-unit-after">
                  <input id="cfg-auto-spread" type="number" min="5" max="50" step="1" value={auto.auto_publish_price_spread_percent}
                    disabled={!auto.auto_publish_enabled} onChange={(e) => setAuto((a) => ({ ...a, auto_publish_price_spread_percent: e.target.value }))} />
                  <span>% of each other (5 to 50)</span>
                </div>
                {errors.auto_publish_price_spread_percent && <small className="field-error">{errors.auto_publish_price_spread_percent}</small>}
              </div>
              <div className="info-box">
                Recommended: at least <b>100 vendors</b>, <b>60%</b>, and prices within <b>15%</b>. The agreeing vendors' price
                counts <b>30%</b> at the minimum and grows to <b>70%</b> at double the minimum (with 100: 100 vendors 30%,
                150 vendors 50%, 200 or more 70%); the price history counts the rest. When they don't agree, the LGU publishes
                the price on Price Recommendations.
              </div>
              <button className="primary-btn full-btn" style={{ marginTop: 14 }} onClick={saveAuto}
                disabled={savingAuto || !autoChanged}>
                {savingAuto ? "Saving…" : "Save"}
              </button>
            </>
          )}
        </div>

        <div className="config-card">
          <div className="config-header">
            <div className="config-icon green">%</div>
            <div>
              <h3>Fair Markup Limits</h3>
              <p>How the vendors' Fair Price Calculator rates a selling price: markup = (selling price − cost per kg) ÷ cost per kg</p>
            </div>
          </div>
          {markup && (
            <>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="cfg-fair-markup">Fair markup, up to</label>
                  <div className="input-with-unit input-with-unit-after">
                    <input id="cfg-fair-markup" type="number" min="1" max="100" step="0.5" value={markup.fair_markup_percent}
                      onChange={(e) => setMarkup((m) => ({ ...m, fair_markup_percent: e.target.value }))} />
                    <span>%</span>
                  </div>
                  {errors.fair_markup_percent && <small className="field-error">{errors.fair_markup_percent}</small>}
                </div>
                <div className="form-group">
                  <label htmlFor="cfg-high-markup">Too high, above</label>
                  <div className="input-with-unit input-with-unit-after">
                    <input id="cfg-high-markup" type="number" min="1" max="200" step="0.5" value={markup.high_markup_percent}
                      onChange={(e) => setMarkup((m) => ({ ...m, high_markup_percent: e.target.value }))} />
                    <span>%</span>
                  </div>
                  {errors.high_markup_percent && <small className="field-error">{errors.high_markup_percent}</small>}
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="cfg-markup-basis">Basis of these numbers</label>
                <input id="cfg-markup-basis" type="text" maxLength={300} value={markup.markup_basis}
                  placeholder="e.g. Survey of 25 vendors, Carbon Market, January 2027"
                  onChange={(e) => setMarkup((m) => ({ ...m, markup_basis: e.target.value }))} />
                {errors.markup_basis && <small className="field-error">{errors.markup_basis}</small>}
              </div>
              {!String(saved?.markup_basis || "").trim() && (
                <div className="warn-box">Default values. Replace them with your survey results and write the basis above.</div>
              )}
              <div className="info-box">
                Between the two limits a markup is rated <b>High</b>. The fair markup is also used for the vendor's
                suggested price (cost per kg + fair markup, no higher than the LGU price). Vendors see the basis under the calculator.
              </div>
              <button className="primary-btn full-btn" style={{ marginTop: 14 }} onClick={saveMarkup}
                disabled={savingMarkup || !markupChanged || !(Number(markup.fair_markup_percent) > 0) || !(Number(markup.high_markup_percent) > 0)}>
                {savingMarkup ? "Saving…" : "Save"}
              </button>
            </>
          )}
        </div>

        <div className="config-card">
          <div className="config-header">
            <div className="config-icon orange">🐟</div>
            <div>
              <h3>Expected Unsold by Fish Condition</h3>
              <p>Starting % of fish left unsold or spoiled, used by the vendors' Profit Helper until there are enough end-of-day records</p>
            </div>
          </div>
          {spoil && (
            <>
              <div className="form-row">
                {[["spoilage_very_fresh_percent", "Very fresh"], ["spoilage_fresh_percent", "Fresh"], ["spoilage_fair_percent", "Fair"], ["spoilage_poor_percent", "Poor"]].map(([key, label]) => (
                  <div className="form-group" key={key}>
                    <label htmlFor={`cfg-${key}`}>{label}</label>
                    <div className="input-with-unit input-with-unit-after">
                      <input id={`cfg-${key}`} type="number" min="0" max="90" step="0.5" value={spoil[key]}
                        onChange={(e) => setSpoil((v) => ({ ...v, [key]: e.target.value }))} />
                      <span>%</span>
                    </div>
                    {errors[key] && <small className="field-error">{errors[key]}</small>}
                  </div>
                ))}
              </div>
              <div className="form-group">
                <label htmlFor="cfg-spoilage-basis">Basis of these numbers</label>
                <input id="cfg-spoilage-basis" type="text" maxLength={300} value={spoil.spoilage_basis}
                  placeholder="e.g. Survey of 25 vendors, Carbon Market, January 2027"
                  onChange={(e) => setSpoil((v) => ({ ...v, spoilage_basis: e.target.value }))} />
              </div>
              {!String(saved?.spoilage_basis || "").trim() && (
                <div className="warn-box">Default values. Replace them with your survey results and write the basis above.</div>
              )}
              <div className="info-box">
                Once a vendor has <b>3</b> end-of-day records for a fish and condition (last 60 days), their own leftover rate is
                used; otherwise the average of all vendors' records (<b>5</b> or more); otherwise these starting values.
                Rate = kilos left ÷ kilos bought × 100.
              </div>
              <button className="primary-btn full-btn" style={{ marginTop: 14 }} onClick={saveSpoil} disabled={savingSpoil || !spoilChanged}>
                {savingSpoil ? "Saving…" : "Save"}
              </button>
            </>
          )}
        </div>

        <div className="config-card">
          <div className="config-header">
            <div className="config-icon green"><Icon name="merge" size={20} /></div>
            <div>
              <h3>Automatic Fish Names</h3>
              <p>Merges two spellings of one fish, e.g. Andohaw into Anduhaw</p>
            </div>
          </div>
          {saved && (
            <>
              <div className="toggle-row">
                <div><strong>Merge clear double names</strong><p>Unclear pairs always wait for a person.</p></div>
                <label className="switch"><input type="checkbox" aria-label="Merge clear double names" checked={!!saved.auto_merge_names_enabled} disabled={savingMerge}
                  onChange={(e) => saveMergeSwitch(e.target.checked)} /><span className="slider"></span></label>
              </div>
              <div className="info-box">
                Merged only when the spelling matches, the scientific names do not disagree, prices are at least <b>75%</b> alike,
                and the two were never priced on the same day. See or undo merges in <b>Fish Species → Duplicate names → Merged names</b>.
              </div>
            </>
          )}
        </div>

        <div className="config-card">
          <div className="config-header">
            <div className="config-icon orange">☁</div>
            <div>
              <h3>Automatic External Factors</h3>
              <p>Holidays, weather and fuel price filled in once a day for the forecast</p>
            </div>
          </div>
          {wx && (
            <>
              <div className="toggle-row">
                <div><strong>Fill in every day</strong><p>Days saved by LGU Officers are never changed.</p></div>
                <label className="switch"><input type="checkbox" checked={!!wx.auto_factors_enabled}
                  onChange={(e) => setWx((v) => ({ ...v, auto_factors_enabled: e.target.checked }))} /><span className="slider"></span></label>
              </div>
              <div className="form-group">
                <label htmlFor="cfg-weather-place">Weather place</label>
                <input id="cfg-weather-place" type="text" maxLength={100} value={wx.weather_place}
                  onChange={(e) => setWx((v) => ({ ...v, weather_place: e.target.value }))} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="cfg-weather-lat">Latitude</label>
                  <input id="cfg-weather-lat" type="number" step="0.0001" value={wx.weather_latitude}
                    onChange={(e) => setWx((v) => ({ ...v, weather_latitude: e.target.value }))} />
                  {errors.weather_latitude && <small className="field-error">{errors.weather_latitude}</small>}
                </div>
                <div className="form-group">
                  <label htmlFor="cfg-weather-lon">Longitude</label>
                  <input id="cfg-weather-lon" type="number" step="0.0001" value={wx.weather_longitude}
                    onChange={(e) => setWx((v) => ({ ...v, weather_longitude: e.target.value }))} />
                  {errors.weather_longitude && <small className="field-error">{errors.weather_longitude}</small>}
                </div>
              </div>
              <div className="info-box">
                Last update: <b>{saved?.auto_factors_last_run ? new Date(saved.auto_factors_last_run).toLocaleString("en-PH") : "not yet"}</b>
                {saved?.auto_factors_last_result && <><br />{saved.auto_factors_last_result}</>}
              </div>
              <button className="primary-btn full-btn" style={{ marginTop: 14 }} onClick={saveWx} disabled={savingWx || !wxChanged}>
                {savingWx ? "Saving…" : "Save"}
              </button>
            </>
          )}
        </div>

        <div className="config-card">
          <div className="config-header">
            <div className="config-icon orange">⚙</div>
            <div>
              <h3>Login Security</h3>
              <p>Set on the server in backend/.env</p>
            </div>
          </div>
          <div className="profile-grid">
            <div className="profile-field"><span>Idle logout</span><strong>{localStorage.getItem("sessionIdleMinutes") || 30} minutes</strong></div>
            <div className="profile-field"><span>Account lock</span><strong>After repeated wrong passwords</strong></div>
          </div>
          <p className="muted-text" style={{ marginTop: 12 }}>
            Change SESSION_IDLE_MINUTES, LOGIN_MAX_ATTEMPTS and LOGIN_LOCKOUT_MINUTES in backend/.env, then restart the server.
          </p>
        </div>
      </div>
    </>
  );
}

/* ================================================================
   ACTIVITY LOGS
   ================================================================ */

function ActivityLogs({ notify }) {
  const fishLookup = useFishLookup();
  const [selectedLog, setSelectedLog] = useState(null);
  const { records, loading, error, refresh } = useDjangoActivityLogs();
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("All Actions");
  const [role, setRole] = useState("All Roles");
  const [moduleFilter, setModuleFilter] = useState("All Modules");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const actions = [...new Set(records.map(l => l.action).filter(Boolean))].sort();
  const roles = [...new Set(records.map(l => l.actor_role).filter(Boolean))].sort();
  const modules = [...new Set(records.map(auditModule))].sort();
  const visible = records.filter(l => {
    const day = l.created_at ? l.created_at.slice(0, 10) : "";
    return (action === "All Actions" || l.action === action)
      && (role === "All Roles" || l.actor_role === role)
      && (moduleFilter === "All Modules" || auditModule(l) === moduleFilter)
      && (!from || day >= from) && (!to || day <= to)
      && [l.actor_username, l.actor_role, auditModule(l), l.action, l.target_name, l.target_type, formatAuditDetails(l.details)]
        .join(" ").toLowerCase().includes(search.toLowerCase());
  });

  return (
    <>
      <div className="page-title">
        <div>
          <h2>Activity Logs</h2>
          <p>Permanent activity records from Django for supported AquaTimbang modules.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="secondary-btn" onClick={refresh} disabled={loading}>↻ Refresh</button>
          <button className="secondary-btn" disabled={!visible.length} onClick={async () => {
            await exportAuditCsv(visible, `aquatimbang_activity_logs_${new Date().toLocaleDateString("en-CA")}.xlsx`);
            notify("Activity logs exported to Excel.");
          }}>↓ Export Excel</button>
        </div>
      </div>
      <div className="log-summary">
        <div className="mini-stat"><span>Recorded Events</span><strong>{records.length}</strong></div>
        <div className="mini-stat"><span>Showing</span><strong>{visible.length}</strong></div>
        <div className="mini-stat"><span>Users</span><strong>{new Set(records.map(l => l.actor_username).filter(Boolean)).size}</strong></div>
      </div>
      <div className="panel">
        <div className="table-tools" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <div className="search-box">🔍 <input placeholder="Search user, module, record, or details..." value={search} onChange={e => setSearch(e.target.value)} /></div>
          <select value={moduleFilter} onChange={e => setModuleFilter(e.target.value)}>
            <option>All Modules</option>{modules.map(m => <option key={m}>{m}</option>)}
          </select>
          <select value={action} onChange={e => setAction(e.target.value)}>
            <option>All Actions</option>{actions.map(a => <option key={a}>{a}</option>)}
          </select>
          <select value={role} onChange={e => setRole(e.target.value)}>
            <option>All Roles</option>{roles.map(r => <option key={r}>{r}</option>)}
          </select>
          <label>From <input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} /></label>
          <label>To <input type="date" min={from || undefined} value={to} onChange={e => setTo(e.target.value)} /></label>
        </div>
        {loading && <p style={{ padding: 20 }}>Loading activity logs from Django...</p>}
        {error && <p role="alert" style={{ padding: 20, color: "#b91c1c" }}>{error}</p>}
        {!loading && !error && <div style={{ overflowX: "auto" }}>
          <PagedTable>
            <thead><tr><th>DATE &amp; TIME</th><th>USER</th><th>ROLE</th><th>MODULE</th><th>ACTION</th><th>AFFECTED RECORD</th><th>DETAILS</th></tr></thead>
            <tbody>
              {visible.length === 0
                ? <tr><td colSpan="7" className="empty-row">No recorded activity matches your filters.</td></tr>
                : visible.map(l => { const parts = logRecordParts(l); return <tr key={l.id}>
                    <td>{formatAuditTimestamp(l.created_at)}</td>
                    <td><strong>{l.actor_username || "—"}</strong></td>
                    <td>{l.actor_role || "—"}</td>
                    <td>{auditModule(l)}</td>
                    <td><AuditActionBadge action={l.action} /></td>
                    <td>{parts.fish ? (
                      <div className="audit-record">
                        <FishCell parts={parts} lookup={fishLookup} />
                        {parts.municipality && <small>📍 {parts.municipality}</small>}
                        {parts.price !== null && parts.price !== "" && <PriceCell parts={parts} />}
                      </div>
                    ) : (l.target_name || "—")}</td>
                    <td style={{ maxWidth: 360, overflowWrap: "anywhere" }}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 6 }}>
                        <span>{auditSummary(l)}</span>
                        <button type="button" className="secondary-btn" onClick={() => setSelectedLog(l)} style={{ padding: "5px 10px", fontSize: 12 }}>View Details</button>
                      </div>
                    </td>
                  </tr>; })}
            </tbody>
          </PagedTable>
        </div>}
      </div>
      <AuditDetailsDialog log={selectedLog} onClose={() => setSelectedLog(null)} />
    </>
  );
}

/* ================================================================
   FISHERFOLK SUGGESTED PRICE MONITORING
   ================================================================ */

function FisherfolkSuggestions({ suggestions, error }) {
  const daysAgo = (n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toLocaleDateString("en-CA");
  };
  const [speciesFilter, setSpeciesFilter] = useState("All Species");
  const [from, setFrom] = useState(daysAgo(30));
  const [to, setTo] = useState(daysAgo(0));
  const [search, setSearch] = useState("");
  const speciesNames = [...new Set(suggestions.map((s) => s.species).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const stats = suggestionStats(suggestions, speciesFilter, from, to);

  const visible = suggestions
    .filter((s) => speciesFilter === "All Species" || s.species === speciesFilter)
    .filter((s) => s.date >= from && s.date <= to)
    .filter((s) =>
      [s.species, s.submittedBy, s.municipality].join(" ").toLowerCase().includes(search.toLowerCase())
    );

  const statusClass = (s) => {
    if (s === "Adopted") return "success";
    if (s === "Rejected" || s === "Withdrawn") return "deleted";
    if (s === "Reviewed") return "approved";
    return "pending";
  };

  return (
    <>
      <div className="page-title">
        <div>
          <h2>Vendor Suggested Price Monitoring</h2>
          <p>Prices suggested by fish vendors with their reasons. Suggestions are not reviewed one by one: they are combined with the price history in the LGU's Price Recommendations, and published automatically when most vendors give the same reason.</p>
        </div>
      </div>

      {error && <div className="warn-box" role="alert">{error}</div>}

      <div className="page-title" style={{ marginBottom: 8 }}>
        <div>
          <h2 style={{ fontSize: 15 }}>Price Suggestion Statistics</h2>
          <p>Filtered by species and date range below</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon blue">📥</div>
          <div>
            <span>Number of Submissions</span>
            <h2>{stats.count}</h2>
            <small>In selected range</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon orange">₱</div>
          <div>
            <span>Average Suggested Price</span>
            <h2>{stats.avg !== null ? peso(stats.avg) : "—"}</h2>
            <small>Per kilogram</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon green">↓</div>
          <div>
            <span>Minimum Suggested</span>
            <h2>{stats.min !== null ? peso(stats.min) : "—"}</h2>
            <small>Lowest submitted</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon purple">↑</div>
          <div>
            <span>Maximum Suggested</span>
            <h2>{stats.max !== null ? peso(stats.max) : "—"}</h2>
            <small>{stats.participants} participating vendors</small>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="table-tools">
          <div className="search-box">
            🔍
            <input
              type="text"
              placeholder="Search species or submitter..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select value={speciesFilter} onChange={(e) => setSpeciesFilter(e.target.value)}>
            <option>All Species</option>
            {speciesNames.map((s) => <option key={s}>{s}</option>)}
          </select>

          <input className="date-input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input className="date-input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>

        <PagedTable>
          <thead>
            <tr>
              <th>SUBMISSION DATE</th>
              <th>SPECIES</th>
              <th>SUGGESTED PRICE</th>
              <th>SUBMITTED BY</th>
              <th>MUNICIPALITY</th>
              <th>REASON</th>
              <th>STATUS</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan="7" className="empty-row">No submissions match these filters.</td>
              </tr>
            ) : (
              visible.map((s) => (
                <tr key={s.id}>
                  <td>{fmtDate(s.date)}</td>
                  <td><strong>{s.species}</strong></td>
                  <td><strong>{peso(s.suggestedPrice)}</strong></td>
                  <td>{s.submittedBy}</td>
                  <td>{s.municipality}</td>
                  <td>
                    {s.reason || "—"}
                    {s.comment && <small className="muted-text" style={{ display: "block" }}>"{s.comment}"</small>}
                    <CostDetails details={s.costDetails} price={s.suggestedPrice} />
                  </td>
                  <td><span className={`badge ${statusClass(s.status)}`}>{s.status}</span></td>
                </tr>
              ))
            )}
          </tbody>
        </PagedTable>
      </div>
    </>
  );
}

/* ================================================================
   PREDICTIVE ANALYTICS MONITORING
   ================================================================ */

function PredictiveAnalytics({ species, municipalities, defaultMunicipalityId, notify }) {
  const [history, setHistory] = useState([]);
  const [historyError, setHistoryError] = useState("");
  const [historyKey, setHistoryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getForecastHistory()
      .then((rows) => { if (!cancelled) { setHistory(rows); setHistoryError(""); } })
      .catch((err) => { if (!cancelled) setHistoryError(err.message); });
    return () => { cancelled = true; };
  }, [historyKey]);

  const activeSpecies = species.filter((s) => s.status === "Active").map((s) => ({ id: s.id, name: s.name }));
  const activeMunicipalities = municipalities.filter((m) => m.status === "Active");

  return (
    <>
      <Suspense fallback={<div className="panel" style={{ padding: 24 }}>Loading forecast…</div>}>
        <ForecastView
          species={activeSpecies}
          municipalities={activeMunicipalities}
          defaultMunicipalityId={defaultMunicipalityId}
          notify={notify}
          onGenerated={() => setHistoryKey((k) => k + 1)}
          description="SARIMAX forecasts with external factors, accuracy (MAPE/RMSE) and 95% confidence intervals."
        />
      </Suspense>

      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-header">
          <div>
            <h3>Forecast History</h3>
            <p>The 30 most recently generated forecasts, saved in the database</p>
          </div>
          <button className="secondary-btn" onClick={() => setHistoryKey((k) => k + 1)}>↻ Refresh</button>
        </div>

        {historyError && <div className="warn-box" role="alert">{historyError}</div>}
        <div style={{ overflowX: "auto" }}>
          <PagedTable>
            <thead>
              <tr>
                <th>GENERATED</th>
                <th>SPECIES</th>
                <th>MUNICIPALITY</th>
                <th>MODEL</th>
                <th>DAYS</th>
                <th>MAPE</th>
                <th>RMSE</th>
                <th>END PRICE</th>
                <th>BY</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr><td colSpan="9" className="empty-row">No forecasts generated yet.</td></tr>
              ) : (
                history.map((run) => (
                  <tr key={run.id}>
                    <td>{formatAuditTimestamp(run.created_at)}</td>
                    <td><strong>{run.fish_name}</strong></td>
                    <td>{run.municipality_name || "All municipalities"}</td>
                    <td>{run.model_used}</td>
                    <td>{run.horizon_days}</td>
                    <td>{run.mape !== null ? `${run.mape}%` : "—"}</td>
                    <td>{run.rmse !== null ? peso(run.rmse) : "—"}</td>
                    <td>{peso(run.forecast[run.forecast.length - 1]?.price)}</td>
                    <td>{run.created_by_name || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </PagedTable>
        </div>
      </div>
    </>
  );
}

/* ================================================================
   DATA MONITORING
   ================================================================ */

function DataMonitoring({ species, municipalities, priceRecords, goTo }) {
  const activeSpecies = species.filter((s) => s.status === "Active");
  const activeMarkets = municipalities.filter((m) => m.status === "Active");
  const [speciesChoice, setSpeciesChoice] = useState("");
  const speciesName = activeSpecies.some((s) => s.name === speciesChoice) ? speciesChoice : activeSpecies[0]?.name || "";

  const activeRecords = priceRecords.filter((r) => r.status === "Published");
  const today = new Date().toLocaleDateString("en-CA");

  const expectedToday = activeSpecies.length * activeMarkets.length;
  const presentToday = today
    ? activeSpecies.reduce((sum, sp) => {
        return sum + activeMarkets.filter((mk) =>
          priceRecords.some((r) => r.species === sp.name && r.municipality === mk.name && r.date === today)
        ).length;
      }, 0)
    : 0;
  const completeness = expectedToday ? Math.round((presentToday / expectedToday) * 100) : 0;

  const speciesHistory = priceRecords
    .filter((r) => r.species === speciesName)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id))
    .slice(0, 12);

  return (
    <>
      <div className="page-title">
        <div>
          <h2>Data Monitoring</h2>
          <p>Track overall data health and review species-level price history.</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card clickable" onClick={() => goTo("Price Records")}>
          <div className="stat-icon blue">▤</div>
          <div>
            <span>Total Price Records</span>
            <h2>{priceRecords.length}</h2>
            <small>{activeRecords.length} published</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon green">✔</div>
          <div>
            <span>Today's Completeness</span>
            <h2>{completeness}%</h2>
            <small>{presentToday} of {expectedToday} species × municipality entries</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon orange">⚠</div>
          <div>
            <span>Flagged Records</span>
            <h2>{priceRecords.filter((r) => r.status === "Flagged").length}</h2>
            <small>Need another look</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon purple">✕</div>
          <div>
            <span>Rejected Records</span>
            <h2>{priceRecords.filter((r) => r.status === "Rejected").length}</h2>
            <small>Not published</small>
          </div>
        </div>
      </div>

      <LearnedOutliers title="Unusual prices across all fish (learned)" />

      <div className="panel">
        <div className="panel-header">
          <div>
            <h3>Species Price History</h3>
            <p>Most recent 12 records for the fish you choose here</p>
          </div>
          <select value={speciesName} onChange={(e) => setSpeciesChoice(e.target.value)}>
            {activeSpecies.map((s) => <option key={s.id}>{s.name}</option>)}
          </select>
        </div>

        <PagedTable>
          <thead>
            <tr>
              <th>DATE</th>
              <th>FISH</th>
              <th>MUNICIPALITY</th>
              <th>PRICE / KG</th>
              <th>ENTERED BY</th>
              <th>STATUS</th>
            </tr>
          </thead>
          <tbody>
            {speciesHistory.length === 0 ? (
              <tr>
                <td colSpan="6" className="empty-row">No records for this species yet.</td>
              </tr>
            ) : (
              speciesHistory.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.date)}</td>
                  <td>
                    <span className="audit-fish">
                      <FishThumb fish={activeSpecies.find((sp) => sp.name === r.species) || { name: r.species }} size={32} />
                      <span>{r.species}</span>
                    </span>
                  </td>
                  <td>{r.municipality}{r.market ? <small className="market-tag">{r.market}</small> : null}</td>
                  <td><strong>{peso(r.price)}</strong></td>
                  <td>{r.enteredBy}</td>
                  <td><span className={`badge ${r.status.toLowerCase()}`}>{r.status}</span></td>
                </tr>
              ))
            )}
          </tbody>
        </PagedTable>
      </div>
    </>
  );
}

/* ================================================================
   NOTIFICATIONS
   ================================================================ */

function Notifications(props) {
  return <NotificationList {...props} title="Notifications" subtitle="System alerts that need administrator attention." />;
}

/* ================================================================
   REPORTS MANAGEMENT
   ================================================================ */

const REPORT_TYPES = ["User Report", "Fish Species Report", "System Activity Report", "Price Data Report", "External Factor Report"];

// Reports generated by any LGU Officer or Administrator (Reports table, Table 22).
function GeneratedReportsLog({ reloadKey }) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchAll("/reports/")
      .then((rows) => { if (!cancelled) { setReports(rows); setError(""); } })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  return (
    <div className="panel" style={{ marginTop: 20 }}>
      <div className="panel-header">
        <div>
          <h3>Generated Reports</h3>
          <p>Every CSV or PDF export by an LGU Officer or Administrator.</p>
        </div>
      </div>
      <div style={{ overflowX: "auto" }}>
        <PagedTable>
          <thead>
            <tr><th>GENERATED</th><th>REPORT</th><th>FORMAT</th><th>FILTERS</th><th>ROWS</th><th>GENERATED BY</th></tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" className="empty-row">Loading generated reports…</td></tr>
            ) : error ? (
              <tr><td colSpan="6" className="empty-row">{error}</td></tr>
            ) : reports.length === 0 ? (
              <tr><td colSpan="6" className="empty-row">No reports have been generated yet.</td></tr>
            ) : (
              reports.slice(0, 50).map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.generated_at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td><strong>{r.report_type}</strong></td>
                  <td>{r.format}</td>
                  <td>{describeFilters(r.parameters || {}) || "None"}</td>
                  <td>{r.row_count}</td>
                  <td>{r.generated_by_name || "—"}{r.generated_by_role ? ` (${r.generated_by_role})` : ""}</td>
                </tr>
              ))
            )}
          </tbody>
        </PagedTable>
      </div>
    </div>
  );
}

function ReportsManagement({ users, species, logs, priceRecords, notify, autoReports }) {
  const [reportType, setReportType] = useState("User Report");
  const [factors, setFactors] = useState([]);
  const [exporting, setExporting] = useState("");
  const [logKey, setLogKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listExternalFactors()
      .then((rows) => { if (!cancelled) setFactors(rows); })
      .catch(() => { if (!cancelled) setFactors([]); });
    return () => { cancelled = true; };
  }, []);

  const rowsFor = () => {
    if (reportType === "User Report") return users;
    if (reportType === "Fish Species Report") return species;
    if (reportType === "System Activity Report") return logs;
    if (reportType === "External Factor Report") return [...factors].sort((a, b) => (a.date < b.date ? 1 : -1));
    return priceRecords.filter((r) => r.status !== "Deleted");
  };

  const columnsFor = () => {
    if (reportType === "User Report") return ["Name", "Username", "Role", "Municipality", "Status"];
    if (reportType === "Fish Species Report") return ["Name", "Scientific Name", "Status", "Date Added"];
    if (reportType === "System Activity Report") return ["User", "Role", "Module", "Action", "Date"];
    if (reportType === "External Factor Report") return ["Date", "Fuel price per liter", "Weather", "Holiday", "Notes"];
    return ["Date", "Species", "Market", "Price", "Entered By", "Status"];
  };

  const cellsFor = (row) => {
    if (reportType === "User Report") return [row.name, row.username, row.role, row.municipality, row.status];
    if (reportType === "Fish Species Report") return [row.name, row.scientific, row.status, row.dateAdded];
    if (reportType === "System Activity Report") return [row.user, row.role, row.module, row.action, row.date];
    if (reportType === "External Factor Report") {
      return [row.date, row.fuel_price !== null ? peso(row.fuel_price) : "—", row.weather_display, row.is_holiday ? "Yes" : "No", row.notes || ""];
    }
    return [fmtDate(row.date), row.species, row.market ? `${row.municipality} · ${row.market}` : row.municipality, peso(row.price), row.enteredBy, row.status];
  };

  const rows = rowsFor();
  const columns = columnsFor();

  const exportAs = async (format) => {
    setExporting(format);
    try {
      await exportReport({ format, reportType, columns, rows: rows.map(cellsFor) });
      notify(`${reportType} exported as ${format}.`);
      setLogKey((k) => k + 1);
    } catch (error) {
      notify(`Export failed: ${error.message}`);
    } finally {
      setExporting("");
    }
  };

  return (
    <>
      <div className="page-title">
        <div>
          <h2>Reports Management</h2>
          <p>Weekly and monthly reports are made for you. You can also export other reports by hand.</p>
        </div>
      </div>

      <AutoReports state={autoReports} notify={notify} onExported={() => setLogKey((k) => k + 1)} />

      <div className="panel">
        <div className="panel-header">
          <div><h3>Other Reports</h3><p>Choose a report, then export everything in it.</p></div>
          <div className="filter-row">
            <button className="secondary-btn" onClick={() => exportAs("CSV")} disabled={!rows.length || exporting !== ""}>{exporting === "CSV" ? "Exporting…" : "↓ CSV"}</button>
            <button className="secondary-btn" onClick={() => exportAs("XLSX")} disabled={!rows.length || exporting !== ""}>{exporting === "XLSX" ? "Exporting…" : "↓ Export Excel"}</button>
            <button className="primary-btn" onClick={() => exportAs("PDF")} disabled={!rows.length || exporting !== ""}>{exporting === "PDF" ? "Exporting…" : "↓ Export PDF"}</button>
          </div>
        </div>
        <div className="tabs">
          {REPORT_TYPES.map((t) => (
            <button key={t} className={reportType === t ? "tab active-tab" : "tab"} onClick={() => setReportType(t)}>
              {t}
            </button>
          ))}
        </div>

        <div style={{ overflowX: "auto" }}>
          <PagedTable>
            <thead>
              <tr>{columns.map((c) => <th key={c}>{c.toUpperCase()}</th>)}</tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="empty-row">No data available for this report.</td>
                </tr>
              ) : (
                rows.slice(0, 1000).map((r, i) => (
                  <tr key={r.id || i}>
                    {cellsFor(r).map((c, ci) => (
                      <td key={ci}>{ci === 0 ? <strong>{c}</strong> : c}</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </PagedTable>
        </div>

        {rows.length > 1000 && (
          <p className="empty-row">Showing the first 1,000 of {rows.length} rows — export for the full report.</p>
        )}
      </div>

      <GeneratedReportsLog reloadKey={logKey} />
    </>
  );
}

/* ================================================================
   SYSTEM ANNOUNCEMENTS
   ================================================================ */

export default Admin;
