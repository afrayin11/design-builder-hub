import { z } from "zod";
import { REPS } from "@/lib/sosro-data";
const amount = z.number().finite().nonnegative();
export const targetGrid = z.array(z.object({ rtd: amount, rts: amount })).length(12);
export const targetPayload = z.object({
  targets: targetGrid,
  scoped: z.record(z.string().refine((k) => REPS.some((r) => r.id === k), "Unknown salesman"), targetGrid),
  adjustment: z.number().finite().positive(),
  source_url: z.string().max(2048), mode: z.enum(["link", "manual"]),
});
export type TargetPayload = z.infer<typeof targetPayload>;
export const stockPayload = z.object({ code: z.string().trim().min(1).max(160), field: z.enum(["bdp", "price"]), value: amount });
export type StockPayload = z.infer<typeof stockPayload>;

export const targetChange = targetPayload.extend({ expected: z.number().int().nonnegative(), reason: z.string().trim().min(5).max(1000), sync_id: z.string().uuid().nullable().default(null) });
