export type YD = { rtdT: number; rtsT: number; rtdR: number; rtsR: number; rtdLY: number; rtsLY: number };
export type Span = "mtd" | "ytd" | "fy";
export type Cat = "all" | "rtd" | "rts";

/**
 * Totals of the monthly series for the chosen period.
 * MTD = the selected month; YTD = January to the selected month;
 * Full Year = the target of all twelve months against realisation to date.
 * Last year is always summed over the same months as the realisation.
 */
export function sumSpan(yd: YD[], month: number, span: Span, cat: Cat) {
  const out = { real: 0, target: 0, ly: 0, rtd: 0, rts: 0 };
  yd.forEach((d, i) => {
    const inReal = span === "mtd" ? i === month : i <= month;
    const inTarget = span === "fy" ? true : inReal;
    const pick = (a: number, b: number) => (cat === "rtd" ? a : cat === "rts" ? b : a + b);
    if (inTarget) out.target += pick(d.rtdT, d.rtsT);
    if (inReal) { out.real += pick(d.rtdR, d.rtsR); out.ly += pick(d.rtdLY, d.rtsLY); out.rtd += d.rtdR; out.rts += d.rtsR; }
  });
  return out;
}
