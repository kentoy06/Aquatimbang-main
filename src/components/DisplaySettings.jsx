import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon.jsx";

/*
 * NOTE: Settings (bottom of the side menu): a few simple display options,
 * made for older users. They are saved on this device only (browser storage)
 * and apply to the Administrator, LGU Officer and Fish Vendor dashboards.
 *
 *   theme     "light" | "dark"       dark background, light text
 *   textSize  "normal" | "large" | "xlarge"   everything 100% / 115% / 130%
 *   contrast  "normal" | "high"      darker text and lines (contrast +25%)
 *
 * How it works: the choices are written on the <html> element as
 * data-theme / data-text / data-contrast, and theme.css (section "Display
 * settings") changes the look from there. Nothing is sent to the server.
 */

const KEY = "displaySettings";
const DEFAULTS = { theme: "light", textSize: "normal", contrast: "normal" };

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

let current = load();
const listeners = new Set();

function apply(settings) {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.text = settings.textSize;
  root.dataset.contrast = settings.contrast;
}
apply(current);

function setDisplaySettings(patch) {
  current = { ...current, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage unavailable */ }
  apply(current);
  listeners.forEach((fn) => fn());
}

function useDisplaySettings() {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    () => current,
  );
}

function Switch({ id, checked, onChange }) {
  return (
    <label className="switch">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="slider"></span>
    </label>
  );
}

function SettingsDialog({ onClose }) {
  const settings = useDisplaySettings();
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const sizes = [["normal", "Normal", 15], ["large", "Large", 18], ["xlarge", "Extra large", 21]];
  const isDefault = Object.keys(DEFAULTS).every((k) => settings[k] === DEFAULTS[k]);

  return createPortal(
    <div className="confirm-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="confirm-box settings-box" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="settings-head">
          <div className="confirm-icon" aria-hidden="true"><Icon name="settings" size={26} /></div>
          <div>
            <h3 id="settings-title">Settings</h3>
            <p>Make the screen easier to read. Saved on this device.</p>
          </div>
        </div>

        <div className="settings-row">
          <div><strong>Dark theme</strong><small>Dark background with light text.</small></div>
          <Switch id="set-dark" checked={settings.theme === "dark"} onChange={(on) => setDisplaySettings({ theme: on ? "dark" : "light" })} />
        </div>

        <div className="settings-row settings-row-stack">
          <div><strong>Text size</strong><small>Makes words and buttons bigger.</small></div>
          <div className="settings-sizes" role="radiogroup" aria-label="Text size">
            {sizes.map(([value, label, px]) => (
              <button key={value} type="button" role="radio" aria-checked={settings.textSize === value}
                className={settings.textSize === value ? "on" : ""} onClick={() => setDisplaySettings({ textSize: value })}>
                <span style={{ fontSize: px }} aria-hidden="true">A</span>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-row">
          <div><strong>High contrast</strong><small>Darker text and lines.</small></div>
          <Switch id="set-contrast" checked={settings.contrast === "high"} onChange={(on) => setDisplaySettings({ contrast: on ? "high" : "normal" })} />
        </div>

        <div className="confirm-actions">
          <button type="button" className="secondary-btn" disabled={isDefault} onClick={() => setDisplaySettings(DEFAULTS)}>Reset to default</button>
          <button type="button" className="primary-btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// The "Settings" button at the very bottom of the side menu.
export default function SettingsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="settings-btn" onClick={() => setOpen(true)}>
        <Icon name="settings" size={18} /> <span>Settings</span>
      </button>
      {open && <SettingsDialog onClose={() => setOpen(false)} />}
    </>
  );
}
