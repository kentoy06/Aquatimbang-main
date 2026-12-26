import { BrandMark } from "./components/BrandLogo.jsx";
import React, { lazy, Suspense, useCallback, useEffect, useState } from "react";
import "./App.css";
import "./Login.css";
import ChooseNewPassword from "./components/ChooseNewPassword.jsx";

import Landing from "./Landing.jsx";
import Register from "./Register.jsx";
import LanguagePicker from "./components/LanguagePicker.jsx";
import { LanguageContext, LanguageSetterContext, translate, useLanguageSetting, useT } from "./i18n/vendor.js";
import { askConfirm } from "./components/ConfirmDialog.jsx";
// Dashboard styles stay global (as before the dashboards were split into
// separate downloads) because pages share some of their classes.
import "./Admin.css";
import "./Vendor.css";
import "./Lgu.css";
// Site-wide colours, buttons and fonts; loaded last so it wins.
import "./theme.css";

// Each dashboard is downloaded only when that role logs in.
const Admin = lazy(() => import("./Admin.jsx"));
const Vendor = lazy(() => import("./Vendor.jsx"));
const LGU = lazy(() => import("./Lgu.jsx"));
const dashboardFallback = <div style={{ padding: 40, textAlign: "center", color: "#667085" }}>Loading your dashboard…</div>;
import { API_BASE_URL } from "./api/config.js";
import { logout, SESSION_ENDED_EVENT, useIdleLogout, usePresenceHeartbeat } from "./api/session.js";
import { ForgotPasswordForm, ResetPasswordPage } from "./components/PasswordReset.jsx";
import { forgetLogin, offerToSavePassword, readRememberedLogin, rememberLogin, savedPasswordFor } from "./api/rememberLogin.js";
// NOTE: applies the saved dark theme / text size as soon as the site opens.
import "./api/displaySettings.js";

// Reset-password link from the email: ?reset_uid=...&reset_token=...
function readResetLink() {
  const params = new URLSearchParams(window.location.search);
  const uid = params.get("reset_uid");
  const token = params.get("reset_token");
  return uid && token ? { uid, token } : null;
}


function App() {
  // Language for the login and register pages (also used by the vendor dashboard).
  const [language, setLanguage] = useLanguageSetting();
  const withLanguage = (node) => (
    <LanguageSetterContext.Provider value={{ language, setLanguage }}>
      <LanguageContext.Provider value={language}>{node}</LanguageContext.Provider>
    </LanguageSetterContext.Provider>
  );
  // Controls which page/dashboard is currently displayed.
  
// Restore the correct dashboard when refreshing the browser.
  const [resetLink, setResetLink] = useState(readResetLink);
  const [page, setPage] = useState(() => {
  // Retrieve the saved authentication information.
  const token = localStorage.getItem("authToken");
  const savedUser = localStorage.getItem("user");

  // No saved session means the visitor starts on Landing.
  if (!token || !savedUser) {
    return "landing";
  }

  try {
    // Read the role returned by Django during login.
  const user = JSON.parse(savedUser);

    // Restore the dashboard based on the user's role.
    if (user.role === "LGU Officer") return "LGU";
    if (user.role === "Fish Vendor") return "Vendor";
    if (user.role === "Administrator") return "Admin";
  } catch (error) {
    // Invalid saved data should not crash the website.
    console.error("Unable to restore login:", error);
  }

  // Default to Landing if the role is unknown.
  return "landing";
});


  // Message shown on the login page after the session ends on its own.
  const [loginNotice, setLoginNotice] = useState("");

  // Navigation functions.
  const handleLogout = async () => {
    // Ask first, so a mis-tap on "Logout" doesn't end the session. Used by
    // the Admin, LGU Officer and Fish Vendor dashboards (they all call this).
    // The question follows the language chosen on this device.
    // (Separate from the automatic logout after being idle, which stays on
    // for security: see useIdleLogout below.)
    const tr = (text) => translate(language, text);
    const confirmed = await askConfirm(tr("Do you really want to log out?"), {
      title: tr("Log out?"),
      confirmLabel: tr("Log out"),
      cancelLabel: tr("Stay logged in"),
      danger: false,
      icon: "logout",
    });
    if (!confirmed) return;
    // End the session on the server and forget the saved login.
    await logout();
    setLoginNotice("");
    setPage("landing");
  };

  // Session expired, logged out elsewhere, or account disabled.
  const showSessionEnded = useCallback((message) => {
    setLoginNotice(message);
    setPage("login");
  }, []);

  // Only a tab showing a dashboard is sent back to the login page.
  const onDashboard = ["Admin", "Vendor", "LGU"].includes(page);
  useEffect(() => {
    if (!onDashboard) return undefined;
    const onEnded = (event) => showSessionEnded(event.detail?.message || "Please log in again.");
    window.addEventListener(SESSION_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onEnded);
  }, [showSessionEnded, onDashboard]);

  // Automatic logout after inactivity on any dashboard.
  useIdleLogout(["Admin", "Vendor", "LGU"].includes(page), showSessionEnded);
  // Online / Offline status for the user lists.
  usePresenceHeartbeat(["Admin", "Vendor", "LGU"].includes(page));

  const goLanding = () => setPage("landing");
  const goLogin = () => setPage("login");
  const goRegister = () => setPage("register");

  // Choosing a new password from the emailed link.
  if (resetLink) {
    return (
      <ResetPasswordPage
        uid={resetLink.uid}
        token={resetLink.token}
        onDone={() => {
          // Remove the link from the address bar so a refresh does not reuse it.
          window.history.replaceState(null, "", window.location.pathname);
          setResetLink(null);
          setPage("login");
        }}
      />
    );
  }

  // Display the correct dashboard.
  if (page === "Admin") {
    return <Suspense fallback={dashboardFallback}><Admin onLogout={handleLogout} /></Suspense>;
  }

  if (page === "Vendor") {
  const savedUser = localStorage.getItem("user");

  let currentUser = null;

  try {
    currentUser = savedUser ? JSON.parse(savedUser) : null;
  } catch (error) {
    console.error("Unable to load vendor information:", error);
  }

  return (
    <Suspense fallback={dashboardFallback}>
      <Vendor
        onLogout={handleLogout}
        currentUser={currentUser}
      />
    </Suspense>
  );
}

  if (page === "LGU") {
    return <Suspense fallback={dashboardFallback}><LGU onLogout={handleLogout} /></Suspense>;
  }

  // Display registration page.
  if (page === "register") {
    return withLanguage(
      <Register
        onBack={goLanding}
        onGoToLogin={goLogin}
      />
    );
  }

  // Display login page.
  if (page === "login") {
    return withLanguage(
      <Login
        onLogin={(next) => { setLoginNotice(""); setPage(next); }}
        notice={loginNotice}
        onBack={goLanding}
        onRegister={goRegister}
      />
    );
  }

  // Default page.
  return withLanguage(
    <Landing
      onGetStarted={goLogin}
      onRegister={goRegister}
    />
  );
}


/* =========================
   LOGIN
========================= */

function Login({ onLogin, onBack, onRegister, notice = "" }) {
  const t = useT();
  // Login form values. NOTE: a username saved with "Remember me" (within 7
  // days) fills the form in automatically; see src/api/rememberLogin.js.
  const [remembered] = useState(readRememberedLogin);
  const [username, setUsername] = useState(() => remembered?.username || "");
  const [remember, setRemember] = useState(() => Boolean(remembered));
  const [password, setPassword] = useState("");
  // NOTE: when the browser has the password saved for the remembered username,
  // fill it in too (unless the user already started typing one).
  useEffect(() => {
    if (!remembered) return undefined;
    let cancelled = false;
    savedPasswordFor(remembered.username).then((saved) => {
      if (saved && !cancelled) setPassword((typed) => typed || saved);
    });
    return () => { cancelled = true; };
  }, [remembered]);
  const [showPassword, setShowPassword] = useState(false);

  // Error message displayed underneath the form.
  const [error, setError] = useState("");
  const [forceChange, setForceChange] = useState(null);

  // Forgot-password states.
  const [forgotMode, setForgotMode] = useState(false);


  /* =========================
     REAL DJANGO LOGIN
  ========================= */

  const handleSubmit = async (e) => {
    // Prevent the browser from refreshing the page.
    e.preventDefault();

    // Make sure both fields were filled in.
    if (!username.trim() || !password.trim()) {
      setError(t("Please enter your username and password."));
      return;
    }

    // Remove an old error before trying again.
    setError("");

    try {
      // Send the username and password to Django.
      const response = await fetch(
        `${API_BASE_URL}/auth/login/`,
        {
          method: "POST",

          // Tell Django that JSON is being sent.
          headers: {
            "Content-Type": "application/json",
          },

          // Convert the username/password into JSON.
          body: JSON.stringify({
            username: username.trim(),
            password: password,
          }),
        }
      );

      // Read Django's JSON response.
      const data = await response.json();

      // Django rejected the login.
      if (!response.ok) {
        setError(
          data.message ||
          data.detail ||
          "Invalid username or password."
        );

        return;
      }

      // Make sure Django actually returned a token.
      if (!data.token) {
        setError(t("The server did not return an authentication token."));
        return;
      }

      // Make sure user information exists.
      if (!data.user) {
        setError(t("The server did not return user information."));
        return;
      }

      // NOTE: "Remember me for 7 days": keep the username here and let the
      // browser offer to save the password; unticked = forget the username.
      if (remember) {
        rememberLogin(username.trim());
        if (!data.must_change_password) offerToSavePassword(username.trim(), password);
      } else forgetLogin();

      // Save the token so other API requests can use it.
      localStorage.setItem("authToken", data.token);
      localStorage.setItem("sessionIdleMinutes", String(data.session_idle_minutes || 30));

      // Save basic information about the logged-in user.
      localStorage.setItem(
        "user",
        JSON.stringify(data.user)
      );

      // Read the REAL role returned by Django.
      const role = data.user.role;
      const dashboard = { "Fish Vendor": "Vendor", "LGU Officer": "LGU", "Administrator": "Admin" }[role];

      // A temporary password from the Administrator must be replaced first.
      if (dashboard && data.must_change_password) {
        setForceChange({ dashboard, temporaryPassword: password });
        return;
      }

      // Open the correct dashboard.
      if (dashboard) {
        onLogin(dashboard);
      } else {
        // Unknown roles should not be allowed into a dashboard.
        localStorage.removeItem("authToken");
        localStorage.removeItem("user");

        setError(
          `Unknown AquaTimbang role: ${role || "No role assigned"}`
        );
      }
    } catch (error) {
      // This normally means Django is offline or unreachable.
      console.error("Login error:", error);

      setError(t("Unable to connect to the AquaTimbang server."));
    }
  };


  const backToLoginForm = () => {
    // Return from forgot-password mode.
    setForgotMode(false);
    setError("");
  };


  if (forceChange) {
    return (
      <ChooseNewPassword
        temporaryPassword={forceChange.temporaryPassword}
        onDone={() => onLogin(forceChange.dashboard)}
        onCancel={() => {
          localStorage.removeItem("authToken");
          localStorage.removeItem("user");
          setForceChange(null);
          setPassword("");
        }}
      />
    );
  }

  return (
    <div className="login-page">
      <div className="login-card">

        {/* =========================
            LEFT PANEL
        ========================= */}

        <div className="login-left">

          <button
            className="login-back-btn"
            onClick={onBack}
          >
            {t("← Back to Home")}
          </button>

          <div className="login-brand login-brand-spaced">

            <div className="brand-icon brand-icon-logo">
              <BrandMark />
            </div>

            <div>
              <h2>AquaTimbang</h2>
              <span>{t("Fish Price Transparency")}</span>
            </div>

          </div>

          <h1>
            {t("Fair prices,")}
            <br />
            {t("clearly shown.")}
          </h1>

          <p>
            {t("AquaTimbang publishes LGU-validated fish prices so vendors and buyers work from the same official rates.")}
          </p>

          <div className="login-points">

            <div className="login-point">
              <span>✔</span>
              {" "}{t("Prices validated by LGU officers")}
            </div>

            <div className="login-point">
              <span>✔</span>
              {" "}{t("Instant fair price computation")}
            </div>

            <div className="login-point">
              <span>✔</span>
              {" "}{t("Short-term price forecasting")}
            </div>

          </div>

          <div className="login-fish">
            🐟
          </div>

        </div>


        {/* =========================
            RIGHT PANEL
        ========================= */}

        <div className="login-right">
          <LanguagePicker className="auth-lang" />

          <div className="auth-tabs">

            <button
              className="auth-tab auth-tab-active"
            >
              {t("Login")}
            </button>

            <button
              className="auth-tab"
              onClick={onRegister}
            >
              {t("Register")}
            </button>

          </div>


          {/* =========================
              FORGOT PASSWORD PAGE
          ========================= */}

          {forgotMode ? (

            <ForgotPasswordForm onBack={backToLoginForm} />

          ) : (

            /* =========================
               LOGIN FORM
            ========================= */

            <>

              <div className="login-head">

                <h3>
                  {t("Sign in to your account")}
                </h3>

                <p>
                  {t("Enter your username and password.")}
                </p>

              </div>


              {notice && !error && (
                <div className="session-notice" role="status">
                  🔒 {notice}
                </div>
              )}

              {remembered && !notice && !error && (
                <div className="remembered-note" role="status">
                  {t("Welcome back! Your username is already filled in.")}
                </div>
              )}

              <form onSubmit={handleSubmit}>

                {/* Username */}
                <div className="form-group">

                  <label>
                    {t("Username")}
                  </label>

                  <input
                    type="text"
                    placeholder={t("Enter your username")}
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value)
                    }
                    autoComplete="username"
                  />

                </div>


                {/* Password */}
                <div className="form-group">

                  <label>
                    {t("Password")}
                  </label>

                  <div className="password-field">
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder={t("Enter your password")}
                      value={password}
                      onChange={(e) =>
                        setPassword(e.target.value)
                      }
                      autoComplete="current-password"
                      autoFocus={Boolean(remembered)}
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword((shown) => !shown)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      title={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                          <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>

                </div>


                {/* Remember me + forgot password */}
                {/* NOTE: a highlighted box, so older users notice it. */}
                <label className={`remember-me${remember ? " on" : ""}`}>
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                  <span>
                    <strong>{t("Remember me for 7 days")}</strong>
                    <small>{t("Fills in your login next time. Use only on your own phone or computer.")}</small>
                  </span>
                </label>

                <div className="forgot-link-row">

                  <button
                    type="button"
                    className="forgot-link"
                    onClick={() => {
                      setError("");
                      setForgotMode(true);
                    }}
                  >
                    {t("Forgot password?")}
                  </button>

                </div>


                {/* Login errors */}
                {error && (
                  <div className="login-error">
                    ⚠ {error}
                  </div>
                )}


                {/* Submit real Django login */}
                <button
                  type="submit"
                  className="primary-btn full-btn"
                >
                  {t("Sign In")}
                </button>

              </form>


              {/* Registration link */}
              <div className="login-hint login-hint-big">

                New here?{" "}

                <button
                  className="login-inline-link login-inline-link-big"
                  onClick={onRegister}
                >
                  {t("Register instead")}
                </button>

              </div>

            </>

          )}

        </div>

      </div>
    </div>
  );
}


export default App;