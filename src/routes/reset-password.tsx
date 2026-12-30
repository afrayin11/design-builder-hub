import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { accountPassword } from "@/lib/account-schema";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Reset password · SOSRO DCC" },
    { name: "description", content: "Pulihkan password akun utama SOSRO Distribution Command Center." },
    { property: "og:title", content: "Reset password · SOSRO DCC" },
    { property: "og:description", content: "Pemulihan akses akun utama SOSRO DCC." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: ResetPassword,
});
function ResetPassword() {
  const cache = useQueryClient();
  const [ready, setReady] = useState(false), [checked, setChecked] = useState(false), [done, setDone] = useState(false);
  const [password, setPassword] = useState(""), [confirm, setConfirm] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const recovery = new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && active) { setReady(!!session); setChecked(true); }
    });
    void supabase.auth.getUser().then(({ data }) => { if (active) { if (recovery && data.user) setReady(true); setChecked(true); } });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    if (!ready) return;
    const parsed = accountPassword.safeParse(password);
    if (!parsed.success) { setError("Password minimal 12 karakter."); return; }
    if (password !== confirm) { setError("Konfirmasi password tidak sama."); return; }
    setBusy(true);
    const r = await supabase.auth.updateUser({ password });
    if (r.error) { setError("Password belum dapat diperbarui. Minta tautan pemulihan baru."); setBusy(false); return; }
    await cache.cancelQueries(); cache.clear();
    await supabase.auth.signOut();
    setPassword(""); setConfirm(""); setDone(true); setBusy(false);
  };
  return <main className="grid min-h-screen place-items-center bg-background p-6"><section className="w-full max-w-md rounded-lg border border-border bg-card p-7">
    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-gold">SOSRO DCC · Akun utama</p>
    <h1 className="mt-3 font-display text-3xl font-semibold">Reset password</h1>
    {done ? <p role="status" className="mt-4 text-sm text-success">Password diperbarui. Masuk kembali dengan username yusuf.</p> : !checked ? <p className="mt-4 text-sm">Memeriksa tautan pemulihan…</p> : !ready ? <p role="alert" className="mt-4 text-sm text-muted-foreground">Tautan pemulihan tidak valid atau sudah kedaluwarsa. Pilih Lupa password? pada halaman masuk untuk meminta tautan baru.</p> : <form onSubmit={(e) => void submit(e)} className="mt-6 grid gap-4">
      <div className="grid gap-2"><Label htmlFor="new-password">Password baru</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={12} maxLength={256} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
      <div className="grid gap-2"><Label htmlFor="confirm-password">Konfirmasi password baru</Label><Input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required /></div>
      <p className="text-xs text-muted-foreground">Gunakan minimal 12 karakter. Jangan bagikan password akun utama.</p>
      <Button disabled={busy} type="submit">{busy ? "Menyimpan…" : "Simpan password baru"}</Button>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </form>}
    <Link to="/" className="mt-6 inline-block text-sm font-semibold text-primary">Kembali ke halaman masuk</Link>
  </section></main>;
}