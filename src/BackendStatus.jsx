import { useCallback, useEffect, useRef, useState } from "react";
import { Database, RefreshCw, X, CheckCircle2, XCircle, Loader2, MinusCircle, User } from "lucide-react";
import { neon, isBackendUnavailable, displayName } from "./neon";
import { useAuth } from "./AuthContext";

const AUTH_URL = import.meta.env.VITE_NEON_AUTH_URL;
const DATA_URL = import.meta.env.VITE_NEON_DATA_API_URL;

// Both Data API checks read rows protected by "own rows only" policies, so as a
// guest they can only ever report a RLS denial. Probing them anyway fills the
// panel with scary red for a perfectly healthy backend.
const GUEST_QUERY_NOTE = "Sign in to test RLS/Data API queries";

function hostOf(url) {
  if (!url) return "not set";
  try {
    return new URL(url).host;
  } catch {
    return "invalid value";
  }
}

function Detail({ label, value }) {
  return (
    <div className="bs-row">
      <span className="bs-label">{label}</span>
      <span className="bs-value">{value}</span>
    </div>
  );
}

function Check({ label, state, note }) {
  const Icon = state === "ok" ? CheckCircle2 : state === "fail" ? XCircle : state === "idle" ? MinusCircle : Loader2;
  return (
    <div className={`bs-check bs-${state}`}>
      <Icon size={15} className={state === "loading" ? "bs-spin" : ""} />
      <div>
        <strong>{label}</strong>
        {note && <span>{note}</span>}
      </div>
    </div>
  );
}

export default function BackendStatus() {
  const { user, authReachable, refresh: refreshAuth, profileUsername } = useAuth();
  const [open, setOpen] = useState(false);
  const [auth, setAuth] = useState({ state: "loading", note: "" });
  const [data, setData] = useState({ state: "loading", note: "" });
  const [tables, setTables] = useState({ state: "loading", note: "" });
  const [visible, setVisible] = useState(null);
  const [busy, setBusy] = useState(false);
  // Read through a ref so runChecks keeps a stable identity: the effect that
  // kicks it off must not re-fire every time the session resolves.
  const userRef = useRef(user);
  userRef.current = user;

  const runChecks = useCallback(async () => {
    const signedIn = Boolean(userRef.current);

    setAuth({ state: "loading", note: "" });
    setData({ state: "loading", note: "" });
    setTables({ state: "loading", note: "" });
    setVisible(null);

    try {
      const { data: sessionData, error } = await neon.auth.getSession();
      if (error) {
        setAuth({ state: "fail", note: error.message || String(error) });
      } else {
        const u = sessionData?.user ?? sessionData?.session?.user ?? null;
        setAuth({ state: "ok", note: u ? `Signed in as ${u.email}` : "Reachable, signed out" });
      }
    } catch (err) {
      setAuth({ state: "fail", note: isBackendUnavailable(err) ? "Service unreachable" : String(err?.message || err) });
    }

    // The auth service answered with no session (or the app has not resolved it
    // yet), so there is nothing meaningful to ask the Data API: stop here rather
    // than reporting a RLS denial as a broken backend.
    if (!signedIn) {
      setData({ state: "idle", note: GUEST_QUERY_NOTE });
      setTables({ state: "idle", note: GUEST_QUERY_NOTE });
      return;
    }

    // Counting your own visible rows proves three things at once: the Data API
    // is reachable, the tables exist, and RLS is filtering by user.
    try {
      const { data: rows, error } = await neon
        .from("results")
        .select("id", { count: "exact" });
      if (error) {
        setData({ state: "fail", note: error.message || String(error) });
      } else {
        setData({ state: "ok", note: "Query succeeded" });
        setVisible(Array.isArray(rows) ? rows.length : 0);
      }
    } catch (err) {
      setData({ state: "fail", note: isBackendUnavailable(err) ? "Service unreachable" : String(err?.message || err) });
    }

    try {
      const { data: prog, error } = await neon
        .from("challenge_progress")
        .select("level", { count: "exact", head: true });
      if (error) {
        setTables({ state: "fail", note: error.message || String(error) });
      } else {
        setTables({ state: "ok", note: "Row access granted" });
      }
    } catch (err) {
      setTables({ state: "fail", note: isBackendUnavailable(err) ? "Service unreachable" : String(err?.message || err) });
    }
  }, []);

  useEffect(() => {
    if (open && auth.state === "loading" && data.state === "loading") runChecks();
  }, [open, runChecks]);

  async function handleRefresh() {
    setBusy(true);
    await Promise.all([refreshAuth(), runChecks()]);
    setBusy(false);
  }

  const anyFail = auth.state === "fail" || data.state === "fail" || tables.state === "fail";
  const dotClass = anyFail ? "bs-dot-fail" : user ? "bs-dot-ok" : "bs-dot-idle";

  return (
    <>
      <button
        className={`bs-fab ${dotClass}`}
        onClick={() => setOpen(o => !o)}
        title="Backend connection status"
        aria-label="Toggle backend status"
      >
        <Database size={16} />
        <span className="bs-fab-dot" />
      </button>

      {open && (
        <div className="bs-panel">
          <div className="bs-header">
            <span>Neon connection</span>
            <div className="bs-header-actions">
              <button onClick={handleRefresh} disabled={busy} aria-label="Re-run checks" className={busy ? "bs-spin" : ""}>
                <RefreshCw size={14} />
              </button>
              <button onClick={() => setOpen(false)} aria-label="Close">
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="bs-body">
            <Check label="Auth service" state={auth.state} note={auth.note} />
            <Check label="Data API" state={data.state} note={data.note} />
            <Check label="RLS policy access" state={tables.state} note={tables.note} />

            {authReachable === false && (
              <p className="bs-warn">
                The auth service did not respond. You are browsing as a guest; sign-in is unavailable
                until it recovers.
              </p>
            )}

            <div className="bs-section">
              <div className="bs-section-title">
                <User size={13} /> Your account
              </div>
              {user ? (
                <>
                  <Detail label="Email" value={user.email ?? "--"} />
                  <Detail label="Display name" value={profileUsername || displayName(user) || "--"} />
                  <Detail label="User ID" value={user.id ?? "--"} />
                  <Detail label="Created" value={user.created_at ? new Date(user.created_at).toLocaleString() : "--"} />
                  <Detail label="Results visible to you" value={visible === null ? "--" : String(visible)} />
                </>
              ) : (
                <p className="bs-muted">Not signed in. Sign up to see your account details here.</p>
              )}
            </div>

            <div className="bs-section">
              <div className="bs-section-title">Endpoints</div>
              <Detail label="Auth" value={hostOf(AUTH_URL)} />
              <Detail label="Data API" value={hostOf(DATA_URL)} />
            </div>

            <p className="bs-foot">
              To see every registered user, open Neon Console &rarr; Auth &rarr; Users. That list is
              deliberately not exposed to the browser.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
