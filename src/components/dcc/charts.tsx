import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { rpFull } from "@/lib/format";

export interface MonthRow { month: string; target: number; real: number | null; ach: number | null }
const axis = (v: number) => (v >= 1e9 ? `${(v / 1e9).toFixed(1)} M` : `${Math.round(v / 1e6)} Jt`);

function Series({ rows, show, size, fixed, animate }: { rows: MonthRow[]; show: number; size: number; fixed?: { width: number; height: number }; animate: boolean }) {
  return (
    <ComposedChart data={rows} margin={{ left: 0, right: 0, top: 10 }} {...fixed}>
      <CartesianGrid stroke="var(--border)" vertical={false} />
      <XAxis dataKey="month" stroke="var(--muted-foreground)" tickLine={false} axisLine={false} fontSize={size} />
      <YAxis yAxisId="v" stroke="var(--muted-foreground)" tickLine={false} axisLine={false} fontSize={size - 1} tickFormatter={axis} width={size * 4.6} />
      <YAxis yAxisId="p" orientation="right" stroke="var(--muted-foreground)" tickLine={false} axisLine={false} fontSize={size - 1} unit="%" width={size * 4} domain={[0, 130]} />
      {!fixed && <Tooltip cursor={{ fill: "var(--surface)" }} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6 }} formatter={(v: number, n: string) => (n === "% Ach" ? `${v}%` : rpFull(v))} />}
      <Legend wrapperStyle={{ fontSize: size }} />
      <Bar yAxisId="v" dataKey="target" name="Target" fill="var(--chart-2)" radius={[3, 3, 0, 0]} maxBarSize={fixed ? 44 : 22} isAnimationActive={animate} />
      {show >= 2 && <Bar yAxisId="v" dataKey="real" name="Realisasi" fill="var(--chart-1)" radius={[3, 3, 0, 0]} maxBarSize={fixed ? 44 : 22} isAnimationActive={animate} />}
      {show >= 3 && <Line yAxisId="p" dataKey="ach" name="% Ach" stroke="var(--chart-4)" strokeWidth={fixed ? 4 : 2.5} dot={{ r: fixed ? 6 : 4, fill: "var(--chart-4)" }} connectNulls={false} isAnimationActive={animate} />}
    </ComposedChart>
  );
}

/** Monthly target vs realisation. `show`: 1 = target, 2 = + realisation, 3 = + % achievement. */
export function TrendChart({ rows, show = 3 }: { rows: MonthRow[]; show?: number }) {
  return <div className="h-72 sm:h-80"><ResponsiveContainer width="100%" height="100%"><Series rows={rows} show={show} size={12} animate /></ResponsiveContainer></div>;
}
/** Fixed-size version for the 1600 x 900 presentation canvas. */
export function SlideTrend({ rows, show, width, height, animate }: { rows: MonthRow[]; show: number; width: number; height: number; animate: boolean }) {
  return <Series rows={rows} show={show} size={20} fixed={{ width, height }} animate={animate} />;
}
