import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { stockPayload, targetPayload } from "@/lib/team-schema";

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
  const [sources, targets] = await Promise.all([db.from("dcc_sources").select("slot,path,source_name,source_url,record_count,synced_at").order("slot"), db.from("dcc_targets").select("targets,scoped,adjustment,source_url,mode,updated_at").eq("id", true).maybeSingle()]);
  if (sources.error) throw new Error(sources.error.message);
  if (targets.error) throw new Error(targets.error.message);
  return { user, role, admin, sources: sources.data, targets: targets.data };
});

/** Read the caller's admin role with their own authenticated client, never with an elevated one. */
export const saveTeamTargets = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(targetPayload).handler(async ({ context, data }) => {
  const check = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (check.error || !check.data) throw new Error("Hanya admin yang dapat mengubah target.");
  const r = await context.supabase.from("dcc_targets").upsert({ id: true, ...data, updated_at: new Date().toISOString() });
  if (r.error) throw new Error(r.error.message);
  return { ok: true };
});
export const saveStockInput = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(stockPayload).handler(async ({ context, data }) => {
  const check = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (check.error || !check.data) throw new Error("Hanya admin yang dapat mengubah BDP atau harga.");
  const old = await context.supabase.from("dcc_stock_inputs").select("bdp,price").eq("code", data.code).maybeSingle();
  if (old.error) throw new Error(old.error.message);
  const r = await context.supabase.from("dcc_stock_inputs").upsert({ code: data.code, bdp: data.field === "bdp" ? data.value : old.data?.bdp ?? 0, price: data.field === "price" ? data.value : old.data?.price ?? 0 });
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
