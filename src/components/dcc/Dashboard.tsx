import { permissions } from "@/lib/permissions";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { saveTeamTargets, approveTeamTargets } from "@/lib/team.functions";
import { teamStateOptions } from "@/lib/team.queries";
import { readSource, publishSource, beginSync, failSync } from "@/lib/team-storage";
import { targetPayload } from "@/lib/team-schema";
import { ConfirmChange, type ChangeRequest } from "@/components/dcc/ConfirmChange";
import { AuditHistory } from "@/components/dcc/AuditHistory";
import { ProfileSettings, useProfile } from "@/components/dcc/ProfileSettings";
import { PerspectiveSelection } from "@/components/dcc/PerspectiveSelection";
import { WorkbookExport, type ExportTable } from "@/components/dcc/WorkbookExport";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BarChart3, Bell, CalendarClock, ChevronDown, Gauge, Info, Link2, PieChart as PieIcon, Presentation as PresentationIcon,
  RotateCcw, Search, SlidersHorizontal, Table2, Target, Users,
} from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { StockMonitor } from "@/components/StockMonitor";
import { MobileNav, NAV, Sidebar } from "@/components/dcc/Shell";
import { Empty, Meter, Panel, Seg, Stat, StatusTag, type Tone } from "@/components/dcc/ui";
import { TrendChart } from "@/components/dcc/charts";
import { AlertCard, AlertsModule, ChannelTable, DataStatus, RankList, ReportModule, SalesModule, type ChannelRow, type RepRow, type SourceStatus } from "@/components/dcc/modules";
import { Presentation, PrepDialog, stamp, type SlideId, type Snapshot } from "@/components/dcc/presentation";
import { PACKAGING, type Period, CHANNELS, CLOSED_MONTHS, MONTHS, MONTHS_ID, YEARS, CATEGORY_MAP, type PackCat, OUTLETS, REPS, TOTAL_WEIGHT, monthly, type Channel, type Rep } from "@/lib/sosro-data";
import { loadStock, skuDemand, type StockRow } from "@/lib/stock";
import { calcStock, stockSummary } from "@/lib/stock-calc";
import { useStockInputs } from "@/hooks/use-stock-inputs";
import { buildInsights } from "@/lib/insights";
import { buildAlerts } from "@/lib/alerts";
import { fetchDms, parseDms, loadSummary, mergeParts, type DmsRow } from "@/lib/dms";
import { loadTargets } from "@/lib/targets";
import { typedInt } from "@/lib/num";
import { fmt, pct, rpFull, signed } from "@/lib/format";
import { sumSpan, type Cat, type Span, type YD } from "@/lib/period";
import { ROLES, type ModId, type Role } from "@/lib/dcc";
import { downloadCsv } from "@/lib/download";
type PackRow = (typeof PACKAGING)[number];
type Outlet = { name: string; channel?: string | undefined; value: number; ly?: number };

const cleanNum = typedInt;
const CHART_COLORS = ["var(--chart-1)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-2)", "var(--muted-foreground)"];
type Tg = { rtd: number; rts: number }[];
type MA = { rtdR: number; rtsR: number; rtdLY: number; rtsLY: number };
const zeroMA = (): MA[] => Array.from({ length: 12 }, () => ({ rtdR: 0, rtsR: 0, rtdLY: 0, rtsLY: 0 }));
const DEFAULT_TARGETS = () => monthly.map(() => ({ rtd: 0, rts: 0 }));

/**
 * Monthly target / realisation / last year for one scope (the depot or one salesman).
 * `a` = sums from the DMS rows; undefined = example data. Months after the selected one have no realisation;
 * a month still running has its target scaled to the cut-off day.
 */
function buildYd(a: MA[] | undefined, tg: Tg, year: number, month: number, frac: number): YD[] {
  return monthly.map((m, i) => {
    const x = a?.[i];
    const base = year === 2026
      ? { rtdT: tg[i]!.rtd, rtsT: tg[i]!.rts, rtdR: x ? x.rtdR : m.rtdReal, rtsR: x ? x.rtsR : m.rtsReal, rtdLY: x ? x.rtdLY : m.rtdLY, rtsLY: x ? x.rtsLY : m.rtsLY }
      : x ? { rtdT: x.rtdLY * 1.05, rtsT: x.rtsLY * 1.05, rtdR: x.rtdR, rtsR: x.rtsR, rtdLY: x.rtdLY, rtsLY: x.rtsLY }
      : { rtdT: m.rtdLY * 1.05, rtsT: m.rtsLY * 1.05, rtdR: m.rtdLY, rtsR: m.rtsLY, rtdLY: m.rtdLY * 0.92, rtsLY: m.rtsLY * 0.92 };
    if (i > month) return { ...base, rtdR: 0, rtsR: 0 };
    if (i === month && frac < 1) {
      if (x) return { ...base, rtdT: base.rtdT * frac, rtsT: base.rtsT * frac };
      return { rtdT: base.rtdT * frac, rtsT: base.rtsT * frac, rtdR: base.rtdR * frac, rtsR: base.rtsR * frac, rtdLY: base.rtdLY * frac, rtsLY: base.rtsLY * frac };
    }
    return base;
  });
}

/** Packaging table figures for MTD or YTD ("yoy" reads the YTD figures). */
function calcPack(SRC: PackRow[], period: Period, factor: number, mScale: number, yScale: number) {
  const rows = SRC.map((p) => {
    const sc = period === "mtd" ? mScale : yScale;
    const vol = (period === "mtd" ? p.mtdVol : p.ytdVol) * factor * sc;
    const val = (period === "mtd" ? p.mtdVal : p.ytdVal) * factor * sc;
    const lyv = period === "mtd" ? p.lyMtdVal : p.lyYtdVal;
    const gwt = lyv ? (period === "mtd" ? p.mtdVal : p.ytdVal) / lyv - 1 : 0;
    return { ...p, vol, val, gwt, lyv };
  });
  const total = rows.reduce((a, r) => a + r.val, 0) || 1;
  const totalVol = rows.reduce((a, r) => a + r.vol, 0);
  const lyTotal = SRC.reduce((a, p) => a + (period === "mtd" ? p.lyMtdVal * mScale : p.lyYtdVal * yScale), 0) * factor || 1;
  return { rows, total, totalVol, lyTotal };
}

const SPANS = [["mtd", "MTD"], ["ytd", "YTD"], ["fy", "Full Year"]] as const;
const CATS = [["all", "Semua"], ["rtd", "RTD"], ["rts", "RTS"]] as const;
const SOURCE_NAMES = ["Penjualan baseline (tahun lalu)", "Realisasi tahun berjalan", "Target 2026", "Stok depo"];
type Meta = { at: string; count: number } | null;

export function Dashboard() {
  const navigate = useNavigate(), cache = useQueryClient();
  const { data: team } = useSuspenseQuery(teamStateOptions());
  const profile = useProfile(team.user.id);
  const [perspective, setPerspective] = useState<Role | null>(null);
  const [choosingPerspective, setChoosingPerspective] = useState(true);
  const role: Role = perspective ?? team.role ?? "sm", canEdit = permissions(team.role,team.admin).writeData;
  const saveTg = useServerFn(saveTeamTargets), approveTg = useServerFn(approveTeamTargets);
  const approval = useMutation({ mutationFn: approveTg, onSuccess: () => { void cache.invalidateQueries({ queryKey: ["dcc-team-state"] }); } });
  const targetSave = useMutation({ mutationFn: saveTg, onSuccess: () => { void cache.invalidateQueries({ queryKey: ["dcc-team-state"] }); } });
  const [targetDirty, setTargetDirty] = useState(false);
  const [targetVersion, setTargetVersion] = useState(team.targets?.version ?? 0);
  const [confirmation, setConfirmation] = useState<ChangeRequest | null>(null);
  const [dataError, setDataError] = useState("");
  const [reload, setReload] = useState(0);
  const [legacy, setLegacy] = useState(false);
  const [importMsg, setImportMsg] = useState("");
  const logout = async () => { await cache.cancelQueries(); cache.clear(); await supabase.auth.signOut(); await navigate({ to: "/", replace: true }); };
  const [selected, setSelected] = useState<string[]>(REPS.map((r) => r.id));
  const [channel, setChannel] = useState<Channel | "All">("All");
  const [cat, setCat] = useState<Cat>("all");
  const [span, setSpan] = useState<Span>("mtd");
  const [targetAdj, setTargetAdj] = useState(100);
  const [mod, setMod] = useState<ModId>("overview");
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(9);
  const [cutoff, setCutoff] = useState<"full" | "daily">("daily");
  const [today, setToday] = useState(4);
  const [targetMode, setTargetMode] = useState<"link" | "manual">("manual");
  const [targets, setTargets] = useState<Tg>(DEFAULT_TARGETS);
  const [scoped, setScoped] = useState<Record<string, Tg>>({});
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState("");
  const [printing, setPrinting] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [prepOpen, setPrepOpen] = useState(false);
  const [deck, setDeck] = useState<Snapshot | null>(null);
  const [sheets, setSheets] = useState<string[]>(["", "", "", ""]);
  const [dmsParts, setDmsParts] = useState<(DmsRow[] | null)[]>([null, null]);
  const partsRef = useRef(dmsParts);
  const [syncMsg, setSyncMsg] = useState<string[]>(["", "", "", ""]);
  const [meta, setMeta] = useState<Meta[]>([null, null, null, null]);
  const [stock, setStock] = useState<StockRow[] | null>(null);
  const stockInputs = useStockInputs(canEdit, !stock, !!team.role);
  // a month present in the second source is never counted from the first one as well
  const dms = useMemo(() => mergeParts(dmsParts[0] ?? null, dmsParts[1] ?? null), [dmsParts]);
  // exactly the 7 salesman groups: every DMS name is normalized into one of them
  const reps: Rep[] = REPS;
  const mark = (i: number, count: number) => setMeta((m) => m.map((x, j) => (j === i ? { at: new Date().toISOString(), count } : x)));
  const runSync = async (i: number, src: string | File, reason: string, expected: string | null, expectedTarget: number) => {
    if (!canEdit) return;
    setSyncMsg((s) => s.map((x, j) => (j === i ? "Sinkronisasi..." : x)));
    let operation: string | null = null;
    try {
      operation = await beginSync(i, typeof src === "string" ? src : "", typeof src === "string" ? "Google Sheets" : src.name, expected);
      if (i === 3) {
        const st = await loadStock(src);
        await publishSource(operation, st);
        setStock(st); mark(i, st.length);
        setSyncMsg((s) => s.map((x, j) => (j === i ? `✓ ${st.length} SKU stok disimpan untuk tim` : x)));
      } else if (i === 2) {
        if (typeof src !== "string") return;
        const { rtd, rts } = await loadTargets(src);
        const tg = rtd.total.map((v, m) => ({ rtd: Math.round(v), rts: Math.round(rts.total[m] ?? 0) }));
        const ids = [...new Set([...Object.keys(rtd.by), ...Object.keys(rts.by)])];
        const next: Record<string, Tg> = {};
        for (const id of ids) next[id] = Array.from({ length: 12 }, (_, m) => ({ rtd: Math.round(rtd.by[id]?.[m] ?? 0), rts: Math.round(rts.by[id]?.[m] ?? 0) }));
        const saved = await targetSave.mutateAsync({ data: { targets: tg, scoped: next, adjustment: targetAdj, source_url: src, mode: "link", expected: expectedTarget, reason, sync_id: operation } });
        setTargetVersion(saved.version);
        setTargets(tg); setScoped(next); setTargetDirty(false); mark(i, ids.length);
        const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
        setSyncMsg((s) => s.map((x, j) => (j === i ? `✓ ${ids.length} salesman & Total Depo target 2026 dimuat · RTD ${rpFull(sum(rtd.total))} · RTS ${rpFull(sum(rts.total))}` : x)));
      } else if (i === 0 || i === 1) {
        const rows = typeof src === "string" ? await fetchDms(src) : await parseDms(src);
        await publishSource(operation, rows);
        const n = partsRef.current.map((x, j) => (j === i ? rows : x));
        partsRef.current = n; setDmsParts(n); mark(i, rows.length);
        setSyncMsg((s) => s.map((x, j) => (j === i ? `✓ ${rows.length.toLocaleString("id-ID")} baris disimpan untuk tim` : x)));
      }
      await cache.invalidateQueries({ queryKey: ["dcc-team-state"] });
    } catch (e) {
      if (operation) await failSync(operation, (e as Error).message).catch(() => {});
      setSyncMsg((s) => s.map((x, j) => (j === i ? `✗ ${(e as Error).message}` : x)));
    }
    void cache.invalidateQueries({ queryKey: ["dcc-audit"] });
  };
  const loadSheet = (i: number, src: string | File) => {
    if (!canEdit) return;
    const expected = team.sources.find((s) => s.slot === i)?.import_id ?? null;
    const expectedTarget = targetVersion;
    setConfirmation({ title: i === 2 ? "Sync target" : "Sync data", needsReason: i === 2,
      description: `${SOURCE_NAMES[i]} · ${typeof src === "string" ? src : src.name}. Hasil valid akan menggantikan sumber resmi untuk seluruh tim.`,
      run: (reason) => runSync(i, src, reason, expected, expectedTarget),
    });
  };

  // Filters are temporary UI state. Old per-browser business data is never loaded as the team's current data.
  useEffect(() => {
    try {
      setLegacy(!!localStorage.getItem("sosro-settings") || !!localStorage.getItem("sosro_aggregated_sales"));
      const d = JSON.parse(localStorage.getItem("dcc-filters") || "{}");
      if (d.year) setYear(d.year); if (d.month != null) setMonth(d.month);
      if (d.cutoff) setCutoff(d.cutoff); if (d.today) setToday(d.today);
      if (d.selected) setSelected(d.selected); if (d.channel) setChannel(d.channel); if (d.cat) setCat(d.cat); if (d.span) setSpan(d.span);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem("dcc-filters", JSON.stringify({ today, selected, year, month, cutoff, channel, cat, span }));
  }, [loaded, selected, year, month, cutoff, today, channel, cat, span]);

  useEffect(() => {
    if (!team.role) { setLoaded(true); return; }
    const abort = new AbortController();
    setDataError("");
    void (async () => {
      try {
        const parts: (DmsRow[] | null)[] = [null, null], urls = ["", "", "", ""];
        const times: Meta[] = [null, null, null, null];
        let st: StockRow[] | null = null;
        for (const src of team.sources) {
          urls[src.slot] = src.source_url;
          times[src.slot] = { at: src.synced_at, count: src.record_count };
          const rows = await readSource(src, abort.signal);
          if (src.slot === 3) st = rows as StockRow[]; else parts[src.slot] = rows as DmsRow[];
        }
        if (abort.signal.aborted) return;
        partsRef.current = parts; setDmsParts(parts); setStock(st);
        if (team.targets && !targetDirty) {
          const t = targetPayload.parse(team.targets);
          setTargets(t.targets); setScoped(t.scoped); setTargetAdj(t.adjustment); setTargetMode(t.mode); setTargetVersion(team.targets.version);
          urls[2] = t.source_url; times[2] = { at: team.targets.updated_at, count: Object.keys(t.scoped).length };
        }
        setSheets(urls); setMeta(times);
      } catch (e) { if (!abort.signal.aborted) setDataError(`Sumber data tim belum bisa dimuat: ${(e as Error).message}`); }
      finally { if (!abort.signal.aborted) setLoaded(true); }
    })();
    return () => abort.abort();
  }, [team, reload]);

  const saveManual = () => {
    if (!canEdit) return;
    const draft = { targets, scoped, adjustment: targetAdj, source_url: sheets[2] ?? "", mode: targetMode, expected: targetVersion };
    setConfirmation({ title: "perubahan target", needsReason: true, description: `Simpan target resmi versi ${targetVersion + 1} untuk seluruh tim. Nilai sebelumnya tetap tersedia dalam riwayat.`, run: async (reason) => {
      try {
        const saved = await targetSave.mutateAsync({ data: { ...draft, reason, sync_id: null } });
        setTargetVersion(saved.version); setTargetDirty(false); void cache.invalidateQueries({ queryKey: ["dcc-audit"] });
      } catch { /* mutation shows error; no data overwritten */ }
    } });
  };
  // Old browser data is never discarded or automatically copied over official team data.
  const importLegacy = () => {
    if (!canEdit || team.sources.length || team.targets) return;
    setConfirmation({ title: "pemindahan data lama", needsReason: true, description: "Pindahkan ringkasan penjualan dan target lama ke data tim yang masih kosong. Sumber asli di peramban tidak dihapus.", run: async (reason) => {
      let op: string | null = null;
      try {
        const old = JSON.parse(localStorage.getItem("sosro-settings") || "{}");
        const saved = loadSummary();
        if (saved?.length) { op = await beginSync(0, "", "Ringkasan lama (tanpa rincian SKU)", null); await publishSource(op, saved); }
        if (old.targets?.length === 12) {
          const t = targetPayload.parse({ targets: old.targets, scoped: old.scoped ?? {}, adjustment: old.targetAdj || 100, source_url: old.sheets?.[2] ?? "", mode: old.targetMode || "manual" });
          await targetSave.mutateAsync({ data: { ...t, expected: 0, reason, sync_id: null } });
        }
        setImportMsg("✓ Data lama dipindahkan. Sync ulang penjualan untuk rincian SKU dan AVG/Hari stok.");
        await cache.invalidateQueries({ queryKey: ["dcc-team-state"] });
      } catch (e) { if (op) await failSync(op, (e as Error).message).catch(() => {}); setImportMsg("Pemindahan belum lengkap. Data lama masih aman di peramban ini."); }
    } });
  };

  const pickChannel = (c: Channel | "All") => { setChannel(c); setSelected(reps.filter((r) => c === "All" || r.channel === c).map((r) => r.id)); };

  const days = new Date(year, month + 1, 0).getDate();
  const cutDay = cutoff === "full" ? days : Math.min(today, days);
  const frac = cutDay / days;
  const cutLabel = `${cutDay} ${MONTHS[month]} ${year}`;

  // Real DMS aggregation pipeline (null = fall back to example data)
  const agg = useMemo(() => {
    if (!dms) return null;
    const sel = new Set(selected);
    const f = dms.filter((r) => sel.has(r.sales) && (channel === "All" || r.ch === channel));
    const M = zeroMA();
    const S: Record<string, MA[]> = {};
    const cats = Object.keys(CATEGORY_MAP) as PackCat[];
    const P = Object.fromEntries(cats.map((c) => [c, { cat: c, brand: CATEGORY_MAP[c].join(" / "), mtdVol: 0, mtdVal: 0, ytdVol: 0, ytdVal: 0, lyYtdVal: 0, lyMtdVal: 0 }])) as Record<PackCat, PackRow>;
    const cust = new Map<string, Outlet>(), lyCust = new Map<string, number>();
    let ytdTotal = 0, last = 0;
    for (const r of f) {
      const i = r.m - 1;
      if (i < 0 || i > month || (i === month && r.d > cutDay)) continue;
      const cur = r.y === year, ly = r.y === year - 1;
      if (!cur && !ly) continue;
      if (r.only === "c") {
        if (cur) { const o = cust.get(r.cust) ?? { name: r.cust, channel: r.ch, value: 0 }; o.value += r.amt; cust.set(r.cust, o); }
        else lyCust.set(r.cust, (lyCust.get(r.cust) ?? 0) + r.amt);
        continue;
      }
      const m = M[i]!, sm = (S[r.sales] ??= zeroMA())[i]!;
      if (cur) { if (r.rts) { m.rtsR += r.amt; sm.rtsR += r.amt; } else { m.rtdR += r.amt; sm.rtdR += r.amt; } }
      else if (r.rts) { m.rtsLY += r.amt; sm.rtsLY += r.amt; } else { m.rtdLY += r.amt; sm.rtdLY += r.amt; }
      const p = r.cat ? P[r.cat] : null;
      if (p) {
        if (cur) { p.ytdVal += r.amt; p.ytdVol += r.ctn; if (i === month) { p.mtdVal += r.amt; p.mtdVol += r.ctn; } }
        else { p.lyYtdVal += r.amt; if (i === month) p.lyMtdVal += r.amt; }
      }
      if (cur) {
        ytdTotal += r.amt;
        last = Math.max(last, r.m * 100 + r.d);
        if (r.only) continue;
        const o = cust.get(r.cust) ?? { name: r.cust, channel: r.ch, value: 0 };
        o.value += r.amt; cust.set(r.cust, o);
      } else if (!r.only) lyCust.set(r.cust, (lyCust.get(r.cust) ?? 0) + r.amt);
    }
    const outlets = [...cust.values()].sort((a, b) => b.value - a.value).slice(0, 15).map((o) => ({ ...o, ly: lyCust.get(o.name) ?? 0 }));
    return { M, S, pack: cats.map((c) => P[c]), outlets, ytdTotal, last };
  }, [dms, selected, channel, year, month, cutDay]);

  const officialTargets = useMemo(() => team.targets ? targetPayload.parse(team.targets).targets : DEFAULT_TARGETS(), [team.targets]);
  const officialScoped = useMemo(() => team.targets ? targetPayload.parse(team.targets).scoped : {}, [team.targets]);
  const officialAdjustment = team.targets?.adjustment ?? 100;
  const factor = useMemo(() => {
    if (agg) return 1;
    const w = REPS.filter((r) => selected.includes(r.id) && (channel === "All" || r.channel === channel)).reduce((a, r) => a + r.weight, 0);
    return w / TOTAL_WEIGHT;
  }, [selected, channel, agg]);

  // Scoped officialTargets: ALL when every rep selected, else sum per-salesman officialTargets (fallback: weight share of ALL)
  const { effTargets, missingTarget } = useMemo(() => {
    const act = reps.filter((r) => selected.includes(r.id) && (channel === "All" || r.channel === channel));
    if (channel === "All" && act.length === reps.length) return { effTargets: officialTargets, missingTarget: [] as string[] };
    const missing: string[] = [];
    const sum = officialTargets.map(() => ({ rtd: 0, rts: 0 }));
    for (const r of act) {
      const own = officialScoped[r.id];
      const has = own && own.some((t) => t.rtd || t.rts);
      if (!has) missing.push(r.name);
      const w = (REPS.find((x) => x.id === r.id)?.weight ?? 0) / TOTAL_WEIGHT;
      officialTargets.forEach((t, i) => { const o = has ? own![i]! : { rtd: t.rtd * w, rts: t.rts * w }; sum[i]!.rtd += o.rtd; sum[i]!.rts += o.rts; });
    }
    const k = factor || 1; // later multiplied by factor in example mode
    return { effTargets: sum.map((t) => ({ rtd: t.rtd / k, rts: t.rts / k })), missingTarget: missing };
  }, [reps, selected, channel, officialTargets, officialScoped, factor]);

  const yd = useMemo(() => buildYd(agg?.M, effTargets, year, month, frac), [year, month, frac, effTargets, agg]);
  const adj = officialAdjustment / 100;

  const rows = useMemo(() => monthly.map((m, i) => {
    const d = yd[i]!;
    const t = cat === "rtd" ? d.rtdT : cat === "rts" ? d.rtsT : d.rtdT + d.rtsT;
    const r = cat === "rtd" ? d.rtdR : cat === "rts" ? d.rtsR : d.rtdR + d.rtsR;
    const target = t * factor * adj, real = r * factor;
    return { month: m.month, target, real: real || null, ach: real && target ? +(real / target * 100).toFixed(1) : null };
  }), [factor, cat, adj, yd]);

  // Per-salesman series with the same rules as the depot: own target if filled, else the baseline share
  const repRows = useMemo<RepRow[]>(() => reps.filter((r) => selected.includes(r.id) && (channel === "All" || r.channel === channel)).map((r) => {
    const w = r.weight / TOTAL_WEIGHT, own = officialScoped[r.id], has = !!own && own.some((t) => t.rtd || t.rts);
    const k = agg ? 1 : w; // example data: the depot series times the salesman's share
    const tg = officialTargets.map((t, i) => { const o = has ? own![i]! : { rtd: t.rtd * w, rts: t.rts * w }; return { rtd: o.rtd / k, rts: o.rts / k }; });
    const y = buildYd(agg ? agg.S[r.id] ?? zeroMA() : undefined, tg, year, month, frac);
    const s = sumSpan(y, month, span, cat), pick = (a: number, b: number) => (cat === "rtd" ? a : cat === "rts" ? b : a + b);
    return {
      id: r.id, name: r.name, badge: r.badge, channel: r.channel, real: s.real * k, target: s.target * k * adj, ly: s.ly * k,
      months: y.slice(0, month + 1).map((d, i) => ({ month: MONTHS[i]!, target: pick(d.rtdT, d.rtsT) * k * adj, real: pick(d.rtdR, d.rtsR) * k })),
    };
  }), [reps, selected, channel, officialScoped, officialTargets, agg, year, month, frac, span, cat, adj]);
  const channelRows = useMemo<ChannelRow[]>(() => CHANNELS.map((c) => { const l = repRows.filter((r) => r.channel === c); return { name: c, real: l.reduce((a, r) => a + r.real, 0), target: l.reduce((a, r) => a + r.target, 0), n: l.length }; }).filter((c) => c.n), [repRows]);

  const tot = sumSpan(yd, month, span, cat), all = sumSpan(yd, month, span, "all");
  const real = tot.real * factor, target = tot.target * factor * adj, ly = tot.ly * factor;
  const ach = target > 0 ? real / target : null, gap = real - target, growth = ly > 0 ? real / ly - 1 : null;
  const rtdShare = all.real ? all.rtd / all.real : 0;
  // scaling vs reference (Jul 2026 MTD / YTD) for the example brand & pareto data
  const cm = yd[month]!;
  const refM = monthly[CLOSED_MONTHS - 1]!.rtdReal + monthly[CLOSED_MONTHS - 1]!.rtsReal;
  const refY = monthly.slice(0, CLOSED_MONTHS).reduce((a, m) => a + m.rtdReal + m.rtsReal, 0);
  const mScale = (cm.rtdR + cm.rtsR) / refM;
  const yScale = yd.reduce((a, d) => a + d.rtdR + d.rtsR, 0) / refY;
  const perLabel = `${MONTHS_ID[month]} ${year}`;
  const spanLabel = span === "mtd" ? `MTD ${perLabel} (s/d ${cutLabel})` : span === "ytd" ? `YTD Jan–${MONTHS[month]} ${year} (s/d ${cutLabel})` : `Full Year ${year} · realisasi s/d ${cutLabel}`;
  const sample = !agg, bp: Period = span === "mtd" ? "mtd" : "ytd";
  const packArgs = { factor: agg ? 1 : factor, mScale: agg ? 1 : mScale, yScale: agg ? 1 : yScale };
  const pack = calcPack(agg?.pack ?? PACKAGING, bp, packArgs.factor, packArgs.mScale, packArgs.yScale);
  const outlets: Outlet[] = agg ? agg.outlets : OUTLETS.map((o) => ({ name: o.name, channel: o.channel, value: o.value * factor * yScale }));
  const outletTotal = agg ? agg.ytdTotal || 1 : (OUTLETS.reduce((a, o) => a + o.value, 0) / 0.62) * factor * yScale || 1;

  const insights = buildInsights({
    real: all.real * factor, target: all.target * factor * adj, ly: all.ly * factor, rtd: all.rtd * factor, period: spanLabel, prevYear: year - 1, fmt,
    outlets: outlets.map((o) => ({ name: o.name, value: o.value })),
  });

  // Stock health from the same per-SKU figures as the stock table (3-month demand basis)
  const demand = useMemo(() => (dms ? skuDemand(stock ?? [], dms) : { avg: {}, merged: {} as Record<string, string> }), [dms, stock]);
  const stk = useMemo(() => stockSummary(calcStock(stock ?? [], demand.avg, demand.merged, "a3", stockInputs.bdp, stockInputs.prices)), [stock, demand, stockInputs.bdp, stockInputs.prices]);
  const alerts = buildAlerts({
    sample, stockSample: !stock, period: spanLabel, prevYear: year - 1, fmt, real, target, ly,
    reps: repRows.map((r) => ({ name: r.name, real: r.real, target: r.target })), missingTarget: year === 2026 ? missingTarget : [],
    critical: stk.critical, criticalN: stk.criticalN, overN: stk.overN, overValue: stk.overValue,
    packs: pack.rows.map((p) => ({ cat: p.cat, gwt: p.gwt, ly: p.lyv })), outlets,
  });
  const highAlerts = alerts.filter((a) => a.priority === "tinggi").length;

  const isDefault = { channel: channel === "All", reps: selected.length === reps.length, year: year === 2026, month: month === 9, cutoff: cutoff === "daily", cat: cat === "all", span: span === "mtd" };
  const activeFilters = Object.values(isDefault).filter((x) => !x).length;
  const filterChips = [spanLabel, channel === "All" ? "Semua channel" : `Channel ${channel}`, selected.length === reps.length ? "Semua salesman" : `${selected.length} salesman`, cat === "all" ? "RTD + RTS" : cat.toUpperCase()];
  const resetFilters = () => { setChannel("All"); setSelected(reps.map((r) => r.id)); setYear(2026); setMonth(9); setCutoff("daily"); setCat("all"); setSpan("mtd"); setSearch(""); };

  // Print: lay the page out at A4-landscape width first so charts redraw to fit, then open the print dialog
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    const t = setTimeout(() => window.print(), 500);
    return () => { clearTimeout(t); window.removeEventListener("afterprint", done); };
  }, [printing]);

  const lastTx = agg?.last ? `${agg.last % 100} ${MONTHS[Math.floor(agg.last / 100) - 1]} ${year}` : "";
  const fresh: { tone: Tone; text: string } = sample ? { tone: "warn", text: "Belum ada data penjualan" } : lastTx ? { tone: "good", text: `Transaksi s/d ${lastTx}` } : { tone: "warn", text: `Belum ada transaksi ${year}` };
  const when = (i: number) => (meta[i] ? `Sync ${stamp(meta[i]!.at)}` : "Belum pernah sync");
  const salesStatus = (i: number): SourceStatus => {
    const part = dmsParts[i], m = syncMsg[i] ?? "", sum = !!part?.[0]?.only;
    const base = { name: SOURCE_NAMES[i]!, at: when(i), count: part ? `${part.length.toLocaleString("id-ID")} baris` : "–" };
    if (m.startsWith("✗")) return { ...base, tone: "bad", status: "Gagal dimuat", note: m.slice(2) };
    if (m === "Sinkronisasi...") return { ...base, tone: "info", status: "Sedang dimuat", note: "Membaca sumber…" };
    if (part && !sum) return { ...base, tone: "good", status: "Terverifikasi", note: sheets[i] ? "Dari Google Sheets" : "Dari file CSV yang diunggah" };
    if (part) return { ...base, tone: "warn", status: "Ringkasan tersimpan", note: "Angka per hari dan outlet dari sinkronisasi sebelumnya (semua tahun); rincian SKU perlu Sync ulang." };
    return { ...base, tone: dms ? "info" : "warn", status: dms ? "Kosong" : "Belum terhubung", note: dms ? "Tidak ada sumber untuk slot ini." : "Hubungkan sumber penjualan untuk mengisi laporan." };
  };
  const targetIsDefault = !team.targets;
  const sources: SourceStatus[] = [
    salesStatus(0), salesStatus(1),
    (syncMsg[2] ?? "").startsWith("✗") ? { name: SOURCE_NAMES[2]!, tone: "bad", status: "Gagal dimuat", count: "–", at: when(2), note: syncMsg[2]!.slice(2) }
      : targetIsDefault ? { name: SOURCE_NAMES[2]!, tone: "warn", status: "Belum tersedia", count: "–", at: when(2), note: "Target resmi belum disimpan atau di-sync. Input yang belum disimpan bukan target resmi." }
      : { name: SOURCE_NAMES[2]!, tone: "good", status: "Tersimpan", count: `${Object.keys(scoped).length} salesman + Total Depo`, at: when(2), note: targetMode === "link" ? "Dari sheet target" : "Input manual" },
    (syncMsg[3] ?? "").startsWith("✗") ? { name: SOURCE_NAMES[3]!, tone: "bad", status: "Gagal dimuat", count: "–", at: when(3), note: syncMsg[3]!.slice(2) }
      : stock ? { name: SOURCE_NAMES[3]!, tone: "good", status: "Terverifikasi", count: `${stock.length} SKU`, at: when(3), note: "File stok DMS" }
      : { name: SOURCE_NAMES[3]!, tone: "warn", status: "Belum terhubung", count: "–", at: when(3), note: "Hubungkan sumber stok untuk melihat persediaan dan DOI." },
  ];

  const snapshot = (c: { title: string; slides: SlideId[]; anim: boolean }): Snapshot => ({
    at: new Date().toISOString(), ...c, role, period: spanLabel, filters: filterChips.slice(1), sample, stockSample: !stock, year,
    kpi: { real, target, ly, ach, growth, rtdShare },
    months: rows, reps: repRows, channels: channelRows,
    packs: pack.rows.map((p) => ({ cat: p.cat, val: p.val, gwt: p.gwt, ly: p.lyv })),
    outlets: outlets.map((o) => ({ name: o.name, channel: o.channel ?? "", value: o.value })), outletTotal,
    stock: stk, alerts, insights,
  });

  const nav = NAV.find((n) => n.id === mod)!;
  const notesFor: string[] = [];
  if (year !== 2026 && ["overview", "sales"].includes(mod)) notesFor.push(`Target ${year} tidak tersedia: pembanding memakai realisasi ${year - 1} + 5%.`);
  if (mod === "outlet") { notesFor.push("Angka outlet selalu kumulatif tahun berjalan s/d cut-off, bukan hanya bulan ini."); if (cat !== "all") notesFor.push("Filter RTD / RTS tidak mempersempit data outlet."); }
  if (mod === "brand") { if (span === "fy") notesFor.push("Full Year ditampilkan sebagai YTD pada tabel kemasan."); if (cat !== "all") notesFor.push("Filter RTD / RTS tidak mempersempit tabel kemasan; RTS tampil sebagai satu kategori."); }
  if (mod === "stock") notesFor.push("Stok adalah posisi gudang saat ini dan tidak mengikuti filter periode, channel, atau salesman.");
  if (sample && ["overview", "sales", "outlet", "brand"].includes(mod)) notesFor.push("Angka penjualan masih data contoh. Hubungkan sumber di Data Center.");

  const sel = "h-9 rounded-md border border-border bg-card px-2.5 text-xs font-semibold text-foreground";
  const catSeg = <Seg label="Kategori" value={cat} onChange={setCat} options={CATS} />;
  const filters = (
    <>
      <Seg label="Periode" value={span} onChange={setSpan} options={SPANS} />
      <select aria-label="Filter Tahun" value={year} onChange={(e) => setYear(+e.target.value)} className={sel}>{YEARS.map((y) => <option key={y} value={y}>{y}</option>)}</select>
      <select aria-label="Filter Bulan" value={month} onChange={(e) => setMonth(+e.target.value)} className={sel}>{MONTHS_ID.map((m, i) => <option key={m} value={i}>{m}</option>)}</select>
      <Seg label="Cut-off" value={cutoff} onChange={setCutoff} options={[["full", "Akhir bulan"], ["daily", "Cut-off harian"]] as const} />
      {cutoff === "daily" && <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">Tanggal<input aria-label="Tanggal cut-off" type="number" min={1} max={days} value={cutDay} onChange={(e) => setToday(Math.max(1, Math.min(days, Number(e.target.value) || 1)))} className={cn(sel, "w-16 tabular-nums")} /></label>}
      <Seg label="Channel" value={channel} onChange={pickChannel} options={(["All", ...CHANNELS] as const).map((c) => [c, c === "All" ? "Semua" : c] as const)} />
      <RepPicker reps={reps} selected={selected} setSelected={setSelected} />
      {catSeg}
    </>
  );
  const resetBtn = <button type="button" onClick={resetFilters} disabled={!activeFilters} className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-muted-foreground hover:text-primary disabled:opacity-40"><RotateCcw className="h-3.5 w-3.5" aria-hidden />Reset filter</button>;

  // ---- Executive Overview blocks, ordered per management perspective
  const ranked = [...repRows].sort((a, b) => (b.target > 0 ? b.real / b.target : -1) - (a.target > 0 ? a.real / a.target : -1));
  const more = (m: ModId, l: string) => <button type="button" onClick={() => setMod(m)} className="text-xs font-semibold text-primary hover:underline">{l}</button>;
  const health: [string, Tone, string][] = [
    ["Target", ach == null ? "info" : ach >= 1 ? "good" : "bad", ach == null ? "Target belum diisi" : ach >= 1 ? `Tercapai ${pct(ach)}` : `Di bawah target (${pct(ach)})`],
    ["Pertumbuhan", growth == null ? "info" : growth >= 0 ? "good" : "bad", growth == null ? `Pembanding ${year - 1} belum ada` : `${growth >= 0 ? "Tumbuh" : "Turun"} ${pct(Math.abs(growth))} vs ${year - 1}`],
    ["Stok", !stock ? "info" : stk.criticalN ? "bad" : "good", !stock ? "Data stok belum tersedia" : stk.criticalN ? `${stk.criticalN} SKU kritis` : "Tidak ada SKU kritis"],
    ["Data", fresh.tone, fresh.text],
  ];
  const blocks: Record<string, ReactNode> = {
    health: (
      <Panel key="health" title="Kesehatan bisnis" note="Empat indikator dari angka pada filter aktif">
        <ul className="divide-y divide-border">{health.map(([k, tone, text]) => <li key={k} className="flex items-center justify-between gap-3 py-2.5 first:pt-0"><span className="text-sm font-medium">{k}</span><StatusTag tone={tone}>{text}</StatusTag></li>)}</ul>
        <div className="mt-4 border-t border-border pt-4">
          <div className="flex justify-between text-xs font-semibold"><span>RTD {pct(rtdShare)}</span><span>RTS {pct(1 - rtdShare)}</span></div>
          <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-gold"><div className="bg-primary" style={{ width: `${rtdShare * 100}%` }} /></div>
        </div>
      </Panel>
    ),
    insights: (
      <Panel key="insights" title="Sorotan manajemen" note="Ditulis otomatis dari angka pada filter aktif">
        <ul className="space-y-2.5">{insights.map((x) => <li key={x.text} className="text-sm leading-relaxed"><StatusTag tone={x.tone === "good" ? "good" : x.tone === "bad" ? "bad" : "info"} className="mr-1.5 align-middle">{x.tone === "good" ? "Baik" : x.tone === "bad" ? "Perhatian" : "Info"}</StatusTag>{x.text}</li>)}</ul>
      </Panel>
    ),
    trend: <Panel key="trend" className="lg:col-span-2" title="Target vs realisasi per bulan" note={`Tahun ${year} · sesuai salesman dan channel yang dipilih`} action={catSeg}><TrendChart rows={rows} /></Panel>,
    detail: (
      <Accordion key="detail" type="single" collapsible className="glass-card px-4 sm:px-5 lg:col-span-2">
        <AccordionItem value="t" className="border-0">
          <AccordionTrigger className="hover:no-underline"><span className="flex items-center gap-2 font-display text-base font-semibold"><Table2 className="h-4 w-4 text-primary" aria-hidden />Lihat Tabel Data Rinci (RTD & RTS)</span></AccordionTrigger>
          <AccordionContent><DetailTable yd={yd} month={month} factor={factor} adj={adj} /></AccordionContent>
        </AccordionItem>
      </Accordion>
    ),
    ranking: <Panel key="ranking" flush className="lg:col-span-2" title="Ranking salesman" note={`Target vs realisasi · ${spanLabel}`} action={more("sales", "Buka Sales Performance")}><RankList rows={ranked} /></Panel>,
    channel: <Panel key="channel" flush title="Channel" note="Kontribusi dan pencapaian" action={more("sales", "Rincian")}><ChannelTable rows={channelRows} /></Panel>,
    packs: (
      <Panel key="packs" flush title="Kemasan" note={bp === "mtd" ? "Share nilai bulan berjalan" : "Share nilai YTD"} action={more("brand", "Rincian")}>
        <ul className="divide-y divide-border">{[...pack.rows].sort((a, b) => b.val - a.val).map((p) => (
          <li key={p.cat} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 sm:px-5"><span className="text-sm font-semibold">{p.cat}</span><span className="block h-1.5 rounded-full bg-surface"><span className="block h-full rounded-full bg-primary" style={{ width: `${(p.val / pack.total) * 100}%` }} /></span>
            <span className="text-right text-xs tabular-nums">{pct(p.val / pack.total)}{p.lyv > 0 && <StatusTag tone={p.gwt >= 0 ? "good" : "bad"} className="ml-2">{signed(p.gwt)}</StatusTag>}</span></li>
        ))}</ul>
      </Panel>
    ),
    alerts: <Panel key="alerts" flush title="Perlu tindakan" note="Prioritas tertinggi lebih dulu" action={more("alerts", `Semua alert (${alerts.length})`)}>{alerts.length ? <div className="divide-y divide-border">{alerts.slice(0, 3).map((a) => <AlertCard key={a.id} a={a} go={setMod} compact />)}</div> : <Empty>Tidak ada alert pada filter ini.</Empty>}</Panel>,
    stockCritical: (
      <Panel key="stockCritical" flush title="Stok paling mendesak" note={stock ? "DOI terendah, basis AVG 3 bulan" : "Data stok belum tersedia"} action={more("stock", "Buka stok")}>
        {stk.critical.length ? <ul className="divide-y divide-border">{stk.critical.slice(0, 5).map((s) => <li key={s.code} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 sm:px-5"><span className="min-w-0"><span className="block truncate text-sm font-medium">{s.name}</span><span className="font-mono text-[11px] text-muted-foreground">{s.code}</span></span><StatusTag tone="bad">{s.doi.toFixed(1)} hari</StatusTag></li>)}</ul> : <Empty>{stock ? "Tidak ada SKU dengan DOI di bawah 15 hari." : "Hubungkan sumber stok untuk menilai kesehatan persediaan."}</Empty>}
      </Panel>
    ),
    outlets: (
      <Panel key="outlets" flush className="lg:col-span-2" title="Outlet teratas" note="Kumulatif tahun berjalan s/d cut-off" action={more("outlet", "Buka Pareto")}>
        <ul className="divide-y divide-border">{outlets.slice(0, 5).map((o, i) => <li key={o.name} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 sm:px-5"><span className="font-display text-sm text-muted-foreground">{String(i + 1).padStart(2, "0")}</span><span className="truncate text-sm font-medium">{o.name}</span><span className="text-right text-sm tabular-nums">{fmt(o.value)}<span className="ml-2 text-xs text-muted-foreground">{pct(o.value / outletTotal)}</span></span></li>)}</ul>
      </Panel>
    ),
  };
  const ORDER: Record<Role, string[]> = { sm: ["health", "insights", "trend", "packs", "alerts", "detail"], asm: ["ranking", "channel", "packs", "trend", "detail"], spv: ["alerts", "stockCritical", "ranking", "outlets"] };
  const exportName = (s: string) => `sosro-dcc-${s}-${year}-${String(month + 1).padStart(2, "0")}.csv`;
  const workbookTables = useMemo<ExportTable[]>(() => [
    { name: "Konteks", rows: [["SOSRO DCC", "Laporan operasional"], ["Periode", spanLabel], ["Perspektif", ROLES[role].label], ["Filter", filterChips.join(" · ")]] },
    { name: "Bulanan", rows: [["Bulan", "Target", "Realisasi", "% Ach"], ...rows.map((r) => [r.month, Math.round(r.target), r.real == null ? null : Math.round(r.real), r.ach])] },
    { name: "Salesman", rows: [["Salesman", "Channel", "Target", "Realisasi", "Gap", `Realisasi ${year - 1}`], ...repRows.map((r) => [r.name, r.channel, Math.round(r.target), Math.round(r.real), Math.round(r.real - r.target), Math.round(r.ly)])] },
    { name: "Outlet", rows: [["Outlet", "Channel", "Realisasi", "Share %", `Realisasi ${year - 1}`], ...outlets.map((o) => [o.name, o.channel ?? "", Math.round(o.value), +(o.value / outletTotal * 100).toFixed(1), o.ly == null ? null : Math.round(o.ly)])] },
    { name: "Kemasan", rows: [["Kategori", "Volume CTN", "Omset", "Kontribusi %", "% GWT"], ...pack.rows.map((p) => [p.cat, Math.round(p.vol), Math.round(p.val), +(p.val / pack.total * 100).toFixed(1), +(p.gwt * 100).toFixed(1)])] },
    { name: "Alert", rows: [["Prioritas", "Kejadian", "Dampak", "Periode", "Tindakan"], ...alerts.map((a) => [a.priority, a.title, a.impact, a.period, a.action])] },
  ], [spanLabel, role, filterChips.join(" · "), rows, repRows, outlets, outletTotal, year, pack, alerts]);

  if (!team.role) return <div className="grid min-h-screen place-items-center bg-background p-6"><div className="max-w-md"><p className="text-xs uppercase tracking-[0.2em] text-accent-gold">SOSRO DCC</p><h1 className="mt-3 font-display text-3xl">Menunggu penetapan peran</h1><p className="mt-3 text-sm text-muted-foreground">Anda sudah masuk sebagai {team.user.email}. Admin perlu menetapkan SPV, ASM, atau Sales Manager sebelum Anda dapat melihat data depo.</p><div className="mt-5 flex gap-3"><button type="button" onClick={() => void cache.invalidateQueries({ queryKey: ["dcc-team-state"] })} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">Periksa peran</button><button type="button" onClick={() => void logout()} className="rounded-md border border-border px-4 py-2 text-sm">Keluar akun</button></div></div></div>;
  if (choosingPerspective) return <PerspectiveSelection current={perspective} onSelect={(next) => { setPerspective(next); setChoosingPerspective(false); }} onLogout={() => void logout()} />;
  if ((!loaded || dataError) && !deck) return <div className="grid min-h-screen place-items-center bg-background p-6"><div className="max-w-lg"><h1 className="font-display text-2xl">{dataError ? "Data tim belum bisa dimuat" : "Memuat data tim…"}</h1><p className="mt-2 text-sm text-muted-foreground">{dataError || "Membaca seluruh sumber penjualan dan stok privat."}</p>{dataError && <button type="button" onClick={() => setReload((n) => n + 1)} className="mt-4 rounded-md bg-primary px-4 py-2 text-primary-foreground">Coba lagi</button>}</div></div>;

  return (
    <div className={cn("flex min-h-screen bg-background text-foreground", printing && "w-[277mm]")}>
      {!printing && <Sidebar mod={mod} setMod={setMod} alertCount={highAlerts} />}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm print:hidden">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-semibold uppercase tracking-[0.2em] text-accent-gold">SOSRO DCC · {ROLES[role].label} · {ROLES[role].tag}</p>
              <h1 className="truncate font-display text-xl font-semibold leading-tight sm:text-2xl">{nav.label}</h1>
              <p className="truncate text-xs text-muted-foreground">{nav.sub}</p>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button type="button" onClick={() => setMod("data")} title="Buka Data Center" className="hidden min-h-9 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 lg:inline-flex"><CalendarClock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden /><StatusTag tone={fresh.tone}>{fresh.text}</StatusTag></button>
              <Popover><PopoverTrigger aria-label="Profil akun" className="hidden h-9 max-w-40 items-center gap-2 rounded-md border border-border bg-card px-3 text-xs font-semibold sm:flex"><Users className="h-3.5 w-3.5" aria-hidden />{team.admin ? "Admin" : ROLES[role].label}</PopoverTrigger><PopoverContent align="end" className="w-64"><p className="truncate text-sm font-semibold">{profile.data?.display_name || team.user.email}</p><p className="truncate text-xs text-muted-foreground">{team.user.email}</p><p className="mt-1 text-xs text-muted-foreground">{ROLES[role].label} · {ROLES[role].tag}</p><button type="button" onClick={() => void logout()} className="mt-3 rounded-md border border-border px-3 py-1.5 text-xs font-semibold">Keluar akun</button></PopoverContent></Popover>
              <Popover>
                <PopoverTrigger aria-label={`Notifikasi: ${highAlerts} prioritas tinggi`} className="relative grid h-9 w-9 place-items-center rounded-md border border-border bg-card hover:border-primary"><Bell className="h-4 w-4" aria-hidden />{highAlerts > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-destructive-foreground">{highAlerts}</span>}</PopoverTrigger>
                <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
                  <p className="border-b border-border px-4 py-2.5 font-display text-sm font-semibold">Notifikasi</p>
                  {alerts.length ? <ul className="max-h-80 divide-y divide-border overflow-y-auto">{alerts.slice(0, 5).map((a) => <li key={a.id}><button type="button" onClick={() => setMod("alerts")} className="block w-full px-4 py-2.5 text-left hover:bg-surface"><StatusTag tone={a.priority === "tinggi" ? "bad" : a.priority === "sedang" ? "warn" : "good"}>{a.priority === "rendah" ? "Informasi" : `Prioritas ${a.priority}`}</StatusTag><span className="mt-0.5 block text-sm font-medium">{a.title}</span></button></li>)}</ul> : <Empty>Tidak ada notifikasi.</Empty>}
                </PopoverContent>
              </Popover>
              <button type="button" onClick={() => setChoosingPerspective(true)} aria-label="Switch Profile" title="Ganti perspektif" className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-border bg-card text-primary"><Users className="h-4 w-4" aria-hidden /></button>
              <button type="button" disabled={sample} title={sample ? "Sync sumber penjualan sebelum presentasi" : "Presentation Mode"} onClick={() => setPrepOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-40"><PresentationIcon className="h-4 w-4" aria-hidden /><span className="sr-only sm:not-sr-only">Presentation Mode</span></button>
            </div>
          </div>
          <div className="flex items-center gap-2 border-t border-border px-4 py-2 sm:px-6 lg:px-8">
            <div role="region" aria-label="Filter Laporan" className="hidden flex-1 flex-wrap items-center gap-2 lg:flex">{filters}{resetBtn}</div>
            <button type="button" onClick={() => setFilterOpen(true)} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-semibold lg:hidden"><SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />Filter{activeFilters > 0 && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{activeFilters}</span>}</button>
            <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground lg:hidden">{filterChips.join(" · ")}</p>
          </div>
        </header>
        <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
          <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-xl">
            <SheetHeader className="text-left"><SheetTitle className="font-display">Filter laporan</SheetTitle><SheetDescription>Berlaku untuk semua modul dan Mode Presentasi.</SheetDescription></SheetHeader>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">{filters}</div>
            <div className="mt-4 flex items-center justify-between border-t border-border pt-3">{resetBtn}<button type="button" onClick={() => setFilterOpen(false)} className="inline-flex min-h-10 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground">Terapkan</button></div>
          </SheetContent>
        </Sheet>

        <main className="space-y-4 p-4 pb-24 print:p-0 sm:p-6 md:pb-8 lg:p-8">
          <div className="hidden border-b border-border pb-2 print:block">
            <h1 className="font-display text-xl font-bold text-primary">SOSRO Distribution Command Center · {nav.label}</h1>
            <p className="text-xs text-muted-foreground">{filterChips.join(" · ")}</p>
          </div>
          {!sample && notesFor.length > 0 && (
            <ul className="space-y-1 rounded-md border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground print:hidden">
              {notesFor.map((n) => <li key={n} className="flex gap-2"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-gold" aria-hidden />{n}</li>)}
            </ul>
          )}

          {sample && ["overview", "sales", "outlet", "brand", "alerts", "report"].includes(mod) && <Panel title="Data penjualan belum tersedia" note="Tidak ada angka contoh yang dipakai sebagai data operasional."><p className="text-sm text-muted-foreground">Hubungkan sumber penjualan di Data Center. Laporan, insight, ekspor, dan presentasi akan tersedia setelah sinkronisasi berhasil.</p><button type="button" onClick={() => setMod("data")} className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Buka Data Center</button></Panel>}

          {!sample && mod === "overview" && (
            <>
              {year === 2026 && missingTarget.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-4 py-2.5 text-xs font-semibold text-warning">
                  <Target className="h-4 w-4" aria-hidden />Target spesifik belum diisi ({missingTarget.join(", ")}) — memakai proporsi baseline
                  <button onClick={() => setMod("target")} className="ml-auto rounded-md bg-warning px-3 py-1 text-[11px] font-bold text-background">Isi Target</button>
                </div>
              )}
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{spanLabel}</p>
              <div className="grid grid-cols-2 gap-3 print:grid-cols-4 lg:gap-4 xl:grid-cols-4">
                <Stat label="Realisasi" value={fmt(real)} title={rpFull(real)} sub={target > 0 ? <span title={rpFull(target)}>dari target {fmt(target)}</span> : "target belum diisi"} tag={ach != null && <Meter value={ach} />} />
                <Stat label="Pencapaian" value={ach == null ? "–" : pct(ach)} tag={ach == null ? <StatusTag tone="info">Target belum diisi</StatusTag> : <StatusTag tone={ach >= 1 ? "good" : "bad"}>{ach >= 1 ? "Di atas target" : "Di bawah target"}</StatusTag>} />
                <Stat label="Net gap" value={target > 0 ? fmt(gap) : "–"} title={rpFull(gap)} tag={target > 0 && <StatusTag tone={gap >= 0 ? "good" : "bad"}>{gap >= 0 ? "Surplus" : "Defisit"}</StatusTag>} />
                <Stat label={`Growth vs ${year - 1}`} value={growth == null ? "–" : signed(growth)} sub={ly > 0 ? `${fmt(ly)} periode sama` : "pembanding belum tersedia"} tag={growth != null && <StatusTag tone={growth >= 0 ? "good" : "bad"}>{growth >= 0 ? "Tumbuh" : "Turun"}</StatusTag>} />
              </div>
              <div className="grid gap-4 lg:grid-cols-2">{ORDER[role].map((k) => blocks[k])}</div>
            </>
          )}

          {!sample && mod === "sales" && <SalesModule reps={repRows} channels={channelRows} trend={rows} spanLabel={spanLabel} catSeg={catSeg} />}

          {!sample && mod === "outlet" && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
                <Stat label="Top 5 outlet" value={pct(outlets.slice(0, 5).reduce((a, o) => a + o.value, 0) / outletTotal)} sub="dari realisasi" />
                <Stat label="Top 15 outlet" value={pct(outlets.reduce((a, o) => a + o.value, 0) / outletTotal)} sub="dari realisasi" />
                <div className="col-span-2 lg:col-span-1"><Stat label={`Turun vs ${year - 1}`} value={agg ? `${outlets.filter((o) => (o.ly ?? 0) > 0 && o.value < o.ly!).length} outlet` : "–"} sub={agg ? "dari 15 teratas yang punya angka tahun lalu" : "perlu data penjualan depo"} /></div>
              </div>
              <Panel flush title="Top 15 Pareto Outlet" note={`Kumulatif s/d ${cutLabel} · A = masuk 80% kumulatif`}
                action={<div className="relative w-full sm:w-64"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari outlet…" aria-label="Cari outlet" className="pl-8" /></div>}>
                <div className="overflow-x-auto px-4 py-2 sm:px-5"><ParetoTable factor={factor * yScale} outlets={agg?.outlets} total={agg?.ytdTotal} search={search} prevYear={year - 1} /></div>
              </Panel>
              <Panel flush title="Segmentasi channel" note={`Kontribusi salesman per channel · ${spanLabel}`}><ChannelTable rows={channelRows} /></Panel>
            </>
          )}

          {!sample && mod === "brand" && <BrandSlide period={bp} {...packArgs} perLabel={perLabel} pack={agg?.pack} />}

          {mod === "stock" && !stock && <Panel title="Data stok belum tersedia" note="Persediaan dan DOI tidak dihitung dari data contoh."><p className="text-sm text-muted-foreground">Hubungkan file stok depo di Data Center. Data penjualan diperlukan untuk menghitung rata-rata penjualan dan DOI.</p><button type="button" onClick={() => setMod("data")} className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Buka Data Center</button></Panel>}
          {mod === "stock" && stock && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                {([["Kritis", stk.criticalN, "DOI < 15 hari", "bad"], ["Waspada", stk.watchN, "DOI 15–30 hari", "warn"], ["Aman", stk.safeN, "DOI 31–59 hari", "good"], ["Overstock", stk.overN, "DOI > 59 hari", "info"]] as const).map(([l, v, s, t]) => <Stat key={l} label={l} value={`${v} SKU`} tag={<StatusTag tone={t}>{s}</StatusTag>} />)}
              </div>
              <StockMonitor cutoffLabel={cutLabel} stock={stock} hasSales={!!dms} demand={demand} inputs={stockInputs} />
            </>
          )}

          {!sample && mod === "alerts" && <AlertsModule alerts={alerts} go={setMod} />}

          {!sample && mod === "report" && (
            <><WorkbookExport filename={`sosro-dcc-${year}-${String(month + 1).padStart(2, "0")}.xlsx`} tables={workbookTables} /><ReportModule pages={NAV.filter((n) => ["overview", "sales", "outlet", "brand", "stock", "alerts"].includes(n.id)).map((n) => ({ id: n.id, label: n.label }))}
              onPrint={(m) => { setMod(m); setPrinting(true); }}
              exports={[
                { label: "Kinerja bulanan", note: "Target, realisasi, % pencapaian per bulan", run: () => void downloadCsv(exportName("bulanan"), [["Bulan", "Target", "Realisasi", "% Ach"], ...rows.map((r) => [r.month, Math.round(r.target), r.real == null ? null : Math.round(r.real), r.ach])]) },
                { label: "Kinerja salesman", note: spanLabel, run: () => void downloadCsv(exportName("salesman"), [["Salesman", "Channel", "Target", "Realisasi", "Gap", "% Ach", `Realisasi ${year - 1}`], ...repRows.map((r) => [r.name, r.channel, Math.round(r.target), Math.round(r.real), Math.round(r.real - r.target), r.target > 0 ? +(r.real / r.target * 100).toFixed(1) : null, Math.round(r.ly)])]) },
                { label: "Outlet teratas", note: "15 outlet, kumulatif tahun berjalan", run: () => void downloadCsv(exportName("outlet"), [["Outlet", "Channel", "Realisasi", "Share %", `Realisasi ${year - 1}`], ...outlets.map((o) => [o.name, o.channel ?? "", Math.round(o.value), +(o.value / outletTotal * 100).toFixed(1), o.ly == null ? null : Math.round(o.ly)])]) },
                { label: "Kemasan", note: bp === "mtd" ? "Bulan berjalan" : "YTD", run: () => void downloadCsv(exportName("kemasan"), [["Kategori", "Volume CTN", "Omset", "Kontribusi %", "% GWT"], ...pack.rows.map((p) => [p.cat, Math.round(p.vol), Math.round(p.val), +(p.val / pack.total * 100).toFixed(1), +(p.gwt * 100).toFixed(1)])]) },
                { label: "Alert bisnis", note: `${alerts.length} alert pada filter aktif`, run: () => void downloadCsv(exportName("alert"), [["Prioritas", "Kejadian", "Mengapa penting", "Dampak", "Periode", "Tindakan"], ...alerts.map((a) => [a.priority, a.title, a.why, a.impact, a.period, a.action])]) },
              ]} /></>
          )}

          {mod === "data" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Satu data bersama untuk seluruh tim. Filter pribadi tidak dibagikan.</p><button type="button" onClick={() => { setReload((n) => n + 1); void cache.invalidateQueries({ queryKey: ["dcc-team-state"] }); void cache.invalidateQueries({ queryKey: ["dcc-stock-inputs"] }); }} className="inline-flex min-h-9 items-center gap-2 rounded-md border border-border bg-card px-3 text-xs font-semibold"><RotateCcw className="h-3.5 w-3.5" />Muat ulang data tim</button></div>
              <DataStatus sources={sources} />
              <AuditHistory kind="sync" />
              {legacy && canEdit && !team.sources.length && !team.targets && <Panel title="Data lama di peramban ini" note="Tidak dipakai sebagai data tim sampai Anda memindahkannya. Data lama tidak dihapus."><p className="text-sm text-muted-foreground">Pindahkan ringkasan penjualan dan target tersimpan, atau Sync ulang file asli agar rincian SKU lengkap.</p><button type="button" onClick={() => void importLegacy()} className="mt-3 rounded-md border border-border px-4 py-2 text-sm font-semibold">Pindahkan data lama ke tim</button>{importMsg && <p role="status" className="mt-2 text-sm">{importMsg}</p>}</Panel>}
              <Panel title="Hubungkan dan sinkronkan" note="Tempel link Google Sheets (dibagikan ke “siapa saja yang memiliki link”) atau unggah file.">
                <fieldset disabled={!canEdit}><SourcePanel only={[0, 1, 3]} targetAdj={targetAdj} setTargetAdj={setTargetAdj} targets={targets} setTargets={setTargets} scoped={scoped} setScoped={setScoped} reps={reps} mode={targetMode} setMode={setTargetMode} sheets={sheets} setSheets={setSheets} onSync={loadSheet} syncMsg={syncMsg} /></fieldset>
                {!canEdit && <p className="mt-3 text-xs text-muted-foreground">Hanya System Admin dan Sales Manager yang dapat Sync data. Semua anggota tim membaca sumber yang sama.</p>}
              </Panel>
            </>
          )}

          {mod === "target" && (
            <><div className="flex items-center justify-between gap-3"><p className="text-xs text-muted-foreground">Versi resmi {team.targets?.version ?? 0} · {team.targets?.approved_at ? `disetujui ${stamp(team.targets.approved_at)}` : "belum disetujui System Admin"}</p>{team.admin && team.targets && !team.targets.approved_at && <button type="button" onClick={() => setConfirmation({ title: "persetujuan target", needsReason: false, description: `Setujui target resmi versi ${team.targets!.version}. Persetujuan dicatat dengan akun dan waktu.`, run: async () => { await approval.mutateAsync({data:{version:team.targets!.version}}); } })} className="rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold">Setujui target resmi</button>}</div><AuditHistory kind="target" /><Panel title="Target 2026 (RTD / RTS)" note="Rupiah penuh, apa adanya. Sync sheet mengganti seluruh target tersimpan.">
              <div className="max-w-2xl"><fieldset disabled={!canEdit}><SourcePanel only={[2]} targetAdj={targetAdj} setTargetAdj={(v) => { setTargetAdj(v); setTargetDirty(true); }} targets={targets} setTargets={(v) => { setTargets(v); setTargetDirty(true); }} scoped={scoped} setScoped={(v) => { setScoped(v); setTargetDirty(true); }} reps={reps} mode={targetMode} setMode={setTargetMode} sheets={sheets} setSheets={setSheets} onSync={loadSheet} syncMsg={syncMsg} /></fieldset>
                {canEdit ? <div className="mt-4 flex items-center gap-3"><button type="button" onClick={() => void saveManual()} disabled={targetSave.isPending || !targetDirty} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">{targetSave.isPending ? "Menyimpan…" : "Simpan target untuk tim"}</button><p className="text-xs text-muted-foreground">{targetDirty ? "Ada perubahan belum disimpan." : "Semua perubahan tersimpan."}</p></div> : <p className="mt-3 text-xs text-muted-foreground">Hanya System Admin dan Sales Manager yang dapat mengubah target.</p>}
                {targetSave.error && <p role="alert" className="mt-2 text-sm text-danger">{targetSave.error.message}</p>}
              </div>
            </Panel></>
          )}

          {mod === "settings" && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="Profil dan akses" note="Perspektif analisis tidak mengubah hak akses akun.">
                <p className="text-sm font-semibold">{team.user.email}</p><p className="mt-2 font-display text-xl">{ROLES[role].label} · {ROLES[role].tag}</p><p className="mt-2 text-sm text-muted-foreground">{ROLES[role].focus}</p>
                <p className="mt-3 text-xs text-muted-foreground">{team.admin ? "System Admin: kelola data, target resmi, konfigurasi, dan peran tim." : canEdit ? "Sales Manager: kelola data dan target resmi. Pengelolaan akun dan konfigurasi hanya untuk System Admin." : "Baca-saja: data dan target dikelola System Admin atau Sales Manager."}</p>
                <button type="button" onClick={() => void logout()} className="mt-4 rounded-md border border-border px-3 py-2 text-sm font-semibold">Keluar akun</button>
              </Panel>
              <Panel title="Perspektif manajemen" note="Berpindah fokus tanpa logout, tanpa mengubah filter atau data."><p className="text-sm text-muted-foreground">Aktif: {ROLES[role].label} · {ROLES[role].focus}</p><button type="button" onClick={() => setChoosingPerspective(true)} className="mt-4 rounded-md border border-border px-3 py-2 text-sm font-semibold">Switch Profile</button></Panel>
              <ProfileSettings id={team.user.id} />
              <Panel title="Filter dan tampilan">
                <p className="text-sm text-muted-foreground">Filter berlaku untuk semua modul dan tetap sama saat berpindah modul atau masuk Mode Presentasi.</p>
                <ul className="mt-3 flex flex-wrap gap-1.5">{filterChips.map((f) => <li key={f} className="rounded-sm border border-border px-2 py-0.5 text-xs">{f}</li>)}</ul>
                <div className="mt-3">{resetBtn}</div>
              </Panel>
            </div>
          )}
        </main>
      </div>
      <ConfirmChange key={confirmation?.title ?? "none"} request={confirmation} close={() => setConfirmation(null)} />
      <MobileNav mod={mod} setMod={setMod} alertCount={highAlerts} />
      <PrepDialog preferredMotion={profile.data?.presentation_motion ?? true} open={prepOpen} onOpenChange={setPrepOpen} role={role}
        info={{ period: spanLabel, filters: filterChips.slice(1), sources: sources.map((s) => `${s.name}: ${s.status}${s.count !== "–" ? ` · ${s.count}` : ""}`) }}
        onStart={(c) => { setDeck(snapshot(c)); setPrepOpen(false); }} />
      {deck && <Presentation snap={deck} onExit={() => setDeck(null)} onRebuild={() => setDeck(snapshot({ title: deck.title, slides: deck.slides, anim: deck.anim }))} />}
    </div>
  );
}

function CardHead({ icon: I, label }: { icon: typeof Target; label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <I className="h-4 w-4 text-primary" aria-hidden />
      <span className="font-display text-base font-semibold">{label}</span>
    </div>
  );
}

const BADGE: Record<string, string> = { LOKMAN: "bg-info/15 text-info", MOT: "bg-chart-5/15 text-chart-5", HORECA: "bg-danger/15 text-danger", NKA: "bg-warning/15 text-warning", GT: "bg-success/15 text-success", MT: "bg-info/15 text-info", Horeca: "bg-chart-3/15 text-chart-3" };
function RepPicker({ reps, selected, setSelected }: { reps: Rep[]; selected: string[]; setSelected: (s: string[]) => void }) {
  const [q, setQ] = useState("");
  const all = selected.length === reps.length;
  const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const quick: [string, () => void][] = [
    ["Pilih Semua GT", () => setSelected(reps.filter((r) => r.channel === "GT").map((r) => r.id))],
    ["Pilih Semua Modern (NKA / MOT)", () => setSelected(reps.filter((r) => r.channel === "NKA" || r.channel === "MT").map((r) => r.id))],
    ["Reset Pilihan", () => setSelected(reps.map((r) => r.id))],
  ];
  return (
    <Popover>
      <PopoverTrigger className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:border-primary/50">
        <Users className="h-4 w-4 text-primary" />Salesman
        <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">{selected.length}</span>
        <ChevronDown className="h-4 w-4 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b border-border p-3">
          <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari salesman..." className="pl-8" /></div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {quick.map(([l, fn]) => <button key={l} onClick={fn} className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold hover:border-primary/50 hover:text-primary">{l}</button>)}
          </div>
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <Checkbox checked={all} onCheckedChange={() => setSelected(all ? [] : reps.map((r) => r.id))} />Pilih Semua
          </label>
        </div>
        <div className="max-h-72 overflow-y-auto p-2">
          {CHANNELS.map((c) => {
            const list = reps.filter((r) => r.channel === c && r.name.toLowerCase().includes(q.toLowerCase()));
            if (!list.length) return null;
            return (
              <div key={c} className="mb-2">
                <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">{c}</p>
                {list.map((r) => (
                  <label key={r.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-accent">
                    <Checkbox checked={selected.includes(r.id)} onCheckedChange={() => toggle(r.id)} /><span className="flex-1">{r.name}</span>
                    <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-bold", BADGE[r.badge] ?? "bg-surface text-muted-foreground")}>{r.badge}</span>
                  </label>
                ))}
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

const SALES_CODE: Record<string, string> = { NANANG: "CCR0002", NOVITA: "SSMP004", "NKA SOS": "SSMP005", BACHTIAR: "SSMP001", EDY: "SSMP002" };
const SALES_LABEL: Record<string, string> = { NANANG: "NANANG SOS", NOVITA: "NOVITA 8 OKT 24", "NKA SOS": "NKA SOS", BACHTIAR: "BAHTIAR SOS", EDY: "EDY YUNUS TGL2 NOV24" };
function SourcePanel({ only, targetAdj, setTargetAdj, targets, setTargets, scoped, setScoped, reps, mode, setMode, sheets, setSheets, onSync, syncMsg }: { only: number[]; targetAdj: number; setTargetAdj: (n: number) => void; targets: Tg; setTargets: (t: Tg) => void; scoped: Record<string, Tg>; setScoped: (s: Record<string, Tg>) => void; reps: Rep[]; mode: "link" | "manual"; setMode: (m: "link" | "manual") => void; sheets: string[]; setSheets: (s: string[]) => void; onSync: (i: number, src: string | File) => void; syncMsg: string[] }) {
  const resetTargets = () => { setTargets(DEFAULT_TARGETS()); setScoped({}); setScope("ALL"); setTargetAdj(100); };
  const slots = ["URL Google Sheets: Data Tahunan (2025 Baseline)", "URL Google Sheets: Data Realisasi Bulan Berjalan 2026", "Target 2026 (RTD / RTS)", "URL Google Sheets: Monitoring Stok & DOI Depo"];
  const [scope, setScope] = useState("ALL");
  const scopeRep = reps.find((r) => r.id === scope);
  const hasOwn = !!scoped[scope]?.some((t) => t.rtd || t.rts);
  const grid: Tg = scope === "ALL" ? targets : scoped[scope] ?? targets.map(() => ({ rtd: 0, rts: 0 }));
  const edit = (i: number, k: "rtd" | "rts", v: string) => {
    const next = grid.map((t, j) => (j === i ? { ...t, [k]: Math.max(0, cleanNum(v)) } : t));
    if (scope === "ALL") setTargets(next); else setScoped({ ...scoped, [scope]: next });
  };
  return (
        <div className="space-y-3">
          {slots.map((l, i) => !only.includes(i) ? null : (
            <div key={l} className="space-y-2 rounded-md border border-border bg-surface/40 p-3 sm:p-4">
              <Label className="flex items-center gap-2"><span className="grid h-5 w-5 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">{i + 1}</span>{l}</Label>
              {i === 2 && (
                <div className="flex flex-wrap items-center gap-2">
                <div className="flex min-w-0 flex-1 rounded-full bg-card p-1">
                  {([["link", "Link Google Sheets Target"], ["manual", "Input Manual Grid"]] as const).map(([k, t]) => (
                    <button key={k} onClick={() => setMode(k)} className={cn("flex-1 rounded-full px-3 py-1 text-xs font-semibold", mode === k ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{t}</button>
                  ))}
                </div>
                  <button type="button" onClick={resetTargets} title="Hapus semua target tersimpan (total dan per salesman) dan kembali ke angka bawaan" className="shrink-0 rounded-full border border-danger/40 px-3 py-1.5 text-[11px] font-semibold text-danger hover:bg-danger/10">Reset Target ke Default</button>
                </div>
              )}
              {(i !== 2 || mode === "link") && (
                <div className="flex gap-2">
                  <div className="relative flex-1"><Link2 className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-8" value={sheets[i] ?? ""} onChange={(e) => setSheets(sheets.map((x, j) => (j === i ? e.target.value : x)))} placeholder="https://docs.google.com/spreadsheets/..." /></div>
                  {<button disabled={!sheets[i]} onClick={() => onSync(i, sheets[i]!)} className="rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-40">Sync</button>}
                </div>
              )}
              {i === 2 && mode === "link" && (
                <p className={cn("text-xs", syncMsg[i]?.startsWith("✗") ? "text-danger" : syncMsg[i]?.startsWith("✓") ? "text-success" : "text-muted-foreground")}>{syncMsg[i] || "Sheet: TARGET SELLOUT 2026 (RTD) dan TARGET SELLOUT 2026 (RTS) · kolom bulan Jan-26 s/d Dec-26 · satu baris per salesman"}</p>
              )}
              {i !== 2 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="cursor-pointer rounded-lg border border-border bg-card px-2.5 py-1 font-semibold hover:border-primary/50">{i === 3 ? "Unggah XLSX / CSV" : "Unggah CSV"}<input type="file" accept={i === 3 ? ".xlsx,.xls,.csv" : ".csv,text/csv"} className="hidden" onChange={(e) => e.target.files?.[0] && onSync(i, e.target.files[0])} /></label>
                  <span className={cn(syncMsg[i]?.startsWith("✗") ? "text-danger" : syncMsg[i]?.startsWith("✓") ? "text-success" : "text-muted-foreground")}>{syncMsg[i] || (i === 3 ? "Header baris 7: Product Grup Level 3, Product Code, Product Name, Packaging, Stock, Stock (Pcs), Value @Selling" : "Kolom DMS: TANGGAL, BULAN, CHANNEL, NAMASALESMAN, NAMACUSTOMER, BRAND, NAMAPRODUK, NETAMOUNT, QTYSOLDCRT")}</span>
                </div>
              )}
              {i === 2 && mode === "manual" && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <select aria-label="Target Scope" value={scope} onChange={(e) => setScope(e.target.value)} className="h-9 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground">
                      <option value="ALL">Total Depo (Konsolidasi Seluruh Salesman)</option>
                      {reps.map((r) => <option key={r.id} value={r.id}>{SALES_CODE[r.id] ? `${SALES_CODE[r.id]} - ${SALES_LABEL[r.id]}` : r.name} ({r.badge})</option>)}
                    </select>
                    <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", scope === "ALL" ? "bg-primary/15 text-primary" : "bg-warning/15 text-warning")}>
                      Editing: {scope === "ALL" ? "TOTAL DEPO" : `${scopeRep?.name ?? scope} · ${scopeRep?.badge ?? ""}`}
                    </span>
                    {scope !== "ALL" && !hasOwn && <span className="text-[11px] text-warning">Belum diisi — memakai proporsi baseline</span>}
                  </div>
                  <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)] gap-1.5 text-xs">
                    <span /><span className="text-muted-foreground">Target RTD (Rp)</span><span className="text-muted-foreground">Target RTS (Rp)</span>
                    {grid.map((t, j) => (
                      <Fragment key={j}>
                        <span className="self-center font-semibold">{MONTHS[j]}</span>
                        <Input className="h-8 text-right tabular-nums" inputMode="numeric" title={rpFull(t.rtd)} value={Math.round(t.rtd).toLocaleString("id-ID")} onChange={(e) => edit(j, "rtd", e.target.value)} />
                        <Input className="h-8 text-right tabular-nums" inputMode="numeric" title={rpFull(t.rts)} value={Math.round(t.rts).toLocaleString("id-ID")} onChange={(e) => edit(j, "rts", e.target.value)} />
                      </Fragment>
                    ))}
                  </div>
                  <Label className="text-xs text-muted-foreground">Penyesuaian Target (%)</Label>
                  <Input type="number" value={targetAdj} onChange={(e) => setTargetAdj(Math.max(1, Number(e.target.value) || 100))} />
                </div>
              )}
            </div>
          ))}
        </div>
  );
}

function BrandSlide({ period: base, factor, mScale, yScale, perLabel, pack }: { period: "mtd" | "ytd"; factor: number; mScale: number; yScale: number; perLabel: string; pack?: PackRow[] | undefined }) {
  const [open, setOpen] = useState<string | null>(null);
  const [yoy, setYoy] = useState(false);
  // the period follows the global filter; "YoY growth" is a view of the YTD figures
  const period: Period = yoy ? "yoy" : base;
  const { rows, total, totalVol, lyTotal } = calcPack(pack ?? PACKAGING, period, factor, mScale, yScale);
  const pie = rows.map((r) => ({ name: r.cat, value: period === "yoy" ? Math.max(0, +(r.gwt * 100).toFixed(1)) || 0.1 : +(r.val / total * 100).toFixed(1) }));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{period === "mtd" ? `Periode: ${perLabel}` : period === "ytd" ? `Kumulatif YTD s/d ${perLabel}` : `Pertumbuhan YTD s/d ${perLabel} vs tahun lalu`}</p>
        <Seg label="Tampilan kemasan" value={yoy ? "yoy" : "share"} onChange={(v) => setYoy(v === "yoy")} options={[["share", "Share nilai"], ["yoy", "YoY Growth (% GWT)"]] as const} />
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="glass-card p-5 lg:col-span-2">
          <CardHead icon={PieIcon} label={period === "yoy" ? "Kontribusi Growth Positif" : "Share Nilai per Kemasan"} />
          <div className="relative h-72">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={pie} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="88%" paddingAngle={3} stroke="none">
                  {pie.map((_, i) => <Cell key={i} fill={CHART_COLORS[i]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6 }} formatter={(v: number) => `${v}%`} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div><p className="text-xs text-muted-foreground">{period === "yoy" ? "GWT Total" : "Total Omset"}</p>
                <p className="font-display text-lg font-semibold">{period === "yoy" ? `${total / lyTotal - 1 >= 0 ? "+" : ""}${pct(total / lyTotal - 1)}` : fmt(total)}</p></div>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-3 text-xs">{pie.map((p, i) => <span key={p.name} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CHART_COLORS[i] }} />{p.name}</span>)}</div>
        </div>
        <div className="glass-card overflow-x-auto p-5 lg:col-span-3">
          <CardHead icon={Gauge} label="Brand & Packaging Breakdown" />
          <table className="mt-4 w-full text-sm">
            <thead className="text-xs text-muted-foreground"><tr className="border-b border-border">
              <th className="py-2 text-left">Kategori / Kemasan</th><th className="text-right">Volume (Krat/CTN)</th><th className="text-right">Omset (IDR)</th><th className="text-right">Kontribusi</th><th className="text-right">% GWT</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <Fragment key={r.cat}>
                <tr className="cursor-pointer border-b border-border/60 hover:bg-surface/50" onClick={() => setOpen(open === r.cat ? null : r.cat)}>
                  <td className="py-3"><div className="flex items-center gap-2"><ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", open !== r.cat && "-rotate-90")} /><span className="h-2.5 w-2.5 rounded-full" style={{ background: CHART_COLORS[i] }} /><div><p className="font-semibold">{r.cat}</p><p className="text-xs text-muted-foreground">{r.brand}</p></div></div></td>
                  <td className="whitespace-nowrap text-right tabular-nums">{r.vol.toLocaleString("id-ID", { maximumFractionDigits: 3 })}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{fmt(r.val)}</td>
                  <td className="text-right tabular-nums">{pct(r.val / total)}</td>
                  <td className="text-right"><span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", r.gwt >= 0 ? "bg-success/15 text-success" : "bg-danger/15 text-danger")}>{r.gwt >= 0 ? "+" : ""}{pct(r.gwt)}</span></td>
                </tr>
                {open === r.cat && <tr className="border-b border-border/40 bg-surface/30 text-xs"><td colSpan={5} className="px-4 py-3"><p className="font-semibold">Definisi kategori: {CATEGORY_MAP[r.cat as PackCat].join(" · ")}</p><p className="mt-1 text-muted-foreground">Angka hanya tersedia pada tingkat kategori, bukan per produk. Tidak ada pembagian estimasi.</p></td></tr>}
                </Fragment>
              ))}
              <tr className="font-bold"><td className="py-3">TOTAL</td><td className="text-right tabular-nums">{totalVol.toLocaleString("id-ID", { maximumFractionDigits: 3 })}</td><td className="whitespace-nowrap text-right tabular-nums">{fmt(total)}</td><td className="text-right">100%</td>
                <td className="text-right"><span className={cn("rounded-full px-2 py-0.5 text-xs", total >= lyTotal ? "bg-success/15 text-success" : "bg-danger/15 text-danger")}>{total >= lyTotal ? "+" : ""}{pct(total / lyTotal - 1)}</span></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function DetailTable({ yd, month, factor, adj }: { yd: YD[]; month: number; factor: number; adj: number }) {
  const c = "whitespace-nowrap px-3 py-2 text-right tabular-nums";
  const num = (v: number) => Math.round(v).toLocaleString("id-ID");
  const gwt = (a: number, b: number) => {
    if (!a || !b) return <span className="text-muted-foreground">–</span>;
    const g = (a / b - 1) * 100;
    return <span className={g >= 0 ? "text-success" : "text-danger"}>{g >= 0 ? "▲ +" : "▼ "}{g.toFixed(2)}%</span>;
  };
  const ach = (r: number, t: number) => (!r || !t ? "–" : `${Math.round((r / t) * 100)}%`);
  const sum = (idx: number[]) => idx.reduce<YD>((a, i) => { const d = yd[i]!; return { rtdT: a.rtdT + d.rtdT, rtsT: a.rtsT + d.rtsT, rtdR: a.rtdR + d.rtdR, rtsR: a.rtsR + d.rtsR, rtdLY: a.rtdLY + d.rtdLY, rtsLY: a.rtsLY + d.rtsLY }; }, { rtdT: 0, rtsT: 0, rtdR: 0, rtsR: 0, rtdLY: 0, rtsLY: 0 });
  const layout: (number | [string, number[], "q" | "sm"])[] = [0, 1, 2, ["Q1", [0, 1, 2], "q"], 3, 4, 5, ["Q2", [3, 4, 5], "q"], ["SM 1", [0, 1, 2, 3, 4, 5], "sm"], 6, 7, 8, ["Q3", [6, 7, 8], "q"], 9, 10, 11];
  const cells = (d: YD, sub?: boolean) => {
    const tD = d.rtdT * factor * adj, tS = d.rtsT * factor * adj, rD = d.rtdR * factor, rS = d.rtsR * factor, lD = d.rtdLY * factor, lS = d.rtsLY * factor;
    const g = (a: number, b: number) => sub ? (!a || !b ? "–" : `${a >= b ? "▲ +" : "▼ "}${((a / b - 1) * 100).toFixed(2)}%`) : gwt(a, b);
    return (<>
      <td className={c}>{num(lD)}</td><td className={c}>{num(lS)}</td>
      <td className={cn(c, !sub && "bg-warning/10")}>{num(tD)}</td><td className={cn(c, !sub && "bg-warning/10")}>{num(tS)}</td>
      <td className={c}>{g(tD, lD)}</td><td className={c}>{g(tS, lS)}</td>
      <td className={c}>{rD ? num(rD) : "–"}</td><td className={c}>{rS ? num(rS) : "–"}</td>
      <td className={c}>{ach(rD, tD)}</td><td className={c}>{ach(rS, tS)}</td>
      <td className={c}>{g(rD, lD)}</td><td className={c}>{g(rS, lS)}</td>
    </>);
  };
  const groups = ["YTD 2025", "Target 2026", "% GWT (Target vs '25)", "Realisasi YTD 2026", "% Ach (Real vs Target '26)", "% GWT ('26 vs '25)"];
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="min-w-max w-full text-xs">
        <thead className="bg-surface text-muted-foreground">
          <tr>
            <th rowSpan={2} className="sticky left-0 z-10 bg-surface px-3 py-2 text-left">Bulan</th>
            {groups.map((g) => <th key={g} colSpan={2} className={cn("whitespace-nowrap border-l border-border px-3 py-2 text-center", g === "Target 2026" ? "bg-warning/20 font-semibold text-warning" : "bg-background/40")}>{g}</th>)}
          </tr>
          <tr>{groups.map((g) => ["RTD", "RTS"].map((x) => <th key={g + x} className={cn("px-3 py-1.5 text-right", x === "RTD" && "border-l border-border", g === "Target 2026" && "bg-warning/10")}>{x}</th>))}</tr>
        </thead>
        <tbody>
          {layout.map((r) => {
            if (typeof r === "number") {
              const active = r === month;
              return (
                <tr key={r} className={cn("border-t border-border hover:bg-surface/50", active && "bg-primary/15")}>
                  <td className={cn("sticky left-0 z-10 whitespace-nowrap px-3 py-2 font-semibold", active ? "bg-card" : "bg-card")}>
                    {MONTHS_ID[r]}{active && <span className="ml-2 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">MTD</span>}
                  </td>
                  {cells(yd[r]!)}
                </tr>
              );
            }
            const [label, idx, kind] = r;
            return (
              <tr key={label} className={cn("border-t border-border font-bold", kind === "q" ? "bg-highlight text-foreground" : "bg-highlight/35 text-foreground")}>
                <td className={cn("sticky left-0 z-10 px-3 py-2", kind === "q" ? "bg-highlight" : "bg-card")}>{label}</td>
                {cells(sum(idx), true)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ParetoTable({ factor, outlets, total: realTotal, search = "", prevYear }: { factor: number; outlets?: Outlet[] | undefined; total?: number | undefined; search?: string; prevYear: number }) {
  const list: Outlet[] = outlets ?? OUTLETS;
  const f = outlets ? 1 : factor;
  const total = (outlets ? realTotal || 1 : OUTLETS.reduce((a, o) => a + o.value, 0) / 0.62);
  let cum = 0;
  return (
    <table className="w-full min-w-[40rem] text-sm">
      <thead className="text-xs text-muted-foreground">
        <tr className="border-b border-border"><th className="py-2 text-left">#</th><th className="text-left">Outlet</th><th className="text-left">Channel</th><th className="text-right">Realisasi</th><th className="text-right">Share</th><th className="whitespace-nowrap pl-4 text-right">vs {prevYear}</th><th className="w-44 pl-6 text-left">Kumulatif</th></tr>
      </thead>
      <tbody>
        {list.map((o, i) => {
          const s = o.value / total; cum += s;
          if (search && !o.name.toLowerCase().includes(search.toLowerCase())) return null;
          return (
            <tr key={o.name} className="border-b border-border/60 hover:bg-surface/50">
              <td className="py-2.5 font-display font-semibold text-muted-foreground">{String(i + 1).padStart(2, "0")}</td>
              <td className="whitespace-nowrap font-medium">{o.name}{cum <= 0.8 && <span className="ml-2 rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary">A</span>}</td>
              <td><span className="rounded-full bg-surface px-2 py-0.5 text-xs">{o.channel}</span></td>
              <td className="whitespace-nowrap text-right tabular-nums">{fmt(o.value * f)}</td>
              <td className="text-right tabular-nums">{pct(s)}</td>
              <td className="whitespace-nowrap pl-4 text-right">{o.ly ? <StatusTag tone={o.value >= o.ly ? "good" : "bad"}>{o.value >= o.ly ? "Naik" : "Turun"} {pct(Math.abs(o.value / o.ly - 1))}</StatusTag> : <span className="text-xs text-muted-foreground">–</span>}</td>
              <td className="pl-6"><div className="flex items-center gap-2"><div className="h-1.5 flex-1 rounded-full bg-surface"><div className="h-full rounded-full bg-primary" style={{ width: `${cum * 100}%` }} /></div><span className="w-12 text-right text-xs tabular-nums">{pct(cum)}</span></div></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
