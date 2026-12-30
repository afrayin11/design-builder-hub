import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Scaled, Slide, SLIDES, SNAP_KEY, stamp, type Snapshot } from "@/components/dcc/presentation";
import { teamStateOptions } from "@/lib/team.queries";

export const Route = createFileRoute("/_authenticated/presentation-report")({
  loader: ({ context }) => context.queryClient.ensureQueryData(teamStateOptions()),
  head: () => ({ meta: [
    { title: "PDF Presentasi · SOSRO DCC" },
    { name: "description", content: "Laporan presentasi SOSRO DCC dari snapshot dan filter yang terkunci." },
    { property: "og:title", content: "PDF Presentasi · SOSRO DCC" },
    { property: "og:description", content: "Cetak slide dari snapshot presentasi yang sama." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  errorComponent: () => <p className="p-6">Laporan belum bisa dimuat. <Link to="/dashboard">Kembali ke dasbor</Link></p>,
  notFoundComponent: () => <p className="p-6">Laporan tidak ditemukan.</p>,
  component: PresentationReport,
});
function PresentationReport() {
  const [snap, setSnap] = useState<Snapshot | null>(null), [checked, setChecked] = useState(false);
  const team = Route.useLoaderData();
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(SNAP_KEY) ?? "null") as Snapshot | null;
      if (data && Array.isArray(data.slides) && data.slides.length > 0 && data.slides.every((id) => SLIDES.some((s) => s.id === id)) && data.kpi && data.stock && Array.isArray(data.months) && Array.isArray(data.filters) && Array.isArray(data.reps) && Array.isArray(data.channels) && Array.isArray(data.packs) && Array.isArray(data.outlets) && Array.isArray(data.insights) && Array.isArray(data.alerts)) setSnap(data);
    } catch { /* Missing or malformed temporary snapshot shows an empty state. */ }
    setChecked(true);
  }, []);
  if (!team.role || !snap) return <main className="p-8"><h1 className="font-display text-2xl">{checked ? "Snapshot presentasi belum tersedia" : "Memuat snapshot…"}</h1><p className="mt-3 text-sm text-muted-foreground">Mulai presentasi dari dasbor terlebih dahulu, lalu buka PDF presentasi.</p><Link to="/dashboard" className="mt-5 inline-block text-sm font-semibold text-primary">Kembali ke dasbor</Link></main>;
  return <main className="presentation-report min-h-screen bg-background">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-card p-5 print:hidden">
      <div><h1 className="font-display text-xl font-semibold">PDF presentasi</h1><p className="mt-1 text-xs text-muted-foreground">{snap.title} · {snap.period} · Snapshot {stamp(snap.at)}</p><p className="mt-1 text-xs text-muted-foreground">Pilih Simpan sebagai PDF di dialog cetak. Catatan pembicara tidak disertakan.</p></div>
      <button type="button" onClick={() => window.print()} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Cetak / simpan PDF</button>
    </header>
    {snap.slides.map((id, idx) => <section key={id} className="presentation-report-page"><div className="h-full print:hidden"><Scaled><Slide s={snap} idx={idx} step={99} zoom={null} /></Scaled></div><div className="presentation-report-canvas hidden print:block"><Slide s={snap} idx={idx} step={99} zoom={null} /></div></section>)}
  </main>;
}