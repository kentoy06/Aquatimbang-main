import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon.jsx";
import PagedTable from "./PagedTable.jsx";
import { apiUrl, authHeaders } from "../api/config.js";

const size = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric" });
const time = (iso) => new Date(iso).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });

async function call(path, method = "GET", body) {
  const response = await fetch(apiUrl(path), {
    method, headers: authHeaders({ "Content-Type": "application/json" }), body: body && JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || `Something went wrong (HTTP ${response.status}).`);
  }
  return response;
}

/**
 * NOTE: the daily database backups made by the server (backend/api/backups.py).
 * Downloading asks for the password again, because the file has personal data.
 */
export default function DatabaseBackups({ notify }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [making, setMaking] = useState(false);
  const [asking, setAsking] = useState(null); // the backup to download
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState("");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    call("/backups/").then((r) => r.json())
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, []);

  const close = () => { setAsking(null); setPassword(""); setProblem(""); };
  useEffect(() => {
    if (!asking) return undefined;
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [asking]);

  const backUp = async () => {
    setMaking(true);
    try {
      setData(await (await call("/backups/", "POST")).json());
      setError("");
      notify("Backup made and checked.");
    } catch (e) {
      notify(e.message);
    } finally {
      setMaking(false);
    }
  };

  const download = async (event) => {
    event.preventDefault();
    setDownloading(true);
    setProblem("");
    try {
      const blob = await (await call(`/backups/${asking.name}/download/`, "POST", { password })).blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = asking.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      close();
      notify("Backup downloaded. Keep it somewhere private.");
    } catch (e) {
      setProblem(e.message);
    } finally {
      setDownloading(false);
    }
  };

  const backups = data?.backups || [];
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>Database Backup</h3>
          <p>Made by the system at the first login of each day. Keeps the last {data?.keep_days ?? 7} days and the last backup of {data?.keep_months ?? 3} months.</p>
        </div>
        <button type="button" className="primary-btn" onClick={backUp} disabled={making}>{making ? "Backing up…" : "Back up now"}</button>
      </div>
      {data?.error && <p className="backup-note backup-error" role="alert">The last backup failed: {data.error} Press Back up now to try again.</p>}
      <PagedTable>
        <thead><tr><th>DATE</th><th>TIME</th><th>SIZE</th><th>ACTION</th></tr></thead>
        <tbody>
          {error ? <tr><td colSpan="4" className="empty-row">{error}</td></tr>
            : !data ? <tr><td colSpan="4" className="empty-row">Loading backups…</td></tr>
            : backups.length === 0 ? <tr><td colSpan="4" className="empty-row">No backups yet.</td></tr>
            : backups.map((b) => (
              <tr key={b.name}>
                <td><strong>{day(b.date)}</strong></td>
                <td>{time(b.made_at)}</td>
                <td>{size(b.size)}</td>
                <td><button type="button" className="secondary-btn" onClick={() => setAsking(b)} aria-label={`Download the backup of ${day(b.date)}`}>Download</button></td>
              </tr>
            ))}
        </tbody>
      </PagedTable>
      <p className="backup-note">These backups are on the same server as the system. Download one now and then and keep it somewhere safe. Uploaded pictures and documents are not included.</p>

      {asking && createPortal(
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <form className="modal" role="dialog" aria-modal="true" aria-labelledby="backup-title" onSubmit={download}>
            <div className="modal-head">
              <h3 id="backup-title">Download the backup of {day(asking.date)}</h3>
              <button type="button" className="modal-close" onClick={close} aria-label="Close"><Icon name="x" size={18} /></button>
            </div>
            <p className="backup-ask">This file has personal data of vendors and officers. Enter your password to download it.</p>
            <label className="backup-password">
              Password
              <input type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={Boolean(problem)} />
            </label>
            {problem && <p className="backup-problem" role="alert">{problem}</p>}
            <div className="modal-actions">
              <button type="button" className="secondary-btn" onClick={close}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={!password || downloading}>{downloading ? "Downloading…" : "Download"}</button>
            </div>
          </form>
        </div>,
        document.body,
      )}
    </div>
  );
}
