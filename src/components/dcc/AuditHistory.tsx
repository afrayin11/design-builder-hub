import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Panel, StatusTag } from "./ui";
import { stamp } from "./presentation";
import { rpFull } from "@/lib/format";
import { MONTHS } from "@/lib/sosro-data";
type Value = { targets?: { rtd: number; rts: number }[]; scoped?: Record<string, { rtd: number; rts: number }[]>; adjustment?: number };
/** Database-held audit trail. Pages request at most 50 entries, never silently assume the first page is complete. */
export function AuditHistory({ kind }: { kind: "sync" | "target" }) {
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["dcc-audit", kind, page], queryFn: async () => {
    if (kind === "sync") {
      const r = await supabase.from("dcc_sync_logs").select("id,actor_email,started_at,slot,source_name,source_url,result,record_count,message", { count: "exact" }).order("started_at", { ascending: false }).order("id").range(page * 50, page * 50 + 49);
      if (r.error) throw new Error(r.error.message);
      return { sync: r.data, targets: [], count: r.count ?? 0 };
    }
    const r = await supabase.from("dcc_target_history").select("id,actor_email,changed_at,version,reason,previous_value,new_value", { count: "exact" }).order("changed_at", { ascending: false }).order("id").range(page * 50, page * 50 + 49);
    if (r.error) throw new Error(r.error.message);
    return { sync: [], targets: r.data, count: r.count ?? 0 };
  } });
  const titles = ["Penjualan baseline", "Realisasi", "Target", "Stok"];
  return <Panel flush title={kind === "sync" ? "Riwayat Sync" : "Riwayat target resmi"} note={kind === "sync" ? "Pengguna, waktu, sumber, hasil, dan jumlah baris setiap operasi." : "Nilai sebelumnya dan baru, pengguna, waktu, serta alasan setiap perubahan."}>
    {!q.data ? <p className="p-4 text-sm text-muted-foreground">{q.error ? "Riwayat belum bisa dimuat." : "Memuat riwayat…"}</p> : <>
      {q.data.count === 0 && <p className="p-4 text-sm text-muted-foreground">Belum ada riwayat.</p>}
      <ul className="divide-y divide-border">{q.data.sync.map((x) => <li key={x.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-5"><div className="min-w-0"><p className="text-sm font-semibold">{titles[x.slot]} · {x.source_name}</p><p className="break-words text-xs text-muted-foreground">{x.actor_email} · {stamp(x.started_at)}</p>{x.source_url && <p className="truncate text-xs text-muted-foreground" title={x.source_url}>{x.source_url}</p>}{x.message && <p className="mt-1 text-xs">{x.message}</p>}</div><span className="text-right"><StatusTag tone={x.result === "success" ? "good" : x.result === "pending" ? "info" : "bad"}>{x.result}</StatusTag><span className="block text-xs text-muted-foreground">{x.record_count.toLocaleString("id-ID")} baris</span></span></li>)}</ul>
      <ul className="divide-y divide-border">{q.data.targets.map((x) => {
        const old = x.previous_value as unknown as Value | null, next = x.new_value as unknown as Value;
        const details: { scope: string; old: Value["targets"]; next: Value["targets"] }[] = [{ scope: "Total Depo", old: old?.targets, next: next.targets }, ...Object.keys(next.scoped ?? {}).map((k) => ({ scope: k, old: old?.scoped?.[k], next: next.scoped?.[k] }))];
        return <li key={x.id} className="px-4 py-3 sm:px-5"><button type="button" aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)} className="block w-full text-left"><p className="text-sm font-semibold">Versi {x.version} · {x.reason}</p><p className="text-xs text-muted-foreground">{x.actor_email} · {stamp(x.changed_at)} · ketuk untuk nilai lama / baru</p></button>{open === x.id && <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[36rem] text-xs tabular-nums"><thead className="text-muted-foreground"><tr><th className="text-left">Scope / Bulan</th><th className="text-right">RTD lama</th><th className="text-right">RTD baru</th><th className="text-right">RTS lama</th><th className="text-right">RTS baru</th></tr></thead><tbody>{details.flatMap((d) => (d.next ?? []).map((v, i) => <tr key={d.scope+i} className="border-t border-border"><td className="py-1.5 font-medium">{d.scope} · {MONTHS[i]}</td><td className="text-right">{d.old?.[i] ? rpFull(d.old[i]!.rtd) : "–"}</td><td className="text-right">{rpFull(v.rtd)}</td><td className="text-right">{d.old?.[i] ? rpFull(d.old[i]!.rts) : "–"}</td><td className="text-right">{rpFull(v.rts)}</td></tr>))}</tbody></table><p className="mt-2 text-xs text-muted-foreground">Penyesuaian: {old?.adjustment ?? "–"}% → {next.adjustment}%</p></div>}</li>;
      })}</ul>
      {q.data.count > 50 && <div className="flex items-center justify-between border-t border-border px-4 py-2 text-xs"><button disabled={page===0} onClick={()=>setPage(page-1)} className="min-h-9 disabled:opacity-40">Sebelumnya</button><span>{page+1} / {Math.ceil(q.data.count/50)}</span><button disabled={(page+1)*50>=q.data.count} onClick={()=>setPage(page+1)} className="min-h-9 disabled:opacity-40">Berikutnya</button></div>}
    </>}
  </Panel>;
}
