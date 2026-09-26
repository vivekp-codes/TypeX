import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { neon, displayName, withRetry } from "./neon";

const AuthContext = createContext(null);

// Auth should not gate first paint. If the session has not resolved this quickly
// we render the guest view immediately and upgrade to the signed-in view if the
// session turns up a moment later. Typing as a guest and then having the header
// fill in beats staring at a blank screen.
const BOOT_GRACE_MS = 1200;

// The Data API returns the user alongside the session rather than nested inside
// it, so accept either shape rather than assuming one.
function readUser(data) {
  return data?.user ?? data?.session?.user ?? null;
}

/**
 * db/profiles.sql is an add-on: db/schema.sql does not create public.profiles, so
 * on a schema.sql-only database every write reports the relation is missing
 * (PostgREST: PGRST205) and every read is denied by RLS. Both are expected, not
 * a fault, and must not be logged as one.
 */
const MISSING_PROFILES_PATTERNS = [
  "pgrst205",
  "pgrst202",
  "42p01",
  "could not find the table",
  "does not exist",
  "schema cache",
  "row-level security",
  "permission denied",
];

/**
 * True when a profiles failure means "this deployment has no usable profiles
 * table" rather than "something went wrong". Keeps the console clean on a
 * schema.sql-only database while still surfacing genuine errors.
 */
function isProfilesUnavailable(error) {
  if (!error) return false;
  const code = String(error.code ?? error.status ?? "");
  if (code === "PGRST205" || code === "PGRST202" || code === "42P01" || code === "42501") return true;
  const text = [error.message, error.details, error.hint, code]
    .filter((part) => typeof part === "string" || typeof part === "number")
    .join(" ")
    .toLowerCase();
  return MISSING_PROFILES_PATTERNS.some((pattern) => text.includes(pattern));
}

/**
 * Make sure public.profiles has a row for this user, and return the username
 * stored there.
 *
 * db/profiles.sql installs a database trigger for this, but Neon Auth has moved
 * its user table between versions and a missed trigger means an empty table with
 * no clue why. Writing the row from the app as well makes the table
 * self-healing, and it is a no-op when the trigger already did its job.
 *
 * The single read is both the table-exists probe and the source of truth for
 * the username, so a deployment without the table costs one cheap request and
 * no warning. With the WITH CHECK policies a user can only ever read and write
 * their own row.
 */
async function syncProfile(user) {
  if (!user?.id) return "";

  let row = null;
  try {
    const { data, error } = await neon.from("profiles").select("username").eq("user_id", user.id).maybeSingle();
    if (error) {
      if (!isProfilesUnavailable(error)) console.warn("Profile read failed:", error.message || error);
      return "";
    }
    // maybeSingle() hands back one object or null, but tolerate an array too so
    // a different SDK build cannot strand the username.
    row = Array.isArray(data) ? (data[0] ?? null) : (data ?? null);
  } catch (err) {
    if (!isProfilesUnavailable(err)) console.warn("Profile read failed:", err?.message || err);
    return "";
  }

  const stored = typeof row?.username === "string" ? row.username.trim() : "";

  // Only write once the read has proven the table exists and RLS allowed it.
  // Otherwise the upsert below could only fail with the same error.
  if (stored) return stored;
  try {
    const { error } = await neon
      .from("profiles")
      .upsert(
        {
          user_id: user.id,
          email: user.email ?? "",
          username: displayName(user),
        },
        { onConflict: "user_id" }
      );
    if (error && !isProfilesUnavailable(error)) console.warn("Profile sync failed:", error.message || error);
  } catch (err) {
    if (!isProfilesUnavailable(err)) console.warn("Profile sync failed:", err?.message || err);
  }

  return "";
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authReachable, setAuthReachable] = useState(true);
  // The username stored in public.profiles wins over the auth record, since the
  // trigger may have captured a name the session no longer carries. Keyed by
  // user id so switching accounts re-reads and re-renders exactly once.
  const [profileUsername, setProfileUsername] = useState("");
  const profileRef = useRef({ userId: null, username: "" });

  // Apply a session payload to state. Extracted so both the fast path and the
  // late-arriving slow path share exactly one implementation.
  const applySession = useCallback((data, sessionError) => {
    if (sessionError) console.error("Failed to read session:", sessionError);
    const nextUser = readUser(data);
    const nextId = nextUser?.id ?? null;

    // One profiles read per user id, not one per render or per session poll.
    // The id is claimed synchronously here, so a repeat refresh() for the same
    // account (including the StrictMode double-mount) reuses this result.
    if (nextId !== profileRef.current.userId) {
      profileRef.current = { userId: nextId, username: "" };
      setProfileUsername("");
      if (nextUser) {
        const id = nextUser.id;
        syncProfile(nextUser).then((stored) => {
          // A slow read must not land after a sign-out or an account switch.
          if (profileRef.current.userId !== id) return;
          profileRef.current.username = stored;
          setProfileUsername(stored);
        });
      }
    }

    setUser(nextUser);
    setAuthReachable(true);
  }, []);

  // Single source of truth for auth state. The change listener calls this rather
  // than trusting the event payload, and the sign-in flow calls it directly so
  // the UI never depends on a listener firing.
  //
  // Deliberately no "is mounted" guard here. React 18 StrictMode runs effects as
  // mount -> cleanup -> remount, so any ref that cleanup clears stays false
  // after the remount and silently swallows every state update. React also no
  // longer warns on setState after unmount, so the guard bought nothing.
  const refresh = useCallback(async () => {
    // Release first paint on a timer rather than racing it against the request.
    // The old version raced a 1.2s "boot" promise against getSession, which meant
    // the boot promise always won and the real session result was thrown away --
    // so a slow or cold-started response left the app stuck on the guest view
    // until the change listener happened to fire again. Now the request runs to
    // completion (with retries) and applies its result whenever it lands.
    let bootTimer;
    const releaseFirstPaint = new Promise((resolve) => {
      bootTimer = setTimeout(() => {
        setLoading(false);
        resolve("__boot__");
      }, BOOT_GRACE_MS);
    });

    try {
      const sessionPromise = withRetry(() => neon.auth.getSession());
      const result = await Promise.race([sessionPromise, releaseFirstPaint]);

      // Timed out waiting for first paint. The request is still in flight; leave
      // it to finish and update the user when it does.
      if (result === "__boot__") {
        sessionPromise
          .then(({ data }) => applySession(data))
          .catch((err) => {
            console.error("Failed to read session:", err);
            setAuthReachable(false);
          });
        return;
      }

      applySession(result?.data, result?.error);
    } catch (err) {
      console.error("Failed to read session:", err);
      // Treat an unreachable auth service as signed out rather than blocking
      // the whole app behind a spinner.
      setUser(null);
      setAuthReachable(false);
    } finally {
      clearTimeout(bootTimer);
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    refresh();
    const { data: listener } = neon.auth.onAuthStateChange(() => {
      refresh();
    });
    return () => {
      // Tolerate either teardown shape so a mismatched SDK version cannot leave
      // a listener attached for the life of the page.
      const off = listener?.subscription?.unsubscribe ?? listener?.unsubscribe;
      if (typeof off === "function") off.call(listener?.subscription ?? listener);
    };
  }, [refresh]);

  return (
    <AuthContext.Provider value={{ user, loading, authReachable, profileUsername, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
