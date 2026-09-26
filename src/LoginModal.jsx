import { useState } from "react";
import { createPortal } from "react-dom";
import { Keyboard, X } from "lucide-react";
import { neon, authErrorMessage, withRetry, MIN_PASSWORD_LENGTH } from "./neon";
import "./LoginPage.css";
import "./LoginModal.css";

function LoginModal({ reason, subtitle, dismissible = true, onClose, onSuccess }) {
  const [view, setView] = useState("login");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [confirm, setConfirm] = useState("");

  function resetError() {
    setError("");
    setInfo("");
  }

  async function handleLogin(e) {
    e.preventDefault();
    resetError();
    if (!email.trim() || !password.trim()) {
      setError("Please fill in both fields");
      return;
    }
    setLoading(true);
    let signInError = null;
    try {
      // withRetry rides out a scale-to-zero wake, which otherwise surfaces as
      // ERR_TIMED_OUT because the browser gives up before Neon resumes.
      const result = await withRetry(() =>
        neon.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
      );
      signInError = result?.error ?? null;
    } catch (err) {
      // A thrown error would otherwise leave the button stuck on the loader.
      console.error("Sign-in request failed:", err);
      signInError = err;
    }
    if (signInError) {
      setError(authErrorMessage(signInError, "Something went wrong. Please try again."));
      setLoading(false);
      return;
    }
    // Let the auth state settle before dismissing, so the header updates in the
    // same paint as the modal closing rather than a frame later.
    setTimeout(() => { setLoading(false); onSuccess?.(); }, 600);
  }

  async function handleSignup(e) {
    e.preventDefault();
    resetError();
    if (!username.trim() || !email.trim() || !password.trim()) {
      setError("Please fill in all fields before continuing.");
      return;
    }
    if (!email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match. Please enter the same password in both fields.");
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters for security.`);
      return;
    }
    setLoading(true);
    const name = username.trim();
    let signUpError = null;
    try {
      // The display name goes on the auth record itself, so there is no separate
      // profiles row to create and nothing to wait for.
      //
      // Safe to retry: a timed-out attempt may still have created the account,
      // in which case the retry returns "already exists", which
      // authErrorMessage already turns into "try signing in instead".
      const result = await withRetry(() =>
        neon.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { name } },
        })
      );
      signUpError = result?.error ?? null;
    } catch (err) {
      console.error("Sign-up request failed:", err);
      signUpError = err;
    }
    if (signUpError) {
      setError(authErrorMessage(signUpError, "Something went wrong. Please try again."));
      setLoading(false);
      return;
    }
    setLoading(false);
    // Do not infer "logged in" from the signUp response shape. Ask the auth
    // service for the session directly, so a missing or differently-shaped
    // session object can never leave the app stranded on the guest view.
    let session = null;
    try {
      const { data: sessionData } = await withRetry(() => neon.auth.getSession());
      session = sessionData?.session ?? null;
    } catch (err) {
      console.error("Could not verify session after sign-up:", err);
    }

    if (session) {
      onSuccess?.();
    } else {
      setInfo("Account created, but the server did not start a session. Try logging in now.");
      setView("login");
    }
  }

  function switchView(next) {
    resetError();
    setLoading(false);
    setView(next);
  }

  return createPortal(
    <div className="login-modal-overlay" onClick={dismissible ? onClose : undefined}>
      <div className="login-modal" onClick={(e) => e.stopPropagation()}>
        {dismissible && (
          <button className="login-modal-close" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        )}

        <div className="login-modal-brand">
          <div className="login-brand-mark"><Keyboard size={18} color="#17130a" strokeWidth={2.4} /></div>
          <div className="login-brand-text">Type<span>X</span></div>
        </div>
        <div className="login-modal-title">{reason}</div>
        <div className="login-modal-sub">{subtitle}</div>

        {view === "login" ? (
          <form onSubmit={handleLogin}>
            <div className="login-field">
              <label className="login-label" htmlFor="lm-email">Email</label>
              <input
                id="lm-email"
                className="login-input"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                autoFocus
              />
            </div>
            <div className="login-field">
              <label className="login-label" htmlFor="lm-password">Password</label>
              <input
                id="lm-password"
                className="login-input"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
            </div>
            <button className={`login-btn ${loading ? "loading" : ""}`} type="submit" disabled={loading}>
              {loading ? (
                <span className="login-btn-loader">
                  <span className="lbl-type">Type</span>
                  <span className="lbl-x-wrap">
                    <span className="lbl-x-outline" aria-hidden="true">X</span>
                    <span className="lbl-x-fill" aria-hidden="true">X</span>
                    <span className="lbl-x-ripple" aria-hidden="true">X</span>
                  </span>
                </span>
              ) : (
                "Login"
              )}
            </button>
            <div className="login-error">{error}</div>
            <div className="login-footer">
              Don&apos;t have an account?{" "}
              <button className="login-link-btn" type="button" onClick={() => switchView("signup")}>Sign up</button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSignup}>
            <div className="login-row">
              <div className="login-field">
                <label className="login-label" htmlFor="lm-username">Username</label>
                <input
                  id="lm-username"
                  className="login-input"
                  type="text"
                  placeholder="Username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toUpperCase())}
                  disabled={loading}
                  style={{ textTransform: "uppercase" }}
                />
              </div>
              <div className="login-field">
                <label className="login-label" htmlFor="lm-su-email">Email</label>
                <input
                  id="lm-su-email"
                  className="login-input"
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                />
              </div>
            </div>
            <div className="login-row">
              <div className="login-field">
                <label className="login-label" htmlFor="lm-su-password">Password</label>
                <input
                  id="lm-su-password"
                  className="login-input"
                  type="password"
                  placeholder="Create a password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                />
              </div>
              <div className="login-field">
                <label className="login-label" htmlFor="lm-su-confirm">Confirm password</label>
                <input
                  id="lm-su-confirm"
                  className="login-input"
                  type="password"
                  placeholder="Confirm password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  disabled={loading}
                />
              </div>
            </div>
            <button className={`login-btn ${loading ? "loading" : ""}`} type="submit" disabled={loading}>
              {loading ? (
                <span className="login-btn-loader">
                  <span className="lbl-type">Type</span>
                  <span className="lbl-x-wrap">
                    <span className="lbl-x-outline" aria-hidden="true">X</span>
                    <span className="lbl-x-fill" aria-hidden="true">X</span>
                    <span className="lbl-x-ripple" aria-hidden="true">X</span>
                  </span>
                </span>
              ) : (
                "Sign up"
              )}
            </button>
            <div className="login-error">{error}</div>
            {info && <div className="login-modal-info">{info}</div>}
            <div className="login-footer">
              Already have an account?{" "}
              <button className="login-link-btn" type="button" onClick={() => switchView("login")}>Login</button>
            </div>
          </form>
        )}

        {dismissible && (
          <button className="login-modal-ghost" onClick={onClose}>continue as guest</button>
        )}
      </div>
    </div>,
    document.body
  );
}

export default LoginModal;
