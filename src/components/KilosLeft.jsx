import React, { useEffect, useState } from "react";
import Icon from "./Icon.jsx";
import { CONDITIONS } from "./fishConditions.js";
import { loadUnrecordedBatches, saveLeftover } from "../api/endOfDay.js";

/*
 * NOTE: "How many kilos are left?" The vendor already typed the kilos bought
 * and the condition in the Profit Helper, so the system remembers them
 * (DailyBatch, backend/api/models.py) and asks only for the kilos left.
 *     unsold % = kilos left / kilos bought x 100
 * It is used on the vendor's Dashboard and in the Profit Helper.
 */
export function KilosLeftRow({ t, batch, onSaved, onChange, showName = true }) {
  const [left, setLeft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const bought = Number(batch.kg_bought);
  const kilos = Number(left);
  const tooMany = left !== "" && kilos > bought;
  const valid = left !== "" && kilos >= 0 && !tooMany;
  const id = `left-${batch.fish_species}-${batch.date}`;
  const condition = t(CONDITIONS.find((c) => c.key === batch.condition)?.label || batch.condition);

  const save = async (amount) => {
    setSaving(true);
    setError("");
    const { ok, data } = await saveLeftover({ speciesId: batch.fish_species, condition: batch.condition, bought: batch.kg_bought, left: amount, date: batch.date });
    setSaving(false);
    if (ok) onSaved(batch);
    else setError(data.message || data.kg_left || data.kg_bought || data.date || data.fish_species || t("Could not save. Try again."));
  };

  return (
    <div className="kilos-left">
      <div className="kilos-left-batch">
        {showName && <strong>{batch.fish_name}</strong>}
        <span>{batch.is_today ? t("{kg} kg bought today", { kg: bought }) : t("{kg} kg bought yesterday", { kg: bought })} · {condition}</span>
        {onChange && <button type="button" className="text-btn" onClick={onChange}>{t("Not correct? Change")}</button>}
      </div>
      <form className="kilos-left-form" onSubmit={(e) => { e.preventDefault(); if (valid && !saving) save(left); }}>
        <label htmlFor={id}>{t("How many kilos are left?")}</label>
        <div className="kilos-left-controls">
          <div className="input-with-unit"><input id={id} type="number" inputMode="decimal" min="0" max={bought} step="0.01" placeholder="0" value={left} disabled={saving} onChange={(e) => setLeft(e.target.value)} /><span>kg</span></div>
          <button type="submit" className="primary-btn" disabled={!valid || saving}>{saving ? t("Saving…") : t("Save")}</button>
          <button type="button" className="secondary-btn" disabled={saving} onClick={() => save("0")}>{t("All sold")}</button>
        </div>
      </form>
      {tooMany && <small className="field-error" role="alert">{t("Kilos left can't be more than the {kg} kg you bought.", { kg: bought })}</small>}
      {error && <small className="field-error" role="alert">{error}</small>}
      {valid && <small className="leftover-preview">{t("{left} kg ÷ {bought} kg × 100 = {pct}% left", { left: kilos, bought, pct: Number(((kilos / bought) * 100).toFixed(1)) })}</small>}
    </div>
  );
}

/** Dashboard card: every fish still waiting for its end-of-day record. Hidden when there is none. */
export default function KilosLeftCard({ t, notify }) {
  const [batches, setBatches] = useState([]);
  useEffect(() => {
    let cancelled = false;
    loadUnrecordedBatches().then((rows) => { if (!cancelled) setBatches(rows); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  if (!batches.length) return null;
  const done = (batch) => {
    setBatches((rows) => rows.filter((b) => b !== batch));
    notify?.(t("Saved. Your expected unsold % now learns from this record."));
  };
  return (
    <div className="panel kilos-left-card">
      <div className="panel-header">
        <div><h3><Icon name="pencil" size={18} /> {t("End-of-day record")}</h3><p>{t("At closing, just enter the kilos that were not sold. The rest is filled in from your Profit Helper.")}</p></div>
      </div>
      {batches.map((b) => <KilosLeftRow key={`${b.fish_species}-${b.date}`} t={t} batch={b} onSaved={done} />)}
    </div>
  );
}
