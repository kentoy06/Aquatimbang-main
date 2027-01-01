import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon.jsx";
import PagedTable from "./PagedTable.jsx";
import { exportReport } from "../api/reportExport.js";
import { refreshAutoReport } from "../api/autoReports.js";

const peso = (n) => (n === null || n === undefined ? "—" : `₱${Number(n).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const change = (n) => (n === null || n === undefined ? "—" : `${n > 0 ? "+" : ""}${n}%`);
const KIND = { weekly: "Weekly", monthly: "Monthly" };
const before = (r) => (r.kind === "weekly" ? "week before" : "month before");

function Change({ value }) {
  if (value === null || value === undefined) return <span className="muted-text">—</span>;
  return <span className={value > 0 ? "rec-up" : value < 0 ? "rec-down" : ""}>{value > 0 ? "▲ " : value < 0 ? "▼ " : ""}{Math.abs(value)}%</span>;
}

/** The lines above the table in the PDF and Excel file. */
function summaryLines(r) {
  const d = r.data;
  const named = (x) => `${x.fish} (${x.municipality}) ${change(x.change_percent)}`;
  return [
    `Period: ${r.period}`,
    `${d.price_count} published prices of ${d.fish_count} fish. Overall change from the ${before(r)}: ${change(d.overall_change_percent)}`,
    [d.biggest_rise && `Biggest rise: ${named(d.biggest_rise)}`, d.biggest_fall && `Biggest fall: ${named(d.biggest_fall)}`].filter(Boolean).join(". "),
    `Vendor price suggestions: ${d.suggestions} (vendors who sent them: ${d.suggesting_vendors}). New vendor registrations: ${d.new_vendors}. Approved: ${d.approved_vendors}`,
    d.factor_days ? `Conditions: average fuel ${peso(d.average_fuel)} per liter, ${d.rainy_days} rainy and ${d.stormy_days} stormy days, ${d.holidays} holidays` : "",
  ].filter(Boolean);
}

const COLUMNS = ["Fish", "Municipality", "Average price", "Lowest price", "Highest price", "Number of prices", "Previous average price", "Change"];

/**
 * NOTE: weekly and monthly reports the system made on its own (rules and
 * formulas in backend/api/auto_reports.py). The Administrator only views or
 * downloads them; "Update" computes one again after late prices came in.
 */
export default function AutoReports({ state, notify, onExported }) {
  const { reports, loading, error, replace } = state;
  const [kind, setKind] = useState("all");
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState("");
  const open = reports.find((r) => r.id === openId);
  const shown = reports.filter((r) => kind === "all" || r.kind === kind);

  useEffect(() => {
    if (!openId) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpenId(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openId]);

  const run = async (name, work) => {
    setBusy(name);
    try { await work(); } catch (e) { notify(e.message); } finally { setBusy(""); }
  };
  const download = (r, format) => run(`${r.id}${format}`, async () => {
    await exportReport({
      format, reportType: `${KIND[r.kind]} Price Report`, fileDate: r.start, parameters: { from: r.start, to: r.end }, subtitle: summaryLines(r),
      columns: COLUMNS,
      rows: r.data.fish.map((f) => [f.fish, f.municipality, peso(f.average), peso(f.lowest), peso(f.highest), f.prices, peso(f.previous_average), change(f.change_percent)]),
    });
    notify(`${KIND[r.kind]} report downloaded.`);
    onExported?.();
  });
  const update = (r) => run(`${r.id}update`, async () => {
    replace(await refreshAutoReport(r.id));
    notify("Report updated with the latest prices.");
  });
  const downloads = (r) => (
    <>
      <button className="secondary-btn" disabled={Boolean(busy) || !r.data.fish.length} onClick={() => download(r, "PDF")}>{busy === `${r.id}PDF` ? "Preparing…" : "PDF"}</button>
      <button className="secondary-btn" disabled={Boolean(busy) || !r.data.fish.length} onClick={() => download(r, "XLSX")}>{busy === `${r.id}XLSX` ? "Preparing…" : "Excel"}</button>
    </>
  );

  return (
    <div className="panel auto-reports">
      <div className="panel-header">
        <div>
          <h3>Automatic Reports</h3>
          <p>Made by the system when a week (Monday to Sunday) or a month ends.</p>
        </div>
      </div>
      <div className="check-tabs rec-filters" role="group" aria-label="Show">
        {[["all", "All"], ["weekly", "Weekly"], ["monthly", "Monthly"]].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={kind === key} className={kind === key ? "on" : ""} onClick={() => setKind(key)}>{label}</button>
        ))}
      </div>
      <PagedTable resetKey={kind}>
        <thead><tr><th>PERIOD</th><th>REPORT</th><th>PRICES</th><th>FISH</th><th>OVERALL CHANGE</th><th>ACTION</th></tr></thead>
        <tbody>
          {loading ? <tr><td colSpan="6" className="empty-row">Loading reports…</td></tr>
            : error ? <tr><td colSpan="6" className="empty-row">{error}</td></tr>
            : shown.length === 0 ? <tr><td colSpan="6" className="empty-row">No reports yet.</td></tr>
            : shown.map((r) => (
              <tr key={r.id}>
                <td><strong>{r.period}</strong></td>
                <td>{KIND[r.kind]}</td>
                <td>{r.data.price_count || <span className="muted-text">None published</span>}</td>
                <td>{r.data.fish_count}</td>
                <td><Change value={r.data.overall_change_percent} /></td>
                <td><div className="action-buttons"><button className="primary-btn" onClick={() => setOpenId(r.id)}>View</button>{downloads(r)}</div></td>
              </tr>
            ))}
        </tbody>
      </PagedTable>

      {open && createPortal(
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpenId(null); }}>
          <div className="modal auto-report-modal" role="dialog" aria-modal="true" aria-labelledby="auto-report-title">
            <div className="modal-head">
              <h3 id="auto-report-title">{KIND[open.kind]} report: {open.period}</h3>
              <button className="modal-close" onClick={() => setOpenId(null)} aria-label="Close"><Icon name="x" size={18} /></button>
            </div>
            <div className="profile-grid">
              {[
                ["Published prices", `${open.data.price_count} (${open.data.fish_count} fish)`],
                [`Overall change from the ${before(open)}`, <Change value={open.data.overall_change_percent} />],
                ["Biggest rise", open.data.biggest_rise ? <>{open.data.biggest_rise.fish} <Change value={open.data.biggest_rise.change_percent} /></> : "None"],
                ["Biggest fall", open.data.biggest_fall ? <>{open.data.biggest_fall.fish} <Change value={open.data.biggest_fall.change_percent} /></> : "None"],
                ["Vendor price suggestions", `${open.data.suggestions} from ${open.data.suggesting_vendors} vendor${open.data.suggesting_vendors === 1 ? "" : "s"}`],
                ["New vendors", `${open.data.new_vendors} registered, ${open.data.approved_vendors} approved`],
                ["Average fuel price", open.data.average_fuel ? `${peso(open.data.average_fuel)} / liter` : "Not logged"],
                ["Weather and holidays", open.data.factor_days ? `${open.data.rainy_days} rainy, ${open.data.stormy_days} stormy, ${open.data.holidays} holiday${open.data.holidays === 1 ? "" : "s"}` : "Not logged"],
              ].map(([label, value]) => <div className="profile-field" key={label}><span>{label}</span><strong>{value}</strong></div>)}
            </div>
            <PagedTable resetKey={open.id}>
              <thead><tr><th>FISH</th><th>AVERAGE</th><th>LOWEST</th><th>HIGHEST</th><th>PRICES</th><th>{before(open).toUpperCase()}</th><th>CHANGE</th></tr></thead>
              <tbody>
                {open.data.fish.length === 0 ? <tr><td colSpan="7" className="empty-row">No prices were published in this period.</td></tr>
                  : open.data.fish.map((f) => (
                    <tr key={`${f.fish}-${f.municipality}`}>
                      <td><strong>{f.fish}</strong><small className="muted-text" style={{ display: "block" }}>{f.municipality}</small></td>
                      <td>{peso(f.average)}</td><td>{peso(f.lowest)}</td><td>{peso(f.highest)}</td><td>{f.prices}</td>
                      <td>{peso(f.previous_average)}</td><td><Change value={f.change_percent} /></td>
                    </tr>
                  ))}
              </tbody>
            </PagedTable>
            <p className="auto-report-note">
              Change = (average − average of the {before(open)}) ÷ average of the {before(open)} × 100. Overall change is the average of the {open.data.compared_count} fish with prices in both periods.
              {" "}Computed {new Date(open.updated_at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}. Press Update if prices of this period were added later.
            </p>
            <div className="action-buttons auto-report-buttons">
              <button className="secondary-btn" disabled={Boolean(busy)} onClick={() => update(open)}>{busy === `${open.id}update` ? "Updating…" : "Update"}</button>
              {downloads(open)}
              <button className="primary-btn" onClick={() => setOpenId(null)}>Close</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
