import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

function WpmChart({ history, stats, height = 180, gradientId = "wpmFill" }) {
  const chartData = history.length >= 2
    ? history
    : [{ time: 0, wpm: 0 }, { time: Math.max(1, stats.elapsedSec), wpm: stats.netWpm }];

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={chartData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
        <XAxis dataKey="time" tick={{ fill: "var(--text-dim)", fontSize: 11, fontFamily: "JetBrains Mono" }} axisLine={{ stroke: "var(--border)" }} tickLine={false} unit="s" />
        <YAxis tick={{ fill: "var(--text-dim)", fontSize: 11, fontFamily: "JetBrains Mono" }} axisLine={false} tickLine={false} width={40} />
        <Tooltip
          contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 10, fontFamily: "JetBrains Mono", fontSize: 12 }}
          labelStyle={{ color: "var(--text-mid)" }}
          itemStyle={{ color: "var(--accent)" }}
        />
        <Area type="monotone" dataKey="wpm" stroke="var(--accent)" strokeWidth={2.5} fill={`url(#${gradientId})`} dot={false} activeDot={{ r: 4, fill: "var(--accent)" }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default WpmChart;
