import { AlertTriangle, CheckCircle2, Info, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Tone = "good" | "bad" | "warn" | "info";
const TONE: Record<Tone, { cls: string; icon: LucideIcon }> = {
  good: { cls: "text-success", icon: CheckCircle2 }, bad: { cls: "text-danger", icon: AlertTriangle },
  warn: { cls: "text-warning", icon: AlertTriangle }, info: { cls: "text-muted-foreground", icon: Info },
};
/** Status as icon + words, never colour alone. */
export function StatusTag({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  const I = TONE[tone].icon;
  return <span className={cn("inline-flex items-center gap-1 text-xs font-semibold", TONE[tone].cls, className)}><I className="h-3.5 w-3.5 shrink-0" aria-hidden />{children}</span>;
}

export function Panel({ title, note, action, children, className, flush }: { title: string; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn("glass-card min-w-0", className)}>
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0"><h3 className="font-display text-base font-semibold">{title}</h3>{note && <p className="text-xs text-muted-foreground">{note}</p>}</div>
        {action}
      </header>
      <div className={flush ? "" : "p-4 sm:p-5"}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, tag, title }: { label: string; value: ReactNode; sub?: ReactNode; tag?: ReactNode; title?: string }) {
  return (
    <div className="glass-card min-w-0 p-4 sm:p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="mt-2.5 whitespace-nowrap font-display text-xl font-semibold leading-none sm:text-[1.9rem]" title={title}>{value}</p>
      {sub && <p className="mt-2 text-xs text-muted-foreground">{sub}</p>}
      {tag && <div className="mt-2">{tag}</div>}
    </div>
  );
}

export function Seg<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("no-scrollbar inline-flex max-w-full overflow-x-auto rounded-md border border-border bg-card p-0.5", className)}>
      {options.map(([k, l]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
          className={cn("min-h-8 shrink-0 rounded-[5px] px-3 text-xs font-semibold transition-colors", value === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{l}</button>
      ))}
    </div>
  );
}

/** Achievement bar: fill to `value` of target, with a tick at 100%. The scale ends at 125%. */
export function Meter({ value, className }: { value: number; className?: string }) {
  const w = Math.max(0, Math.min(1.25, value)) / 1.25;
  return (
    <div className={cn("relative h-1.5 rounded-full bg-surface", className)} aria-hidden>
      <div className={cn("h-full rounded-full", value >= 1 ? "bg-success" : "bg-primary")} style={{ width: `${w * 100}%` }} />
      <span className="absolute -top-0.5 h-2.5 w-px bg-foreground/50" style={{ left: "80%" }} />
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-10 text-center text-sm text-muted-foreground">{children}</p>;
}
