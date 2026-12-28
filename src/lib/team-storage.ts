import { supabase } from "@/integrations/supabase/client";
import type { DmsRow } from "@/lib/dms";
import type { StockRow } from "@/lib/stock";
import type { TeamState } from "@/lib/team.queries";
export const SOURCE_BUCKET = "dcc-sources";
/** Large data is a complete private JSON file. It never goes through a server function or the Data API's row cap. */
export async function publishSource(slot: 0 | 1 | 3, rows: DmsRow[] | StockRow[], url: string, name: string) {
  const path = `${slot}/${crypto.randomUUID()}.json`;
  const previous = await supabase.from("dcc_sources").select("path").eq("slot", slot).maybeSingle();
  if (previous.error) throw new Error(previous.error.message);
  const body = new Blob([JSON.stringify({ v: 1, rows })], { type: "application/json" });
  const up = await supabase.storage.from(SOURCE_BUCKET).upload(path, body, { contentType: "application/json" });
  if (up.error) throw new Error(up.error.message);
  const write = await supabase.from("dcc_sources").upsert({ slot, path, source_url: url, source_name: name, record_count: rows.length, synced_at: new Date().toISOString() });
  if (write.error) { await supabase.storage.from(SOURCE_BUCKET).remove([path]); throw new Error(write.error.message); }
  // pointer changed only after the whole file arrived. Remove the superseded version, never the current one.
  if (previous.data?.path && previous.data.path !== path) await supabase.storage.from(SOURCE_BUCKET).remove([previous.data.path]);
}
export async function readSource(src: TeamState["sources"][number], signal?: AbortSignal): Promise<DmsRow[] | StockRow[]> {
  const signed = await supabase.storage.from(SOURCE_BUCKET).createSignedUrl(src.path, 60);
  if (signed.error) throw new Error(signed.error.message);
  const r = await fetch(signed.data.signedUrl, signal ? { signal } : {});
  if (!r.ok) throw new Error(`Gagal membaca sumber (${r.status})`);
  const data = await r.json() as { v: number; rows: DmsRow[] | StockRow[] };
  if (data.v !== 1 || !Array.isArray(data.rows)) throw new Error("Format sumber data tidak dikenal.");
  return data.rows;
}
