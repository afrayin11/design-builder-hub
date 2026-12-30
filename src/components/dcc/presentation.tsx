import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronLeft, ChevronRight, FileDown, Maximize, Minimize, MonitorUp, Moon, PanelRight, RefreshCw, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { Alert } from "@/lib/alerts";
import { ROLES, type Role } from "@/lib/dcc";
import { fmt, pct, signed } from "@/lib/format";
import type { Insight } from "@/lib/insights";
import type { StockSummary } from "@/lib/stock-calc";
import { cn } from "@/lib/utils";
import { SlideTrend, type MonthRow } from "./charts";
import { PRIO, type ChannelRow, type RepRow } from "./modules";

export type SlideId = "overview" | "achievement" | "performance" | "channel" | "pareto" | "stock" | "action";
export const SLIDES: { id: SlideId; title: string; steps: number }[] = [
  { id: "overview", title: "Business Overview", steps: 1 },
  { id: "achievement", title: "Sales Achievement", steps: 3 },
  { id: "performance", title: "Sales Performance", steps: 1 },
  { id: "channel", title: "Channel & Brand", steps: 1 },
  { id: "pareto", title: "Distribution & Pareto", steps: 1 },
  { id: "stock", title: "Stock & DOI", steps: 1 },
  { id: "action", title: "Management Action", steps: 1 },
];
const ALL = SLIDES.map((s) => s.id);
/** Slides ticked by default for each perspective; the presenter can change them before starting. */
export const ROLE_SLIDES: Record<Role, SlideId[]> = {
  spv: ["overview", "performance", "pareto", "stock", "action"],
  asm: ALL,
  sm: ["overview", "achievement", "channel", "stock", "action"],
};

/** Everything the slides show, copied when the presentation starts so no slide changes mid-meeting. */
export interface Snapshot {
  at: string; title: string; role: Role; anim: boolean; slides: SlideId[];
  period: string; filters: string[]; sample: boolean; stockSample: boolean; year: number;
  kpi: { real: number; target: number; ly: number; ach: number | null; growth: number | null; rtdShare: number };
  months: MonthRow[]; reps: RepRow[]; channels: ChannelRow[];
  packs: { cat: string; val: number; gwt: number; ly: number }[];
  outlets: { name: string; channel: string; value: number }[]; outletTotal: number;
  stock: StockSummary; alerts: Alert[]; insights: Insight[];
}
export const SNAP_KEY = "dcc-present-snapshot", CHANNEL = "dcc-present";
type Remote = { idx: number; step: number; black: boolean; zoom: string | null };

export const stamp = (iso: string) => new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const achOf = (r: { real: number; target: number }) => (r.target > 0 ? r.real / r.target : null);
const byAch = (reps: RepRow[]) => [...reps].sort((a, b) => (achOf(b) ?? -1) - (achOf(a) ?? -1));
const cumShare = (s: Snapshot, n: number) => (s.outletTotal ? s.outlets.slice(0, n).reduce((a, o) => a + o.value, 0) / s.outletTotal : 0);
const doi = (d: number | null) => (d == null ? "–" : `${d.toFixed(1)} hari`);

/** The one message of each slide, written from the snapshot. */
export function headline(id: SlideId, s: Snapshot): string {
  const k = s.kpi, gap = k.real - k.target;
  switch (id) {
    case "overview": return k.ach == null ? `Realisasi ${fmt(k.real)}; target periode ini belum diisi` : `Pencapaian ${pct(k.ach)} dari target — ${gap < 0 ? "defisit" : "surplus"} ${fmt(Math.abs(gap))}`;
    case "achievement": { const run = s.months.filter((m) => m.real != null && m.target > 0), hit = run.filter((m) => (m.ach ?? 0) >= 100).length; return run.length ? `${hit} dari ${run.length} bulan berjalan mencapai target` : "Belum ada realisasi bulanan untuk dibandingkan dengan target"; }
    case "performance": { const t = s.reps.filter((r) => r.target > 0), up = t.filter((r) => r.real >= r.target).length; return t.length ? `${up} dari ${t.length} salesman berada di atas target` : "Target per salesman belum diisi"; }
    case "channel": { const c = [...s.channels].sort((a, b) => b.real - a.real)[0], p = [...s.packs].sort((a, b) => b.val - a.val)[0], tot = s.channels.reduce((a, x) => a + x.real, 0); return c && p && tot ? `${c.name} menyumbang ${pct(c.real / tot)} realisasi; ${p.cat} kemasan terbesar` : "Belum ada realisasi per channel"; }
    case "pareto": return s.outlets.length ? `${Math.min(15, s.outlets.length)} outlet teratas menyumbang ${pct(cumShare(s, 15))} realisasi` : "Belum ada data outlet";
    case "stock": return s.stockSample ? "Data persediaan belum tersedia untuk snapshot ini" : `${s.stock.criticalN} SKU kritis dan ${s.stock.overN} SKU overstock di gudang depo`;
    case "action": { const h = s.alerts.filter((a) => a.priority === "tinggi").length; return h ? `${h} hal prioritas tinggi perlu keputusan` : "Tidak ada hal prioritas tinggi pada periode ini"; }
  }
}
/** Speaker notes: shown only in the presenter console. */
export function notes(id: SlideId, s: Snapshot): string[] {
  const k = s.kpi, focus = `Sudut pandang ${ROLES[s.role].label}: ${ROLES[s.role].focus}`;
  switch (id) {
    case "overview": return [focus, ...s.insights.slice(0, 3).map((i) => i.text), "Klik angka Realisasi untuk membuka rincian bulanan."];
    case "achievement": return ["Tekan → untuk menampilkan seri satu per satu: target, realisasi, lalu % pencapaian.", k.growth != null ? `Dibanding periode sama ${s.year - 1}: ${signed(k.growth)} (${fmt(k.ly)}).` : `Pembanding ${s.year - 1} belum tersedia.`, "Klik grafik untuk tabel bulanan."];
    case "performance": { const r = byAch(s.reps).filter((x) => x.target > 0), lo = r[r.length - 1], hi = r[0]; return [hi ? `Tertinggi: ${hi.name} ${pct(hi.real / hi.target)}.` : "Target per salesman belum diisi.", lo && lo !== hi ? `Terendah: ${lo.name} ${pct(lo.real / lo.target)} — gap ${fmt(lo.target - lo.real)}.` : "", "Klik nama salesman untuk rincian bulanannya."].filter(Boolean); }
    case "channel": return [...s.packs.filter((p) => p.ly > 0 && p.gwt < 0).slice(0, 3).map((p) => `${p.cat} turun ${pct(Math.abs(p.gwt))} dibanding ${s.year - 1}.`), "Share channel dihitung dari realisasi salesman pada filter aktif."];
    case "pareto": return [`Lima outlet teratas: ${pct(cumShare(s, 5))} dari realisasi.`, "Angka outlet kumulatif tahun berjalan s/d cut-off."];
    case "stock": return s.stockSample ? ["Hubungkan sumber stok, kemudian perbarui snapshot secara eksplisit. Tidak ada angka persediaan yang diasumsikan."] : [`DOI RTD ${doi(s.stock.doiRtd)}, RTS ${doi(s.stock.doiRts)}; target DOI 45 hari.`, s.stock.overN ? `Nilai stok overstock ${fmt(s.stock.overValue)}.` : "Tidak ada SKU overstock."].filter(Boolean);
    case "action": return [focus, "Tutup dengan penanggung jawab dan tenggat untuk tiap tindakan."];
  }
}

function Big({ label, value, sub, onClick }: { label: string; value: ReactNode; sub?: ReactNode; onClick?: (() => void) | undefined }) {
  const body = <><span className="block text-[18px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</span><span className="mt-[14px] block whitespace-nowrap font-display text-[80px] font-semibold leading-none">{value}</span>{sub && <span className="mt-[14px] block text-[24px] text-muted-foreground">{sub}</span>}</>;
  return onClick ? <button type="button" onClick={onClick} className="block rounded-md text-left outline-offset-8 hover:text-primary">{body}</button> : <div>{body}</div>;
}
function HBar({ v, className }: { v: number; className?: string }) {
  return <span className="block h-[12px] rounded-full bg-surface"><span className={cn("block h-full rounded-full", className ?? "bg-primary")} style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%` }} /></span>;
}
function MonthTable({ rows }: { rows: { month: string; target: number; real: number | null }[] }) {
  return (
    <table className="w-full text-[24px] tabular-nums">
      <thead className="text-[18px] uppercase tracking-[0.12em] text-muted-foreground"><tr><th className="pb-[10px] text-left font-semibold">Bulan</th><th className="text-right font-semibold">Target</th><th className="text-right font-semibold">Realisasi</th><th className="text-right font-semibold">% Ach</th></tr></thead>
      <tbody>{rows.map((m) => <tr key={m.month} className="border-t border-border"><td className="py-[9px] font-semibold">{m.month}</td><td className="text-right">{fmt(m.target)}</td><td className="text-right">{m.real ? fmt(m.real) : "–"}</td><td className="text-right">{m.real && m.target ? pct(m.real / m.target) : "–"}</td></tr>)}</tbody>
    </table>
  );
}

function Body({ id, s, step, onZoom }: { id: SlideId; s: Snapshot; step: number; onZoom?: ((z: string | null) => void) | undefined }) {
  const k = s.kpi, gap = k.real - k.target, zoom = (z: string) => (onZoom ? () => onZoom(z) : undefined);
  if (id === "overview") {
    const t = s.reps.filter((r) => r.target > 0);
    const third = s.role === "spv" ? <Big label="SKU kritis" value={s.stock.criticalN} sub="DOI di bawah 15 hari" />
      : s.role === "asm" ? <Big label="Salesman di atas target" value={`${t.filter((r) => r.real >= r.target).length} / ${t.length}`} sub="dengan target terisi" />
      : <Big label={`Growth vs ${s.year - 1}`} value={k.growth == null ? "–" : signed(k.growth)} sub={k.growth == null ? "pembanding belum tersedia" : `${k.growth >= 0 ? "Tumbuh" : "Turun"} dari ${fmt(k.ly)}`} />;
    return (
      <div className="flex h-full flex-col justify-between">
        <div className="grid grid-cols-3 gap-[56px]">
          <Big label="Realisasi" value={fmt(k.real)} sub={k.target > 0 ? `dari target ${fmt(k.target)}` : "target belum diisi"} onClick={zoom("months")} />
          {s.role === "spv" ? <Big label="Net gap" value={k.target > 0 ? fmt(gap) : "–"} sub={k.target > 0 ? (gap < 0 ? "Defisit terhadap target" : "Surplus di atas target") : "target belum diisi"} />
            : <Big label="Pencapaian" value={k.ach == null ? "–" : pct(k.ach)} sub={k.ach == null ? "target belum diisi" : gap < 0 ? `Defisit ${fmt(-gap)}` : `Surplus ${fmt(gap)}`} />}
          {third}
        </div>
        <ul className="grid max-w-[1300px] gap-[14px] border-l-[3px] border-gold pl-[28px]">{s.insights.slice(1, 3).map((i) => <li key={i.text} className="text-[26px] leading-snug">{i.text}</li>)}</ul>
        <div>
          <div className="flex justify-between text-[22px] font-semibold"><span>RTD {pct(k.rtdShare)}</span><span>RTS {pct(1 - k.rtdShare)}</span></div>
          <div className="mt-[10px] flex h-[14px] overflow-hidden rounded-full bg-gold"><div className="bg-primary" style={{ width: `${k.rtdShare * 100}%` }} /></div>
          <p className="mt-[16px] text-[22px] text-muted-foreground">{ROLES[s.role].focus}</p>
        </div>
      </div>
    );
  }
  if (id === "achievement") return (
    <button type="button" onClick={zoom("months")} className="block h-full w-full text-left" aria-label="Buka tabel bulanan">
      <SlideTrend rows={s.months} show={step + 1} width={1424} height={500} animate={s.anim} />
    </button>
  );
  if (id === "performance") {
    const list = byAch(s.reps).slice(0, 7);
    return (
      <ol className="grid h-full content-start gap-[6px]">
        {list.map((r, i) => {
          const a = achOf(r);
          return (
            <li key={r.id}><button type="button" onClick={zoom(`rep:${r.id}`)} className="grid w-full grid-cols-[48px_300px_1fr_150px_260px] items-center gap-[20px] rounded-md py-[13px] text-left text-[26px] hover:bg-surface">
              <span className="font-display text-[22px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
              <span className="truncate font-semibold">{r.name}</span>
              <HBar v={(a ?? 0) / 1.25} className={a != null && a >= 1 ? "bg-success" : "bg-primary"} />
              <span className="text-right font-display font-semibold tabular-nums">{a == null ? "–" : pct(a)}</span>
              <span className="text-right text-[22px] text-muted-foreground tabular-nums">{a == null ? "target belum diisi" : `${r.real >= r.target ? "Surplus" : "Defisit"} ${fmt(Math.abs(r.real - r.target))}`}</span>
            </button></li>
          );
        })}
      </ol>
    );
  }
  if (id === "channel") {
    const ct = s.channels.reduce((a, x) => a + x.real, 0) || 1, pt = s.packs.reduce((a, x) => a + x.val, 0) || 1;
    const col = "text-[18px] font-semibold uppercase tracking-[0.16em] text-muted-foreground";
    return (
      <div className="grid h-full grid-cols-2 gap-[72px]">
        <div><p className={col}>Channel · share realisasi</p>
          {[...s.channels].sort((a, b) => b.real - a.real).map((c) => <div key={c.name} className="mt-[26px]"><div className="mb-[10px] flex justify-between text-[26px]"><span className="font-semibold">{c.name}</span><span className="tabular-nums">{pct(c.real / ct)} · {fmt(c.real)}</span></div><HBar v={c.real / ct} className="bg-chart-3" /></div>)}</div>
        <div><p className={col}>Kemasan · share nilai dan growth</p>
          {[...s.packs].sort((a, b) => b.val - a.val).map((p) => <div key={p.cat} className="mt-[18px]"><div className="mb-[8px] flex justify-between text-[24px]"><span className="font-semibold">{p.cat}</span><span className="tabular-nums">{pct(p.val / pt)}{p.ly > 0 && <span className={cn("ml-[14px]", p.gwt >= 0 ? "text-success" : "text-danger")}>{p.gwt >= 0 ? "▲" : "▼"} {signed(p.gwt)}</span>}</span></div><HBar v={p.val / pt} /></div>)}</div>
      </div>
    );
  }
  if (id === "pareto") return (
    <div className="grid h-full grid-cols-[1fr_380px] gap-[72px]">
      <ol>{s.outlets.slice(0, 7).map((o, i) => <li key={o.name} className="grid grid-cols-[48px_1fr_190px_110px] items-center gap-[16px] border-b border-border py-[14px] text-[25px]"><span className="font-display text-[22px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</span><span className="truncate font-semibold">{o.name}</span><span className="text-right tabular-nums">{fmt(o.value)}</span><span className="text-right text-muted-foreground tabular-nums">{s.outletTotal ? pct(o.value / s.outletTotal) : "–"}</span></li>)}</ol>
      <div className="space-y-[44px]"><Big label="Top 5 outlet" value={pct(cumShare(s, 5))} sub="dari realisasi" /><Big label="Top 15 outlet" value={pct(cumShare(s, 15))} sub="dari realisasi" /></div>
    </div>
  );
  if (id === "stock") return (
    <div className="flex h-full flex-col justify-between">
      <div className="grid grid-cols-4 gap-[40px]">
        <Big label="DOI RTD" value={s.stock.doiRtd == null ? "–" : s.stock.doiRtd.toFixed(1)} sub="hari · target 45" />
        <Big label="DOI RTS" value={s.stock.doiRts == null ? "–" : s.stock.doiRts.toFixed(1)} sub="hari · target 45" />
        <Big label="SKU kritis" value={s.stock.criticalN} sub="DOI di bawah 15 hari" />
        <Big label="SKU overstock" value={s.stock.overN} sub="DOI di atas 59 hari" />
      </div>
      <div><p className="text-[18px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{s.stock.critical.length ? "Paling mendesak" : "Tidak ada SKU kritis"}</p>
        <ul className="mt-[10px] grid grid-cols-2 gap-x-[56px]">{s.stock.critical.slice(0, 4).map((c) => <li key={c.code} className="flex justify-between gap-[16px] border-b border-border py-[12px] text-[24px]"><span className="truncate font-semibold">{c.name}</span><span className="shrink-0 tabular-nums text-danger">{c.doi.toFixed(1)} hari</span></li>)}</ul></div>
    </div>
  );
  return (
    <ol className="grid h-full content-start">
      {s.alerts.slice(0, 4).map((a) => (
        <li key={a.id} className="grid grid-cols-[230px_1fr] gap-[32px] border-b border-border py-[20px]">
          <span className={cn("text-[20px] font-semibold uppercase tracking-[0.12em]", a.priority === "tinggi" ? "text-danger" : a.priority === "sedang" ? "text-accent-gold" : "text-success")}>{PRIO[a.priority].label}</span>
          <span><span className="block font-display text-[32px] font-semibold leading-tight">{a.title}</span><span className="mt-[6px] block text-[23px] text-muted-foreground">{a.action}</span></span>
        </li>
      ))}
      {!s.alerts.length && <li className="text-[26px] text-muted-foreground">Tidak ada alert pada filter ini.</li>}
    </ol>
  );
}

/** One slide on the fixed 1600 x 900 canvas. */
export function Slide({ s, idx, step, zoom, onZoom }: { s: Snapshot; idx: number; step: number; zoom: string | null; onZoom?: ((z: string | null) => void) | undefined }) {
  const id = s.slides[idx] ?? "overview", meta = SLIDES.find((x) => x.id === id)!;
  const rep = zoom?.startsWith("rep:") ? s.reps.find((r) => r.id === zoom.slice(4)) : undefined;
  const sample = id === "stock" ? s.stockSample : s.sample;
  return (
    <div className="relative flex h-[900px] w-[1600px] flex-col overflow-hidden bg-paper px-[88px] pb-[48px] pt-[60px] text-foreground">
      <div className="flex items-center justify-between text-[18px] font-semibold uppercase tracking-[0.22em]"><span className="text-accent-gold">{s.title} · {String(idx + 1).padStart(2, "0")} {meta.title}</span><span className="text-muted-foreground">{s.period}</span></div>
      <div className="mt-[18px] h-[2px] w-[96px] bg-gold" />
      <h2 key={id} className="anim-rise mt-[26px] max-w-[1360px] font-display text-[56px] font-semibold leading-[1.1]">{headline(id, s)}</h2>
      <div key={`${id}-b`} className="anim-fade mt-[36px] min-h-0 flex-1">{sample ? <p className="max-w-[1100px] text-[32px] leading-relaxed text-muted-foreground">Hubungkan sumber data dan perbarui snapshot untuk menampilkan analisis. Tidak ada data contoh atau angka perkiraan yang ditampilkan.</p> : <Body id={id} s={s} step={step} onZoom={onZoom} />}</div>
      <div className="mt-[18px] flex items-center justify-between gap-[24px] border-t border-border pt-[14px] text-[16px] text-muted-foreground"><span className="truncate">Snapshot {stamp(s.at)} · {s.filters.join(" · ")}</span><span className="shrink-0 tabular-nums">{idx + 1} / {s.slides.length}</span></div>
      {sample && <span className="absolute right-[88px] top-[104px] rounded-sm border-2 border-danger px-[14px] py-[4px] text-[18px] font-bold uppercase tracking-[0.14em] text-danger">Belum tersedia</span>}
      {zoom && (
        <div className="anim-fade absolute inset-0 flex flex-col bg-paper px-[88px] py-[60px]">
          <button type="button" onClick={() => onZoom?.(null)} className="inline-flex items-center gap-[10px] self-start text-[20px] font-semibold text-primary"><ArrowLeft className="h-[22px] w-[22px]" aria-hidden />Kembali ke slide</button>
          <h2 className="mt-[18px] font-display text-[44px] font-semibold">{rep ? `${rep.name} · target vs realisasi bulanan` : "Target vs realisasi per bulan"}</h2>
          <div className="mt-[20px] min-h-0 flex-1 overflow-hidden"><MonthTable rows={rep ? rep.months : s.months} /></div>
        </div>
      )}
    </div>
  );
}

/** Fits the 1600 x 900 canvas into whatever space its parent has. */
export function Scaled({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const fit = () => setK(Math.min(el.clientWidth / 1600, el.clientHeight / 900));
    fit(); const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="relative h-full w-full overflow-hidden">
      <div className={cn("absolute left-1/2 top-1/2 origin-center shadow-2xl", !k && "invisible")} style={{ width: 1600, height: 900, transform: `translate(-50%, -50%) scale(${k})` }}>{children}</div>
    </div>
  );
}

export interface PrepInfo { period: string; filters: string[]; sources: string[] }
export function PrepDialog({ open, onOpenChange, role, info, onStart, preferredMotion }: { open: boolean; onOpenChange: (b: boolean) => void; role: Role; info: PrepInfo; onStart: (c: { title: string; slides: SlideId[]; anim: boolean }) => void; preferredMotion: boolean }) {
  const [title, setTitle] = useState("SOSRO DCC · Business Review");
  const [picked, setPicked] = useState<SlideId[]>(ROLE_SLIDES[role]);
  const [anim, setAnim] = useState(true);
  useEffect(() => { if (open) { setPicked(ROLE_SLIDES[role]); setAnim(preferredMotion && !matchMedia("(prefers-reduced-motion: reduce)").matches); } }, [open, role, preferredMotion]);
  const head = "text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle className="font-display text-xl">Siapkan presentasi</DialogTitle><DialogDescription>Slide dibuat dari filter yang sedang aktif. Data dikunci saat presentasi dimulai.</DialogDescription></DialogHeader>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="deck-title">Judul presentasi</Label><Input id="deck-title" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
            <div><p className={head}>Periode laporan</p><p className="mt-1 text-sm font-semibold">{info.period}</p></div>
            <div><p className={head}>Filter aktif</p><ul className="mt-1.5 flex flex-wrap gap-1.5">{info.filters.map((f) => <li key={f} className="rounded-sm border border-border px-2 py-0.5 text-xs">{f}</li>)}</ul></div>
            <div><p className={head}>Sudut pandang</p><p className="mt-1 text-sm font-semibold">{ROLES[role].label} · {ROLES[role].tag}</p><p className="text-xs text-muted-foreground">{ROLES[role].focus}</p></div>
            <div><p className={head}>Snapshot data</p><ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">{info.sources.map((x) => <li key={x}>{x}</li>)}</ul></div>
          </div>
          <div className="space-y-4">
            <fieldset><legend className={head}>Slide yang disertakan</legend>
              <ul className="mt-1.5 divide-y divide-border rounded-md border border-border">
                {SLIDES.map((sl, i) => { const on = picked.includes(sl.id); return (
                  <li key={sl.id}><label className="flex min-h-10 cursor-pointer items-center gap-2.5 px-3 text-sm"><Checkbox checked={on} onCheckedChange={() => setPicked(on ? picked.filter((x) => x !== sl.id) : ALL.filter((x) => x === sl.id || picked.includes(x)))} /><span className="font-display text-xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>{sl.title}</label></li>
                ); })}
              </ul>
            </fieldset>
            <label className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2.5 text-sm"><span><span className="block font-medium">Animasi transisi</span><span className="block text-xs text-muted-foreground">Matikan untuk tampilan tanpa gerak.</span></span><Switch checked={anim} onCheckedChange={setAnim} aria-label="Animasi transisi" /></label>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-xs text-muted-foreground">→ / Spasi lanjut · ← kembali · F layar penuh · P konsol presenter · B layar hitam · Esc keluar</p>
          <button type="button" disabled={!picked.length} onClick={() => onStart({ title: title.trim() || "SOSRO DCC", slides: picked, anim })} className="inline-flex min-h-10 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-40">Mulai presentasi</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const clock = (ms: number) => { const t = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };

export function Presentation({ snap, onExit, onRebuild }: { snap: Snapshot; onExit: () => void; onRebuild: () => void }) {
  const root = useRef<HTMLDivElement>(null), chan = useRef<BroadcastChannel | null>(null);
  const total = snap.slides.length, stepsOf = (i: number) => SLIDES.find((x) => x.id === snap.slides[i])?.steps ?? 1;
  const [st, setSt] = useState<Remote>({ idx: 0, step: 0, black: false, zoom: null });
  const [con, setCon] = useState(false), [fs, setFs] = useState(false), [aud, setAud] = useState(false), [msg, setMsg] = useState("");
  const [t0] = useState(() => Date.now()), [now, setNow] = useState(t0);
  const idx = Math.min(st.idx, total - 1), { step, black, zoom } = st;
  const cur = useRef(st); cur.current = { ...st, idx };

  const go = useCallback((i: number, s = 0) => setSt((p) => ({ ...p, idx: Math.max(0, Math.min(total - 1, i)), step: s, zoom: null })), [total]);
  const next = () => { const c = cur.current; if (c.step < stepsOf(c.idx) - 1) setSt({ ...c, step: c.step + 1 }); else if (c.idx < total - 1) go(c.idx + 1); };
  const prev = () => { const c = cur.current; if (c.step > 0) setSt({ ...c, step: c.step - 1 }); else if (c.idx > 0) go(c.idx - 1, stepsOf(c.idx - 1) - 1); };
  const setZoom = (z: string | null) => setSt((p) => ({ ...p, zoom: z }));
  const toggleBlack = () => setSt((p) => ({ ...p, black: !p.black }));
  const toggleFs = () => {
    setMsg("");
    if (document.fullscreenElement) { void document.exitFullscreen().catch(() => {}); return; }
    const el = root.current;
    if (!el?.requestFullscreen) { setMsg("Browser ini tidak mendukung layar penuh."); return; }
    el.requestFullscreen().catch(() => setMsg("Layar penuh ditolak browser. Coba lagi dengan tombol F atau buka dasbor di tab tersendiri."));
  };
  const exit = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); onExit(); };
  const openAudience = () => {
    setMsg("");
    const w = window.open("/audience", "dcc-audience", "popup,width=1280,height=720");
    if (!w) setMsg("Jendela audiens diblokir browser. Izinkan pop-up, atau pakai panel presenter satu layar.");
  };
  const act = useRef({ next, prev, toggleBlack }); act.current = { next, prev, toggleBlack };

  useEffect(() => { const h = () => setFs(!!document.fullscreenElement); document.addEventListener("fullscreenchange", h); return () => document.removeEventListener("fullscreenchange", h); }, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  // the dashboard underneath must not scroll while presenting
  useEffect(() => { const el = document.documentElement, o = el.style.overflow; el.style.overflow = "hidden"; window.scrollTo(0, 0); return () => { el.style.overflow = o; }; }, []);
  // the audience window (if any) follows this one
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(CHANNEL); chan.current = c;
    c.onmessage = (e: MessageEvent<{ type: string; cmd?: string }>) => {
      const m = e.data;
      if (m.type === "hello") { setAud(true); setCon(true); c.postMessage({ type: "state", ...cur.current }); }
      if (m.type === "bye") setAud(false);
      if (m.type === "cmd") { if (m.cmd === "next") act.current.next(); if (m.cmd === "prev") act.current.prev(); if (m.cmd === "black") act.current.toggleBlack(); }
    };
    return () => { c.postMessage({ type: "end" }); c.close(); chan.current = null; try { localStorage.removeItem(SNAP_KEY); } catch { /* ignore */ } };
  }, []);
  useEffect(() => { chan.current?.postMessage({ type: "state", idx, step, black, zoom }); }, [idx, step, black, zoom]);
  useEffect(() => { try { localStorage.setItem(SNAP_KEY, JSON.stringify(snap)); } catch { /* ignore */ } chan.current?.postMessage({ type: "snapshot" }); }, [snap]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /INPUT|SELECT|TEXTAREA/.test(t.tagName)) return;
      const k = e.key;
      if (k === "ArrowRight" || k === " " || k === "PageDown") { e.preventDefault(); next(); }
      else if (k === "ArrowLeft" || k === "PageUp") { e.preventDefault(); prev(); }
      else if (k === "Home") { e.preventDefault(); go(0); }
      else if (k === "End") { e.preventDefault(); go(total - 1, stepsOf(total - 1) - 1); }
      else if (k === "f" || k === "F") toggleFs();
      else if (k === "p" || k === "P") setCon((v) => !v);
      else if (k === "b" || k === "B") toggleBlack();
      else if (k === "Escape") {
        // one layer at a time; while in browser fullscreen the browser itself handles Esc
        const c = cur.current;
        if (c.black) toggleBlack(); else if (c.zoom) setZoom(null); else if (con) setCon(false); else if (!document.fullscreenElement) exit();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const ib = "grid h-10 w-10 shrink-0 place-items-center rounded-md text-primary-foreground/80 hover:bg-primary-foreground/10 hover:text-primary-foreground disabled:opacity-30";
  const id = snap.slides[idx] ?? "overview";
  const stage = (interactive: boolean) => (
    <div className="relative h-full w-full">
      <Scaled><Slide key={idx} s={snap} idx={idx} step={step} zoom={zoom} onZoom={interactive ? setZoom : undefined} /></Scaled>
      {black && <div className="absolute inset-0 z-10 grid place-items-center bg-screen-off text-xs uppercase tracking-[0.2em] text-primary-foreground/30">{con ? "Layar hitam aktif · tekan B" : ""}</div>}
    </div>
  );
  return (
    <div ref={root} role="dialog" aria-modal="true" aria-label="Mode Presentasi" className={cn("fixed inset-0 z-50 flex flex-col bg-stage text-primary-foreground", !snap.anim && "no-motion")}>
      {con ? (
        <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)]">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-primary-foreground/10 px-4 py-2.5 text-sm">
            <p className="font-display text-base font-semibold">Konsol presenter</p>
            <p className="tabular-nums" aria-label="Durasi presentasi"><span className="text-primary-foreground/60">Durasi </span>{clock(now - t0)}</p>
            <p className="text-primary-foreground/60">Snapshot {stamp(snap.at)}</p>
            <p className="ml-auto text-xs text-gold">{aud ? "Layar audiens terbuka di jendela terpisah — catatan hanya terlihat di sini" : "Satu layar: konsol ini ikut terlihat bila layar dibagikan. Buka layar audiens untuk memisahkannya."}</p>
          </div>
          <div className="grid min-h-0 gap-4 overflow-y-auto p-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="min-w-0"><p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary-foreground/60">Slide saat ini · {idx + 1} / {total}</p><div className="aspect-video">{stage(true)}</div></div>
            <div className="min-w-0 space-y-4">
              <div><p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary-foreground/60">Berikutnya</p>
                <div className="aspect-video max-w-md">{idx < total - 1 ? <Scaled><Slide s={snap} idx={idx + 1} step={9} zoom={null} /></Scaled> : <div className="grid h-full place-items-center rounded-md border border-primary-foreground/15 text-sm text-primary-foreground/60">Akhir presentasi</div>}</div></div>
              <div><p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary-foreground/60">Catatan pembicara</p>
                <ul className="space-y-1.5 text-sm leading-relaxed">{notes(id, snap).map((n) => <li key={n} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-gold" />{n}</li>)}</ul></div>
              <nav aria-label="Daftar slide"><p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary-foreground/60">Navigasi slide</p>
                <ol className="grid gap-0.5">{snap.slides.map((sid, i) => <li key={sid}><button type="button" onClick={() => go(i)} aria-current={i === idx ? "true" : undefined} className={cn("flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm", i === idx ? "bg-primary-foreground/15 font-semibold" : "text-primary-foreground/75 hover:bg-primary-foreground/10")}><span className="font-display text-xs text-gold">{String(i + 1).padStart(2, "0")}</span>{SLIDES.find((x) => x.id === sid)?.title}</button></li>)}</ol></nav>
            </div>
          </div>
        </div>
      ) : <div className="min-h-0 flex-1 p-2 sm:p-4">{stage(true)}</div>}
      {msg && <p role="alert" className="border-t border-primary-foreground/10 bg-danger px-4 py-2 text-center text-sm text-destructive-foreground">{msg}</p>}
      <div className="flex items-center gap-1 border-t border-primary-foreground/10 px-2 py-1.5 sm:px-3">
        <button type="button" onClick={prev} disabled={idx === 0 && step === 0} aria-label="Slide sebelumnya" title="Sebelumnya (←)" className={ib}><ChevronLeft className="h-5 w-5" /></button>
        <p className="w-14 text-center text-sm tabular-nums" aria-label="Progres slide">{String(idx + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}</p>
        <button type="button" onClick={next} disabled={idx === total - 1 && step >= stepsOf(idx) - 1} aria-label="Slide berikutnya" title="Berikutnya (→ / Spasi)" className={ib}><ChevronRight className="h-5 w-5" /></button>
        <div className="mx-2 hidden h-1 flex-1 overflow-hidden rounded-full bg-primary-foreground/15 sm:block" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={idx + 1}><div className="h-full bg-gold transition-[width] duration-300" style={{ width: `${((idx + 1) / total) * 100}%` }} /></div>
        <span className="flex-1 sm:hidden" />
        <button type="button" onClick={toggleBlack} aria-pressed={black} aria-label="Layar hitam" title="Layar hitam (B)" className={cn(ib, black && "bg-primary-foreground/20 text-primary-foreground")}><Moon className="h-5 w-5" /></button>
        <button type="button" onClick={() => setCon(!con)} aria-pressed={con} aria-label="Konsol presenter" title="Konsol presenter (P)" className={cn(ib, con && "bg-primary-foreground/20 text-primary-foreground")}><PanelRight className="h-5 w-5" /></button>
        <button type="button" onClick={openAudience} aria-label="Buka layar audiens di jendela terpisah" title="Layar audiens di jendela terpisah" className={cn(ib, "hidden sm:grid")}><MonitorUp className="h-5 w-5" /></button>
        <button type="button" onClick={onRebuild} aria-label="Perbarui data dan susun ulang slide" title="Perbarui data dan susun ulang slide" className={ib}><RefreshCw className="h-5 w-5" /></button>
        <Link to="/presentation-report" target="_blank" rel="noopener" aria-label="PDF presentasi dari snapshot" title="PDF presentasi dari snapshot" className={ib}><FileDown className="h-5 w-5" /></Link>
        <button type="button" onClick={toggleFs} aria-pressed={fs} aria-label={fs ? "Keluar layar penuh" : "Layar penuh"} title="Layar penuh (F)" className={ib}>{fs ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}</button>
        <button type="button" onClick={exit} aria-label="Keluar presentasi" title="Keluar (Esc)" className={ib}><X className="h-5 w-5" /></button>
      </div>
    </div>
  );
}

/** Audience window: slides only, driven by the presenter's window. */
export function AudienceView() {
  const root = useRef<HTMLDivElement>(null), chan = useRef<BroadcastChannel | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null), [ready, setReady] = useState(false);
  const [st, setSt] = useState<Remote>({ idx: 0, step: 0, black: false, zoom: null }), [fs, setFs] = useState(false);
  useEffect(() => {
    const load = () => { try { setSnap(JSON.parse(localStorage.getItem(SNAP_KEY) || "null")); } catch { setSnap(null); } };
    load(); setReady(true);
    const c = new BroadcastChannel(CHANNEL); chan.current = c;
    c.onmessage = (e: MessageEvent<{ type: string } & Partial<Remote>>) => {
      const m = e.data;
      if (m.type === "state") setSt({ idx: m.idx ?? 0, step: m.step ?? 0, black: !!m.black, zoom: m.zoom ?? null });
      if (m.type === "snapshot") load();
      if (m.type === "end") setSnap(null);
    };
    c.postMessage({ type: "hello" });
    const bye = () => c.postMessage({ type: "bye" });
    const full = () => setFs(!!document.fullscreenElement);
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") c.postMessage({ type: "cmd", cmd: "next" });
      if (e.key === "ArrowLeft" || e.key === "PageUp") c.postMessage({ type: "cmd", cmd: "prev" });
      if (e.key === "b" || e.key === "B") c.postMessage({ type: "cmd", cmd: "black" });
      if (e.key === "f" || e.key === "F") { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); else void root.current?.requestFullscreen?.().catch(() => {}); }
    };
    window.addEventListener("beforeunload", bye); document.addEventListener("fullscreenchange", full); window.addEventListener("keydown", key);
    return () => { bye(); c.close(); window.removeEventListener("beforeunload", bye); document.removeEventListener("fullscreenchange", full); window.removeEventListener("keydown", key); };
  }, []);
  return (
    <div ref={root} className={cn("fixed inset-0 flex flex-col bg-stage text-primary-foreground", snap && !snap.anim && "no-motion")}>
      <div className="relative min-h-0 flex-1">
        {snap ? <Scaled><Slide key={st.idx} s={snap} idx={Math.min(st.idx, snap.slides.length - 1)} step={st.step} zoom={st.zoom} /></Scaled>
          : ready && <div className="grid h-full place-items-center px-6 text-center"><div><p className="font-display text-2xl font-semibold">Belum ada presentasi aktif</p><p className="mt-2 text-sm text-primary-foreground/70">Mulai Mode Presentasi dari dasbor, lalu buka layar audiens dari bilah kontrol.</p></div></div>}
        {st.black && <div className="absolute inset-0 bg-screen-off" />}
      </div>
      {snap && !fs && <p className="py-1.5 text-center text-xs text-primary-foreground/60">Layar audiens · tekan F untuk layar penuh</p>}
    </div>
  );
}
