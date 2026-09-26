import { useCallback, useEffect, useState } from "react";
import { neon, displayName } from "./neon";
import { useAuth } from "./AuthContext";
import TypingTest from "./TypingTest";
import LoadingScreen from "./LoadingScreen";
import LoginModal from "./LoginModal";
import BackendStatus from "./BackendStatus";
import "./BackendStatus.css";

const GUEST_DURATION = 5 * 60 * 1000;

// The backend status panel is a development aid, not a product feature: it
// exposes endpoint hostnames, raw error strings and row counts, none of which
// belong in a user-facing UI. Vite replaces import.meta.env.DEV with false in a
// production build, so this renders nothing for real users while keeping the
// diagnostics available during development.
//
// To remove it completely, delete src/BackendStatus.jsx and src/BackendStatus.css
// and drop the three references below.
const SHOW_BACKEND_STATUS = import.meta.env.DEV;

function App() {
  const { user, loading: authLoading, authReachable, refresh: refreshAuth, profileUsername } = useAuth();
  // Neon Auth stores the display name on the user record, so the username comes
  // straight from the session. displayName() covers the several field names the
  // auth adapter has used, and falls back to the email local part, so the header
  // can never sit on "loading" for a valid session. When public.profiles exists
  // its username is the better answer, because the signup trigger may have
  // captured a name the session does not carry; it is fetched once per user id
  // by AuthProvider, so this stays a plain state read.
  const username = profileUsername || displayName(user);
  const [showLoadingAnim, setShowLoadingAnim] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginReason, setLoginReason] = useState({ title: "Welcome back", subtitle: "Sign in to start typing" });
  const [guestRemaining, setGuestRemaining] = useState(GUEST_DURATION);
  const [guestModalCooldownUntil, setGuestModalCooldownUntil] = useState(0);
  const [showGuestToast, setShowGuestToast] = useState(false);
  const [guestToastShown, setGuestToastShown] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) setShowLoadingAnim(true);
  }, [authLoading, user]);

  const handleLoadingFinish = useCallback(() => setShowLoadingAnim(false), []);

  // Sign-out has to explicitly re-read the session. The auth change listener does
  // not reliably fire for sign-out through the Supabase adapter, so without this
  // the user state stays populated and the header keeps rendering as signed in
  // even though the token is gone.
  const handleSignOut = useCallback(async () => {
    try {
      const { error } = await neon.auth.signOut();
      if (error) console.error("Sign-out reported an error:", error);
    } catch (err) {
      console.error("Sign-out failed:", err);
    } finally {
      // Clear the client-side view of the session even if the network call
      // failed, so the user is never stuck in a signed-in shell.
      await refreshAuth();
      // Start a fresh guest window. Without this the timer from the first page
      // load is already expired and the "session ended" modal fires instantly,
      // which reads as logout still being broken.
      sessionStorage.removeItem("typex_guest_start");
      setGuestRemaining(GUEST_DURATION);
      setGuestToastShown(false);
      setShowGuestToast(false);
      setGuestModalCooldownUntil(0);
    }
  }, [refreshAuth]);

  useEffect(() => {
    if (showLoadingAnim) return;
    if (user || authLoading) return;
    let start = Number(sessionStorage.getItem("typex_guest_start"));
    if (!start) {
      start = Date.now();
      sessionStorage.setItem("typex_guest_start", String(start));
    }
    const tick = () => setGuestRemaining(GUEST_DURATION - (Date.now() - start));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [user, authLoading, showLoadingAnim]);

  useEffect(() => {
    if (user) {
      sessionStorage.removeItem("typex_guest_start");
      setShowLoginModal(false);
      setShowGuestToast(false);
    }
  }, [user]);

  useEffect(() => {
    if (user || authLoading || showLoginModal) return;
    if (guestRemaining <= 0 && Date.now() >= guestModalCooldownUntil) {
      setLoginReason({
        title: "Your free session has ended",
        subtitle: "Log in to keep typing and unlock challenges and progress saving.",
      });
      setShowLoginModal(true);
    }
  }, [guestRemaining, user, authLoading, showLoginModal, guestModalCooldownUntil]);

  useEffect(() => {
    if (user || authLoading || guestToastShown) return;
    if (guestRemaining <= 90000 && guestRemaining > 0) {
      setGuestToastShown(true);
      setShowGuestToast(true);
      const t = setTimeout(() => setShowGuestToast(false), 7000);
      return () => clearTimeout(t);
    }
  }, [guestRemaining, user, authLoading, guestToastShown]);

  if (authLoading) return null;
  if (showLoadingAnim) return <LoadingScreen onFinish={handleLoadingFinish} />;

  if (user) {
    return (
      <>
        <TypingTest
          username={username}
          onLogout={handleSignOut}
          onOpenLogin={() => {}}
          guestRemaining={GUEST_DURATION}
        />
        {SHOW_BACKEND_STATUS && <BackendStatus />}
      </>
    );
  }

  return (
    <>
      <TypingTest
        username=""
        onLogout={() => {}}
        onOpenLogin={() => {
          setLoginReason({ title: "Welcome back", subtitle: "Sign in to start typing" });
          setShowLoginModal(true);
        }}
        guestRemaining={guestRemaining}
      />
      {showGuestToast && (
        <div className="tt-guest-toast">
          <div className="tt-guest-toast-text">
            <strong>Guest session</strong>
            <span>Log in to save your progress before the 5-minute session ends.</span>
          </div>
          <button className="tt-guest-toast-btn" onClick={() => { setShowGuestToast(false); setLoginReason({ title: "Welcome back", subtitle: "Sign in to start typing" }); setShowLoginModal(true); }}>
            login
          </button>
          <button className="tt-guest-toast-x" onClick={() => setShowGuestToast(false)} aria-label="Dismiss">×</button>
        </div>
      )}
      {showLoginModal && (
        <LoginModal
          reason={loginReason.title}
          subtitle={loginReason.subtitle}
          dismissible
          onClose={() => {
            setShowLoginModal(false);
            setGuestModalCooldownUntil(Date.now() + 60000);
          }}
          onSuccess={() => {
            setShowLoginModal(false);
            // Re-read the session directly instead of relying on the auth
            // listener, so the header switches to the signed-in view at once.
            refreshAuth();
          }}
        />
      )}
      {SHOW_BACKEND_STATUS && <BackendStatus />}
    </>
  );
}

export default App;
