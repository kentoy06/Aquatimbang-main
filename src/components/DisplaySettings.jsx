import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon.jsx";
import { DISPLAY_DEFAULTS as DEFAULTS, setDisplaySettings, useDisplaySettings } from "../api/displaySettings.js";

/*
 * NOTE: Settings (bottom of the side menu). This file is only the window with
 * the switches; what each option does and how it is saved is explained in
 * src/api/displaySettings.js.
 */

function Switch({ id, checked, onChange, disabled = false }) {
  return (
    <label className="switch">
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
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
  const dark = settings.theme === "dark";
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
          <div><strong>Dark theme</strong><small>Dark background with light text. High contrast is included.</small></div>
          <Switch id="set-dark" checked={dark} onChange={(on) => setDisplaySettings({ theme: on ? "dark" : "light" })} />
        </div>

        <div className="settings-row">
          {/* NOTE: the dark theme always uses high contrast, so its switch shows
              ON and stays on. Placed right below it, so the change is easy to see.
              The user's own choice comes back in light theme. */}
          <div><strong>High contrast</strong><small>{dark ? "Turned on automatically with the dark theme." : "Darker text and lines."}</small></div>
          <Switch id="set-contrast" disabled={dark} checked={dark || settings.contrast === "high"} onChange={(on) => setDisplaySettings({ contrast: on ? "high" : "normal" })} />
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
