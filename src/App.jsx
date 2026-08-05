import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import { useAuth } from "./AuthContext";
import TypingTest from "./TypingTest";
import LoadingScreen from "./LoadingScreen";
import LoginModal from "./LoginModal";

const GUEST_DURATION = 5 * 60 * 1000;

function App() {
  const { user, loading: authLoading } = useAuth();
  const [username, setUsername] = useState("");
  const [showLoadingAnim, setShowLoadingAnim] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginReason, setLoginReason] = useState({ title: "Welcome back", subtitle: "Sign in to start typing" });
  const [guestRemaining, setGuestRemaining] = useState(GUEST_DURATION);
  const [guestModalCooldownUntil, setGuestModalCooldownUntil] = useState(0);
  const [showGuestToast, setShowGuestToast] = useState(false);
  const [guestToastShown, setGuestToastShown] = useState(false);

  useEffect(() => {
    if (!user) { setUsername(""); return; }
    let cancelled = false;
    let attempts = 0;

    const loadUsername = () => {
      supabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .single()
        .then(({ data }) => {
          if (cancelled) return;
          if (data?.username) {
            setUsername(data.username);
          } else if (attempts < 8) {
            attempts += 1;
            setTimeout(loadUsername, 500);
          } else {
            setUsername("");
          }
        })
        .catch(() => {
          if (cancelled) return;
          if (attempts < 8) {
            attempts += 1;
            setTimeout(loadUsername, 500);
          } else {
            setUsername("");
          }
        });
    };

    loadUsername();
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (!authLoading && !user) setShowLoadingAnim(true);
  }, [authLoading, user]);

  const handleLoadingFinish = useCallback(() => setShowLoadingAnim(false), []);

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
      <TypingTest
        username={username}
        onLogout={() => supabase.auth.signOut()}
        onOpenLogin={() => {}}
        guestRemaining={GUEST_DURATION}
      />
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
          onSuccess={() => setShowLoginModal(false)}
        />
      )}
    </>
  );
}

export default App;
