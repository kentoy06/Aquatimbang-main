import React, { useEffect, useState } from "react";
import { API_BASE_URL } from "../api/config.js";
import Icon from "./Icon.jsx";
import { CONDITIONS } from "./fishConditions.js";
import { KilosLeftRow } from "./KilosLeft.jsx";
import { loadUnrecordedBatches, saveLeftover } from "../api/endOfDay.js";

/*
 * End-of-day record (Fair Price Calculator, Fish Vendor).
 *
 * NOTE: at the end of the day the vendor records how many kilos of a fish
 * they bought and how many were left unsold or spoiled. These records are
 * what the Profit Helper learns its "expected unsold or spoiled %" from:
 *     unsold % = total kilos left / total kilos bought x 100
 * (the vendor's own records first, then all vendors', then the
 * Administrator's starting % for the condition; see backend/api/spoilage.py).
 * The kilos bought and the condition come from today's Profit Helper, so the
 * vendor is asked only "How many kilos are left?" (KilosLeft.jsx). The full
 * form opens only when there is no batch yet or the vendor presses Change.
 * The more vendors record, the more realistic every vendor's fair price.
 */

const headers = () => ({ Authorization: `Token ${localStorage.getItem("authToken")}`, "Content-Type": "application/json" });

export default function LeftoverLog({ t, speciesId, speciesName, onSaved, notify, batchVersion = 0 }) {
  const [bought, setBought] = useState("");
  const [left, setLeft] = useState("");
  const [condition, setCondition] = useState("fresh");
  const [records, setRecords] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);
  const [batches, setBatches] = useState(null); // null = still loading
  const [form, setForm] = useState(null); // the full form: null (closed) or { date } of the batch being changed

  useEffect(() => {
    let cancelled = false;
    loadUnrecordedBatches()
      .then((rows) => { if (!cancelled) setBatches(rows.filter((b) => String(b.fish_species) === String(speciesId))); })
      .catch(() => { if (!cancelled) setBatches([]); });
    return () => { cancelled = true; };
  }, [speciesId, version, batchVersion]);

  useEffect(() => {
    if (!speciesId) return undefined;
    let cancelled = false;
    fetch(`${API_BASE_URL}/leftover-records/?species=${encodeURIComponent(speciesId)}`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => { if (!cancelled) setRecords(Array.isArray(rows) ? rows : []); })
      .catch(() => { if (!cancelled) setRecords([]); });
    return () => { cancelled = true; };
  }, [speciesId, version]);

  const boughtNum = Number(bought);
  const leftNum = Number(left);
  const preview = bought !== "" && left !== "" && boughtNum > 0 && leftNum >= 0 && leftNum <= boughtNum
    ? (leftNum / boughtNum) * 100 : null;

  const saved = () => {
    setForm(null);
    setBatches([]);
    setVersion((v) => v + 1);
    onSaved?.();
    notify?.(t("Saved. Your expected unsold % now learns from this record."));
  };
  // "Not correct? Change": the full form, starting from what the system remembered.
  const change = (batch) => {
    setBought(String(batch.kg_bought));
    setCondition(batch.condition);
    setLeft("");
    setForm({ date: batch.date });
  };

  const save = async () => {
    setSaving(true);
    setErrors({});
    try {
      const { ok, data } = await saveLeftover({ speciesId, condition, bought, left, date: form?.date });
      if (!ok) {
        setErrors(data || {});
        if (data?.message) notify?.(data.message);
        return;
      }
      setBought(""); setLeft("");
      saved();
    } finally {
      setSaving(false);
    }
  };

  const remove = async (record) => {
    const response = await fetch(`${API_BASE_URL}/leftover-records/${record.id}/`, { method: "DELETE", headers: headers() });
    if (response.ok) { setVersion((v) => v + 1); onSaved?.(); }
  };

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const doneToday = records.some((r) => String(r.date).slice(0, 10) === today);
  const showForm = form !== null || (batches !== null && batches.length === 0 && !doneToday);

  const conditionLabel = (key) => t(CONDITIONS.find((c) => c.key === key)?.label || key);

  return (
    <div className="config-card leftover-log">
      <div className="config-header"><div className="config-icon blue"><Icon name="pencil" /></div><div>
        <h3>{t("End-of-day record")}</h3>
        <p>{t("At closing, record how much {fish} was left unsold or spoiled. The Profit Helper learns your expected unsold % from these records.", { fish: speciesName || t("fish") })}</p>
      </div></div>

      {form === null && batches?.map((b) => (
        <KilosLeftRow key={b.date} t={t} batch={b} showName={false} onSaved={saved} onChange={() => change(b)} />
      ))}
      {form === null && batches?.length === 0 && doneToday && (
        <p className="leftover-done">
          <span><Icon name="check" size={16} /> {t("Already recorded today.")}</span>
          <button type="button" className="text-btn" onClick={() => setForm({})}>{t("Add another record")}</button>
        </p>
      )}
      {showForm && <>
      {form === null && <p className="leftover-tip">{t("Tip: compute your price in the Profit Helper above first. Then you only need to enter the kilos left here.")}</p>}
      <div className="leftover-fields">
        <div className="form-group"><label htmlFor="lo-bought">{t("Kilos bought")}</label>
          <div className="input-with-unit"><input id="lo-bought" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0.00" value={bought} onChange={(e) => setBought(e.target.value)} /><span>kg</span></div>
          {errors.kg_bought && <small className="field-error">{errors.kg_bought}</small>}
        </div>
        <div className="form-group"><label htmlFor="lo-left">{t("Kilos left unsold or spoiled")}</label>
          <div className="input-with-unit"><input id="lo-left" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={left} onChange={(e) => setLeft(e.target.value)} /><span>kg</span></div>
          {errors.kg_left && <small className="field-error">{errors.kg_left}</small>}
        </div>
        <div className="form-group"><label htmlFor="lo-condition">{t("Condition when bought")}</label>
          <select id="lo-condition" value={condition} onChange={(e) => setCondition(e.target.value)}>
            {CONDITIONS.map((c) => <option key={c.key} value={c.key}>{t(c.label)}</option>)}
          </select>
        </div>
      </div>
      {preview !== null && <p className="leftover-preview">{t("Left today: {left} kg ÷ {bought} kg × 100 = {pct}%", { left: leftNum, bought: boughtNum, pct: Number(preview.toFixed(1)) })}</p>}
      <button type="button" className="primary-btn" onClick={save} disabled={saving || !speciesId || bought === "" || left === ""}>
        {saving ? t("Saving…") : t("Save end-of-day record")}
      </button>
      {form !== null && <button type="button" className="secondary-btn leftover-cancel" disabled={saving} onClick={() => setForm(null)}>{t("Cancel")}</button>}
      </>}

      {records.length > 0 && (
        <>
          <div className="mini-head">{t("Your recent records for this fish")}</div>
          <ul className="leftover-list">
            {records.slice(0, 7).map((r) => (
              <li key={r.id}>
                <span>{String(r.date).slice(0, 10)} · {conditionLabel(r.condition)}</span>
                <b>{r.kg_left} / {r.kg_bought} kg = {r.percent_left}%</b>
                <button type="button" className="secondary-btn" aria-label={t("Remove")} title={t("Remove")} onClick={() => remove(r)}>✕</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
