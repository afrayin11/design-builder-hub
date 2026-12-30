import { ArrowRight, BarChart3, Compass, ShieldCheck } from "lucide-react";
import { ROLES, type Role } from "@/lib/dcc";

const PERSPECTIVES = [
  { id: "spv", name: "Sales Supervisor", icon: ShieldCheck, areas: "Salesman · Outlet · Stok · Tindakan harian" },
  { id: "asm", name: "Area Sales Manager", icon: Compass, areas: "Ranking · Channel · Distribusi · Evaluasi area" },
  { id: "sm", name: "Sales Manager", icon: BarChart3, areas: "Pencapaian · Pertumbuhan · Brand · Keputusan bisnis" },
] as const;

export function PerspectiveSelection({ current, onSelect, onLogout }: { current: Role | null; onSelect: (role: Role) => void; onLogout: () => void }) {
  return <main className="flex min-h-screen flex-col bg-background px-5 py-8 sm:px-10">
    <header className="flex items-center justify-between gap-4 border-b border-border pb-6">
      <p className="font-display text-xl font-semibold text-primary">SOSRO <span className="text-accent-gold">DCC</span></p>
      <button type="button" onClick={onLogout} className="rounded-md border border-border bg-card px-4 py-2 text-sm font-semibold">Keluar akun</button>
    </header>
    <section className="mx-auto my-auto w-full max-w-6xl py-14">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-gold">One data. Three management perspectives.</p>
      <h1 className="mt-4 max-w-3xl font-display text-3xl font-semibold leading-tight sm:text-5xl">Select your management perspective</h1>
      <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground">Pilih fokus analisis Anda. Semua perspektif memakai data yang sama; pilihan ini tidak mengubah hak akses, target, atau data operasional.</p>
      <div className="mt-10 grid gap-4 lg:grid-cols-3">
        {PERSPECTIVES.map(({ id, name, icon: Icon, areas }) => <button key={id} type="button" onClick={() => onSelect(id)} aria-label={`Pilih perspektif ${ROLES[id].label}`} className="group flex min-w-0 flex-col rounded-lg border border-border bg-card p-7 text-left transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
          <div className="flex w-full items-center justify-between gap-3"><Icon className="h-8 w-8 text-primary" aria-hidden />{current === id && <span className="text-xs font-semibold text-accent-gold">Aktif</span>}</div>
          <p className="mt-7 font-display text-3xl font-semibold text-primary">{ROLES[id].label}</p>
          <h2 className="mt-1 text-sm font-semibold">{name}</h2>
          <p className="mt-4 flex-1 text-sm leading-relaxed text-muted-foreground">{ROLES[id].focus}</p>
          <p className="mt-6 text-xs leading-relaxed text-muted-foreground">{areas}</p>
          <span className="mt-6 flex items-center justify-between border-t border-border pt-4 text-sm font-semibold text-primary">Buka perspektif <ArrowRight className="h-4 w-4" aria-hidden /></span>
        </button>)}
      </div>
      <p className="mt-6 text-xs text-muted-foreground">Workspace untuk analisis sehari-hari. Presentation Mode untuk evaluasi manajemen dengan snapshot yang sama.</p>
    </section>
  </main>;
}