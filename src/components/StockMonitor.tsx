import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Boxes, ChevronDown, Clock, Package, Search, Truck, Wallet } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { typedInt } from "@/lib/num";
import { RTS_STOCK_GROUPS, STOCK, TARGET_DOI } from "@/lib/sosro-data";
import { catOfGroup, skuDemand, weightedDoi, type StockRow } from "@/lib/stock";
import type { DmsRow } from "@/lib/dms";

type Status = "all" | "kritis" | "waspada" | "aman" | "over";
const statusOf = (d: number): Exclude<Status, "all"> => (d < 15 ? "kritis" : d <= 30 ? "waspada" : d <= 59 ? "aman" : "over");
const STATUS_META = {
  kritis: { label: "🚨 Kritis", cls: "bg-danger/15 text-danger font-bold" },
  waspada: { label: "⚠️ Waspada", cls: "bg-warning/15 text-warning" },
  aman: { label: "✅ Aman", cls: "bg-success/15 text-success" },
  over: { label: "📦 Overstock", cls: "bg-chart-5/15 text-chart-5" },
};
const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;
const n = (v: number) => Math.round(v).toLocaleString("id-ID");
const n1 = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 1 });

// Mock fallback converted to the DMS stock shape
const MOCK: StockRow[] = STOCK.map((s) => {
  const rts = RTS_STOCK_GROUPS.includes(s.group), cat = rts ? "RTS" : catOfGroup(s.group);
  return { code: s.code, name: s.name, group: s.group, pack: s.pack, ctn: s.ctn, pcs: 0, value: s.ctn * s.price, price: s.price, nonSale: false, cat: cat === "LAIN" ? "PET" : cat, macro: rts ? "RTS" : "RTD" };
});
const MOCK_AVG = Object.fromEntries(STOCK.map((s) => [s.code, { a3: s.avg, a6: s.avg * 0.93 }]));
const MOCK_BDP = Object.fromEntries(STOCK.map((s) => [s.code, s.bdp]));

type C = StockRow & { avg: number; b: number; eff: number; doi: number; req: number; /** file price, shown as the hint of the price input */ filePrice: number; manual: number; mergedInto?: string };
// subtotals add up every SKU of the group; DOI alone leaves out SKUs without sales
const sumRow = (list: C[]) => { return {
  ctn: list.reduce((a, s) => a + s.ctn, 0), bdp: list.reduce((a, s) => a + s.b, 0),
  pcs: list.reduce((a, s) => a + s.pcs, 0), avg: list.reduce((a, s) => a + s.avg, 0),
  req: list.reduce((a, s) => a + s.req, 0), val: list.reduce((a, s) => a + s.value, 0),
  doi: weightedDoi(list),
}; };
const doiDays = (d: number | null) => (d == null ? "–" : `${d.toFixed(1)} Hari`);

/** Editable number cell (BDP, Harga / CTN): keeps its text locally; the table recalculates 400 ms after typing stops, or on blur / Enter. */
const NumCell = memo(function NumCell({ code, value, onCommit, label, hint = "0", tone }: { code: string; value: number; onCommit: (code: string, v: number) => void; label: string; hint?: string; tone: "bdp" | "price" }) {
  const show = (v: number) => (v ? v.toLocaleString("id-ID") : "");
  const [txt, setTxt] = useState(show(value));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { setTxt(show(value)); }, [value]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const commit = (s: string) => { if (timer.current) clearTimeout(timer.current); timer.current = null; onCommit(code, Math.max(0, typedInt(s))); };
  return (
    <input aria-label={`${label} ${code}`} inputMode="numeric" value={txt} placeholder={hint}
      onChange={(e) => { const s = show(Math.max(0, typedInt(e.target.value))); setTxt(s); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => commit(s), 400); }}
      onBlur={() => commit(txt)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      className={cn("rounded-md border px-2 py-1 text-right tabular-nums outline-hidden", tone === "bdp"
        ? "w-20 border-warning/30 bg-warning/10 text-warning placeholder:text-warning/40 focus:border-warning"
        : "w-28 border-primary/25 bg-primary/5 font-semibold text-primary placeholder:font-normal placeholder:text-muted-foreground focus:border-primary")} />
  );
});

export const StockMonitor = memo(function StockMonitor({ cutoffLabel, stock, dms, search }: { cutoffLabel: string; stock: StockRow[] | null; dms: DmsRow[] | null; search?: string }) {
  const [q, setQ] = useState(search ?? "");
  useEffect(() => { if (search != null) setQ(search); }, [search]);
  const [group, setGroup] = useState<string>("All");
  const [status, setStatus] = useState<Status>("all");
  const [macro, setMacro] = useState<"all" | "RTD" | "RTS">("all");
  const [basis, setBasis] = useState<"a3" | "a6">("a3");
  const [closed, setClosed] = useState<string[]>([]);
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
  const commitPrice = useCallback((code: string, v: number) => setPrices((p) => { if ((p[code] ?? 0) === v) return p; const next = { ...p }; if (v) next[code] = v; else delete next[code]; return next; }), []);
  useEffect(() => { if (loaded) localStorage.setItem("sosro-bdp", JSON.stringify(bdp)); }, [bdp, loaded]);
  const commitBdp = useCallback((code: string, v: number) => setBdp((p) => ((p[code] ?? 0) === v ? p : { ...p, [code]: v })), []);

  const rows = stock ?? MOCK;
  // Daily demand per SKU from sales transactions (last 90 / 180 days), matched by code then name, Fruit Tea 500 ml folded into 450 ml
  const { avg: avgMap, merged } = useMemo(() => (dms ? skuDemand(rows, dms) : { avg: MOCK_AVG, merged: {} as Record<string, string> }), [dms, rows]);

  const calc = useMemo<C[]>(() => rows.map((s) => {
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
  }), [rows, avgMap, merged, basis, bdp, prices]);
  // Everything the table and cards show, recomputed only when stock figures or a filter actually change
  const { groups, items, byGroup, K, total, critical, doiRtd, doiRts } = useMemo(() => {
    const scoped = calc.filter((s) => macro === "all" || s.macro === macro);
    const groups = [...new Set(scoped.map((s) => s.group))], ql = q.toLowerCase();
    const items = scoped.filter((s) =>
      (group === "All" || s.group === group) &&
      (status === "all" || (!s.nonSale && statusOf(s.doi) === status)) &&
      (s.code + " " + s.name).toLowerCase().includes(ql));
    const byGroup = groups.map((g) => { const list = items.filter((s) => s.group === g); return { g, list, t: sumRow(list) }; }).filter((x) => x.list.length);
    return {
      groups, items, byGroup, K: sumRow(scoped), total: sumRow(items),
      critical: scoped.filter((s) => s.avg > 0 && s.doi < 15).length,
      doiRtd: weightedDoi(calc.filter((s) => s.macro === "RTD")), doiRts: weightedDoi(calc.filter((s) => s.macro === "RTS")),
    };
  }, [calc, macro, group, status, q]);
  const nonSaleCount = useMemo(() => calc.filter((s) => s.nonSale).length, [calc]);
  const kpis = [
    { icon: Boxes, label: "Stock On-Hand", v: `${n(K.ctn)} CTN` },
    { icon: Truck, label: "In-Transit / BDP", v: `${n(K.bdp)} CTN` },
    { icon: Wallet, label: "Nilai Inventori", v: `Rp ${(K.val / 1e9).toFixed(2)} M` },
    { icon: Clock, label: "Rata-rata DOI Depo", v: "", sub: [["RTD", doiDays(doiRtd), "text-chart-3"], ["RTS", doiDays(doiRts), "text-warning"]] as const },
    { icon: AlertTriangle, label: "SKU Kritis (DOI < 15)", v: `${critical} SKU`, danger: true },
  ];
  const c = "whitespace-nowrap px-3 py-2.5 text-right tabular-nums";
  const doiTxt = (d: number) => (Number.isFinite(d) ? d.toFixed(1) : "∞");
  const pill = (on: boolean) => cn("rounded-full px-3 py-1.5 text-xs font-semibold", on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground");

  return (
    <div className="space-y-6">
      <div className="flex items-end gap-4">
        <span className="font-display text-4xl font-semibold text-primary"><Package className="h-9 w-9" /></span>
        <div><h2 className="font-display text-xl font-semibold">Monitoring Stok & DOI Depo</h2><p className="text-sm text-muted-foreground">Posisi Stok per Tanggal: <span className="font-semibold text-primary">{cutoffLabel}</span> · target DOI {TARGET_DOI} hari · {stock ? `File stok DMS (${stock.length} SKU)` : "Data contoh"} · AVG {dms ? "dari transaksi DMS" : "contoh"}{nonSaleCount > 0 && ` · ${nonSaleCount} item non-jual (nilai 0) tidak masuk DOI`}</p></div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label} className={cn("glass-card p-4 sm:p-5", k.danger && critical > 0 && "border-danger/40")}>
            <div className="flex items-center gap-2.5">
              <span className={cn("grid h-8 w-8 place-items-center rounded-xl bg-surface", k.danger ? "text-danger" : "text-primary")}><k.icon className="h-4 w-4" /></span>
              <span className="text-sm font-medium text-muted-foreground">{k.label}</span>
            </div>
            {k.sub ? (
              <dl className="mt-3 space-y-1">
                {k.sub.map(([l, v, cls]) => (
                  <div key={l} className="flex items-baseline justify-between gap-2 whitespace-nowrap">
                    <dt className={cn("text-xs font-bold", cls)}>DOI {l}</dt><dd className="font-display text-base font-bold sm:text-xl">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : <p className={cn("mt-4 whitespace-nowrap font-display text-lg font-bold sm:text-2xl", k.danger && critical > 0 && "text-danger")}>{k.v}</p>}
          </div>
        ))}
      </div>

      <div className="glass-card space-y-3 p-5 hover:translate-y-0">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-sm"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode / nama produk (FTC20, Tebs...)" className="pl-8" /></div>
          <div className="flex rounded-full border border-border bg-card p-1">
            {([["all", "Semua Kategori"], ["RTD", "Hanya RTD"], ["RTS", "Hanya RTS"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => { setMacro(k); setGroup("All"); }} className={pill(macro === k)}>{l}</button>
            ))}
          </div>
          <div className="flex rounded-full border border-border bg-card p-1">
            {([["a3", "Basis Demand: AVG 3 Bulan"], ["a6", "Basis Demand: AVG 6 Bulan"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setBasis(k)} className={pill(basis === k)}>{l}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["All", ...groups].map((g) => (
            <button key={g} onClick={() => setGroup(g)} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", group === g ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground hover:text-foreground")}>{g}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([["all", "Semua"], ["kritis", "🚨 Kritis (DOI < 15)"], ["waspada", "⚠️ Waspada (15-30)"], ["aman", "✅ Aman (31-59)"], ["over", "📦 Overstock (> 59)"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setStatus(k)} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", status === k ? "bg-foreground text-background" : "bg-surface text-muted-foreground hover:text-foreground")}>{l}</button>
          ))}
        </div>
      </div>

      <div className="glass-card overflow-hidden hover:translate-y-0">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 z-10 bg-card text-muted-foreground">
              <tr className="border-b border-border">
                <th className="sticky left-0 z-10 bg-card px-3 py-2.5 text-left">Kode</th><th className="px-3 text-left">Nama Produk</th><th className="px-3 text-left">Kemasan</th>
                {["Harga / CTN (edit)", "Stock CTN", "BDP (edit)", "Stock PCS", "Stok Efektif", `AVG/Hari (${basis === "a3" ? "3M" : "6M"})`, "DOI", "Permintaan CTN", "Total Nilai Stok"].map((h) => <th key={h} className={c}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {byGroup.map(({ g, list, t }) => {
                const open = !closed.includes(g);
                return (
                  <Fragment key={g}>
                    <tr className="cursor-pointer bg-surface/70" onClick={() => setClosed(open ? [...closed, g] : closed.filter((x) => x !== g))}>
                      <td colSpan={12} className="px-3 py-2 font-bold uppercase tracking-wider text-primary">
                        <ChevronDown className={cn("mr-1 inline h-3.5 w-3.5 transition-transform", !open && "-rotate-90")} />{g} <span className="font-normal text-muted-foreground">· {list[0]!.macro} · {list[0]!.cat} · {list.length} SKU</span>
                      </td>
                    </tr>
                    {open && list.map((s) => {
                      const st = s.avg ? STATUS_META[statusOf(s.doi)] : null;
                      return (
                        <tr key={s.code} className={cn("border-t border-border/60 hover:bg-surface/40", s.nonSale && "text-muted-foreground")}>
                          <td className="sticky left-0 bg-card px-3 py-2.5 font-mono font-semibold">{s.code}</td>
                          <td className="whitespace-nowrap px-3">{s.name}{s.nonSale && <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold uppercase">Non-jual</span>}</td>
                          <td className="whitespace-nowrap px-3 text-muted-foreground">{s.pack}</td>
                          <td className="bg-primary/5 px-1.5 py-1 text-right">
                            <NumCell code={s.code} value={s.manual} onCommit={commitPrice} label="Harga per CTN" hint={s.filePrice ? n(s.filePrice) : "isi harga"} tone="price" />
                          </td>
                          <td className={c}>{n1(s.ctn)}</td>
                          <td className="bg-warning/10 px-1.5 py-1">
                            <NumCell code={s.code} value={s.b} onCommit={commitBdp} label="BDP" tone="bdp" />
                          </td>
                          <td className={c}>{n(s.pcs)}</td>
                          <td className={cn(c, "font-semibold")}>{n1(s.eff)}</td>
                          <td className={c}>{n1(s.avg)}</td>
                          <td className={c}>{st ? <span className={cn("rounded-full px-2 py-0.5", st.cls)}>{doiTxt(s.doi)} · {st.label}</span> : <span className="text-muted-foreground">{s.nonSale ? "non-jual" : s.mergedInto ? `digabung ke ${s.mergedInto}` : "tidak ada penjualan"}</span>}</td>
                          <td className={cn(c, s.req > 0 && "font-semibold text-primary")}>{s.req ? n(s.req) : "–"}</td>
                          <td className={c}>{rp(s.value)}</td>
                        </tr>
                      );
                    })}
                    <tr className="border-t border-border bg-surface/30 font-semibold">
                      <td colSpan={4} className="px-3 py-2 text-muted-foreground">Subtotal {g}</td>
                      <td className={c}>{n(t.ctn)}</td><td className={cn(c, "bg-warning/10 text-warning")}>{n(t.bdp)}</td><td className={c}>{n(t.pcs)}</td><td className={c}>{n(t.ctn + t.bdp)}</td>
                      <td className={c}>{n1(t.avg)}</td><td className={c}>{t.doi != null ? t.doi.toFixed(1) : "–"}</td><td className={c}>{n(t.req)}</td><td className={c}>{rp(t.val)}</td>
                    </tr>
                  </Fragment>
                );
              })}
              {!items.length && <tr><td colSpan={12} className="py-10 text-center text-muted-foreground">Tidak ada produk yang cocok.</td></tr>}
            </tbody>
            <tfoot className="sticky bottom-0 bg-primary text-primary-foreground">
              <tr className="font-bold">
                <td colSpan={4} className="px-3 py-2.5">GRAND TOTAL</td>
                <td className={c}>{n(total.ctn)}</td><td className={c}>{n(total.bdp)}</td><td className={c}>{n(total.pcs)}</td><td className={c}>{n(total.ctn + total.bdp)}</td><td className={c}>{n1(total.avg)}</td>
                <td className={c}>{total.doi != null ? total.doi.toFixed(1) : "–"}</td><td className={c}>{n(total.req)}</td><td className={c}>{rp(total.val)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
});
