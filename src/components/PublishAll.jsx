import React, { useState } from "react";
import { createPortal } from "react-dom";

const peso = (n) => `₱${Number(n).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * NOTE: "Publish all" (LGU, Price Recommendations). One press publishes the
 * recommended prices that look normal. The server decides what is normal
 * (publish_check() in backend/api/reason_mining.py) and checks again on save:
 *   normal  already ticked
 *   old     the last price is over 7 days old: not ticked, the officer may tick it
 *   check   unusual price: listed with the reason, published one by one
 */
export default function PublishAll({ rows, place, call, notify, onClose, onPublished }) {
  const of = (status) => rows.filter((r) => r.publish_status === status);
  const [normal, old, check] = [of("normal"), of("old"), of("check")];
  const [ticked, setTicked] = useState(() => new Set(normal.map((r) => r.fish_id)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [skipped, setSkipped] = useState(null);

  const set = (ids, on) => setTicked((now) => {
    const next = new Set(now);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    return next;
  });

  const publish = async () => {
    setSaving(true);
    setError("");
    try {
      const result = await call("/price-recommendations/publish-all/", "POST", {
        market: place.market?.id, municipality: place.municipality?.id,
        items: rows.filter((r) => ticked.has(r.fish_id)).map((r) => ({ fish_species: r.fish_id, price: r.recommended_price })),
      });
      notify?.(result.message);
      onPublished();
      if (result.skipped.length) setSkipped(result.skipped);
      else onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const group = (title, help, list) => list.length > 0 && (
    <section className="bulk-group">
      <label className="bulk-title">
        <input type="checkbox" disabled={saving} checked={list.every((r) => ticked.has(r.fish_id))} onChange={(e) => set(list.map((r) => r.fish_id), e.target.checked)} />
        <span><strong>{title} ({list.length})</strong><small>{help}</small></span>
      </label>
      {list.map((r) => (
        <label className="bulk-row" key={r.fish_id}>
          <input type="checkbox" disabled={saving} checked={ticked.has(r.fish_id)} onChange={(e) => set([r.fish_id], e.target.checked)} />
          <span>{r.fish_name}<small>{r.publish_note || (r.last_price ? `Last price ${peso(r.last_price)}` : "From the vendors who agree")}</small></span>
          <b>{peso(r.recommended_price)}</b>
        </label>
      ))}
    </section>
  );

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}>
      <div className="modal bulk-modal" role="dialog" aria-modal="true" aria-labelledby="bulk-title">
        <div className="modal-head">
          <h3 id="bulk-title">{skipped ? "Some fish were skipped" : "Publish recommended prices"}</h3>
          <button className="modal-close" onClick={onClose} disabled={saving} aria-label="Close">✕</button>
        </div>
        {skipped ? (
          <>
            <ul className="bulk-skipped">{skipped.map((s) => <li key={s.fish}><strong>{s.fish}</strong>: {s.reason}</li>)}</ul>
            <div className="button-row"><button className="primary-btn" onClick={onClose}>Close</button></div>
          </>
        ) : (
          <>
            <p className="bulk-intro">Today's official prices for <strong>{place.market?.name || place.municipality?.name}</strong>. Untick any fish you do not want to publish.</p>
            <div className="bulk-list">
              {group("Normal prices", `No more than ${place.unusual_percent}% away from the last price`, normal)}
              {group("Old last price", "Tick these only if the price is still right at the market today", old)}
              {check.length > 0 && (
                <section className="bulk-group needs-check">
                  <div className="bulk-title"><span><strong>Check one by one ({check.length})</strong><small>Not included. Use Publish or Other price in the table</small></span></div>
                  {check.map((r) => (
                    <div className="bulk-row" key={r.fish_id}>
                      <span>{r.fish_name}<small>{r.publish_note}</small></span>
                      <b>{peso(r.recommended_price)}</b>
                    </div>
                  ))}
                </section>
              )}
            </div>
            {error && <div className="warn-box" role="alert">{error}</div>}
            <div className="button-row">
              <button className="secondary-btn" onClick={onClose} disabled={saving}>Cancel</button>
              <button className="primary-btn" onClick={publish} disabled={saving || ticked.size === 0}>
                {saving ? "Publishing…" : `Publish ${ticked.size} price${ticked.size === 1 ? "" : "s"}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
