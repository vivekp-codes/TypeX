import React, { lazy, Suspense, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { Keyboard, Zap, Target, RefreshCw, Clock, Type, FileText, TrendingUp, Sun, Moon, ChevronRight, Star, Trophy, ArrowLeft, Check, Lock, LogOut, History, LogIn, BarChart3 } from "lucide-react";
import { neon, isBackendUnavailable } from "./neon";
import { useAuth } from "./AuthContext";
import "./TypingTest.css";

const WpmChart = lazy(() => import("./WpmChart"));
const StatsDashboard = lazy(() => import("./StatsDashboard"));

const WORD_BANK = [
  "the","quick","brown","fox","jumps","over","lazy","dog","time","work","code","type",
  "speed","mind","focus","learn","grow","build","create","design","light","dark","water",
  "fire","earth","wind","space","place","house","road","tree","book","page","word","letter",
  "number","color","shape","sound","music","voice","story","dream","hope","plan","goal","task",
  "team","group","world","life","love","peace","power","force","energy","spirit","heart","brain",
  "hand","foot","smile","laugh","walk","run","jump","swim","fly","drive","ride","climb","dance",
  "sing","write","read","speak","listen","watch","look","hear","feel","touch","know","think",
  "believe","trust","doubt","fear","brave","strong","weak","fast","slow","high","low","big",
  "small","long","short","wide","deep","hot","cold","warm","cool","dry","wet","clean","new",
  "old","young","fresh","sweet","sour","plain","simple","complex","easy","hard","soft","rough",
  "smooth","sharp","dull","bright","dim","clear","cloudy","sunny","rainy","windy","quiet","loud",
  "calm","wild","free","safe","danger","chance","luck","truth","fact","real","true","false",
  "paper","pencil","screen","system","signal","memory","pattern","rhythm","order","random",
  "steady","gentle","bold","quiet","swift","open","close","start","finish","begin","end"
];

const SENTENCE_BANK = [
  "The quarterly report highlighted a steady increase in customer retention across all regions.",
  "Effective communication remains the foundation of every successful business partnership.",
  "Our engineering team is refining the deployment pipeline to reduce downtime during releases.",
  "A well structured agenda can transform a chaotic meeting into a productive discussion.",
  "The research findings suggest that consistent practice improves both speed and accuracy over time.",
  "Modern keyboards rely on precise mechanical switches to deliver a satisfying tactile response.",
  "Investors are closely watching how the company adapts to shifting market conditions.",
  "The design team prioritized clarity and simplicity when reworking the user interface.",
  "Renewable energy sources are becoming increasingly competitive with traditional fuel options.",
  "A disciplined morning routine often sets the tone for a productive entire day.",
  "The negotiation concluded with both parties agreeing to a mutually beneficial contract.",
  "Data privacy regulations continue to shape how companies collect and store information.",
  "The library recently digitized thousands of manuscripts to preserve them for future generations.",
  "Clear documentation saves developers countless hours when troubleshooting complex systems.",
  "The committee reviewed several proposals before selecting the most sustainable option.",
  "Regular feedback helps employees understand expectations and grow within their roles.",
  "The bridge was engineered to withstand extreme weather while minimizing maintenance costs.",
  "Strategic planning allows organizations to anticipate challenges before they become critical.",
  "The orchestra rehearsed for months to prepare for the highly anticipated premiere.",
  "Efficient supply chains depend on accurate forecasting and strong vendor relationships.",
  "The museum curator arranged the exhibit to guide visitors through a chronological narrative.",
  "Balancing innovation with reliability is a constant challenge for product teams.",
  "The hikers checked the forecast carefully before attempting the steep mountain trail.",
  "Careful budgeting enables small businesses to weather unexpected economic downturns.",
  "The professor encouraged students to question assumptions rather than memorize answers."
];

const DURATIONS = [15, 30, 60, 120];

const LEVELS = [
  {
    id: 1,
    name: "Beginner",
    desc: "Start your typing journey",
    color: "#22c55e",
    tasks: [
      { duration: 60, mode: "words", label: "Getting Started", pass: { wpm: 15 } },
      { duration: 45, mode: "words", label: "Building Speed", pass: { wpm: 18 } },
      { duration: 30, mode: "words", label: "Word Flow", pass: { wpm: 20 } },
    ]
  },
  {
    id: 2,
    name: "Intermediate",
    desc: "Push your limits",
    color: "#3b82f6",
    tasks: [
      { duration: 45, mode: "words", label: "Quick Fingers", pass: { wpm: 25 } },
      { duration: 30, mode: "paragraph", label: "Steady Rhythm", pass: { wpm: 25, accuracy: 85 } },
      { duration: 60, mode: "paragraph", label: "Long Haul", pass: { wpm: 28, accuracy: 85 } },
      { duration: 30, mode: "words", label: "Sprint", pass: { wpm: 30 } },
    ]
  },
  {
    id: 3,
    name: "Advanced",
    desc: "Master the keyboard",
    color: "#ef4444",
    tasks: [
      { duration: 30, mode: "words", label: "Under Pressure", pass: { wpm: 32 } },
      { duration: 60, mode: "paragraph", label: "Accuracy Focus", pass: { wpm: 32, accuracy: 88 } },
      { duration: 45, mode: "paragraph", label: "Precision", pass: { wpm: 35, accuracy: 88 } },
      { duration: 60, mode: "paragraph", label: "Endurance", pass: { wpm: 38, accuracy: 88 } },
      { duration: 30, mode: "words", label: "Final Sprint", pass: { wpm: 38 } },
    ]
  }
];

function checkPass(result, pass) {
  if (!pass) return true;
  const wpm = result.wpm ?? result.netWpm ?? 0;
  const accuracy = result.accuracy ?? 0;
  if (pass.wpm && wpm < pass.wpm) return false;
  if (pass.accuracy && accuracy < pass.accuracy) return false;
  return true;
}

function formatGuestTime(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function generateWordText(targetWordCount) {
  const out = [];
  let last = "";
  for (let i = 0; i < targetWordCount; i++) {
    let w;
    do {
      w = WORD_BANK[Math.floor(Math.random() * WORD_BANK.length)];
    } while (w === last);
    last = w;
    out.push(w);
  }
  return out.join(" ");
}

function generateParagraphText(minWordCount) {
  const used = [];
  let text = "";
  let wordCount = 0;
  let lastIdx = -1;
  while (wordCount < minWordCount) {
    let idx;
    do {
      idx = Math.floor(Math.random() * SENTENCE_BANK.length);
    } while (idx === lastIdx);
    lastIdx = idx;
    const sentence = SENTENCE_BANK[idx];
    text += (text ? " " : "") + sentence;
    wordCount += sentence.split(" ").length;
  }
  return text;
}

function buildText(mode, seconds) {
  const estWordCount = Math.max(40, Math.ceil((seconds / 60) * 170));
  return mode === "words" ? generateWordText(estWordCount) : generateParagraphText(estWordCount);
}

function calcTaskScore(wpm, accuracy) {
  return Math.round(wpm * (accuracy / 100));
}

function getGrade(totalScore, levelIndex) {
  const level = LEVELS[levelIndex];
  const passSum = level.tasks.reduce(
    (s, t) => s + (t.pass.wpm ?? 30) * (t.pass.accuracy ?? 100) / 100,
    0
  );
  const maxScore = Math.max(1, Math.round(passSum * 2));
  const pct = (totalScore / maxScore) * 100;
  if (pct >= 85) return { letter: "S", label: "Master", stars: 5 };
  if (pct >= 70) return { letter: "A", label: "Excellent", stars: 4 };
  if (pct >= 55) return { letter: "B", label: "Good", stars: 3 };
  if (pct >= 40) return { letter: "C", label: "Average", stars: 2 };
  if (pct >= 25) return { letter: "D", label: "Needs Work", stars: 1 };
  return { letter: "F", label: "Failed", stars: 0 };
}

function Keycap({ icon: Icon, label, value, accent }) {
  return (
    <div className="keycap">
      <div className="keycap-top">
        {Icon && <Icon size={14} strokeWidth={2.25} className="keycap-icon" style={accent ? { color: "var(--accent)" } : undefined} />}
        <span className="keycap-label">{label}</span>
      </div>
      <div className="keycap-value" style={accent ? { color: "var(--accent)" } : undefined}>{value}</div>
    </div>
  );
}

function useCountUp(target, durationMs = 700, trigger = true) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!trigger) return;
    let raf;
    const start = performance.now();
    const from = 0;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(from + (target - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, trigger]);
  return val;
}

export default function TypingTest({ username = "", onLogout, onOpenLogin, guestRemaining = 300000 }) {
  const { user } = useAuth();
  const isGuest = !user;
  const [mode, setMode] = useState("words");
  const [duration, setDuration] = useState(30);
  const [customOpen, setCustomOpen] = useState(false);
  const [customVal, setCustomVal] = useState("1");
  const [theme, setTheme] = useState("dark");
  const [appMode, setAppMode] = useState("free");

  // The palette is declared on :root (see index.css), so the class has to live
  // on <html> for overlays rendered outside this component -- the login modal,
  // the logout popover, the backend status panel -- to pick up the same colours.
  // Toggling it only on .tt-root left them on the dark palette in light mode.
  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
  }, [theme]);

  const [challengeLevel, setChallengeLevel] = useState(null);
  const [challengeTaskIndex, setChallengeTaskIndex] = useState(0);
  const [challengeResults, setChallengeResults] = useState([]);
  const [challengePhase, setChallengePhase] = useState("select");
  const [allLevelProgress, setAllLevelProgress] = useState([]);
  const [confirmRetry, setConfirmRetry] = useState(false);
  const [saveIssue, setSaveIssue] = useState(null);

  useEffect(() => {
    if (!user || appMode !== "challenge" || challengePhase !== "select") return;
    neon.from("challenge_progress").select("*").eq("user_id", user.id)
      .then(({ data, error }) => {
        if (error) console.error("Failed to load level progress:", error);
        else setAllLevelProgress(data ?? []);
      });
  }, [user, appMode, challengePhase]);

  useEffect(() => {
    if (!user || challengePhase !== "tasks" || challengeLevel === null) return;
    neon
      .from("challenge_progress")
      .select("*")
      .eq("user_id", user.id)
      .eq("level", challengeLevel)
      .then(({ data, error }) => {
        if (error) console.error("Failed to load progress:", error);
        const progress = data ?? [];
        setChallengeResults(progress.map(r => ({
          taskIndex: r.task_index,
          wpm: r.wpm,
          accuracy: r.accuracy,
          score: r.score ?? Math.round(r.wpm * (r.accuracy / 100)),
        })));
        const tasks = LEVELS[challengeLevel].tasks;
        let nextTask = 0;
        for (let i = 0; i < tasks.length; i++) {
          const res = progress.find(r => r.task_index === i);
          if (res && res.passed) nextTask = i + 1;
          else break;
        }
        if (nextTask < tasks.length) setChallengeTaskIndex(nextTask);
      })
      .catch((err) => { console.error("Failed to load progress:", err); });
  }, [user, challengePhase, challengeLevel]);

  const [target, setTarget] = useState(() => buildText("words", 30));
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState("idle");
  const [timeLeft, setTimeLeft] = useState(30);
  const [history, setHistory] = useState([]);
  const [focused, setFocused] = useState(false);

  const startRef = useRef(null);
  const inputRef = useRef(null);
  const textAreaRef = useRef(null);
  const intervalRef = useRef(null);
  const resultSavedRef = useRef(false);

  const isChallenge = appMode === "challenge";
  const currentTask = isChallenge && challengeLevel !== null && challengeTaskIndex !== null
    ? LEVELS[challengeLevel]?.tasks[challengeTaskIndex] ?? null
    : null;
  const effectiveMode = currentTask ? currentTask.mode : mode;
  const effectiveDuration = currentTask ? currentTask.duration : duration;

  useEffect(() => {
    if (status === "idle" && (!isChallenge || challengePhase === "playing")) {
      setTarget(buildText(effectiveMode, effectiveDuration));
      setTimeLeft(effectiveDuration);
    }
  }, [effectiveMode, effectiveDuration, status, isChallenge, challengePhase]);

  const resetTest = useCallback(() => {
    setStatus("idle");
    setTyped("");
    setHistory([]);
    setTimeLeft(effectiveDuration);
    setTarget(buildText(effectiveMode, effectiveDuration));
    startRef.current = null;
    resultSavedRef.current = false;
    setSaveIssue(null);
    clearInterval(intervalRef.current);
    requestAnimationFrame(() => inputRef.current && inputRef.current.focus());
  }, [effectiveMode, effectiveDuration]);

  const finishTest = useCallback((finalTyped) => {
    clearInterval(intervalRef.current);
    setStatus("done");
    setTyped(finalTyped);
  }, []);

  useEffect(() => {
    if (status !== "running") return;
    intervalRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          finishTest(typedRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(intervalRef.current);
  }, [status, finishTest]);

  const typedRef = useRef("");
  const timeLeftRef = useRef(effectiveDuration);
  useEffect(() => { typedRef.current = typed; }, [typed]);
  useEffect(() => { timeLeftRef.current = timeLeft; }, [timeLeft]);

  useEffect(() => {
    if (status !== "running") return;
    const id = setInterval(() => {
      const elapsedSec = effectiveDuration - timeLeftRef.current;
      if (elapsedSec <= 0) return;
      const t = typedRef.current;
      let correct = 0;
      for (let i = 0; i < t.length; i++) if (t[i] === target[i]) correct++;
      const wpm = Math.round((correct / 5) / (elapsedSec / 60));
      setHistory((h) => [...h, { time: elapsedSec, wpm: Math.max(0, wpm) }]);
    }, 1000);
    return () => clearInterval(id);
  }, [status, effectiveDuration, target]);

  const handleChange = (e) => {
    if (status === "done") return;
    let val = e.target.value;
    if (val.length > target.length) val = val.slice(0, target.length);

    if (status === "idle" && val.length > 0) {
      setStatus("running");
      startRef.current = Date.now();
      resultSavedRef.current = false;
    }

    setTyped(val);

    if (val.length === target.length) {
      finishTest(val);
    }
  };

  const stats = useMemo(() => {
    let correct = 0;
    for (let i = 0; i < typed.length; i++) if (typed[i] === target[i]) correct++;
    const incorrect = typed.length - correct;
    const elapsedSec = Math.max(1, effectiveDuration - timeLeft);
    const minutes = elapsedSec / 60;
    const netWpm = Math.max(0, Math.round((correct / 5) / minutes));
    const rawWpm = Math.max(0, Math.round((typed.length / 5) / minutes));
    const accuracy = typed.length ? Math.round((correct / typed.length) * 100) : 100;

    const typedWords = typed.split(" ");
    const targetWords = target.split(" ");
    let wordsCorrect = 0;
    for (let i = 0; i < typedWords.length; i++) {
      if (typedWords[i] !== undefined && typedWords[i] === targetWords[i]) wordsCorrect++;
    }

    return {
      correct, incorrect, netWpm, rawWpm, accuracy,
      wordsTyped: typedWords.filter(Boolean).length,
      wordsCorrect,
      elapsedSec,
    };
  }, [typed, target, effectiveDuration, timeLeft]);

  useEffect(() => {
    if (status !== "done" || !isChallenge || challengePhase !== "playing") return;
    const task = LEVELS[challengeLevel]?.tasks?.[challengeTaskIndex];
    const passed = checkPass(stats, task?.pass ?? {});
    setChallengeResults(prev => {
      const filtered = prev.filter(r => r.taskIndex !== challengeTaskIndex);
      return [...filtered, {
        taskIndex: challengeTaskIndex,
        wpm: stats.netWpm,
        accuracy: stats.accuracy,
        score: calcTaskScore(stats.netWpm, stats.accuracy)
      }];
    });
    if (user) {
      neon.from("challenge_progress").upsert({
        user_id: user.id,
        level: challengeLevel,
        task_index: challengeTaskIndex,
        wpm: stats.netWpm,
        accuracy: stats.accuracy,
        score: calcTaskScore(stats.netWpm, stats.accuracy),
        passed,
      }, { onConflict: "user_id,level,task_index" }).then(({ error }) => {
        if (error) console.error("Failed to save challenge progress:", error);
      }).catch(err => console.error("Unexpected save error:", err));
    }
  }, [status, isChallenge, challengePhase, challengeTaskIndex, stats, user, challengeLevel]);

  useEffect(() => {
    if (status !== "done" || isChallenge || !user || resultSavedRef.current) return;
    resultSavedRef.current = true;
    setSaveIssue(null);
    neon.from("results").insert({
      user_id: user.id,
      mode,
      duration,
      wpm: stats.netWpm,
      accuracy: stats.accuracy,
      raw_wpm: stats.rawWpm,
      incorrect: stats.incorrect,
      words_correct: stats.wordsCorrect,
    }).then(({ error }) => {
      if (!error) return;
      console.error("Failed to save result:", error);
      setSaveIssue(
        isBackendUnavailable(error)
          ? "Couldn't reach the server, so this test was not saved to your stats. Your score below is still accurate."
          : "This test could not be saved to your stats."
      );
    }).catch(err => {
      console.error("Unexpected save error:", err);
      setSaveIssue(
        isBackendUnavailable(err)
          ? "Couldn't reach the server, so this test was not saved to your stats. Your score below is still accurate."
          : "This test could not be saved to your stats."
      );
    });
  }, [status, isChallenge, user, mode, duration, stats]);

  const handleRetryTask = useCallback(() => {
    setChallengeResults(prev => prev.filter(r => r.taskIndex !== challengeTaskIndex));
    resetTest();
  }, [challengeTaskIndex, resetTest]);

  const liveWpm = status === "running" ? stats.netWpm : 0;

  const targetWords = useMemo(() => target.split(" "), [target]);
  const typedWords = useMemo(() => typed.split(" "), [typed]);
  const currentWordIndex = Math.min(
    Math.max(0, typedWords.length - 1),
    targetWords.length - 1
  );

  const wordLineRef = useRef(null);
  const activeWordRef = useRef(null);

  useEffect(() => {
    if (!activeWordRef.current || !wordLineRef.current) return;
    const container = wordLineRef.current;
    const word = activeWordRef.current;
    const containerRect = container.getBoundingClientRect();
    const wordRect = word.getBoundingClientRect();
    const offset = wordRect.top - containerRect.top;
    const targetScroll = container.scrollTop + offset - containerRect.height * 0.42;
    container.scrollTo({ top: targetScroll, behavior: "smooth" });
  }, [currentWordIndex]);

  const progressPct = Math.min(100, Math.round((typed.length / target.length) * 100));
  const timePct = Math.round(((effectiveDuration - timeLeft) / effectiveDuration) * 100);

  const startChallengeTask = useCallback((taskIdx) => {
    setChallengeTaskIndex(taskIdx);
    setChallengePhase("playing");
    setStatus("idle");
    setTyped("");
    setHistory([]);
    startRef.current = null;
    clearInterval(intervalRef.current);
  }, []);

  const handleChallengeBack = useCallback(() => {
    setChallengePhase("tasks");
    setStatus("idle");
    setTyped("");
    setHistory([]);
    clearInterval(intervalRef.current);
  }, []);

  const handleChallengeNext = useCallback(() => {
    const tasks = LEVELS[challengeLevel].tasks;
    const result = challengeResults.find(r => r.taskIndex === challengeTaskIndex);
    const passed = result && checkPass(result, tasks[challengeTaskIndex].pass);
    if (!passed) return;
    if (challengeTaskIndex < tasks.length - 1) {
      startChallengeTask(challengeTaskIndex + 1);
    } else {
      setChallengePhase("summary");
      setStatus("idle");
      setTyped("");
      setHistory([]);
    }
  }, [challengeLevel, challengeTaskIndex, startChallengeTask, challengeResults]);

  const handleExitChallenge = useCallback(() => {
    if (user && challengeResults.length > 0) {
      const tasks = LEVELS[challengeLevel].tasks;
      const rows = challengeResults.map(r => ({
        user_id: user.id,
        level: challengeLevel,
        task_index: r.taskIndex,
        wpm: r.wpm,
        accuracy: r.accuracy,
        score: r.score ?? Math.round(r.wpm * (r.accuracy / 100)),
        passed: checkPass(r, tasks[r.taskIndex]?.pass ?? {}),
      }));
      neon.from("challenge_progress").upsert(rows, { onConflict: "user_id,level,task_index" })
        .then(({ error }) => { if (error) console.error("Failed to save progress:", error); })
        .catch(err => console.error("Unexpected save error:", err));
    }
    setAppMode("free");
    setChallengePhase("select");
    setChallengeLevel(null);
    setChallengeTaskIndex(0);
    setChallengeResults([]);
    setStatus("idle");
    setTyped("");
    setHistory([]);
    clearInterval(intervalRef.current);
  }, [challengeResults, challengeLevel, user]);

  const handleRetryLevel = useCallback(() => {
    if (user) {
      neon.from("challenge_progress").delete().eq("user_id", user.id).eq("level", challengeLevel)
        .then(({ error }) => { if (error) console.error("Failed to clear progress:", error); });
    }
    setChallengeResults([]);
    setChallengeTaskIndex(0);
    setChallengePhase("tasks");
    setStatus("idle");
    setTyped("");
    setHistory([]);
  }, [user, challengeLevel]);

  const setFreeMode = useCallback((newMode) => {
    setAppMode("free");
    setMode(newMode);
    setStatus("idle");
    setTyped("");
    setHistory([]);
    resultSavedRef.current = false;
    clearInterval(intervalRef.current);
  }, []);

  return (
    <div className={"tt-root" + (theme === "light" ? " light" : "")}>

      <div className="tt-bgglow" />
      <div className="tt-shell">
        <div className="tt-header">
          <div className="tt-logo">
            <div className="tt-logo-mark"><Keyboard size={18} color="#17130a" strokeWidth={2.4} /></div>
            <div>
              <div className="tt-logo-text">Type<span>X</span></div>
            </div>
          </div>
          <div className="tt-header-right">
            {isGuest ? (
              <div className="tt-guest-pill">
                <span className="tt-guest-label">guest</span>
                <span className={"tt-guest-count" + (guestRemaining <= 60000 ? " low" : "")}>
                  {formatGuestTime(guestRemaining)}
                </span>
                <button className="tt-login-mini" onClick={onOpenLogin}>login</button>
              </div>
            ) : (
              <div className="tt-user-profile">
                <div className="tt-user-avatar">{username ? username[0].toUpperCase() : "\u2026"}</div>
                {username ? (
                  <span className="tt-user-name">{username.toUpperCase()}</span>
                ) : (
                  <span className="tt-user-name tt-user-name-loading">loading</span>
                )}
                <button
                  className="tt-logout-btn"
                  onClick={() => onLogout?.()}
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut size={14} />
                </button>
              </div>
            )}
            <button
              className="tt-theme-toggle"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              aria-label="Toggle dark or light mode"
              title="Toggle dark / light mode"
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>

        <div className="tt-config">
          {!isChallenge && (
            <div className="tt-pillgroup">
              {DURATIONS.map((d) => (
                <button
                  key={d}
                  className={"tt-pill" + (duration === d && !customOpen ? " active" : "")}
                  onClick={() => { setCustomOpen(false); setDuration(d); }}
                  disabled={status === "running"}
                >
                  {d < 60 ? `${d}s` : `${d / 60}m`}
                </button>
              ))}
              <button
                className={"tt-pill" + (customOpen ? " active" : "")}
                onClick={() => setCustomOpen((v) => !v)}
                disabled={status === "running"}
              >
                custom
              </button>
              {customOpen && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input
                    className="tt-custom-input"
                    type="number"
                    min="1"
                    max="10"
                    value={customVal}
                    onChange={(e) => {
                      setCustomVal(e.target.value);
                      const n = parseInt(e.target.value, 10);
                      if (!isNaN(n) && n >= 1 && n <= 10) setDuration(n * 60);
                    }}
                    disabled={status === "running"}
                  />
                  <span className="tt-custom-unit">min</span>
                </span>
              )}
            </div>
          )}

          <div className="tt-pillgroup">
            <button
              className={"tt-pill" + (!isChallenge && mode === "words" ? " mode-active" : "")}
              onClick={() => setFreeMode("words")}
              disabled={status === "running"}
            >
              <Type size={13} /> words
            </button>
            <button
              className={"tt-pill" + (!isChallenge && mode === "paragraph" ? " mode-active" : "")}
              onClick={() => setFreeMode("paragraph")}
              disabled={status === "running"}
            >
              <FileText size={13} /> paragraph
            </button>
            <button
              className={"tt-pill" + (isChallenge ? " mode-active" : "")}
              onClick={() => {
                setAppMode("challenge");
                setStatus("idle");
                setTyped("");
                setHistory([]);
                clearInterval(intervalRef.current);
              }}
              title={isGuest ? "Login required" : undefined}
            >
              <Trophy size={13} /> challenge
              {isGuest && <Lock size={11} className="tt-pill-lock" />}
            </button>
            <button
              className={"tt-pill" + (appMode === "stats" ? " mode-active" : "")}
              onClick={() => {
                setAppMode("stats");
                setStatus("idle");
                setTyped("");
                setHistory([]);
                clearInterval(intervalRef.current);
              }}
              title={isGuest ? "Login required" : undefined}
            >
              <BarChart3 size={13} /> stats
              {isGuest && <Lock size={11} className="tt-pill-lock" />}
            </button>
          </div>
        </div>

        {isChallenge && challengePhase === "select" && (
          isGuest ? (
            <div className="tt-challenge-login">
              <div className="tt-challenge-login-icon"><Lock size={22} /></div>
              <div className="tt-challenge-login-title">Please login to play challenges</div>
              <div className="tt-challenge-login-text">
                Create a free account or sign in to unlock challenges, track levels, and save your progress.
              </div>
              <button className="tt-btn primary" onClick={onOpenLogin}>
                <LogIn size={15} /> login / sign up
              </button>
            </div>
          ) : (
          <div className="tt-challenge-levels">
            {LEVELS.map((level, li) => {
              const levelRows = allLevelProgress.filter(r => r.level === li);
              const completed = levelRows.length > 0 && level.tasks.every((task, ti) => {
                const r = levelRows.find(x => x.task_index === ti);
                return r && r.passed;
              });
              return (
                <div
                  key={level.id}
                  className={"tt-challenge-level-card" + (completed ? " completed lv" + level.id : "")}
                  onClick={() => {
                    setChallengeLevel(li);
                    setChallengeResults([]);
                    setChallengeTaskIndex(0);
                    setChallengePhase("tasks");
                  }}
                >
                  {completed && (
                    <span className="tt-challenge-level-badge">
                      <Check size={14} strokeWidth={3} />
                    </span>
                  )}
                  <div className="tt-challenge-level-id" style={{ color: level.color }}>
                    level {level.id}
                  </div>
                  <div className="tt-challenge-level-name">{level.name}</div>
                  <div className="tt-challenge-level-desc">{level.desc}</div>
                  <div className="tt-challenge-level-meta">
                    <span>{level.tasks.length} tasks</span>
                    <span>{level.tasks.reduce((s, t) => s + t.duration, 0)}s total</span>
                  </div>
                </div>
              );
            })}
          </div>
          )
        )}

        {isChallenge && challengePhase === "tasks" && challengeLevel !== null && (
          <div className="tt-challenge-tasks">
            <div className="tt-challenge-tasks-header">
              <div>
                <div className="tt-challenge-tasks-level" style={{ color: LEVELS[challengeLevel].color }}>
                  Level {LEVELS[challengeLevel].id} &mdash; {LEVELS[challengeLevel].name}
                </div>
                <div className="tt-challenge-tasks-sub">{LEVELS[challengeLevel].desc}</div>
              </div>
              <button className="tt-challenge-tasks-back" onClick={() => setChallengePhase("select")}>
                <ArrowLeft size={14} /> levels
              </button>
            </div>
            {LEVELS[challengeLevel].tasks.map((task, ti) => {
              const result = challengeResults.find(r => r.taskIndex === ti);
              const isPassed = result && checkPass(result, task.pass);
              const isFailed = result && !checkPass(result, task.pass);
              const isActive = challengeTaskIndex === ti && !isPassed;
              const prevPassed = ti === 0 || challengeResults.some(r => r.taskIndex === ti - 1 && checkPass(r, LEVELS[challengeLevel].tasks[ti - 1].pass));
              const isLocked = !prevPassed && !isActive;
              const passStr = (task.pass.wpm ? `${task.pass.wpm} wpm` : "") + (task.pass.wpm && task.pass.accuracy ? " & " : "") + (task.pass.accuracy ? `${task.pass.accuracy}% acc` : "");

              return (
                <div key={ti} className={"tt-challenge-task-item" + (isActive ? " active" : "") + (isFailed ? " failed" : "")}>
                  <div className={"tt-challenge-task-num" + (isPassed ? " done" : isActive ? " active" : " pending")}>
                    {isPassed ? <Check size={14} /> : isFailed ? <span style={{color:"var(--error)"}}>!</span> : ti + 1}
                  </div>
                  <div className="tt-challenge-task-info">
                    <div className="tt-challenge-task-label">{task.label}</div>
                    <div className="tt-challenge-task-detail">{task.duration}s &middot; {task.mode}</div>
                    <div className="tt-challenge-task-pass">pass: {passStr}</div>
                  </div>
                  {isPassed ? (
                    <div className="tt-challenge-task-action done">
                      <Check size={13} /> passed
                    </div>
                  ) : isFailed ? (
                    <button className="tt-challenge-task-action retry" onClick={() => startChallengeTask(ti)}>
                      retry <ChevronRight size={14} />
                    </button>
                  ) : isLocked ? (
                    <div className="tt-challenge-task-action locked">
                      <Lock size={13} /> locked
                    </div>
                  ) : (
                    <button className="tt-challenge-task-action play" onClick={() => startChallengeTask(ti)}>
                      {isActive ? "resume" : "start"} <ChevronRight size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {isChallenge && challengePhase === "tasks" && challengeLevel !== null && challengeResults.length > 0 && (
          <>
            <div className="tt-challenge-tasks-footer">
              <button className="tt-challenge-retry-level" onClick={() => setConfirmRetry(true)}>
                <RefreshCw size={15} /> retry level
              </button>
            </div>
            <ChallengeTaskHistory level={LEVELS[challengeLevel]} results={challengeResults} />
          </>
        )}

        {confirmRetry &&
          // Portalled to <body> so the dialog is a direct child of the root. Any
          // ancestor with a z-index, transform, or backdrop-filter would
          // otherwise create a stacking context and trap this overlay inside
          // it, letting page content and the header paint over the dialog.
          createPortal(
            <div className="tt-confirm-overlay" onClick={() => setConfirmRetry(false)}>
              <div className="tt-confirm-modal" onClick={(e) => e.stopPropagation()}>
                <div className="tt-confirm-icon"><RefreshCw size={20} /></div>
                <div className="tt-confirm-title">Retry level?</div>
                <div className="tt-confirm-text">
                  This will reset all progress for this level and start again from the first task.
                </div>
                <div className="tt-confirm-actions">
                  <button className="tt-btn" onClick={() => setConfirmRetry(false)}>cancel</button>
                  <button className="tt-confirm-retry" onClick={() => { setConfirmRetry(false); handleRetryLevel(); }}>
                    <RefreshCw size={15} /> retry level
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}

        {isChallenge && challengePhase === "summary" && challengeLevel !== null && (
          <ChallengeSummary
            level={LEVELS[challengeLevel]}
            levelIndex={challengeLevel}
            results={challengeResults}
            onRestart={handleRetryLevel}
            onExit={handleExitChallenge}
          />
        )}

        {appMode === "stats" && (
          isGuest ? (
            <div className="tt-challenge-login">
              <div className="tt-challenge-login-icon"><Lock size={22} /></div>
              <div className="tt-challenge-login-title">Please login to view your stats</div>
              <div className="tt-challenge-login-text">
                Create a free account or sign in to track your progress, see your WPM trends, and more.
              </div>
              <button className="tt-btn primary" onClick={onOpenLogin}>
                <LogIn size={15} /> login / sign up
              </button>
            </div>
          ) : (
            <Suspense fallback={<div className="tt-stats-loading">loading your stats...</div>}>
              <StatsDashboard user={user} onBack={() => setAppMode("free")} />
            </Suspense>
          )
        )}

        {((!isChallenge && appMode === "free") || (isChallenge && challengePhase === "playing")) && status !== "done" && (
          <>
            {isChallenge && challengePhase === "playing" && currentTask && (
              <div className="tt-challenge-playing-header">
                <button className="tt-challenge-playing-back" onClick={handleChallengeBack}>
                  <ArrowLeft size={14} /> tasks
                </button>
                <div className="tt-challenge-playing-info">
                  Task <strong>{challengeTaskIndex + 1}</strong> / {LEVELS[challengeLevel].tasks.length}
                  <span style={{ margin: "0 10px", color: "var(--text-dim)" }}>&middot;</span>
                  {currentTask.label}
                  <span style={{ margin: "0 10px", color: "var(--text-dim)" }}>&middot;</span>
                  {currentTask.duration}s &middot; {currentTask.mode}
                </div>
              </div>
            )}

            <div className="tt-livebar">
              <Keycap icon={Clock} label="time left" value={`${timeLeft}s`} accent={timeLeft <= 5 && status === "running"} />
              <Keycap icon={Zap} label="wpm" value={liveWpm} accent />
              <Keycap icon={Target} label="accuracy" value={`${stats.accuracy}%`} />
            </div>

            <div className="tt-typearea-wrap">
              <div
                className={"tt-typearea" + (focused ? " focused" : "") + (status === "done" ? " done" : "")}
                ref={textAreaRef}
                onClick={() => inputRef.current && inputRef.current.focus()}
              >
                {!focused && status === "idle" && (
                  <div className="tt-focus-veil">
                    <div className="tt-focus-veil-inner">
                      <Keyboard size={28} strokeWidth={1.5} />
                      <span>click here, then start typing to begin</span>
                    </div>
                  </div>
                )}

                {effectiveMode === "words" ? (
                  <div className="tt-single-word-area">
                    <div className="tt-single-word-label">
                      word {Math.min(currentWordIndex + 1, targetWords.length)} / {targetWords.length}
                    </div>
                    <div className="tt-single-word-row">
                      {(() => {
                        const tWord = targetWords[currentWordIndex] || "";
                        const tWordChars = tWord.split("");
                        const typedW = typedWords[currentWordIndex] || "";
                        const typedWChars = typedW.split("");
                        const isActive = status !== "done";
                        const wordComplete = typedWChars.length >= tWordChars.length && isActive;
                        const hasError = tWordChars.some(
                          (c, ci) => ci < typedWChars.length && typedWChars[ci] !== c
                        );

                        return (
                          <div className={"tt-single-word " + (hasError ? "has-error" : "")}>
                            {tWordChars.map((char, ci) => {
                              const isTypedChar = ci < typedWChars.length;
                              const isCorrect = isTypedChar && typedWChars[ci] === char;
                              const isIncorrect = isTypedChar && typedWChars[ci] !== char;
                              const isPending = !isTypedChar;
                              const isCaret = ci === typedWChars.length && isActive;

                              let charClass = "ch";
                              if (isCorrect) charClass += " correct";
                              else if (isIncorrect) charClass += " incorrect";
                              else if (isPending) charClass += " pending";

                              return (
                                <React.Fragment key={ci}>
                                  {isCaret && <span className="caret" />}
                                  <span className={charClass}>{char}</span>
                                </React.Fragment>
                              );
                            })}
                            {wordComplete && <span className="caret" />}
                          </div>
                        );
                      })()}
                    </div>
                    <div className="tt-next-word-preview">
                      {targetWords[currentWordIndex + 1] && (
                        <span>next: <span className="tt-next-word-text">{targetWords[currentWordIndex + 1]}</span></span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="tt-word-scroll" ref={wordLineRef}>
                    <div className="tt-word-line">
                      {targetWords.map((tWord, wIdx) => {
                        const tWordChars = tWord.split("");
                        const typedW = typedWords[wIdx] || "";
                        const typedWChars = typedW.split("");
                        const isActive = wIdx === currentWordIndex && status !== "done";
                        const isTyped = wIdx < typedWords.length;

                        let wordStatus = "future";
                        if (isTyped) {
                          const allCorrect = tWordChars.every(
                            (c, ci) => ci < typedWChars.length && typedWChars[ci] === c
                          ) && typedWChars.length === tWordChars.length;
                          wordStatus = allCorrect ? "correct" : "has-error";
                        }
                        if (isActive) wordStatus = "active";

                        return (
                          <div
                            key={wIdx}
                            ref={isActive ? activeWordRef : null}
                            className={"tt-word " + wordStatus}
                          >
                            {tWordChars.map((char, ci) => {
                              const isTypedChar = ci < typedWChars.length;
                              const isCorrect = isTypedChar && typedWChars[ci] === char;
                              const isIncorrect = isTypedChar && typedWChars[ci] !== char;
                              const isPending = !isTypedChar;
                              const isCaret = ci === typedWChars.length && isActive && status !== "done";

                              let charClass = "ch";
                              if (isCorrect) charClass += " correct";
                              else if (isIncorrect) charClass += " incorrect";
                              else if (isPending) charClass += " pending";

                              return (
                                <React.Fragment key={ci}>
                                  {isCaret && <span className="caret" />}
                                  <span className={charClass}>{char}</span>
                                </React.Fragment>
                              );
                            })}
                            {typedWChars.length >= tWordChars.length && isActive && status !== "done" && (
                              <span className="caret" />
                            )}
                            <span className="tt-word-space"> </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <textarea
                  ref={inputRef}
                  className="tt-hidden-input"
                  value={typed}
                  onChange={handleChange}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      resetTest();
                    }
                  }}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  autoFocus
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                />
              </div>

              <div className="tt-typearea-footer">
                <div className="tt-progress-track">
                  <div
                    className="tt-progress-fill"
                    style={{ width: `${Math.max(progressPct, timePct)}%` }}
                  />
                </div>
                <div className="tt-typearea-info">
                  <div className="tt-error-indicator">
                    <span className="tt-error-dot" />
                    <span>{stats.incorrect} errors</span>
                  </div>
                  <div className="tt-hint">
                    <kbd>esc</kbd> restart
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {status === "done" && (
          isChallenge && challengePhase !== "summary"
            ? <ChallengeTaskResult
                stats={stats}
                history={history}
                duration={effectiveDuration}
                target={target}
                score={calcTaskScore(stats.netWpm, stats.accuracy)}
                taskLabel={currentTask?.label ?? ""}
                taskIndex={challengeTaskIndex}
                totalTasks={LEVELS[challengeLevel]?.tasks.length ?? 0}
                passCondition={currentTask?.pass ?? null}
                isPassed={checkPass(stats, currentTask?.pass ?? {})}
                onNext={handleChallengeNext}
                onBack={handleChallengeBack}
                onRetry={handleRetryTask}
              />
            : <Results stats={stats} history={history} duration={effectiveDuration} target={target} onRestart={resetTest} saveIssue={saveIssue} />
        )}

        <div style={{ marginTop: 26 }}>
          {isChallenge && challengePhase === "playing" && (
            <button className="tt-btn" onClick={resetTest}>
              <RefreshCw size={15} /> restart task
            </button>
          )}
          {!isChallenge && appMode === "free" && (
            <button className="tt-btn" onClick={resetTest}>
              <RefreshCw size={15} /> {status === "done" ? "new test" : "restart"}
            </button>
          )}
        </div>

        <div className="tt-footer-note">built for focus â€” no distractions, just keys and time</div>
      </div>
    </div>
  );
}

function Results({ stats, history, duration, target, onRestart, saveIssue }) {
  const wpmCount = useCountUp(stats.netWpm, 800, true);

  return (
    <div className="tt-results">
      {saveIssue && (
        <div className="tt-save-warning" role="status">
          <Zap size={15} /> {saveIssue}
        </div>
      )}
      <div className="tt-hero-stat">
        <div>
          <div className="tt-hero-label">net speed</div>
          <div className="tt-hero-num">{Math.round(wpmCount)}<span style={{ fontSize: 28, marginLeft: 6, color: "var(--text-mid)" }}>wpm</span></div>
        </div>
        <div className="tt-hero-sub">
          <div className="tt-hero-sub-item">
            <span className="tt-hero-sub-val" style={{ color: "var(--success)" }}>{stats.accuracy}%</span>
            <span className="tt-hero-sub-label">accuracy</span>
          </div>
          <div className="tt-hero-sub-item">
            <span className="tt-hero-sub-val">{stats.rawWpm}</span>
            <span className="tt-hero-sub-label">raw wpm</span>
          </div>
          <div className="tt-hero-sub-item">
            <span className="tt-hero-sub-val">{stats.elapsedSec}s</span>
            <span className="tt-hero-sub-label">time</span>
          </div>
        </div>
      </div>

      <div className="tt-grid">
        <div className="tt-stat-card">
          <div className="k">words typed</div>
          <div className="v">{stats.wordsTyped}</div>
        </div>
        <div className="tt-stat-card">
          <div className="k">correct chars</div>
          <div className="v success">{stats.correct}</div>
        </div>
        <div className="tt-stat-card">
          <div className="k">incorrect chars</div>
          <div className="v error">{stats.incorrect}</div>
        </div>
        <div className="tt-stat-card">
          <div className="k">words correct</div>
          <div className="v">{stats.wordsCorrect}</div>
        </div>
      </div>

      <div className="tt-chart-card">
        <div className="tt-chart-title"><TrendingUp size={13} /> wpm over time</div>
        <Suspense fallback={<div style={{ height: 180 }} />}>
          <WpmChart history={history} stats={stats} height={180} gradientId="wpmFill" />
        </Suspense>
      </div>
    </div>
  );
}

function ChallengeTaskResult({ stats, history, duration, target, score, taskLabel, taskIndex, totalTasks, passCondition, isPassed, onNext, onBack, onRetry }) {
  const wpmCount = useCountUp(stats.netWpm, 800, true);

  const passStr = (passCondition?.wpm ? `${passCondition.wpm} wpm` : "") + (passCondition?.wpm && passCondition?.accuracy ? " & " : "") + (passCondition?.accuracy ? `${passCondition.accuracy}% acc` : "");

  return (
    <div className="tt-results">
      <div className="tt-challenge-task-result-header">
        <span className="tt-challenge-task-result-label">task {taskIndex + 1} / {totalTasks}</span>
        <span className="tt-challenge-task-result-name">{taskLabel}</span>
        <span className={"tt-challenge-task-result-verdict " + (isPassed ? "passed" : "failed")}>
          {isPassed ? <><Check size={14} /> passed</> : <>failed</>}
        </span>
      </div>

      {!isPassed && passCondition && (
        <div className="tt-challenge-task-result-pass">
          need {passStr} â€” you got {stats.netWpm} wpm & {stats.accuracy}% acc
        </div>
      )}

      <div className="tt-hero-stat">
        <div>
          <div className="tt-hero-label">net speed</div>
          <div className="tt-hero-num">{Math.round(wpmCount)}<span style={{ fontSize: 28, marginLeft: 6, color: "var(--text-mid)" }}>wpm</span></div>
        </div>
        <div className="tt-hero-sub">
          <div className="tt-hero-sub-item">
            <span className="tt-hero-sub-val" style={{ color: "var(--success)" }}>{stats.accuracy}%</span>
            <span className="tt-hero-sub-label">accuracy</span>
          </div>
          <div className="tt-hero-sub-item">
            <span className="tt-hero-sub-val">{stats.rawWpm}</span>
            <span className="tt-hero-sub-label">raw wpm</span>
          </div>
          <div className="tt-hero-sub-item">
            <span className="tt-hero-sub-val">{score}</span>
            <span className="tt-hero-sub-label">score</span>
          </div>
        </div>
      </div>

      <div className="tt-grid">
        <div className="tt-stat-card">
          <div className="k">words typed</div>
          <div className="v">{stats.wordsTyped}</div>
        </div>
        <div className="tt-stat-card">
          <div className="k">correct chars</div>
          <div className="v success">{stats.correct}</div>
        </div>
        <div className="tt-stat-card">
          <div className="k">incorrect chars</div>
          <div className="v error">{stats.incorrect}</div>
        </div>
        <div className="tt-stat-card">
          <div className="k">words correct</div>
          <div className="v">{stats.wordsCorrect}</div>
        </div>
      </div>

      <div className="tt-chart-card">
        <div className="tt-chart-title"><TrendingUp size={13} /> wpm over time</div>
        <Suspense fallback={<div style={{ height: 160 }} />}>
          <WpmChart history={history} stats={stats} height={160} gradientId="wpmFill2" />
        </Suspense>
      </div>

      <div className="tt-challenge-task-result-actions">
        <button className="tt-btn" onClick={onBack}>
          <ArrowLeft size={15} /> back to tasks
        </button>
        {isPassed ? (
          <button className="tt-btn primary" onClick={onNext}>
            {taskIndex < totalTasks - 1 ? "next task" : "view summary"} <ChevronRight size={15} />
          </button>
        ) : (
          <button className="tt-btn primary" onClick={onRetry}>
            <RefreshCw size={15} /> retry task
          </button>
        )}
      </div>
    </div>
  );
}

function ChallengeTaskHistory({ level, results }) {
  const completed = results.length;
  return (
    <div className="tt-challenge-history">
      <div className="tt-challenge-history-head">
        <div className="tt-challenge-history-title">
          <History size={15} /> task history
        </div>
        <div className="tt-challenge-history-sub">
          {completed} of {level.tasks.length} tasks completed
        </div>
      </div>
      <div className="tt-challenge-summary-table">
        <div className="tt-challenge-summary-table-header">
          <span className="tt-challenge-summary-hdr-idx">#</span>
          <span className="tt-challenge-summary-hdr-label">task</span>
          <span className="tt-challenge-summary-hdr-stat">wpm</span>
          <span className="tt-challenge-summary-hdr-stat">acc</span>
          <span className="tt-challenge-summary-hdr-stat">score</span>
          <span className="tt-challenge-summary-hdr-stat" style={{width:50,textAlign:"center"}}>status</span>
        </div>
        {level.tasks.map((task, ti) => {
          const result = results.find(r => r.taskIndex === ti);
          const passed = result && checkPass(result, task.pass);
          return (
            <div key={ti} className={"tt-challenge-summary-row" + (result && !passed ? " failed" : "")}>
              <span className="tt-challenge-summary-row-idx">{ti + 1}</span>
              <span className="tt-challenge-summary-row-label">{task.label}</span>
              <span className="tt-challenge-summary-row-stat">{result ? result.wpm : "-"}</span>
              <span className="tt-challenge-summary-row-stat">{result ? `${result.accuracy}%` : "-"}</span>
              <span className="tt-challenge-summary-row-stat accent">{result ? result.score : "-"}</span>
              <span className="tt-challenge-summary-row-stat" style={{width:50,textAlign:"center"}}>
                {result ? (passed ? <Check size={13} color="var(--success)" /> : <span style={{color:"var(--error)"}}>X</span>) : "-"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ChallengeSummary({ level, levelIndex, results, onRestart, onExit }) {
  const totalScore = useMemo(() => results.reduce((s, r) => s + r.score, 0), [results]);
  const grade = useMemo(() => getGrade(totalScore, levelIndex), [totalScore, levelIndex]);

  return (
    <div className="tt-challenge-summary">
      <div className="tt-challenge-summary-hero">
        <div className="tt-challenge-summary-grade" style={{ color: level.color }}>{grade.letter}</div>
        <div className="tt-challenge-summary-grade-label">{grade.label}</div>
        <div className="tt-challenge-summary-stars">
          {Array.from({ length: 5 }, (_, i) => (
            <Star
              key={i}
              size={22}
              fill={i < grade.stars ? "var(--accent)" : "none"}
              color={i < grade.stars ? "var(--accent)" : "var(--border)"}
            />
          ))}
        </div>
        <div className="tt-challenge-summary-score">
          {totalScore} <span>pts</span>
        </div>
        <div className="tt-challenge-summary-level-name">
          Level {level.id} &mdash; {level.name}
        </div>
      </div>

      <div className="tt-challenge-summary-table">
        <div className="tt-challenge-summary-table-header">
          <span className="tt-challenge-summary-hdr-idx">#</span>
          <span className="tt-challenge-summary-hdr-label">task</span>
          <span className="tt-challenge-summary-hdr-stat">wpm</span>
          <span className="tt-challenge-summary-hdr-stat">acc</span>
          <span className="tt-challenge-summary-hdr-stat">score</span>
          <span className="tt-challenge-summary-hdr-stat" style={{width:50,textAlign:"center"}}></span>
        </div>
        {level.tasks.map((task, ti) => {
          const result = results.find(r => r.taskIndex === ti);
          const passed = result && checkPass(result, task.pass);
          return (
            <div key={ti} className={"tt-challenge-summary-row" + (result && !passed ? " failed" : "")}>
              <span className="tt-challenge-summary-row-idx">{ti + 1}</span>
              <span className="tt-challenge-summary-row-label">{task.label}</span>
              <span className="tt-challenge-summary-row-stat">{result ? result.wpm : "-"}</span>
              <span className="tt-challenge-summary-row-stat">{result ? `${result.accuracy}%` : "-"}</span>
              <span className="tt-challenge-summary-row-stat accent">{result ? result.score : "-"}</span>
              <span className="tt-challenge-summary-row-stat" style={{width:50,textAlign:"center"}}>
                {result ? (passed ? <Check size={13} color="var(--success)" /> : <span style={{color:"var(--error)"}}>X</span>) : "-"}
              </span>
            </div>
          );
        })}
      </div>

      <div className="tt-challenge-summary-actions">
        <button className="tt-btn" onClick={onExit}>
          <RefreshCw size={15} /> free mode
        </button>
        <button className="tt-btn primary" onClick={onRestart}>
          <RefreshCw size={15} /> retry level
        </button>
      </div>
    </div>
  );
}



