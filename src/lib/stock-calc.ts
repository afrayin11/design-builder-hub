import { RTS_STOCK_GROUPS, STOCK, TARGET_DOI } from "@/lib/sosro-data";
import { catOfGroup, weightedDoi, type Demand, type StockRow } from "@/lib/stock";

export type StockStatus = "kritis" | "waspada" | "aman" | "over";
export const statusOf = (d: number): StockStatus => (d < 15 ? "kritis" : d <= 30 ? "waspada" : d <= 59 ? "aman" : "over");

// Example data converted to the DMS stock shape
export const MOCK_STOCK: StockRow[] = STOCK.map((s) => {
  const rts = RTS_STOCK_GROUPS.includes(s.group), cat = rts ? "RTS" : catOfGroup(s.group);
  return { code: s.code, name: s.name, group: s.group, pack: s.pack, ctn: s.ctn, pcs: 0, value: s.ctn * s.price, price: s.price, nonSale: false, cat: cat === "LAIN" ? "PET" : cat, macro: rts ? "RTS" : "RTD" };
});
export const MOCK_AVG: Record<string, Demand> = Object.fromEntries(STOCK.map((s) => [s.code, { a3: s.avg, a6: s.avg * 0.93 }]));
export const MOCK_BDP: Record<string, number> = Object.fromEntries(STOCK.map((s) => [s.code, s.bdp]));

export type StockCalc = StockRow & { avg: number; b: number; eff: number; doi: number; req: number; /** file price, shown as the hint of the price input */ filePrice: number; manual: number; mergedInto?: string };

export function calcStock(rows: StockRow[], avgMap: Record<string, Demand>, merged: Record<string, string>, basis: "a3" | "a6", bdp: Record<string, number>, prices: Record<string, number>): StockCalc[] {
  return rows.map((s) => {
    const d = avgMap[s.code], sells = !!d && (d.a3 > 0 || d.a6 > 0);
    // a product that sells is never a non-sale item, whatever the file value says
    const nonSale = s.nonSale && !sells;
    const avg = nonSale ? 0 : (d?.[basis] ?? 0), b = bdp[s.code] ?? 0, eff = s.ctn + b;
    const doi = avg ? eff / avg : eff ? Infinity : 0;
    const req = avg ? Math.max(0, Math.round((TARGET_DOI - doi) * avg)) : 0;
    // manual price: value = effective stock x price; otherwise the value stated in the file
    const manual = prices[s.code] ?? 0;
    const into = merged[s.code];
    return { ...s, nonSale, avg, b, eff, doi, req, filePrice: s.price, manual, price: manual || s.price, value: manual ? eff * manual : s.value, ...(into ? { mergedInto: into } : {}) };
  });
}
// subtotals add up every SKU of the group; DOI alone leaves out SKUs without sales
export const sumRow = (list: StockCalc[]) => ({
  ctn: list.reduce((a, s) => a + s.ctn, 0), bdp: list.reduce((a, s) => a + s.b, 0),
  pcs: list.reduce((a, s) => a + s.pcs, 0), avg: list.reduce((a, s) => a + s.avg, 0),
  req: list.reduce((a, s) => a + s.req, 0), val: list.reduce((a, s) => a + s.value, 0),
  doi: weightedDoi(list),
});

export interface StockSku { code: string; name: string; doi: number; value: number }
/** Depot-wide stock health, from the same per-SKU figures as the stock table. */
export function stockSummary(calc: StockCalc[]) {
  const selling = calc.filter((s) => s.avg > 0);
  const pick = (s: StockCalc): StockSku => ({ code: s.code, name: s.name, doi: s.doi, value: s.value });
  const critical = selling.filter((s) => statusOf(s.doi) === "kritis").sort((a, b) => a.doi - b.doi);
  const over = selling.filter((s) => statusOf(s.doi) === "over").sort((a, b) => b.value - a.value);
  const K = sumRow(calc);
  return {
    sku: calc.length, ctn: K.ctn, bdp: K.bdp, val: K.val,
    doiRtd: weightedDoi(calc.filter((s) => s.macro === "RTD")), doiRts: weightedDoi(calc.filter((s) => s.macro === "RTS")),
    criticalN: critical.length, overN: over.length, watchN: selling.filter((s) => statusOf(s.doi) === "waspada").length, safeN: selling.filter((s) => statusOf(s.doi) === "aman").length,
    critical: critical.slice(0, 6).map(pick), over: over.slice(0, 6).map(pick), overValue: over.reduce((a, s) => a + s.value, 0),
  };
}
export type StockSummary = ReturnType<typeof stockSummary>;
