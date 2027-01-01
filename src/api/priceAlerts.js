import { useEffect, useState } from "react";
import { apiUrl, authHeaders } from "./config.js";

const CHECK_EVERY = 5 * 60 * 1000;

/**
 * NOTE: big price changes of the fish this vendor sells, worked out by the
 * server (backend/api/price_alerts.py). Checked when the page opens, every
 * 5 minutes while it is on screen, and when the vendor comes back to the tab.
 */
export function usePriceAlerts(fishKey = "") {
  const [alerts, setAlerts] = useState([]);
  useEffect(() => {
    let cancelled = false;
    let last = 0;
    const load = () => {
      if (document.hidden || !localStorage.getItem("authToken")) return;
      last = Date.now();
      fetch(apiUrl("/price-alerts/"), { headers: authHeaders() })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => { if (!cancelled && Array.isArray(data?.results)) setAlerts(data.results); })
        .catch(() => {}); // tried again at the next check
    };
    const onReturn = () => { if (!document.hidden && Date.now() - last > 60000) load(); };
    load();
    const timer = setInterval(load, CHECK_EVERY);
    document.addEventListener("visibilitychange", onReturn);
    return () => { cancelled = true; clearInterval(timer); document.removeEventListener("visibilitychange", onReturn); };
  }, [fishKey]); // again when the vendor changes "Fish I Sell"
  return alerts;
}
