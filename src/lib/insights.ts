export type Insight = { tone: "good" | "bad" | "info"; text: string };
type In = {
  real: number; target: number; ly: number; rtd: number;
  period: string; prevYear: number;
  outlets: { name: string; value: number }[];
  fmt: (v: number) => string;
};
const p1 = (v: number) => `${(v * 100).toFixed(1)}%`;

/** Dynamic summary bullets for the active filters (presentation talking points). */
export function buildInsights({ real, target, ly, rtd, period, prevYear, outlets, fmt }: In): Insight[] {
  const out: Insight[] = [];
  if (real <= 0) return [{ tone: "info", text: `Belum ada realisasi untuk ${period} pada filter yang dipilih.` }];
  if (target > 0) {
    const gap = real - target;
    out.push({
      tone: gap >= 0 ? "good" : "bad",
      text: `Pencapaian ${period}: ${p1(real / target)} dari target (${fmt(real)} dari ${fmt(target)}) — ${gap >= 0 ? "surplus" : "defisit"} ${fmt(Math.abs(gap))}.`,
    });
  } else out.push({ tone: "info", text: `Realisasi ${period} ${fmt(real)}; target untuk filter ini belum diisi.` });
  if (ly > 0) {
    const g = real / ly - 1;
    out.push({ tone: g >= 0 ? "good" : "bad", text: `Realisasi ${g >= 0 ? "tumbuh" : "turun"} ${p1(Math.abs(g))} dibanding periode yang sama ${prevYear} (${fmt(ly)}).` });
  } else out.push({ tone: "info", text: `Data pembanding ${prevYear} untuk periode ini belum tersedia.` });
  const rts = real - rtd, top = rtd >= rts ? "RTD" : "RTS", topVal = Math.max(rtd, rts);
  out.push({ tone: "info", text: `Kontributor terbesar: ${top} dengan ${p1(topVal / real)} dari realisasi (${fmt(topVal)}).` });
  const best = [...outlets].filter((o) => o.value > 0).sort((a, b) => b.value - a.value).slice(0, 2);
  if (best.length) out.push({ tone: "info", text: `Outlet penyumbang terbesar (kumulatif): ${best.map((o) => `${o.name} (${fmt(o.value)})`).join(" dan ")}.` });
  return out;
}
