import { useState } from "react";
import { Keyboard } from "lucide-react";
import { supabase } from "./supabase";
import "./LoginPage.css";

function LoginPage({ onLogin, onSwitchToSignup }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError("Please fill in both fields");
      return;
    }
    setError("");
    setLoading(true);

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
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

    let name = "";

    if (data.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", data.user.id)
        .single();
      name = profile?.username || "User";
    }

    setTimeout(() => onLogin(name), 3000);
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
            <label className="login-label" htmlFor="email">Email</label>
            <input
              id="email"
              className="login-input"
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
              "Login"
            )}
          </button>

          <div className="login-error">{error}</div>
        </form>

        <div className="login-footer">
          Don&apos;t have an account?{" "}
          <button className="login-link-btn" onClick={onSwitchToSignup}>Sign up</button>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
