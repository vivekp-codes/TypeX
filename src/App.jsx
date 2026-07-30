import { useState } from "react";
import TypingTest from "./TypingTest";
import LoadingScreen from "./LoadingScreen";
import LoginPage from "./LoginPage";

function App() {
  const [screen, setScreen] = useState("loading");

  return (
    <>
      {(screen === "home") && <TypingTest />}
      {(screen === "login") && <LoginPage onLogin={() => setScreen("home")} />}
      {(screen === "loading") && <LoadingScreen onFinish={() => setScreen("login")} />}
    </>
  );
}

export default App;
