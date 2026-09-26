import { useCallback, useEffect, useMemo, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { ArrowLeft, BarChart3, Clock, RefreshCw, Target, TrendingUp, Trophy, Zap } from "lucide-react";
import { neon, isBackendUnavailable } from "./neon";
import "./StatsDashboard.css";

function fmtDuration(sec) {
  if (sec % 60 === 0) return `${sec / 60}m`;
  return `${sec}s`;
}

function fmtTime(iso) {
  const d = new Date(iso);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd} ${hh}:${mi}`;
}

function StatsDashboard({ user, onBack }) {
  const [results, setResults] = useState(null);
  const [error, setError] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const load = useCallback(() => {
    setResults(null);
    setError(false);
    setUnavailable(false);
    neon
      .from("results")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          console.error("Failed to load stats:", error);
          // Distinguish "the server is asleep" from "your query was rejected" --
          // a cold start or outage should not read as a broken account.
          if (isBackendUnavailable(error)) setUnavailable(true);
          else setError(true);
        } else {
          setResults(data ?? []);
        }
      });
  }, [user.id]);

  useEffect(load, [load]);

  if (unavailable) {
    return (
      <div className="sd-root">
        <div className="sd-header">
          <div className="sd-title"><BarChart3 size={18} /> your stats</div>
          <button className="tt-btn" onClick={onBack}><ArrowLeft size={15} /> free mode</button>
        </div>
        <div className="sd-empty">
          <RefreshCw size={42} className="sd-empty-icon" />
          <div className="sd-empty-title">Server waking up</div>
          <div className="sd-empty-text">
            The database is starting up and briefly refused the request. Your saved results are
            safe. Try again in a few seconds.
          </div>
          <button className="tt-btn primary" onClick={load}>
            <RefreshCw size={15} /> retry
          </button>
        </div>
      </div>
    );
  }

  const stats = useMemo(() => {
    if (!results || results.length === 0) return null;
    const total = results.length;
    const avgWpm = Math.round(results.reduce((s, r) => s + r.wpm, 0) / total);
    const avgAcc = Math.round(results.reduce((s, r) => s + r.accuracy, 0) / total);
    const bestOverall = results.reduce((b, r) => (r.wpm > b.wpm ? r : b), results[0]);

    const bestByMode = {};
    const bestByDuration = {};
    for (const r of results) {
      if (!bestByMode[r.mode] || r.wpm > bestByMode[r.mode].wpm) bestByMode[r.mode] = r;
      if (!bestByDuration[r.duration] || r.wpm > bestByDuration[r.duration].wpm) bestByDuration[r.duration] = r;
    }

    const trend = results.slice(-30).map((r, i) => ({ idx: i + 1, wpm: r.wpm }));
    const recent = [...results].reverse().slice(0, 10);
    return { total, avgWpm, avgAcc, bestOverall, bestByMode, bestByDuration, trend, recent };
  }, [results]);

  if (error) {
    return (
      <div className="sd-root">
        <div className="sd-error">Couldn&apos;t load your stats. Please try again.</div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="sd-root">
        <div className="sd-header">
          <div className="sd-title"><BarChart3 size={18} /> your stats</div>
          <button className="tt-btn" onClick={onBack}><ArrowLeft size={15} /> free mode</button>
        </div>
        <div className="sd-empty">
          <BarChart3 size={42} className="sd-empty-icon" />
          <div className="sd-empty-title">No stats yet</div>
          <div className="sd-empty-text">Complete a few typing tests and your progress will show up here.</div>
          <button className="tt-btn primary" onClick={onBack}>start typing</button>
        </div>
      </div>
    );
  }

  const modeRows = Object.entries(stats.bestByMode).sort((a, b) => a[0].localeCompare(b[0]));
  const durationRows = Object.entries(stats.bestByDuration).sort((a, b) => a[1].duration - b[1].duration);

  return (
    <div className="sd-root">
      <div className="sd-header">
        <div className="sd-title"><BarChart3 size={18} /> your stats</div>
        <button className="tt-btn" onClick={onBack}><ArrowLeft size={15} /> free mode</button>
      </div>

      <div className="sd-cards">
        <div className="sd-card">
          <div className="sd-card-icon"><BarChart3 size={16} /></div>
          <div>
            <div className="sd-card-val">{stats.total}</div>
            <div className="sd-card-label">tests typed</div>
          </div>
        </div>
        <div className="sd-card">
          <div className="sd-card-icon"><Zap size={16} /></div>
          <div>
            <div className="sd-card-val">{stats.avgWpm}</div>
            <div className="sd-card-label">avg wpm</div>
          </div>
        </div>
        <div className="sd-card">
          <div className="sd-card-icon"><Target size={16} /></div>
          <div>
            <div className="sd-card-val">{stats.avgAcc}%</div>
            <div className="sd-card-label">avg accuracy</div>
          </div>
        </div>
        <div className="sd-card">
          <div className="sd-card-icon"><Trophy size={16} /></div>
          <div>
            <div className="sd-card-val accent">{stats.bestOverall.wpm}</div>
            <div className="sd-card-label">best wpm</div>
          </div>
        </div>
      </div>

      <div className="sd-card sd-chart-card">
        <div className="sd-chart-title"><TrendingUp size={13} /> wpm trend</div>
        <ResponsiveContainer width="100%" height={190}>
          <AreaChart data={stats.trend} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="sdWpmFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
            <XAxis dataKey="idx" tick={{ fill: "var(--text-dim)", fontSize: 11, fontFamily: "JetBrains Mono" }} axisLine={{ stroke: "var(--border)" }} tickLine={false} />
            <YAxis tick={{ fill: "var(--text-dim)", fontSize: 11, fontFamily: "JetBrains Mono" }} axisLine={false} tickLine={false} width={40} />
            <Tooltip
              contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 10, fontFamily: "JetBrains Mono", fontSize: 12 }}
              labelStyle={{ color: "var(--text-mid)" }}
              itemStyle={{ color: "var(--accent)" }}
            />
            <Area type="monotone" dataKey="wpm" stroke="var(--accent)" strokeWidth={2.5} fill="url(#sdWpmFill)" dot={false} activeDot={{ r: 4, fill: "var(--accent)" }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="sd-grid">
        <div className="sd-card">
          <div className="sd-table-title"><Zap size={13} /> best by mode</div>
          {modeRows.map(([m, r]) => (
            <div key={m} className="sd-row">
              <span className="sd-row-key">{m}</span>
              <span className="sd-row-val">{r.wpm} <span className="sd-row-unit">wpm</span></span>
              <span className="sd-row-sub">{r.accuracy}%</span>
            </div>
          ))}
        </div>
        <div className="sd-card">
          <div className="sd-table-title"><Clock size={13} /> best by duration</div>
          {durationRows.map(([d, r]) => (
            <div key={d} className="sd-row">
              <span className="sd-row-key">{fmtDuration(r.duration)}</span>
              <span className="sd-row-val">{r.wpm} <span className="sd-row-unit">wpm</span></span>
              <span className="sd-row-sub">{r.accuracy}%</span>
            </div>
          ))}
        </div>
      </div>

      <div className="sd-card">
        <div className="sd-table-title"><Trophy size={13} /> recent tests</div>
        <div className="sd-recent-header">
          <span>time</span><span>mode</span><span>dur</span><span>wpm</span><span>acc</span>
        </div>
        {stats.recent.map((r, i) => (
          <div key={i} className="sd-recent-row">
            <span className="sd-recent-time">{fmtTime(r.created_at)}</span>
            <span className="sd-recent-mode">{r.mode}</span>
            <span className="sd-recent-dur">{fmtDuration(r.duration)}</span>
            <span className="sd-recent-wpm">{r.wpm}</span>
            <span className="sd-recent-acc">{r.accuracy}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default StatsDashboard;
