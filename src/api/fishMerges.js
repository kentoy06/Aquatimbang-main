// AquaTimbang - notifications about double fish names.
//
// NOTE: the server merges clear double names on its own (rules at the top of
// backend/api/fish_merge.py). The LGU Officer and Administrator only get a
// notification: what was merged (with Undo), and how many pairs are unclear
// and need a person. Both open the Fish Species page.
import { useEffect, useState } from "react";
import { apiUrl, authHeaders } from "./config.js";

const RECENT_DAYS = 7;

/** Loads the merges once `ready` is true (after the fish list, so it does not slow that down). */
export function useFishMerges(ready, refreshKey) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    fetch(apiUrl("/fish-species/merges/"), { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled) setData(d); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [ready, refreshKey]);
  return data;
}

/** The notifications for useFishMerges()'s result: [{ id, key, type, page, title, detail }]. */
export function fishMergeNotifications(data, page) {
  if (!data) return [];
  const out = [];
  const since = Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000;
  const recent = (data.merges || []).filter((m) => m.automatic && !m.undone_at && new Date(m.at).getTime() >= since);
  if (recent.length) {
    out.push({
      id: "fish-merged", key: `fish-merged:${recent[0].id}`, type: "info", page,
      title: `${recent.length} double fish name${recent.length > 1 ? "s" : ""} merged automatically`,
      detail: `${recent.slice(0, 3).map((m) => `${m.from} → ${m.into}`).join(", ")}. Not the same fish? Undo it in Duplicate names.`,
    });
  }
  if (data.to_check > 0) {
    out.push({
      id: "fish-to-check", key: `fish-to-check:${data.to_check}:${(data.to_check_names || []).join("|")}`, type: "warning", page,
      // The server lists at most 100 pairs.
      title: `${data.to_check >= 100 ? "100 or more" : data.to_check} possible double fish name${data.to_check > 1 ? "s" : ""} to check`,
      detail: (data.to_check_names || []).join(", "),
    });
  }
  // NOTE: items that may not be fish are only listed; an officer reviews them before anything is removed.
  if (data.not_fish > 0) {
    out.push({
      id: "not-fish", key: `not-fish:${data.not_fish}:${(data.not_fish_names || []).join("|")}`, type: "warning", page,
      title: `${data.not_fish} item${data.not_fish > 1 ? "s" : ""} may not be fish`,
      detail: `${(data.not_fish_names || []).join(", ")}. Review in Not fish before removing.`,
    });
  }
  return out;
}
