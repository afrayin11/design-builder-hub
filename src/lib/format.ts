/** Compact Rupiah for KPIs: T = triliun, M = miliar, Jt = juta. */
export const fmt = (v: number) => {
  const a = Math.abs(v), s = v < 0 ? "-" : "";
  if (a >= 1e12) return `${s}Rp ${(a / 1e12).toFixed(2)} T`;
  if (a >= 1e9) return `${s}Rp ${(a / 1e9).toFixed(2)} M`;
  if (a >= 1e6) return `${s}Rp ${Math.round(a / 1e6)} Jt`;
  return `${s}Rp ${Math.round(a).toLocaleString("id-ID")}`;
};
export const rpFull = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;
export const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
export const signed = (v: number) => `${v >= 0 ? "+" : ""}${pct(v)}`;
