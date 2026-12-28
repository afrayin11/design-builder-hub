import { useCallback, useEffect, useState } from "react";
import { MOCK_BDP } from "@/lib/stock-calc";

/** BDP and manual price per SKU typed by the user, kept in this browser. */
export function useStockInputs() {
  const [bdp, setBdp] = useState<Record<string, number>>({});
  // distributor purchase price per CTN typed by the user; empty = price from the stock file
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try { const d = JSON.parse(localStorage.getItem("sosro-bdp") || "null"); setBdp(d ?? MOCK_BDP); } catch { setBdp(MOCK_BDP); }
    try { const d = JSON.parse(localStorage.getItem("sosro-stock-prices") || "null"); if (d && typeof d === "object") setPrices(d); } catch { /* keep empty */ }
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) localStorage.setItem("sosro-stock-prices", JSON.stringify(prices)); }, [prices, loaded]);
  useEffect(() => { if (loaded) localStorage.setItem("sosro-bdp", JSON.stringify(bdp)); }, [bdp, loaded]);
  const commitPrice = useCallback((code: string, v: number) => setPrices((p) => { if ((p[code] ?? 0) === v) return p; const next = { ...p }; if (v) next[code] = v; else delete next[code]; return next; }), []);
  const commitBdp = useCallback((code: string, v: number) => setBdp((p) => ((p[code] ?? 0) === v ? p : { ...p, [code]: v })), []);
  return { bdp, prices, commitBdp, commitPrice };
}
export type StockInputs = ReturnType<typeof useStockInputs>;
