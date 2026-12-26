// AquaTimbang - "Remember me for 7 days" on the login form.
//
// NOTE: After a login with the box ticked, the USERNAME is saved on this
// device with an expiry date 7 days later. The next time the login form opens
// it is filled in automatically, until the 7 days are over (then it is
// forgotten) or the box is unticked at the next login.
//
// The PASSWORD is never saved by AquaTimbang: anything kept in the browser's
// storage can be read by other scripts on the page, so storing a password
// there would be unsafe. Instead the page asks the BROWSER's own password
// manager (which keeps passwords protected) to save it: "Save password?"
// appears after the login, and if the user agrees, the password is filled in
// too. This works in Chrome, Edge and Android browsers; other browsers use
// their normal password saving (autocomplete="current-password").
//
//   expiry = time of login + REMEMBER_DAYS x 24 h

const KEY = "rememberedLogin";
export const REMEMBER_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

// { username, expires } when a saved username is still valid, else null.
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

export function rememberLogin(username) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ username, expires: Date.now() + REMEMBER_DAYS * DAY_MS }));
  } catch { /* storage unavailable: nothing is remembered */ }
}

const canUsePasswordManager = () => typeof window !== "undefined" && "PasswordCredential" in window && Boolean(navigator.credentials);

// Ask the browser to offer "Save password?" (never saved without a yes).
export function offerToSavePassword(username, password) {
  if (!canUsePasswordManager()) return;
  try {
    navigator.credentials.store(new window.PasswordCredential({ id: username, password, name: username })).catch(() => {});
  } catch { /* not supported here: the login still works */ }
}

// The password the browser saved for this username, or "" when there is none.
export async function savedPasswordFor(username) {
  if (!canUsePasswordManager()) return "";
  try {
    const found = await navigator.credentials.get({ password: true, mediation: "optional" });
    return found?.password && found.id?.toLowerCase() === username.toLowerCase() ? found.password : "";
  } catch {
    return "";
  }
}

export function forgetLogin() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}
