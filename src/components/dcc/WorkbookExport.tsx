import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { deliverFile } from "@/lib/download";
import { Panel } from "./ui";

export interface ExportTable { name: string; rows: (string | number | null)[][] }

/** Prepare first, then deliver synchronously on click so mobile keeps user activation. */
export function WorkbookExport({ filename, tables }: { filename: string; tables: ExportTable[] }) {
  const [file, setFile] = useState<{ tables: ExportTable[]; blob: Blob } | null>(null), [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    void import("xlsx").then((xlsx) => {
      const workbook = xlsx.utils.book_new();
      for (const table of tables) {
        const sheet = xlsx.utils.aoa_to_sheet(table.rows);
        sheet["!cols"] = Array.from({ length: Math.max(1, ...table.rows.map((r) => r.length)) }, () => ({ wch: 24 }));
        xlsx.utils.book_append_sheet(workbook, sheet, table.name);
      }
      const data: ArrayBuffer = xlsx.write(workbook, { type: "array", bookType: "xlsx" });
      if (active) setFile({ tables, blob: new Blob([data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }) });
    }).catch(() => { if (active) setError("Laporan Excel belum dapat disiapkan. Muat ulang halaman untuk mencoba lagi."); });
    return () => { active = false; };
  }, [tables]);
  const ready = file?.tables === tables;
  return <Panel title="Laporan Excel" note="Satu workbook dengan periode, filter, dan angka yang sama dengan laporan di layar.">
    <p className="text-sm text-muted-foreground">Konteks laporan, kinerja bulanan, salesman, outlet, kemasan, dan peringatan bisnis.</p>
    <button type="button" disabled={!ready} onClick={() => { if (ready && file) void deliverFile(file.blob, filename).catch(() => setError("Unduhan belum berhasil. Coba lagi.")); }} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40"><Download className="h-4 w-4" aria-hidden />{ready ? "Unduh Excel" : "Menyiapkan Excel…"}</button>
    {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
  </Panel>;
}