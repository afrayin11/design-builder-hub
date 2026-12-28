import { useState } from "react";
import { BellRing, Boxes, Database, FileDown, LayoutDashboard, Menu, PieChart, Settings, Store, Target, TrendingUp, type LucideIcon } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { ModId } from "@/lib/dcc";
import { cn } from "@/lib/utils";

export const NAV: { id: ModId; label: string; short: string; sub: string; icon: LucideIcon; group: 0 | 1 }[] = [
  { id: "overview", label: "Executive Overview", short: "Overview", sub: "Ringkasan pencapaian dan kesehatan bisnis", icon: LayoutDashboard, group: 0 },
  { id: "sales", label: "Sales Performance", short: "Sales", sub: "Ranking salesman, target vs realisasi, channel", icon: TrendingUp, group: 0 },
  { id: "outlet", label: "Distribution & Outlet", short: "Outlet", sub: "Outlet teratas, kontribusi, dan Pareto", icon: Store, group: 0 },
  { id: "brand", label: "Brand & Product", short: "Brand", sub: "Kontribusi kategori dan kemasan", icon: PieChart, group: 0 },
  { id: "stock", label: "Stock & Inventory", short: "Stok", sub: "Stok, BDP, nilai inventori, dan DOI", icon: Boxes, group: 0 },
  { id: "alerts", label: "Business Alert Center", short: "Alert", sub: "Hal yang perlu perhatian dan tindakannya", icon: BellRing, group: 0 },
  { id: "report", label: "Report & Export", short: "Laporan", sub: "Cetak, PDF, dan unduh data", icon: FileDown, group: 1 },
  { id: "data", label: "Data Center", short: "Data", sub: "Sumber data, sinkronisasi, dan validasi", icon: Database, group: 1 },
  { id: "target", label: "Target Management", short: "Target", sub: "Target 2026 per depo dan per salesman", icon: Target, group: 1 },
  { id: "settings", label: "Settings", short: "Setelan", sub: "Peran dan preferensi tampilan", icon: Settings, group: 1 },
];

/** Desktop navigation: icon rail from 768 px, full labels from 1280 px. */
export function Sidebar({ mod, setMod, alertCount }: { mod: ModId; setMod: (m: ModId) => void; alertCount: number }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-16 shrink-0 flex-col bg-sidebar text-sidebar-foreground print:hidden! md:flex xl:w-60">
      <div className="flex h-[4.5rem] items-center justify-center border-b border-sidebar-border px-3 xl:justify-start xl:px-5">
        <p className="font-display text-lg font-semibold leading-none text-sidebar-accent-foreground"><span className="xl:hidden">DCC</span><span className="hidden xl:inline">SOSRO <span className="text-gold">DCC</span></span></p>
      </div>
      <nav aria-label="Modul" className="no-scrollbar flex-1 overflow-y-auto px-2 py-3 xl:px-3">
        {[0, 1].map((g) => (
          <div key={g} className={cn(g === 1 && "mt-3 border-t border-sidebar-border pt-3")}>
            <p className="hidden px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-sidebar-foreground/60 xl:block">{g === 0 ? "Analisis" : "Kelola"}</p>
            {NAV.filter((n) => n.group === g).map((n) => {
              const on = mod === n.id;
              return (
                <button key={n.id} onClick={() => setMod(n.id)} aria-current={on ? "page" : undefined} title={n.label} aria-label={n.label}
                  className={cn("relative mb-0.5 flex h-10 w-full items-center justify-center gap-3 rounded-md text-sm font-medium transition-colors xl:justify-start xl:px-3", on ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground")}>
                  {on && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-gold" />}
                  <n.icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                  <span className="hidden min-w-0 flex-1 truncate text-left xl:block">{n.label}</span>
                  {n.id === "alerts" && alertCount > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-sidebar-primary-foreground xl:static" aria-label={`${alertCount} prioritas tinggi`}>{alertCount}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <p className="hidden border-t border-sidebar-border px-5 py-3 text-[11px] leading-snug text-sidebar-foreground/60 xl:block">Distribution Command Center · Depo Samarinda</p>
    </aside>
  );
}

const MOBILE: ModId[] = ["overview", "sales", "stock", "alerts"];
/** Phone navigation: four main modules plus a menu with all ten. */
export function MobileNav({ mod, setMod, alertCount }: { mod: ModId; setMod: (m: ModId) => void; alertCount: number }) {
  const [open, setOpen] = useState(false);
  const item = "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold";
  return (
    <>
      <nav aria-label="Navigasi utama" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] print:hidden! md:hidden">
        {NAV.filter((n) => MOBILE.includes(n.id)).map((n) => (
          <button key={n.id} onClick={() => setMod(n.id)} aria-current={mod === n.id ? "page" : undefined} className={cn(item, mod === n.id ? "text-primary" : "text-muted-foreground")}>
            {mod === n.id && <span className="absolute inset-x-5 top-0 h-0.5 bg-gold" />}
            <n.icon className="h-5 w-5" aria-hidden />{n.short}
            {n.id === "alerts" && alertCount > 0 && <span className="absolute right-[26%] top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-destructive-foreground">{alertCount}</span>}
          </button>
        ))}
        <button onClick={() => setOpen(true)} className={cn(item, !MOBILE.includes(mod) ? "text-primary" : "text-muted-foreground")}><Menu className="h-5 w-5" aria-hidden />Menu</button>
      </nav>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-xl">
          <SheetHeader className="text-left"><SheetTitle className="font-display">Semua modul</SheetTitle><SheetDescription>Pilih modul yang ingin dibuka.</SheetDescription></SheetHeader>
          <div className="mt-3 grid gap-1">
            {NAV.map((n) => (
              <button key={n.id} onClick={() => { setMod(n.id); setOpen(false); }} aria-current={mod === n.id ? "page" : undefined}
                className={cn("flex min-h-12 items-center gap-3 rounded-md px-3 text-left text-sm font-medium", mod === n.id ? "bg-accent text-primary" : "hover:bg-surface")}>
                <n.icon className="h-5 w-5 shrink-0 text-primary" aria-hidden /><span className="min-w-0"><span className="block">{n.label}</span><span className="block truncate text-xs font-normal text-muted-foreground">{n.sub}</span></span>
              </button>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
