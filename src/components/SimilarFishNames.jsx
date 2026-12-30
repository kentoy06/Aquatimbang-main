import React, { useEffect, useMemo, useState } from "react";
import { apiUrl, authHeaders } from "../api/config.js";
import { askConfirm } from "./ConfirmDialog.jsx";
import { FishThumb } from "./FishPhoto.jsx";
import Icon from "./Icon.jsx";
import { CheckCard, CheckModal, FishPicker, toFish } from "./CatalogCheck.jsx";

/**
 * "Duplicate names" check on the Fish Species page: the same fish saved
 * twice under different spellings (e.g. "Anduhaw" and "Andohaw").
 *
 * NOTE: two tabs in the pop-up.
 *  - Suggested pairs: found by the system from look-alike COMMON names and
 *    the same or nearly the same SCIENTIFIC names. Each pair shows one line
 *    per piece of evidence (backend: duplicate_evidence() in species_tools.py):
 *      Common name     Same spelling / Look-alike / Saved name / Different
 *      Scientific name Same / Nearly the same / Same genus / Different / Not given
 *      Prices          how alike the typical prices are
 *      Same day        only when both were priced on the same day (a sign of
 *                      different fish)
 *    A saved other name or an equal scientific name may be a mistake, so
 *    alone they only give "Check". "Not the same fish" removes the pair for good.
 *    "Merge all very likely" merges only pairs whose common names match too.
 *  - Merge any two fish: for a duplicate the system did not suggest. The
 *    officer picks the fish to merge away and the fish to keep.
 *  - Merged names: the latest merges, by the system or by a person, each
 *    with an Undo button.
 * NOTE (automatic): clear pairs are merged by the server when an officer
 * logs in and after an import (rules at the top of backend/api/fish_merge.py),
 * so only the unclear pairs are listed here. After Undo, the system never
 * merges or suggests that pair again.
 * Merging moves every price of one fish to the other, and the old spelling is
 * kept as another name, so later imports with that spelling match the kept fish.
 *
 *   <SimilarFishNames notify={notify} species={species} refreshKey={species.length} onMerged={reload} />
 */
const CONFIDENCE = { high: "Very likely", medium: "Check", low: "Probably different" };
const plural = (n) => `${(n || 0).toLocaleString()} price${n === 1 ? "" : "s"}`;

async function call(path, method = "GET", body) {
  const r = await fetch(apiUrl(path), {
    method,
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.detail || data.into || data.message || "Could not merge.");
  return data;
}

export default function SimilarFishNames({ notify, species = [], refreshKey, onMerged }) {
  const [pairs, setPairs] = useState([]);
  const [busy, setBusy] = useState(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("pairs");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  // Merge by hand: the fish to merge away, the fish to keep, and their price counts.
  const [from, setFrom] = useState(null);
  const [into, setInto] = useState(null);
  const [counts, setCounts] = useState({});
  const [reason, setReason] = useState("");
  // Latest merges with Undo: { automatic_on, merges: [...] }.
  const [history, setHistory] = useState({ merges: [] });
  const PER_PAGE = 6;
  const fish = useMemo(() => species.map(toFish), [species]);
  const byId = useMemo(() => Object.fromEntries(fish.map((s) => [String(s.id), s])), [fish]);

  const load = () => {
    call("/fish-species/similar-names/")
      .then((rows) => setPairs(Array.isArray(rows) ? rows : []))
      .catch(() => {});
    call("/fish-species/merges/")
      .then((data) => setHistory(Array.isArray(data?.merges) ? data : { merges: [] }))
      .catch(() => {});
  };
  // NOTE (speed): wait until the fish list has arrived (refreshKey = number
  // of fish, 0 while loading). The server has one worker, so asking at the
  // same time as the fish list made the list wait behind this check.
  useEffect(() => { if (refreshKey) load(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Price counts of the fish picked by hand (shown before merging).
  const countOf = (s) => {
    if (!s || counts[s.id] !== undefined) return;
    call(`/fish-species/${s.id}/usage/`).then((u) => setCounts((c) => ({ ...c, [s.id]: u.prices || 0 }))).catch(() => {});
  };
  useEffect(() => { countOf(from); countOf(into); }, [from, into]); // eslint-disable-line react-hooks/exhaustive-deps

  const runMerge = async (other, keep, why) => {
    const data = await call(`/fish-species/${other.id}/merge/`, "POST", { into: keep.id, reason: why });
    notify?.(`${other.name} was merged into ${keep.name}.${data.prices_moved !== undefined ? ` ${plural(data.prices_moved)} moved.` : ""}`);
    load();
    onMerged?.();
  };

  const merge = async (pair, swap) => {
    const keep = swap ? pair.other : pair.keep;
    const other = swap ? pair.keep : pair.other;
    if (!(await askConfirm(
      `Merge ${other.name} into ${keep.name}?\n\n${other.name}'s ${plural(other.prices)} move to ${keep.name}, and "${other.name}" is kept as another name of ${keep.name}, so imports that use that spelling go to ${keep.name}.`,
      { confirmLabel: "Merge", icon: "merge" },
    ))) return;
    setBusy(`${pair.keep.id}-${pair.other.id}`);
    try { await runMerge(other, keep, "Same fish, different spelling"); } catch (error) { notify?.(error.message); } finally { setBusy(null); }
  };

  const notSame = async (pair) => {
    const { keep, other } = pair;
    if (!(await askConfirm(
      `${keep.name} and ${other.name} are different fish?\n\nNothing is deleted. This pair will not be suggested or merged again, and if one was saved as another name of the other, that is removed.`,
      { confirmLabel: "Yes, different fish", icon: "ban" },
    ))) return;
    setBusy(`${keep.id}-${other.id}`);
    try {
      const data = await call("/fish-species/not-same/", "POST", { a: keep.id, b: other.id });
      notify?.(data.message);
      load();
      onMerged?.();
    } catch (error) {
      notify?.(error.message);
    } finally {
      setBusy(null);
    }
  };

  const mergeByHand = async () => {
    if (!from || !into) return;
    if (!(await askConfirm(
      `Merge ${from.name} into ${into.name}?\n\n${from.name}'s ${plural(counts[from.id])} move to ${into.name}, and "${from.name}" is kept as another name of ${into.name}. ${from.name} is then removed from the list. You can undo this in Merged names, unless both had a price on the same day.`,
      { confirmLabel: "Merge", icon: "merge" },
    ))) return;
    setBusy("hand");
    try {
      await runMerge(from, into, reason.trim() || "Same fish, merged by hand");
      setFrom(null); setInto(null); setReason("");
    } catch (error) {
      notify?.(error.message);
    } finally {
      setBusy(null);
    }
  };

  const undo = async (m) => {
    if (!(await askConfirm(
      `Undo this merge?\n\n${m.from} becomes its own fish again and gets back the ${plural(m.prices_moved)} that moved to ${m.into}. The system will not merge these two again.`,
      { confirmLabel: "Undo merge", icon: "swap" },
    ))) return;
    setBusy(`undo-${m.id}`);
    try {
      const data = await call(`/fish-species/merges/${m.id}/undo/`, "POST", {});
      notify?.(data.message);
      load();
      onMerged?.();
    } catch (error) {
      notify?.(error.message);
    } finally {
      setBusy(null);
    }
  };

  const likely = pairs.filter((pair) => pair.confidence === "high");

  const mergeLikely = async () => {
    const names = likely.slice(0, 8).map((p) => `• ${p.other.name} → ${p.keep.name}`).join("\n");
    if (!(await askConfirm(
      `Merge all ${likely.length} likely duplicate${likely.length === 1 ? "" : "s"}?\n\nThese names are spelled the same after the spelling rules, have similar prices, and were never priced on the same day:\n${names}${likely.length > 8 ? `\n…and ${likely.length - 8} more` : ""}\n\nThe fish with fewer prices moves into the other, and its spelling is kept as another name.`,
      { confirmLabel: "Merge all", icon: "merge" },
    ))) return;
    setBusy("all");
    try {
      const data = await call("/fish-species/merge-likely/", "POST", {});
      notify?.(data.message);
      load();
      onMerged?.();
    } catch (error) {
      notify?.(error.message);
    } finally {
      setBusy(null);
    }
  };

  const shown = pairs.filter((pair) => `${pair.keep.name} ${pair.other.name}`.toLowerCase().includes(query.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const current = Math.min(page, pages);
  const rows = shown.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  const close = () => { setOpen(false); setFrom(null); setInto(null); setReason(""); };
  const nameCell = (f) => (
    <span role="cell" className="dup-fish">
      <FishThumb fish={byId[String(f.id)] || f} size={34} />
      <span><b>{f.name}</b><small>{plural(f.prices)}</small></span>
    </span>
  );
  const chosenCard = (s, role) => (
    <div className={`merge-chosen ${role}`}>
      <FishThumb fish={s} size={44} />
      <span><b>{s.name}</b><small>{s.scientific || "No scientific name"} · {counts[s.id] === undefined ? "…" : plural(counts[s.id])}</small></span>
      <button type="button" className="check-mini" onClick={() => (role === "from" ? setFrom(null) : setInto(null))}>Change</button>
    </div>
  );

  return (
    <>
      <CheckCard tone="warning" icon="merge" count={pairs.length}
        title="Duplicate names"
        text={pairs.length
          ? `${pairs.length} possible duplicate${pairs.length === 1 ? "" : "s"}${likely.length ? ` · ${likely.length} very likely` : ""}. Merge to count prices as one.`
          : history.automatic_on === false ? "None found. Review to merge by hand." : "None to check. Clear ones are merged automatically."}
        action="Review" onOpen={() => { load(); setOpen(true); }} />

      {open && (
        <CheckModal tone="warning" icon="merge" labelId="dup-title" busy={busy !== null} onClose={close}
          title="Duplicate fish names"
          subtitle="Names that may be one fish. Merging moves the prices to one fish and keeps the other name; the system remembers it next time."
          footer={tab === "hand" ? (
            <>
              <span className="check-summary">
                {from && into ? <>Merge <b>{from.name}</b> into <b>{into.name}</b></> : "Choose both fish to merge."}
              </span>
              <button type="button" className="secondary-btn" disabled={busy !== null} onClick={close}>Cancel</button>
              <button type="button" className="primary-btn check-action" disabled={!from || !into || busy !== null} onClick={mergeByHand}>
                <Icon name="merge" size={16} />{busy === "hand" ? "Merging…" : "Merge"}
              </button>
            </>
          ) : (
            <>
              <span className="check-summary">Not sure? Leave the pair as it is.</span>
              <button type="button" className="secondary-btn" onClick={close}>Close</button>
            </>
          )}>
          <div className="check-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "pairs"} className={tab === "pairs" ? "on" : ""} onClick={() => setTab("pairs")}>
              <Icon name="list" size={16} />Suggested pairs <span className="check-count">{pairs.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "hand"} className={tab === "hand" ? "on" : ""} onClick={() => setTab("hand")}>
              <Icon name="search" size={16} />Merge any two fish
            </button>
            <button type="button" role="tab" aria-selected={tab === "merged"} className={tab === "merged" ? "on" : ""} onClick={() => setTab("merged")}>
              <Icon name="merge" size={16} />Merged names <span className="check-count">{history.merges.length}</span>
            </button>
          </div>

          {tab === "merged" ? (
            <>
              <p className="check-help">
                {history.automatic_on === false
                  ? "Automatic merging is off. The Administrator can turn it on in System Configuration."
                  : "Two spellings of one name are merged automatically when their prices are similar and never on the same day. Not the same fish? Press Undo."}
              </p>
              {history.merges.length === 0 ? (
                <div className="check-empty"><Icon name="checkmark" size={18} />No names merged yet.</div>
              ) : (
                <ul className="merged-names">
                  {history.merges.map((m) => (
                    <li key={m.id} className={m.undone_at ? "undone" : ""}>
                      <span>
                        <b>{m.from} → {m.into}</b>
                        <small>
                          {plural(m.prices_moved)} moved · {m.automatic ? "Automatic" : `By ${m.by || "an officer"}`} · {new Date(m.at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}
                        </small>
                        {!m.undone_at && m.cannot_undo && <small>{m.cannot_undo}</small>}
                      </span>
                      {m.undone_at
                        ? <span className="dup-badge low">Undone{m.undone_by ? ` by ${m.undone_by}` : ""}</span>
                        : !m.cannot_undo && (
                          <button type="button" className="check-mini" disabled={busy !== null} onClick={() => undo(m)}>
                            {busy === `undo-${m.id}` ? "Undoing…" : "Undo"}
                          </button>
                        )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : tab === "pairs" ? (
            <>
              <div className="similar-names-tools">
                <div className="fish-picker-search">
                  <Icon name="search" size={17} />
                  <input type="search" placeholder="Search a name…" value={query} aria-label="Search duplicate names"
                    onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
                </div>
                {likely.length > 0 && (
                  <button type="button" className="primary-btn check-action similar-names-all" disabled={busy !== null} onClick={mergeLikely}>
                    <Icon name="merge" size={16} />{busy === "all" ? "Merging…" : `Merge all ${likely.length} very likely`}
                  </button>
                )}
              </div>
              <p className="similar-names-legend">
                <span className="dup-badge high">Very likely</span> the same name spelled another way, and similar prices ·{" "}
                <span className="dup-badge medium">Check</span> different names that may be the same fish. Ask a vendor or BFAR first ·{" "}
                <span className="dup-badge low">Probably different</span> different species, priced side by side, or very different prices
              </p>
              {pairs.length === 0 ? (
                <div className="check-empty"><Icon name="checkmark" size={18} />No duplicate names found. Not listed here? Use <b>Merge any two fish</b>.</div>
              ) : (
                <div className="similar-names-table" role="table" aria-label="Possible duplicate fish names">
                  <div className="similar-names-row head" role="row">
                    <span role="columnheader">Name</span>
                    <span role="columnheader">May be the same as</span>
                    <span role="columnheader">How sure?</span>
                    <span role="columnheader">Keep which name?</span>
                  </div>
                  {rows.map((pair) => {
                    const id = `${pair.keep.id}-${pair.other.id}`;
                    return (
                      <div className="similar-names-row" role="row" key={id}>
                        {nameCell(pair.keep)}
                        {nameCell(pair.other)}
                        <span role="cell" className="similar-names-why">
                          <span className={`dup-badge ${pair.confidence || "medium"}`}>{CONFIDENCE[pair.confidence] || "Check"}</span>
                          {(pair.evidence || []).length
                            ? pair.evidence.map((e) => (
                              <small key={e.topic} className="dup-evidence">
                                <b>{e.topic}:</b> <span className={`dup-level ${e.tone}`}>{e.level}</span> {e.text}
                              </small>
                            ))
                            : (pair.reasons || []).map((r) => <small key={r}>{r}</small>)}
                        </span>
                        <span role="cell" className="similar-names-actions">
                          <button type="button" className="check-mini" disabled={busy !== null} onClick={() => merge(pair, false)}>Keep {pair.keep.name}</button>
                          <button type="button" className="check-mini" disabled={busy !== null} onClick={() => merge(pair, true)}>Keep {pair.other.name}</button>
                          <button type="button" className="check-mini not-same" disabled={busy !== null} onClick={() => notSame(pair)}>Not the same fish</button>
                        </span>
                      </div>
                    );
                  })}
                  {rows.length === 0 && <div className="similar-names-row empty">No duplicate names match “{query}”.</div>}
                </div>
              )}
              {pages > 1 && (
                <div className="similar-names-foot">
                  <span className="muted-text">{shown.length} pair{shown.length === 1 ? "" : "s"}</span>
                  <span className="similar-names-pager">
                    <button type="button" className="secondary-btn" disabled={current <= 1} onClick={() => setPage(current - 1)}>‹ Previous</button>
                    <span>Page {current} of {pages}</span>
                    <button type="button" className="secondary-btn" disabled={current >= pages} onClick={() => setPage(current + 1)}>Next ›</button>
                  </span>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="check-help">
                For a duplicate the system did not suggest (e.g. a local name and its English name).
                The first fish's prices move to the second fish, and its name is kept as another name of it.
              </p>
              <div className="merge-hand">
                <div className="merge-step">
                  <h4><span className="merge-num">1</span>Fish to merge away</h4>
                  {from ? chosenCard(from, "from")
                    : <FishPicker id="merge-from" species={fish} exclude={into ? [into.id] : []} onPick={setFrom} placeholder="Search, e.g. Bariled" />}
                </div>
                <div className="merge-arrow" aria-hidden="true">
                  <Icon name="chevron" size={22} />
                  {from && into && (
                    <button type="button" className="check-mini" title="Swap" onClick={() => { setFrom(into); setInto(from); }}>
                      <Icon name="swap" size={14} />Swap
                    </button>
                  )}
                </div>
                <div className="merge-step">
                  <h4><span className="merge-num">2</span>Keep this fish</h4>
                  {into ? chosenCard(into, "into")
                    : <FishPicker id="merge-into" species={fish} exclude={from ? [from.id] : []} onPick={setInto} placeholder="Search, e.g. Bariles" />}
                </div>
              </div>
              {from && into && (
                <div className="merge-preview">
                  <Icon name="merge" size={18} />
                  <span>
                    <b>{from.name}</b>'s {counts[from.id] === undefined ? "prices" : plural(counts[from.id])} move to <b>{into.name}</b>.
                    “{from.name}” becomes another name of {into.name}, and {from.name} is removed from the list.
                    If both have a price on the same day in the same market, {into.name}'s price is kept.
                  </span>
                </div>
              )}
              <div className="form-group" style={{ marginTop: 12 }}>
                <label htmlFor="merge-hand-reason">Reason <span className="optional">(optional, saved in the Audit Log)</span></label>
                <input id="merge-hand-reason" maxLength={300} value={reason} placeholder="e.g. Bariled is another spelling of Bariles"
                  onChange={(e) => setReason(e.target.value)} />
              </div>
            </>
          )}
        </CheckModal>
      )}
    </>
  );
}
