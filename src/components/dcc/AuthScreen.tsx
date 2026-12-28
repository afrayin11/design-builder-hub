import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, BarChart3, LockKeyhole, Presentation } from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const Google = () => <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden className="size-[18px]!"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>;
export function AuthScreen() {
  const navigate = useNavigate();
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [hasSession, setHasSession] = useState(false);
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => { if (data.user) { setHasSession(true); void navigate({ to: "/dashboard", replace: true }); } }); }, [navigate]);
  const login = async (provider: "google" | "lovable") => {
    setError(""); setBusy(true);
    try {
      const r = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
      if (r.error) throw r.error;
      if (!r.redirected) await navigate({ to: "/dashboard", replace: true });
    } catch { setError("Login belum berhasil. Coba lagi atau buka aplikasi di tab tersendiri."); }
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
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-gold">Ruang kerja tim</p>
          <h2 className="mt-3 font-display text-3xl font-semibold">Selamat datang.</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Masuk dengan akun Anda. Peran dan akses ditetapkan admin; data yang disinkronkan tersedia untuk seluruh tim.</p>
          <div className="mt-7 grid gap-3">
            {hasSession ? <Button onClick={() => void navigate({ to: "/dashboard" })} className="h-11">Buka dasbor<ArrowRight className="h-4 w-4" /></Button> : <>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void login("google")} className="google-signin h-11 w-full justify-center gap-[10px] px-3 text-sm font-medium"><Google />Lanjutkan dengan Google</Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void login("lovable")} className="h-11 w-full bg-card text-sm font-medium"><LovableMark className="size-[18px]!" />Lanjutkan dengan Lovable</Button>
            </>}
          </div>
          {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
          <p className="mt-6 flex items-start gap-2 border-t border-border pt-5 text-xs leading-relaxed text-muted-foreground"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />Akun baru menunggu penetapan peran sebelum melihat data depo.</p>
        </div>
      </main>
    </div>
  );
}
