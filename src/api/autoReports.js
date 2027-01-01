import { useEffect, useState } from "react";
import { apiUrl, authHeaders } from "./config.js";

async function call(path, method = "GET") {
  const response = await fetch(apiUrl(path), { method, headers: authHeaders() });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Could not load the reports (HTTP ${response.status}).`);
  return data;
}

export const listAutoReports = () => call("/auto-reports/");
export const refreshAutoReport = (id) => call(`/auto-reports/${id}/refresh/`, "POST");

/**
 * NOTE: weekly and monthly reports made by the server (backend/api/auto_reports.py).
 * Loaded once the dashboard is ready, so the bell can tell about a new report.
 */
export function useAutoReports(ready) {
  const [state, setState] = useState({ reports: [], loading: true, error: "" });
  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    listAutoReports()
      .then((reports) => { if (!cancelled) setState({ reports, loading: false, error: "" }); })
      .catch((e) => { if (!cancelled) setState({ reports: [], loading: false, error: e.message }); });
    return () => { cancelled = true; };
  }, [ready]);
  const replace = (report) => setState((s) => ({ ...s, reports: s.reports.map((r) => (r.id === report.id ? report : r)) }));
  return { ...state, replace };
}

/** One notification for the newest weekly and the newest monthly report. */
export function autoReportNotifications(reports, page) {
  return ["weekly", "monthly"].map((kind) => reports.find((r) => r.kind === kind)).filter(Boolean).map((r) => ({
    id: `auto-report-${r.id}`, key: `auto-report-${r.id}`, type: "info", page, at: r.created_at,
    title: `${r.kind === "weekly" ? "Weekly" : "Monthly"} report is ready: ${r.period}`,
    detail: r.data.price_count
      ? `${r.data.price_count.toLocaleString("en-PH")} prices of ${r.data.fish_count} fish. Open it to view or download.`
      : "No prices were published in this period.",
  }));
}
