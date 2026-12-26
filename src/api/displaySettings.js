// AquaTimbang - display settings (dark theme, text size, contrast).
//
// NOTE: a few simple display options, made for older users. They are saved on
// this device only (browser storage) and are NOT removed by logging out, so
// the dark theme is still on at the login page and after logging in again.
//
//   theme     "light" | "dark"                dark background, light text
//                                             (always with high contrast)
//   textSize  "normal" | "large" | "xlarge"   everything 100% / 115% / 130%
//   contrast  "normal" | "high"               darker text and clear dark borders
//
// How it works: the choices are written on the <html> element as data-theme /
// data-text / data-contrast, and theme.css (section "Display settings")
// changes the look from there. App.jsx loads this file first, so the saved
// look is applied before any page is drawn. Nothing is sent to the server.

import { useSyncExternalStore } from "react";

const KEY = "displaySettings";
export const DISPLAY_DEFAULTS = { theme: "light", textSize: "normal", contrast: "normal" };

function load() {
  try {
    return { ...DISPLAY_DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return { ...DISPLAY_DEFAULTS };
  }
}

let current = load();
const listeners = new Set();

function apply(settings) {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.text = settings.textSize;
  root.dataset.contrast = settings.contrast;
}
apply(current);

export function setDisplaySettings(patch) {
  current = { ...current, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage unavailable */ }
  apply(current);
  listeners.forEach((fn) => fn());
}

export function useDisplaySettings() {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    () => current,
  );
}
