// AquaTimbang - "Remember me for 7 days" on the login form.
//
// NOTE: After a password login with the box ticked, the server gives this
// device a long random KEY that works for 7 days. When the session has ended
// (30 idle minutes, closed browser, or logout), the login page shows
// "Continue as (name)": one press sends the key and the user is logged in
// without typing the password.
//
// The PASSWORD is never saved. The key can be cancelled (another account is
// chosen, the password is changed, the account is disabled) and it ends by
// itself after 7 days. Server side: backend/api/remember_device.py.
//
//   valid until = time of the password login + 7 x 24 h

import { API_BASE_URL } from "./config.js";

const KEY = "rememberedLogin";

// { username, name, key, expires } while still valid, else null.
export function readRememberedLogin() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!saved?.username || !(saved.expires > Date.now())) {
      localStorage.removeItem(KEY);
      return null;
    }
    return saved;
  } catch {
    return null;
  }
}

function forgetHere() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}

const send = (body) => fetch(`${API_BASE_URL}/auth/remembered-login/`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

// Save the key from the server's login answer (`data`) on this device.
export function rememberLogin(data) {
  if (!data.remember_key) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({
      username: data.user.username,
      name: data.user.first_name || data.user.username,
      key: data.remember_key,
      expires: new Date(data.remember_until).getTime(),
    }));
  } catch { /* storage unavailable: nothing is remembered */ }
}

// Forget this device here and on the server.
export function forgetLogin() {
  const saved = readRememberedLogin();
  forgetHere();
  if (saved?.key) send({ key: saved.key, forget: true }).catch(() => {});
}

// Log in with the saved key. Returns the same answer as a password login,
// or null when the key no longer works (the password is needed again).
export async function continueRememberedLogin(saved) {
  const response = await send({ key: saved.key });
  if (response.status === 401) { forgetHere(); return null; }
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json();
}
