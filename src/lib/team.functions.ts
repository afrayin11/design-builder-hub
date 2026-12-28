import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { stockPayload, targetChange } from "@/lib/team-schema";

/** Caller identity and shared data metadata. Large sales / stock records stay in private storage, not server memory. */
export const getTeamState = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase;
  const boot = await db.rpc("dcc_bootstrap");
  if (boot.error) throw new Error(boot.error.message);
  const roles = await db.from("user_roles").select("role").eq("user_id", context.userId);
  if (roles.error) throw new Error(roles.error.message);
  const list = roles.data.map((r) => r.role), admin = list.includes("admin");
  const role = list.includes("spv") ? "spv" as const : list.includes("asm") ? "asm" as const : list.includes("sm") || admin ? "sm" as const : null;
  const user = { id: context.userId, email: typeof context.claims["email"] === "string" ? context.claims["email"] : "" };
  if (!role) return { user, role, admin, sources: [], targets: null };
  const [sources, targets] = await Promise.all([db.from("dcc_sources").select("slot,path,import_id,source_name,source_url,record_count,synced_at").order("slot"), db.from("dcc_targets").select("targets,scoped,adjustment,source_url,mode,updated_at,version,approved_at").eq("id", true).maybeSingle()]);
  if (sources.error) throw new Error(sources.error.message);
  if (targets.error) throw new Error(targets.error.message);
  return { user, role, admin, sources: sources.data, targets: targets.data };
});

/** Database RPC enforces writer permissions, version checks, validation and target history atomically. */
export const saveTeamTargets = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(targetChange).handler(async ({ context, data }) => {
  const { expected, reason, sync_id, ...payload } = data;
  const r = await context.supabase.rpc("dcc_save_targets", { _payload: payload, _expected: expected, _reason: reason, ...(sync_id ? { _sync: sync_id } : {}) });
  if (r.error) throw new Error(r.error.message);
  return { version: r.data };
});
export const saveStockInput = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(stockPayload).handler(async ({ context, data }) => {
  const r = await context.supabase.rpc("dcc_save_stock_input", { _code: data.code, _field: data.field, _value: data.value });
  if (r.error) throw new Error(r.error.message);
  return { ok: true };
});
export const getTeamUsers = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc("dcc_team");
  if (error) throw new Error(error.message);
  return data;
});
export const setTeamRole = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ user_id: z.string().uuid(), role: z.enum(["spv", "asm", "sm"]) })).handler(async ({ context, data }) => {
  const { error } = await context.supabase.rpc("dcc_set_role", { _user_id: data.user_id, _role: data.role });
  if (error) throw new Error(error.message);
  return { ok: true };
});

export const approveTeamTargets = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ version: z.number().int().positive() })).handler(async ({ context, data }) => {
  const r = await context.supabase.rpc("dcc_approve_targets", { _version: data.version });
  if (r.error) throw new Error(r.error.message);
  return { ok: true };
});
