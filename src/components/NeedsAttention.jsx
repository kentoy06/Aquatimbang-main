import React, { useEffect, useState } from "react";
import { apiUrl, authHeaders } from "../api/config.js";

/** Items from data the dashboard already has: unread messages and fish names to check. */
function localItems(unread, fishMerges) {
  const items = [];
  if (unread > 0) {
    items.push({ key: "messages", title: `${unread} unread message${unread === 1 ? "" : "s"}`, detail: "", page: "Messages" });
  }
  const names = fishMerges?.to_check || 0;
  if (names > 0) {
    items.push({
      key: "fish-names", page: "Fish Species",
      title: `${names >= 100 ? "100 or more" : names} possible double fish name${names === 1 ? "" : "s"}`,
      detail: (fishMerges.to_check_names || []).join(", "),
    });
  }
  const notFish = fishMerges?.not_fish || 0;
  if (notFish > 0) {
    items.push({
      key: "not-fish", page: "Fish Species",
      title: `${notFish} item${notFish === 1 ? "" : "s"} may not be fish`,
      detail: (fishMerges.not_fish_names || []).join(", "),
    });
  }
  return items;
}

/**
 * NOTE: one list of everything that needs the Administrator, so they do not
 * open every page to look for problems. The server finds the items (rules in
 * backend/api/attention.py) each time the dashboard opens; "Open" goes to the
 * right page and tab. An item leaves the list when the problem is solved.
 */
export default function NeedsAttention({ unread, fishMerges, onOpen }) {
  const [state, setState] = useState({ items: [], loading: true, error: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetch(apiUrl("/needs-attention/"), { headers: authHeaders() })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((items) => { if (!cancelled) setState({ items, loading: false, error: false }); })
      .catch(() => { if (!cancelled) setState({ items: [], loading: false, error: true }); });
    return () => { cancelled = true; };
  }, [attempt]);

  const items = [...state.items, ...localItems(unread, fishMerges)];
  return (
    <section className="panel needs-attention" aria-labelledby="needs-attention-title">
      <div className="panel-header">
        <div>
          <h3 id="needs-attention-title">Needs your attention{!state.loading && items.length > 0 && <span className="attention-count">{items.length}</span>}</h3>
        </div>
      </div>
      {state.error && (
        <p className="attention-empty">Could not check everything. <button type="button" className="text-button" onClick={() => setAttempt((n) => n + 1)}>Try again</button></p>
      )}
      {state.loading ? <p className="attention-empty">Checking…</p>
        : items.length === 0 ? !state.error && <p className="attention-empty">Nothing needs your attention right now.</p>
        : (
          <ul>
            {items.map((item) => (
              <li key={item.key}>
                <div>
                  <strong>{item.title}</strong>
                  {item.urgent && <span className="attention-urgent">Urgent</span>}
                  {item.detail && <p>{item.detail}</p>}
                </div>
                <button type="button" className="secondary-btn" onClick={() => onOpen(item.page, item.tab)} aria-label={`Open: ${item.title}`}>Open</button>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
