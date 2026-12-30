import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { loginMainAccount, requestMainPasswordReset } from "@/lib/account.functions";
import { ArrowRight, BarChart3, LockKeyhole, Presentation } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AuthScreen() {
  const navigate = useNavigate();
  const authenticate = useServerFn(loginMainAccount);
  const reset = useServerFn(requestMainPasswordReset);
  const [resetMessage, setResetMessage] = useState("");
  const [username, setUsername] = useState("yusuf"), [password, setPassword] = useState("");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [hasSession, setHasSession] = useState(false);
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => { if (data.user) { setHasSession(true); void navigate({ to: "/dashboard", replace: true }); } }); }, [navigate]);
  const forgotPassword = async () => {
    setBusy(true); setError(""); setResetMessage("");
    try { const r = await reset({ data: { username } }); setResetMessage(r.message); }
    catch { setError("Pemulihan password belum tersedia. Coba lagi nanti."); }
    finally { setBusy(false); }
  };
  const loginPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const r = await authenticate({ data: { username, password } });
      if (!r.ok) { setError(r.message); return; }
      const session = await supabase.auth.setSession(r.tokens);
      if (session.error) throw session.error;
      setPassword("");
      await navigate({ to: "/dashboard", replace: true });
    } catch { setError("Login belum berhasil. Coba lagi nanti."); }
    finally { setBusy(false); }
  };
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[1.2fr_1fr]">
      <section className="relative flex flex-col justify-between bg-sidebar px-6 py-8 text-sidebar-foreground sm:px-12 sm:py-10 lg:px-16 lg:py-14">
        <p className="font-display text-2xl font-semibold text-sidebar-accent-foreground">SOSRO <span className="text-gold">DCC</span></p>
        <div className="my-12 max-w-xl lg:my-24">
          <div className="mb-7 h-px w-16 bg-gold" />
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.24em] text-gold">Distribution Command Center</p>
          <h1 className="font-display text-4xl font-semibold leading-[1.12] sm:text-5xl lg:text-6xl">Satu data.<br />Tiga perspektif.<br /><span className="text-gold">Keputusan yang tepat.</span></h1>
          <p className="mt-6 max-w-md text-sm leading-relaxed text-sidebar-foreground/75">Kinerja penjualan, distribusi, dan inventori depo—dalam satu ruang kerja untuk tim Anda.</p>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-xs font-semibold text-sidebar-foreground/85"><span className="inline-flex items-center gap-2"><BarChart3 className="h-4 w-4 text-gold" />Workspace</span><span className="inline-flex items-center gap-2"><Presentation className="h-4 w-4 text-gold" />Business Review</span></div>
        </div>
        <p className="text-[11px] uppercase tracking-[0.16em] text-sidebar-foreground/50">SPV · ASM · Sales Manager</p>
      </section>
      <main className="flex items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-gold">One account · Three perspectives</p>
          <h2 className="mt-3 font-display text-3xl font-semibold">Selamat datang.</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Masuk dengan akun utama, lalu pilih perspektif SPV, ASM, atau Sales Manager.</p>
          <div className="mt-7 grid gap-3">
            {hasSession ? <Button onClick={() => void navigate({ to: "/dashboard" })} className="h-11">Buka dasbor<ArrowRight className="h-4 w-4" /></Button> : <>
              <form onSubmit={(e) => void loginPassword(e)} className="grid gap-4">
                <div className="grid gap-2"><Label htmlFor="dcc-username">Username</Label><Input id="dcc-username" autoComplete="username" value={username} maxLength={64} onChange={(e) => setUsername(e.target.value)} required /></div>
                <div className="grid gap-2"><Label htmlFor="dcc-password">Password</Label><Input id="dcc-password" type="password" autoComplete="current-password" value={password} maxLength={256} onChange={(e) => setPassword(e.target.value)} required /></div>
                <Button type="submit" disabled={busy} className="h-11">{busy ? "Memverifikasi…" : "Masuk"}<ArrowRight className="h-4 w-4" aria-hidden /></Button>
              </form>
              <button type="button" disabled={busy} onClick={() => void forgotPassword()} className="min-h-10 text-sm font-semibold text-primary disabled:opacity-40">Lupa password?</button>
            </>}
          </div>
          {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
          {resetMessage && <p role="status" className="mt-4 text-sm text-muted-foreground">{resetMessage}</p>}
          <p className="mt-6 flex items-start gap-2 border-t border-border pt-5 text-xs leading-relaxed text-muted-foreground"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />Tidak ada pendaftaran publik. Perspektif analisis tidak mengubah hak akses akun.</p>
        </div>
      </main>
    </div>
  );
}
