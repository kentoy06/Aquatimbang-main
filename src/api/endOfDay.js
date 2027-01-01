import { API_BASE_URL } from "./config.js";

const headers = () => ({ Authorization: `Token ${localStorage.getItem("authToken")}`, "Content-Type": "application/json" });

/** NOTE: fish bought today or yesterday (from the Profit Helper) with no end-of-day record yet. */
export async function loadUnrecordedBatches() {
  const response = await fetch(`${API_BASE_URL}/leftover-records/pending/`, { headers: headers() });
  const rows = response.ok ? await response.json() : [];
  return Array.isArray(rows) ? rows : [];
}

/** Save one end-of-day record. Returns {ok, data}; data holds the errors when not ok. */
export async function saveLeftover({ speciesId, condition, bought, left, date }) {
  try {
    const response = await fetch(`${API_BASE_URL}/leftover-records/`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ fish_species: Number(speciesId), condition, kg_bought: bought, kg_left: left, ...(date ? { date } : {}) }),
    });
    return { ok: response.ok, data: await response.json().catch(() => ({})) };
  } catch {
    return { ok: false, data: { message: "Could not save. Check your internet connection and try again." } };
  }
}
