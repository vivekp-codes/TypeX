import { useState } from "react";
import { Keyboard } from "lucide-react";
import "./LoginPage.css";

function LoginPage({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleSubmit(e) {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Please fill in both fields");
      return;
    }
    setError("");
    setLoading(true);
    setTimeout(() => onLogin(username.trim()), 3000);
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="login-brand-mark"><Keyboard size={18} color="#17130a" strokeWidth={2.4} /></div>
          <div className="login-brand-text">Type<span>X</span></div>
        </div>
        <div className="login-title">Welcome back</div>
        <div className="login-subtitle">Sign in to start typing</div>

        <form onSubmit={handleSubmit}>
          <div className="login-field">
            <label className="login-label" htmlFor="username">Username</label>
            <input
              id="username"
              className="login-input"
              type="text"
              placeholder="Enter your username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
              disabled={loading}
            />
          </div>

          <div className="login-field">
            <label className="login-label" htmlFor="password">Password</label>
            <input
              id="password"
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
              "Sign in"
            )}
          </button>

          <div className="login-error">{error}</div>
        </form>

        <div className="login-footer">
          Guest? Just fill in any username to try it out
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
