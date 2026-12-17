import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon.jsx";
import { FishThumb } from "./FishPhoto.jsx";

/*
 * NOTE: shared parts of the two fish catalog checks on the Fish Species page
 * ("Not fish" and "Duplicate names"):
 *   CheckCard   the small summary card on the page, with a Review button
 *   CheckModal  the pop-up (same frame as the Edit Fish pop-up)
 *   FishPicker  a search box that lists every fish, to choose one by hand
 *   toFish      makes the LGU and Administrator species lists look the same
 */

// The LGU list has scientific_name / is_active; the Administrator list has
// scientific / status. Both become { id, name, scientific, active, ... }.
export const toFish = (s) => ({
  ...s,
  scientific: s.scientific_name ?? s.scientific ?? "",
  active: s.is_active ?? s.status !== "Inactive",
});

export function CheckCard({ tone, icon, title, text, count, action, onOpen }) {
  return (
    <section className={`check-card ${tone}`}>
      <span className="check-tile" aria-hidden="true"><Icon name={icon} size={22} /></span>
      <div className="check-card-text">
        <h3>{title}{count !== undefined && <span className="check-count">{count}</span>}</h3>
        <p>{text}</p>
      </div>
      <button type="button" className="check-open" onClick={onOpen}>
        {action}<Icon name="chevron" size={16} />
      </button>
    </section>
  );
}

export function CheckModal({ tone, icon, title, subtitle, onClose, busy, children, footer, labelId }) {
  // Esc closes the pop-up, like the other pop-ups.
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);
  return createPortal(
    <div className="modal-backdrop check-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className={`modal check-modal ${tone}`} role="dialog" aria-modal="true" aria-labelledby={labelId}>
        <header className="check-modal-head">
          <span className="check-tile" aria-hidden="true"><Icon name={icon} size={24} /></span>
          <div>
            <h3 id={labelId}>{title}</h3>
            <p>{subtitle}</p>
          </div>
          <button type="button" className="modal-close" aria-label="Close" disabled={busy} onClick={onClose}>✕</button>
        </header>
        <div className="check-modal-body">{children}</div>
        {footer && <footer className="check-modal-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Search every fish and pick one.
 *   species   the full fish list (toFish rows)
 *   exclude   ids that cannot be picked (already chosen)
 *   selected  id shown as chosen (single pick), optional
 */
export function FishPicker({ species, exclude = [], selected, onPick, placeholder = "Search a fish…", label, id }) {
  const [query, setQuery] = useState("");
  const blocked = useMemo(() => new Set(exclude.map(String)), [exclude]);
  const q = query.trim().toLowerCase();
  const rows = species
    .filter((s) => !blocked.has(String(s.id)))
    .filter((s) => !q || `${s.name} ${s.scientific} ${(Array.isArray(s.aliases) ? s.aliases.join(" ") : s.aliases || "")}`.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="fish-picker">
      {label && <label htmlFor={id}>{label}</label>}
      <div className="fish-picker-search">
        <Icon name="search" size={17} />
        <input id={id} type="search" value={query} placeholder={placeholder} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
      </div>
      <ul className="fish-picker-list" role="listbox" aria-label={label || "Fish"}>
        {rows.slice(0, 60).map((s) => (
          <li key={s.id}>
            <button type="button" role="option" aria-selected={String(selected) === String(s.id)}
              className={String(selected) === String(s.id) ? "on" : ""} onClick={() => onPick(s)}>
              <FishThumb fish={s} size={32} />
              <span><b>{s.name}</b><small>{s.scientific || "No scientific name"}{s.active ? "" : " · Inactive"}</small></span>
              <Icon name={String(selected) === String(s.id) ? "checkmark" : "plus"} size={16} />
            </button>
          </li>
        ))}
        {rows.length === 0 && <li className="fish-picker-empty">No fish match “{query}”.</li>}
        {rows.length > 60 && <li className="fish-picker-empty">Showing 60 of {rows.length}. Type more of the name to find others.</li>}
      </ul>
    </div>
  );
}
