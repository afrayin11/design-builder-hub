import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { accountLogin } from "@/lib/account-schema";
import { z } from "zod";

/** Only Cloud Auth verifies the password. Identity resolution stays on the server. */
export const loginMainAccount = createServerFn({ method: "POST" }).inputValidator(accountLogin).handler(async ({ data }) => {
  setResponseHeader("Cache-Control", "no-store");
  const failure = { ok: false as const, message: "Username atau password tidak benar, atau percobaan login dibatasi. Coba lagi nanti." };
  const expectedId = process.env["DCC_ACCOUNT_ID"];
  const url = process.env["SUPABASE_URL"], key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!expectedId || !url || !key || data.username !== "yusuf") return failure;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Only the trusted edge address is used; forwarded-for supplied by clients is ignored.
  const address = getRequestHeader("cf-connecting-ip") ?? "none";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(address));
  const addressKey = `dcc-main:${Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")}`;
  const perAddress = await supabaseAdmin.rpc("dcc_take_login_attempt", { _key: addressKey, _limit: 5, _seconds: 900 });
  if (perAddress.error || perAddress.data !== true) return failure;
  const perAccount = await supabaseAdmin.rpc("dcc_take_login_attempt", { _key: "dcc-main-account", _limit: 50, _seconds: 3600 });
  if (perAccount.error || perAccount.data !== true) return failure;
  // Never share a session-owning auth client across requests.
  const { accountAuthClient, mainAccountEmail } = await import("@/lib/account.server");
  const email = await mainAccountEmail(supabaseAdmin, expectedId);
  if (!email) return failure;
  const auth = accountAuthClient();
  const result = await auth.auth.signInWithPassword({ email, password: data.password });
  if (result.error || !result.data.session || result.data.user.id !== expectedId) return failure;
  await supabaseAdmin.from("dcc_login_attempts").delete().in("key", [addressKey, "dcc-main-account"]);
  return { ok: true as const, tokens: { access_token: result.data.session.access_token, refresh_token: result.data.session.refresh_token } };
});

/** The reset always goes to the retained account, never a caller-supplied address. */
export const requestMainPasswordReset = createServerFn({ method: "POST" }).inputValidator(z.object({ username: z.string().trim().toLowerCase().max(64) })).handler(async ({ data }) => {
  setResponseHeader("Cache-Control", "no-store");
  const message = "Jika username sesuai, tautan pemulihan dikirim ke email akun utama. Periksa kotak masuk dan spam.";
  const expectedId = process.env["DCC_ACCOUNT_ID"];
  if (data.username !== "yusuf" || !expectedId) return { message };
  const origin = getRequestHeader("origin") ?? new URL(getRequest().url).origin;
  // CSRF middleware checks same-origin requests; no arbitrary redirect is accepted as input.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const limit = await supabaseAdmin.rpc("dcc_take_login_attempt", { _key: "dcc-reset-email", _limit: 3, _seconds: 900 });
  if (limit.error || limit.data !== true) return { message: "Permintaan pemulihan dibatasi. Coba lagi dalam 15 menit." };
  const { accountAuthClient, mainAccountEmail } = await import("@/lib/account.server");
  const email = await mainAccountEmail(supabaseAdmin, expectedId);
  if (!email) return { message };
  const r = await accountAuthClient().auth.resetPasswordForEmail(email, { redirectTo: `${origin}/reset-password` });
  if (r.error) return { message: "Tautan pemulihan belum dapat dikirim. Coba lagi nanti." };
  return { message };
});