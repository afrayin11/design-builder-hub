/** CSV with ";" as separator (opens in columns in Indonesian Excel) and a BOM for UTF-8. */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => { const s = v == null ? "" : String(v); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
}
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
/** Call directly from a click handler. */
export async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; }
    catch (e) { if ((e as DOMException).name === "AbortError") return; }
  }
  downloadBlob(blob, filename);
}
export const downloadCsv = (name: string, rows: (string | number | null)[][]) => deliverFile(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }), name);
