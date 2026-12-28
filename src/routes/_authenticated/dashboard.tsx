import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Dashboard } from "@/components/dcc/Dashboard";
import { teamStateOptions } from "@/lib/team.queries";

export const Route = createFileRoute("/_authenticated/dashboard")({
  loader: ({ context }) => context.queryClient.ensureQueryData(teamStateOptions()),
  head: () => ({ meta: [
    { title: "Workspace · SOSRO DCC" },
    { name: "description", content: "Ruang kerja tim SOSRO DCC: kinerja penjualan, outlet, target, stok dan DOI." },
    { property: "og:title", content: "Workspace · SOSRO DCC" },
    { property: "og:description", content: "Ruang kerja tim SOSRO Distribution Command Center." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  pendingComponent: () => <div className="grid min-h-screen place-items-center bg-background text-muted-foreground">Memuat ruang kerja…</div>,
  errorComponent: Error,
  notFoundComponent: () => <div className="p-6">Halaman tidak ditemukan. <Link to="/">Kembali ke halaman masuk</Link></div>,
  component: Dashboard,
});
function Error({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return <div className="grid min-h-screen place-items-center bg-background p-6"><div className="max-w-md"><h1 className="font-display text-2xl">Ruang kerja belum bisa dimuat</h1><p className="mt-2 text-sm text-muted-foreground">{error instanceof globalThis.Error ? error.message : "Terjadi kesalahan saat membaca data tim."}</p><button type="button" onClick={() => { void router.invalidate(); reset(); }} className="mt-4 rounded-md bg-primary px-4 py-2 text-primary-foreground">Coba lagi</button></div></div>;
}
