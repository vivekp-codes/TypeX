import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { useAuth } from "./AuthContext";
import TypingTest from "./TypingTest";
import LoadingScreen from "./LoadingScreen";
import LoginPage from "./LoginPage";
import SignupPage from "./SignupPage";

function App() {
  const { user, loading: authLoading } = useAuth();
  const [username, setUsername] = useState("");
  const [showSignup, setShowSignup] = useState(false);
  const [showLoadingAnim, setShowLoadingAnim] = useState(false);

  useEffect(() => {
    if (!user) { setUsername(""); return; }
    supabase
      .from("profiles")
      .select("username")
      .eq("id", user.id)
      .single()
      .then(({ data }) => setUsername(data?.username || "User"));
  }, [user]);

  useEffect(() => {
    if (!authLoading && !user) setShowLoadingAnim(true);
  }, [authLoading, user]);

  if (authLoading) return null;
  if (showLoadingAnim) return <LoadingScreen onFinish={() => setShowLoadingAnim(false)} />;
  if (showSignup) return <SignupPage onSwitchToLogin={() => setShowSignup(false)} />;
  if (!user) return (
    <LoginPage
      onLogin={(name) => setUsername(name)}
      onSwitchToSignup={() => setShowSignup(true)}
    />
  );
  return <TypingTest username={username} onLogout={() => supabase.auth.signOut()} />;
}

export default App;
