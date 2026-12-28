import { supabase } from "@/integrations/supabase/client";
import type { DmsRow } from "@/lib/dms";
import type { StockRow } from "@/lib/stock";
import type { TeamState } from "@/lib/team.queries";
export const SOURCE_BUCKET = "dcc-sources";
/** Imports are staged in bounded, validated batches; the database publishes a complete import atomically. */
export async function beginSync(slot: number, url: string, name: string, expected: string | null) {
  const r = await supabase.rpc("dcc_begin_sync", { _slot: slot, _url: url, _name: name, _expected: expected as string /* generated RPC type omits SQL-null; null means no previous import */ });
  if (r.error) throw new Error(r.error.message);
  return r.data;
}
export async function failSync(id: string, message: string) {
  const r = await supabase.rpc("dcc_fail_sync", { _id: id, _message: message });
  if (r.error) throw new Error(r.error.message);
}
export async function publishSource(id: string, rows: DmsRow[] | StockRow[]) {
  if (!rows.length) throw new Error("Tidak ada baris valid untuk diimpor. Data tim tidak diubah.");
  for (let i = 0; i < rows.length; i += 500) {
    const r = await supabase.rpc("dcc_stage_chunk", { _id: id, _no: i / 500, _rows: JSON.parse(JSON.stringify(rows.slice(i, i + 500))) });
    if (r.error) throw new Error(r.error.message);
  }
  const done = await supabase.rpc("dcc_finish_sync", { _id: id, _count: rows.length });
  if (done.error) throw new Error(done.error.message);
  if (done.data === "duplicate") throw new Error("Data identik sudah pernah diimpor. Tidak ada perubahan.");
  if (done.data === "conflict") throw new Error("Sumber diubah pengguna lain. Muat ulang dan periksa sebelum Sync kembali.");
}
export async function readSource(src: TeamState["sources"][number], signal?: AbortSignal): Promise<DmsRow[] | StockRow[]> {
  if (src.import_id) {
    const rows: (DmsRow | StockRow)[] = [];
    let after = -1;
    for (;;) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const r = await supabase.from("dcc_import_chunks").select("chunk_no,rows").eq("import_id", src.import_id).gt("chunk_no", after).order("chunk_no").limit(20);
      if (r.error) throw new Error(r.error.message);
      if (!r.data.length) break;
      for (const c of r.data) rows.push(...c.rows as unknown as (DmsRow | StockRow)[]);
      after = r.data[r.data.length - 1]!.chunk_no;
    }
    if (rows.length !== src.record_count) throw new Error("Sumber belum lengkap. Data contoh tidak ditampilkan sebagai pengganti.");
    return rows as DmsRow[] | StockRow[];
  }
  // Legacy private file sources from before the audited import workflow.
  const signed = await supabase.storage.from(SOURCE_BUCKET).createSignedUrl(src.path, 60);
  if (signed.error) throw new Error(signed.error.message);
  const r = await fetch(signed.data.signedUrl, signal ? { signal } : {});
  if (!r.ok) throw new Error(`Gagal membaca sumber (${r.status})`);
  const data = await r.json() as { v: number; rows: DmsRow[] | StockRow[] };
  if (data.v !== 1 || !Array.isArray(data.rows)) throw new Error("Format sumber data tidak dikenal.");
  return data.rows;
}
