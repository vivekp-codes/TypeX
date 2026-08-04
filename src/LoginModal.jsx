import { useState } from "react";
import { Keyboard, X } from "lucide-react";
import { supabase } from "./supabase";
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
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signInError) {
      const msg = signInError.message.toLowerCase();
      if (msg.includes("invalid login credentials")) {
        setError("The email or password you entered is incorrect.");
      } else if (msg.includes("email not confirmed")) {
        setError("Please verify your email before signing in.");
      } else if (msg.includes("rate limit")) {
        setError("Too many attempts. Please wait a moment and try again.");
      } else {
        setError("Something went wrong. Please try again.");
      }
      setLoading(false);
      return;
    }
    setTimeout(() => { setLoading(false); onSuccess?.(); }, 1500);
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
    if (password.length < 6) {
      setError("Password must be at least 6 characters for security.");
      return;
    }
    setLoading(true);
    const name = username.trim();
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    if (signUpError) {
      const msg = signUpError.message.toLowerCase();
      if (msg.includes("already registered")) {
        setError("An account with this email already exists. Try signing in instead.");
      } else if (msg.includes("weak password") || msg.includes("password")) {
        setError("Password is too weak. Use at least 6 characters with a mix of letters and numbers.");
      } else if (msg.includes("rate limit")) {
        setError("Too many attempts. Please wait a moment and try again.");
      } else {
        setError("Something went wrong. Please try again.");
      }
      setLoading(false);
      return;
    }
    if (data.user) {
      await supabase.from("profiles").upsert({ id: data.user.id, username: name });
    }
    setLoading(false);
    if (data.session) {
      setTimeout(() => onSuccess?.(), 500);
    } else {
      setInfo("Account created! A verification email has been sent. Check your inbox, then log in.");
      setView("login");
    }
  }

  function switchView(next) {
    resetError();
    setLoading(false);
    setView(next);
  }

  return (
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
    </div>
  );
}

export default LoginModal;
