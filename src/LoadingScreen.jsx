import { useEffect, useState } from "react";
import "./LoadingScreen.css";

function LoadingScreen({ onFinish }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      setTimeout(onFinish, 700);
    }, 2200);
    return () => clearTimeout(timer);
  }, [onFinish]);

  return (
    <div className={`loading-screen ${visible ? "" : "fade-out"}`}>
      <div className="loading-content">
        <div className="loading-glow" />
        <span className="loading-type">Type</span>
        <span className="loading-x-wrap">
          <span className="loading-x-outline" aria-hidden="true">X</span>
          <span className="loading-x-fill" aria-hidden="true">X</span>
          <span className="loading-x-ripple" aria-hidden="true">X</span>
        </span>
      </div>
    </div>
  );
}

export default LoadingScreen;
