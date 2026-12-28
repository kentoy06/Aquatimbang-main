import React, { useEffect, useMemo, useState } from "react";
import { apiUrl, authHeaders } from "../api/config.js";
import { askConfirm } from "./ConfirmDialog.jsx";
import { FishThumb } from "./FishPhoto.jsx";
import Icon from "./Icon.jsx";
import { CheckCard, CheckModal, FishPicker, toFish } from "./CatalogCheck.jsx";

/**
 * "Not fish" check on the Fish Species page. AquaTimbang tracks fish only, so
 * squid, shrimp, crabs, shellfish, seaweed... are removed with their prices.
 *
 * NOTE: how items are found (backend: non_fish_reason() in species_tools.py):
 *   1. the scientific name first: its genus shows the group of animals
 *      ("Lamarcka ventricosa" = ark clam -> not fish; "Siganus" -> fish);
 *   2. if there is no known scientific name: a not-fish word in the name
 *      ("Pusit" = squid), or another spelling of one ("Aninikad").
 * The officer can also add any item by hand (search box), untick what to keep,
 * or press "It's a fish" so a real fish is never listed again.
 *
 *   <NonFishItems notify={notify} species={species} refreshKey={species.length} onRemoved={reload} />
 */
const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

async function call(path, method = "GET", body) {
  const r = await fetch(apiUrl(path), {
    method,
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.detail || data.ids || data.message || "Something went wrong.");
  return data;
}

export default function NonFishItems({ notify, species = [], refreshKey, onRemoved }) {
  const [found, setFound] = useState([]);   // found automatically
  const [manual, setManual] = useState([]); // added by hand
  const [unticked, setUnticked] = useState(() => new Set());
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const fish = useMemo(() => species.map(toFish), [species]);
  const byId = useMemo(() => Object.fromEntries(fish.map((s) => [String(s.id), s])), [fish]);

  const load = () => {
    call("/fish-species/non-fish/")
      .then((rows) => setFound(Array.isArray(rows) ? rows : []))
      .catch(() => {});
  };
  // NOTE (speed): wait until the fish list has arrived (refreshKey = number
  // of fish, 0 while loading). The server has one worker, so asking at the
  // same time as the fish list made the list wait behind this check.
  useEffect(() => { if (refreshKey) load(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = [...found, ...manual];
  const chosen = items.filter((item) => !unticked.has(item.id));
  const prices = chosen.reduce((sum, item) => sum + (item.prices || 0), 0);
  const toggle = (id) => setUnticked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const close = () => { setOpen(false); setAdding(false); setManual([]); setUnticked(new Set()); };

  // Add an item by hand. Its price count comes from /usage/ so the total is right.
  const addByHand = async (s) => {
    setAdding(false);
    let count = 0;
    try { count = (await call(`/fish-species/${s.id}/usage/`)).prices || 0; } catch { /* count unknown */ }
    setManual((prev) => [...prev, { id: s.id, name: s.name, scientific_name: s.scientific, prices: count, kind: "Chosen by you", why: "Added by hand.", byHand: true }]);
  };

  // "It's a fish": the check was wrong; never list this item again.
  const itsAFish = async (item) => {
    setBusy(true);
    try {
      const data = await call(`/fish-species/${item.id}/confirm-fish/`, "POST", { fish: true });
      setFound((prev) => prev.filter((f) => f.id !== item.id));
      notify?.(data.message);
    } catch (error) {
      notify?.(error.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!chosen.length) return;
    if (!(await askConfirm(
      `Remove ${plural(chosen.length, "item")} that ${chosen.length === 1 ? "is" : "are"} not fish?\n\n${chosen.map((i) => `• ${i.name} (${plural(i.prices || 0, "price")})`).join("\n")}\n\nTheir ${plural(prices, "price")} are removed too. This cannot be undone. The Audit Log keeps a record of what was removed.`,
      { confirmLabel: "Remove", danger: true, icon: "trash" },
    ))) return;
    setBusy(true);
    try {
      const data = await call("/fish-species/remove-non-fish/", "POST", { ids: chosen.map((i) => i.id) });
      notify?.(data.message);
      setManual([]);
      setUnticked(new Set());
      load();
      onRemoved?.();
    } catch (error) {
      notify?.(error.message);
    } finally {
      setBusy(false);
    }
  };

  const row = (item) => {
    const on = !unticked.has(item.id);
    return (
      <li key={item.id} className={`check-item${on ? "" : " off"}`}>
        <label className="check-item-main">
          <input type="checkbox" checked={on} onChange={() => toggle(item.id)} disabled={busy} />
          <FishThumb fish={byId[String(item.id)] || item} size={40} />
          <span className="check-item-name">
            <b>{item.name}</b>
            <small>{item.scientific_name || "No scientific name"} · {plural(item.prices || 0, "price")}</small>
          </span>
        </label>
        <span className="check-item-why">
          <span className={`check-chip${item.byHand ? " hand" : ""}`}>{item.kind}</span>
          <small>{item.why}</small>
        </span>
        {item.byHand ? (
          <button type="button" className="check-mini" disabled={busy}
            onClick={() => setManual((prev) => prev.filter((m) => m.id !== item.id))}>Take out</button>
        ) : (
          <button type="button" className="check-mini" disabled={busy} onClick={() => itsAFish(item)}
            title="The check was wrong: keep it and don't list it again">
            <Icon name="checkmark" size={14} />It's a fish
          </button>
        )}
      </li>
    );
  };

  return (
    <>
      <CheckCard tone="danger" icon="ban" count={found.length}
        title="Not fish"
        text={found.length
          ? `${plural(found.length, "item")} may not be fish.`
          : "None found. Review to check by hand."}
        action="Review" onOpen={() => { load(); setOpen(true); }} />

      {open && (
        <CheckModal tone="danger" icon="ban" labelId="non-fish-title" busy={busy} onClose={close}
          title="Items that are not fish"
          subtitle="AquaTimbang tracks fish only. Ticked items are removed together with their prices."
          footer={(
            <>
              <span className="check-summary">
                <b>{plural(chosen.length, "item")}</b> selected · {plural(prices, "price")} will be deleted
              </span>
              <button type="button" className="secondary-btn" disabled={busy} onClick={close}>Cancel</button>
              <button type="button" className="confirm-danger-btn check-action" disabled={busy || !chosen.length} onClick={remove}>
                <Icon name="trash" size={16} />{busy ? "Removing…" : `Remove ${chosen.length || ""} selected`}
              </button>
            </>
          )}>
          <div className="check-section-head">
            <h4>Found automatically <span className="check-count">{found.length}</span></h4>
            {found.length > 0 && (
              <span className="check-links">
                <button type="button" onClick={() => setUnticked(new Set(manual.filter((m) => unticked.has(m.id)).map((m) => m.id)))}>Select all</button>
                <button type="button" onClick={() => setUnticked((prev) => new Set([...prev, ...found.map((f) => f.id)]))}>Select none</button>
              </span>
            )}
          </div>
          <p className="check-help">
            Checked first by the <b>scientific name</b>: its first word (the genus) shows the group of animals,
            e.g. <i>Lamarcka</i> is an ark clam and <i>Penaeus</i> a shrimp; a fish genus is never listed. Without a known
            scientific name, the local name is checked (e.g. <i>pusit</i>, or another spelling such as <i>Aninikad</i>).
            Wrong? Press <b>It's a fish</b> and it won't be listed again.
          </p>
          {found.length ? <ul className="check-list">{found.map(row)}</ul>
            : <div className="check-empty"><Icon name="checkmark" size={18} />Every name looks like a fish.</div>}

          <div className="check-section-head">
            <h4>Chosen by hand <span className="check-count">{manual.length}</span></h4>
            {!adding && (
              <button type="button" className="check-add" onClick={() => setAdding(true)}>
                <Icon name="plus" size={16} />Select an item that is not fish
              </button>
            )}
          </div>
          {adding && (
            <div className="check-picker">
              <FishPicker id="non-fish-pick" species={fish} exclude={items.map((i) => i.id)} onPick={addByHand}
                placeholder="Search the fish list, e.g. Pusit, Balisa…" />
              <button type="button" className="secondary-btn" onClick={() => setAdding(false)}>Done</button>
            </div>
          )}
          {manual.length ? <ul className="check-list">{manual.map(row)}</ul>
            : !adding && <p className="check-help">Not found automatically? Select it here to remove it too.</p>}
        </CheckModal>
      )}
    </>
  );
}
