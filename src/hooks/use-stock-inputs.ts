import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { saveStockInput } from "@/lib/team.functions";
import { MOCK_BDP } from "@/lib/stock-calc";

/** Complete shared SKU overrides, paginated by code (no Data API row cap). */
async function fetchInputs() {
  const bdp: Record<string, number> = {}, prices: Record<string, number> = {};
  let after = "";
  for (;;) {
    let q = supabase.from("dcc_stock_inputs").select("code,bdp,price").order("code").limit(500);
    if (after) q = q.gt("code", after);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    if (!data.length) break;
    for (const s of data) { bdp[s.code] = s.bdp; prices[s.code] = s.price; }
    after = data[data.length - 1]!.code;
  }
  return { bdp, prices };
}
/** Shared stock edits: the server and RLS both enforce who may edit. */
export function useStockInputs(canEdit: boolean, isExample: boolean, enabled: boolean) {
  const cache = useQueryClient();
  const q = useQuery({ queryKey: ["dcc-stock-inputs"], queryFn: fetchInputs, refetchInterval: 30_000, enabled });
  const save = useServerFn(saveStockInput);
  const [error, setError] = useState("");
  const m = useMutation({ mutationFn: save, onSuccess: () => { setError(""); void cache.invalidateQueries({ queryKey: ["dcc-stock-inputs"] }); }, onError: () => setError("Perubahan belum tersimpan. Coba lagi.") });
  const commitPrice = useCallback((code: string, value: number) => {
    if (canEdit && (q.data?.prices[code] ?? 0) !== value) m.mutate({ data: { code, field: "price", value } });
  }, [canEdit, q.data]);
  const commitBdp = useCallback((code: string, value: number) => {
    if (canEdit && (q.data?.bdp[code] ?? 0) !== value) m.mutate({ data: { code, field: "bdp", value } });
  }, [canEdit, q.data]);
  // Sample BDP is used only when there is no real stock source.
  return { bdp: q.data ? (isExample ? { ...MOCK_BDP, ...q.data.bdp } : q.data.bdp) : {}, prices: q.data?.prices ?? {}, commitBdp, commitPrice, canEdit, error: q.error ? "BDP dan harga belum bisa dimuat." : error, pending: m.isPending };
}
export type StockInputs = ReturnType<typeof useStockInputs>;
