import { useState, type ReactNode } from "react";
import { ArrowRight, ChevronDown, Download, Printer } from "lucide-react";
import type { Alert, Priority } from "@/lib/alerts";
import type { ModId } from "@/lib/dcc";
import { fmt, pct, rpFull, signed } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TrendChart, type MonthRow } from "./charts";
import { Empty, Meter, Panel, Seg, Stat, StatusTag, type Tone } from "./ui";

export interface RepRow { id: string; name: string; badge: string; channel: string; real: number; target: number; ly: number; months: { month: string; target: number; real: number }[] }
const achOf = (r: { real: number; target: number }) => (r.target > 0 ? r.real / r.target : null);

/** Salesman ranking as rows with an achievement bar; works as-is on phones. */
export function RankList({ rows, limit, detail }: { rows: RepRow[]; limit?: number; detail?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const list = limit ? rows.slice(0, limit) : rows;
  if (!list.length) return <Empty>Tidak ada salesman pada filter ini.</Empty>;
  return (
    <ol className="divide-y divide-border">
      {list.map((r, i) => {
        const ach = achOf(r), gap = r.real - r.target, isOpen = open === r.id;
        const body = (
          <>
            <span className="font-display text-sm font-semibold text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
            <span className="min-w-0">
              <span className="flex items-center gap-2"><span className="truncate text-sm font-semibold">{r.name}</span><span className="shrink-0 rounded-sm border border-border px-1.5 text-[10px] font-semibold text-muted-foreground">{r.badge}</span></span>
              <Meter value={ach ?? 0} className="mt-2" />
              <span className="mt-1.5 block truncate text-xs text-muted-foreground tabular-nums">{fmt(r.real)} dari {r.target > 0 ? fmt(r.target) : "target belum diisi"}</span>
            </span>
            <span className="text-right">
              <span className="block font-display text-lg font-semibold leading-none tabular-nums">{ach == null ? "–" : pct(ach)}</span>
              {ach != null && <StatusTag tone={gap >= 0 ? "good" : "bad"} className="mt-1.5 justify-end">{gap >= 0 ? "Surplus" : "Defisit"} {fmt(Math.abs(gap))}</StatusTag>}
            </span>
            {detail && <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", isOpen && "rotate-180")} aria-hidden />}
          </>
        );
        const grid = cn("grid w-full items-center gap-x-3 px-4 py-3.5 text-left sm:px-5", detail ? "grid-cols-[1.5rem_minmax(0,1fr)_auto_1rem]" : "grid-cols-[1.5rem_minmax(0,1fr)_auto]");
        return (
          <li key={r.id}>
            {detail ? <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)} className={cn(grid, "hover:bg-surface/60")}>{body}</button> : <div className={grid}>{body}</div>}
            {detail && isOpen && (
              <div className="overflow-x-auto border-t border-border bg-surface/40 px-4 py-3 sm:px-5">
                <p className="mb-2 text-xs text-muted-foreground">Rincian bulanan {r.name}{r.ly > 0 && <> · periode sama tahun lalu {fmt(r.ly)} ({signed(r.real / r.ly - 1)})</>}</p>
                <table className="w-full min-w-[22rem] text-xs tabular-nums">
                  <thead className="text-muted-foreground"><tr><th className="py-1 text-left font-medium">Bulan</th><th className="text-right font-medium">Target</th><th className="text-right font-medium">Realisasi</th><th className="text-right font-medium">% Ach</th></tr></thead>
                  <tbody>{r.months.map((m) => <tr key={m.month} className="border-t border-border/70"><td className="py-1.5 font-semibold">{m.month}</td><td className="text-right" title={rpFull(m.target)}>{fmt(m.target)}</td><td className="text-right" title={rpFull(m.real)}>{m.real ? fmt(m.real) : "–"}</td><td className="text-right">{m.real && m.target ? pct(m.real / m.target) : "–"}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export interface ChannelRow { name: string; real: number; target: number }
export function ChannelTable({ rows }: { rows: ChannelRow[] }) {
  const total = rows.reduce((a, r) => a + r.real, 0);
  if (!rows.length) return <Empty>Tidak ada channel pada filter ini.</Empty>;
  return (
    <ul className="divide-y divide-border">
      {rows.map((r) => {
        const ach = achOf(r), share = total ? r.real / total : 0;
        return (
          <li key={r.name} className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-5">
            <span className="text-sm font-semibold">{r.name}</span>
            <span className="min-w-0"><span className="block h-1.5 rounded-full bg-surface"><span className="block h-full rounded-full bg-chart-3" style={{ width: `${share * 100}%` }} /></span><span className="mt-1.5 block truncate text-xs text-muted-foreground tabular-nums">{fmt(r.real)} · {pct(share)} dari realisasi</span></span>
            <span className="text-right text-sm font-semibold tabular-nums">{ach == null ? "–" : pct(ach)}<span className="block text-[10px] font-normal text-muted-foreground">Ach</span></span>
          </li>
        );
      })}
    </ul>
  );
}

type Sort = "ach" | "real" | "gap";
export function SalesModule({ reps, channels, trend, spanLabel, catSeg }: { reps: RepRow[]; channels: ChannelRow[]; trend: MonthRow[]; spanLabel: string; catSeg: ReactNode }) {
  const [sort, setSort] = useState<Sort>("ach");
  const sorted = [...reps].sort((a, b) => sort === "real" ? b.real - a.real : sort === "gap" ? (a.real - a.target) - (b.real - b.target) : (achOf(b) ?? -1) - (achOf(a) ?? -1));
  const withT = reps.filter((r) => r.target > 0), above = withT.filter((r) => r.real >= r.target).length;
  const top = [...reps].sort((a, b) => b.real - a.real)[0];
  const worst = [...withT].sort((a, b) => (a.real - a.target) - (b.real - b.target))[0];
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
        <Stat label="Di atas target" value={`${above} / ${withT.length}`} sub="salesman dengan target terisi" />
        <Stat label="Realisasi tertinggi" value={top ? top.name : "–"} sub={top ? fmt(top.real) : undefined} />
        <div className="col-span-2 lg:col-span-1"><Stat label="Gap terbesar" value={worst && worst.real < worst.target ? worst.name : "–"} sub={worst && worst.real < worst.target ? `Defisit ${fmt(worst.target - worst.real)}` : "Tidak ada salesman di bawah target"} /></div>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel flush className="xl:col-span-2" title="Ranking salesman" note={`Target vs realisasi · ${spanLabel} · ketuk baris untuk rincian bulanan`}
          action={<Seg label="Urutkan ranking" value={sort} onChange={setSort} options={[["ach", "% Ach"], ["real", "Realisasi"], ["gap", "Gap terbesar"]] as const} />}>
          <RankList rows={sorted} detail />
        </Panel>
        <Panel flush title="Analisis channel" note="Kontribusi dan pencapaian per channel"><ChannelTable rows={channels} /></Panel>
      </div>
      <Panel title="Tren bulanan · target vs realisasi" note="Sesuai salesman dan channel yang dipilih" action={catSeg}><TrendChart rows={trend} /></Panel>
    </>
  );
}

export const PRIO: Record<Priority, { tone: Tone; label: string }> = { tinggi: { tone: "bad", label: "Prioritas tinggi" }, sedang: { tone: "warn", label: "Prioritas sedang" }, rendah: { tone: "good", label: "Informasi" } };
export function AlertCard({ a, go, compact }: { a: Alert; go: (m: ModId) => void; compact?: boolean }) {
  return (
    <article className={cn("border-l-2 px-4 py-3.5 sm:px-5", a.priority === "tinggi" ? "border-l-danger" : a.priority === "sedang" ? "border-l-gold" : "border-l-success")}>
      <StatusTag tone={PRIO[a.priority].tone}>{PRIO[a.priority].label}</StatusTag>
      <h4 className="mt-1 font-display text-base font-semibold leading-snug">{a.title}</h4>
      {compact ? <p className="mt-1 text-sm text-muted-foreground">{a.action}</p> : (
        <dl className="mt-3 grid gap-x-6 gap-y-2.5 text-sm sm:grid-cols-2">
          {([["Mengapa penting", a.why], ["Dampak bisnis", a.impact], ["Periode", a.period], ["Tindakan yang disarankan", a.action]] as const).map(([k, v]) => (
            <div key={k} className="min-w-0"><dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{k}</dt><dd className="mt-0.5">{v}</dd></div>
          ))}
        </dl>
      )}
      <button type="button" onClick={() => go(a.module)} className="mt-3 inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-primary hover:underline">Buka modul terkait<ArrowRight className="h-3.5 w-3.5" aria-hidden /></button>
    </article>
  );
}
export function AlertsModule({ alerts, go }: { alerts: Alert[]; go: (m: ModId) => void }) {
  const [f, setF] = useState<"all" | Priority>("all");
  const list = alerts.filter((a) => f === "all" || a.priority === f);
  const n = (p: Priority) => alerts.filter((a) => a.priority === p).length;
  return (
    <Panel flush title="Yang perlu perhatian" note="Disusun dari angka pada filter aktif. Tinggi: pencapaian di bawah 90%, salesman di bawah 80%, atau SKU dengan DOI di bawah 15 hari."
      action={<Seg label="Saring prioritas" value={f} onChange={setF} options={[["all", `Semua (${alerts.length})`], ["tinggi", `Tinggi (${n("tinggi")})`], ["sedang", `Sedang (${n("sedang")})`], ["rendah", `Info (${n("rendah")})`]] as const} />}>
      {list.length ? <div className="divide-y divide-border">{list.map((a) => <AlertCard key={a.id} a={a} go={go} />)}</div> : <Empty>Tidak ada alert pada prioritas ini.</Empty>}
    </Panel>
  );
}

export interface SourceStatus { name: string; tone: Tone; status: string; count: string; at: string; note: string }
export function DataStatus({ sources }: { sources: SourceStatus[] }) {
  return (
    <Panel flush title="Status sumber data" note="Terverifikasi = dibaca dari file atau sheet pada sesi ini. Ringkasan = angka tersimpan dari sinkronisasi sebelumnya. Contoh = bukan data depo.">
      <ul className="divide-y divide-border">
        {sources.map((s) => (
          <li key={s.name} className="grid gap-x-4 gap-y-1 px-4 py-3.5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] sm:items-center sm:px-5">
            <div className="min-w-0"><p className="text-sm font-semibold">{s.name}</p><p className="break-words text-xs text-muted-foreground">{s.note}</p></div>
            <StatusTag tone={s.tone}>{s.status}</StatusTag>
            <p className="text-xs text-muted-foreground tabular-nums sm:text-right">{s.count}<span className="block">{s.at}</span></p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function ReportModule({ pages, onPrint, exports }: { pages: { id: ModId; label: string }[]; onPrint: (m: ModId) => void; exports: { label: string; note: string; run: () => void }[] }) {
  const row = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-5";
  const btn = "inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold hover:border-primary hover:text-primary";
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel flush title="Cetak / simpan PDF" note="A4 mendatar, sesuai filter aktif. Pilih “Simpan sebagai PDF” di dialog cetak.">
        <ul className="divide-y divide-border">{pages.map((p) => <li key={p.id} className={row}><span className="truncate text-sm font-medium">{p.label}</span><button type="button" onClick={() => onPrint(p.id)} className={btn}><Printer className="h-3.5 w-3.5" aria-hidden />Cetak</button></li>)}</ul>
      </Panel>
      <Panel flush title="Unduh data (CSV)" note="Angka yang sama dengan yang tampil di layar, untuk Excel.">
        <ul className="divide-y divide-border">{exports.map((e) => <li key={e.label} className={row}><span className="min-w-0"><span className="block truncate text-sm font-medium">{e.label}</span><span className="block truncate text-xs text-muted-foreground">{e.note}</span></span><button type="button" onClick={e.run} className={btn}><Download className="h-3.5 w-3.5" aria-hidden />Unduh</button></li>)}</ul>
      </Panel>
    </div>
  );
}
