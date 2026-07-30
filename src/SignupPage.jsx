import { useState } from "react";
import { Keyboard } from "lucide-react";
import { supabase } from "./supabase";
import "./LoginPage.css";

function SignupPage({ onSignup, onSwitchToLogin }) {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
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
    setError("");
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
      await supabase.from("profiles").upsert({
        id: data.user.id,
        username: name,
      });
    }

    setTimeout(() => onSwitchToLogin(), 3000);
  }

  return (
    <div className="login-page">
      <div className="login-card login-card-wide">
        <div className="login-brand">
          <div className="login-brand-mark"><Keyboard size={18} color="#17130a" strokeWidth={2.4} /></div>
          <div className="login-brand-text">Type<span>X</span></div>
        </div>
        <div className="login-title">Create account</div>
        <div className="login-subtitle">Start your typing journey</div>

        <form onSubmit={handleSubmit}>
          <div className="login-row">
            <div className="login-field">
              <label className="login-label" htmlFor="su-username">Username</label>
              <input
                id="su-username"
                className="login-input"
                type="text"
                placeholder="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value.toUpperCase())}
                autoFocus
                disabled={loading}
                style={{ textTransform: "uppercase" }}
              />
            </div>

            <div className="login-field">
              <label className="login-label" htmlFor="su-email">Email</label>
              <input
                id="su-email"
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
              <label className="login-label" htmlFor="su-password">Password</label>
              <input
                id="su-password"
                className="login-input"
                type="password"
                placeholder="Create a password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
            </div>

            <div className="login-field">
              <label className="login-label" htmlFor="su-confirm">Confirm password</label>
              <input
                id="su-confirm"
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
        </form>

        <div className="login-footer">
          Already have an account?{" "}
          <button className="login-link-btn" onClick={onSwitchToLogin}>Login</button>
        </div>
      </div>
    </div>
  );
}

export default SignupPage;
