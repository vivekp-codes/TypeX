import { createClient, SupabaseAuthAdapter } from "@neondatabase/neon-js";

// Kept in sync with MIN_PASSWORD_LENGTH in LoginModal.jsx. Neon Auth runs on
// Better Auth, whose default minimum is 8; the previous 6 allowed passwords the
// server would reject with a 422.
export const MIN_PASSWORD_LENGTH = 8;

const AUTH_URL = import.meta.env.VITE_NEON_AUTH_URL;
const DATA_API_URL = import.meta.env.VITE_NEON_DATA_API_URL;

if (!AUTH_URL || !DATA_API_URL) {
  throw new Error(
    "Neon is not configured. Set VITE_NEON_AUTH_URL and VITE_NEON_DATA_API_URL in .env (see .env.example)."
  );
}

// SupabaseAuthAdapter keeps the auth surface Supabase-compatible, so sign-in,
// sign-up and the auth-state listener read the same as before. The Data API is
// PostgREST-compatible, which is why `.from().select().eq().upsert()` still works.
export const neon = createClient({
  auth: { url: AUTH_URL, adapter: SupabaseAuthAdapter() },
  dataApi: { url: DATA_API_URL },
});

const UNAVAILABLE_PATTERNS = [
  "failed to fetch",
  "networkerror",
  "network request failed",
  "load failed",
  "econnrefused",
  "etimedout",
  "enotfound",
  "socket hang up",
  "terminating connection",
  "the database is not available",
  "project is paused",
  "starting up",
  "service unavailable",
];

/** Gateway/proxy statuses, compared numerically. Bare "502"/"503" substrings
 *  matched any message merely containing those digits, which masked real
 *  validation errors. */
const UNAVAILABLE_STATUSES = new Set([502, 503, 504]);

/**
 * True when a failure looks like the backend being unreachable rather than the
 * user doing something wrong. Keeps a cold start, a scale-to-zero wake, or an
 * outage from being reported as a bad password.
 */
export function isBackendUnavailable(error) {
  if (!error) return false;
  if (UNAVAILABLE_STATUSES.has(statusOf(error))) return true;
  const text = (error.message || String(error)).toLowerCase();
  return UNAVAILABLE_PATTERNS.some((pattern) => text.includes(pattern));
}

/**
 * True when the request most likely never reached Neon, as opposed to being
 * rejected by it. A wake-up is slow but the request did not fail on its merits,
 * so it is safe to send again.
 */
function isTransientNetworkError(error) {
  if (!error) return false;
  if (error.name === "AbortError" || error.name === "TimeoutError") return true;
  const text = (error.message || String(error)).toLowerCase();
  return (
    text.includes("failed to fetch") ||
    text.includes("network") ||
    text.includes("load failed") ||
    text.includes("timed out") ||
    text.includes("terminating connection")
  );
}

/**
 * Retry a request that failed for network reasons.
 *
 * Neon Free scales to zero, so the first request after a few idle minutes has to
 * wait for the compute to resume. That wake regularly outlasts the browser's
 * own timeout, which surfaced as ERR_TIMED_OUT and a hard login failure even
 * though nothing was actually wrong with the credentials.
 *
 * Only network-level failures are retried. A 422 or a rejected password is a
 * real answer from the server and is returned immediately -- retrying those
 * would just delay the error the user needs to see.
 */
export async function withRetry(fn, { attempts = 3, baseDelayMs = 1500 } = {}) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const canRetry = isTransientNetworkError(err) && attempt < attempts - 1;
      if (!canRetry) throw err;
      const delay = baseDelayMs * (attempt + 1);
      console.warn(
        `[neon] request did not reach the server (attempt ${attempt + 1}/${attempts}), ` +
          `retrying in ${delay}ms -- the free tier may be waking from scale-to-zero`
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

/**
 * Pull a human-readable string out of a failed auth response, for matching
 * against known messages only. The result is never rendered on its own.
 *
 * The installed SDK (0.7.0-beta) normalizes every failure to an
 * `AuthApiError` carrying only `{ name, message, status, code }`, so `message`
 * is the only field that carries text. The wider container walk this used to
 * do -- `error.body`, `error.cause`, `error.response` -- never fired, and
 * `cause`/`response` are exactly the fields that would carry a response body or
 * a stack trace if a future version populated them. Matching narrowly keeps
 * the blast radius small and keeps `authErrorMessage` fail-closed.
 */
function collectErrorText(error) {
  if (!error) return "";
  if (typeof error === "string") return error;

  const parts = [];
  const push = (v) => {
    if (typeof v === "string" && v.trim()) parts.push(v.trim());
  };

  push(error.message);
  push(error.error_description);
  push(error.statusText);

  return [...new Set(parts)].join(" | ");
}

function statusOf(error) {
  const raw = error?.status ?? error?.statusCode ?? error?.response?.status ?? error?.cause?.status;
  return Number.isFinite(Number(raw)) ? Number(raw) : null;
}

/**
 * Read the display name off an auth user, whatever the adapter called it.
 *
 * Neon Auth's Supabase adapter stores the signup name in the metadata bag under
 * `displayName` (with `nickname` as its alias) rather than under `name`, so that
 * pair is checked first. The bag itself has shipped as `user_metadata`,
 * `raw_user_meta_data`, `metadata` and `userMetadata`, so they are merged
 * instead of picked with `??` -- the first one present is not necessarily the
 * one carrying the name. Every candidate is a string before it is trimmed, so a
 * null/number/object field can never produce "undefined" in the header.
 */
export function displayName(user) {
  if (!user || typeof user !== "object") return "";

  const meta = Object.assign(
    {},
    ...[user.user_metadata, user.raw_user_meta_data, user.metadata, user.userMetadata].filter(
      (bag) => bag && typeof bag === "object"
    )
  );

  const candidates = [
    meta.displayName,
    meta.nickname,
    user.displayName,
    user.display_name,
    user.nickname,
    user.name,
    meta.name,
    meta.full_name,
    meta.fullName,
    meta.username,
    typeof user.username === "string" ? user.username : "",
  ];

  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const name = candidate.trim();
    if (name) return name;
  }

  // Last resort: the email local part, so the header is never blank.
  const email = typeof user.email === "string" ? user.email.trim() : "";
  const at = email.indexOf("@");
  return (at > 0 ? email.slice(0, at) : email).trim();
}

export function authErrorMessage(error, fallback) {
  if (isBackendUnavailable(error)) {
    // Distinguish a cold start from a genuine outage. On the free tier the
    // compute suspends after a few idle minutes and the first request has to
    // wait for it to resume, so "wait a moment and try again" is accurate
    // advice rather than a brush-off.
    const text = collectErrorText(error).toLowerCase();
    const waking =
      text.includes("timed out") ||
      text.includes("failed to fetch") ||
      text.includes("network") ||
      text.includes("terminating");
    return waking
      ? "The server is waking up, which can take up to a minute on the free tier. It has been retried automatically -- please try again."
      : "Can't reach the server right now. Your account is fine -- please try again in a moment.";
  }

  const text = collectErrorText(error);
  const lower = text.toLowerCase();
  const status = statusOf(error);

  if (!text) return fallback;

  if (lower.includes("invalid login") || lower.includes("invalid email or password")) {
    return "The email or password you entered is incorrect.";
  }
  if (
    lower.includes("already registered") ||
    lower.includes("already been registered") ||
    lower.includes("already exists") ||
    lower.includes("user_already_exists") ||
    lower.includes("email_taken")
  ) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (lower.includes("rate limit") || lower.includes("too many") || status === 429) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  if (lower.includes("password") && (lower.includes("short") || lower.includes("at least"))) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (lower.includes("email") && (lower.includes("invalid") || lower.includes("verify"))) {
    return "That email address doesn't look valid.";
  }
  if (lower.includes("untrusted") || lower.includes("origin")) {
    return "This site's domain isn't allowed by Neon Auth. Add it to Trusted Domains.";
  }

  // Fail closed. Anything not matched above is replaced by the caller's fixed
  // string. Server responses are never echoed to the screen, because Neon Auth
  // can put hostnames, table names, PostgREST codes or validation internals in
  // the `message` field, and this text is reachable by an unauthenticated
  // visitor (open the login modal, submit anything). Each entry below is a
  // known message from the installed SDK, mapped to copy we control.
  if (lower.includes("password does not meet security requirements") || lower.includes("weak_password")) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (lower.includes("failed to retrieve user session") || lower.includes("auth session missing")) {
    return "Couldn't confirm your session. Please try signing in again.";
  }
  if (lower.includes("session") && status === 401) {
    return "Your session has expired. Please sign in again.";
  }
  if (status === 401 || status === 403) {
    return "That email or password is incorrect.";
  }
  if (status !== null && status >= 400) {
    return fallback;
  }
  return fallback;
}
