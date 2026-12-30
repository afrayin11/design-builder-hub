import { createClient } from "@supabase/supabase-js";

type AccountDirectory = {
  auth: { admin: { getUserById: (id: string) => Promise<{
    data: { user: { id: string; email?: string } | null };
    error: unknown;
  }> } };
};

/** Follow only the retained identity's confirmed email; never a caller's address. */
export async function mainAccountEmail(directory: AccountDirectory, expectedId: string) {
  const result = await directory.auth.admin.getUserById(expectedId);
  if (result.error || result.data.user?.id !== expectedId) return null;
  return result.data.user.email ?? null;
}

/** Request-owned client: never retain a user's tokens between requests. */
export function accountAuthClient() {
  const url = process.env["SUPABASE_URL"], key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Layanan login belum tersedia.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: (input, init) => {
    const headers = new Headers(init?.headers);
    if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  } } });
}