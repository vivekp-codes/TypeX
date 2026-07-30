import { useState } from "react";
import TypingTest from "./TypingTest";
import LoadingScreen from "./LoadingScreen";
import LoginPage from "./LoginPage";
import SignupPage from "./SignupPage";

function App() {
  const [screen, setScreen] = useState("loading");
  const [username, setUsername] = useState("");

  return (
    <>
      {(screen === "home") && <TypingTest username={username} onLogout={() => setScreen("login")} />}
      {(screen === "login") && (
        <LoginPage
          onLogin={(name) => { setUsername(name); setScreen("home"); }}
          onSwitchToSignup={() => setScreen("signup")}
        />
      )}
      {(screen === "signup") && (
        <SignupPage onSwitchToLogin={() => setScreen("login")} />
      )}
      {(screen === "loading") && <LoadingScreen onFinish={() => setScreen("login")} />}
    </>
  );
}

export default App;
