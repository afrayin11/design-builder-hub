import { namedGroup } from "@/lib/dms";

export type MonthTargets = number[]; // 12 values, Jan..Dec, raw Rupiah
export interface TargetSheet { by: Record<string, MonthTargets>; total: MonthTargets }

const MON = ["JAN", "FEB", "MAR", "APR", "MAY|MEI", "JUN", "JUL", "AUG|AGU|AGT|AGS", "SEP", "OCT|OKT", "NOV", "DEC|DES"];
const MON_RE = MON.map((m) => new RegExp(`^(${m})[A-Z]*[\\s\\-/'.]*(20)?26$`));
const SERIAL_2026 = [46023, 46387]; // Excel serial of 1 Jan 2026 .. 31 Dec 2026

/** Month index (0-11) of a "Jan-26" .. "Dec-26" header cell, or -1. */
export function monthOfHeader(text: unknown, raw?: unknown): number {
  const s = String(text ?? "").trim().toUpperCase();
  const i = MON_RE.findIndex((re) => re.test(s));
  if (i >= 0) return i;
  if (typeof raw === "number" && raw >= SERIAL_2026[0]! && raw <= SERIAL_2026[1]!)
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(raw) * 86400000).getUTCMonth();
  return -1;
}

const num = (v: unknown) => {
  if (typeof v === "number") return v;
  let s = String(v ?? "").replace(/[^0-9,.-]/g, "");
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  else s = s.replace(/,/g, "");
  return Number(s) || 0;
};

/**
 * Read one target sheet. `text` holds the cells as displayed, `raw` the stored values.
 * Month columns are the Jan-26 .. Dec-26 headers; each row is mapped to a salesman group.
 */
export function parseTargetGrid(text: unknown[][], raw: unknown[][] = text): TargetSheet {
  const hi = text.findIndex((r, ri) => r.filter((c, ci) => monthOfHeader(c, raw[ri]?.[ci]) >= 0).length >= 6);
  if (hi < 0) throw new Error("Kolom bulan Jan-26 s/d Dec-26 tidak ditemukan.");
  const cols: number[] = Array(12).fill(-1);
  text[hi]!.forEach((c, ci) => { const m = monthOfHeader(c, raw[hi]?.[ci]); if (m >= 0 && cols[m]! < 0) cols[m] = ci; });
  const monthCols = new Set(cols);
  let salesCol = -1;
  for (const r of text.slice(0, hi + 1)) { const i = r.findIndex((c) => /SALES/i.test(String(c ?? ""))); if (i >= 0 && !monthCols.has(i)) salesCol = i; }
  const by: Record<string, MonthTargets> = {};
  let totalRow: MonthTargets | null = null, last = "";
  for (let ri = hi + 1; ri < text.length; ri++) {
    const r = text[ri]!, rr = raw[ri] ?? r;
    const vals = cols.map((c) => (c < 0 ? 0 : Math.max(0, num(rr[c]))));
    if (!vals.some(Boolean)) continue;
    const labels = r.filter((c, ci) => !monthCols.has(ci) && typeof c === "string" && /[A-Za-z]/.test(c)).map(String);
    if (labels.some((l) => /TOTAL|JUMLAH/i.test(l))) { totalRow = vals; continue; }
    let g: string | null;
    if (salesCol >= 0) {
      const own = String(r[salesCol] ?? "").trim();
      if (own) last = own;
      g = last ? namedGroup(last) ?? "OTHERS" : null;
    } else g = namedGroup(labels.join(" "));
    if (!g) continue;
    const t = (by[g] ??= Array(12).fill(0));
    vals.forEach((v, i) => { t[i] = t[i]! + v; });
  }
  const groups = Object.values(by);
  const total = groups.length ? Array.from({ length: 12 }, (_, i) => groups.reduce((a, t) => a + t[i]!, 0)) : totalRow;
  if (!total) throw new Error("Tidak ada baris target yang terbaca.");
  return { by, total };
}

/** Load the Target 2026 workbook from a Google Sheets link: one RTD sheet and one RTS sheet. */
export async function loadTargets(url: string): Promise<{ rtd: TargetSheet; rts: TargetSheet }> {
  const id = url.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1];
  if (!id) throw new Error("Link Google Sheets tidak valid.");
  const res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`);
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || type.includes("text/html")) throw new Error('Sheet tidak publik — bagikan ke "Siapa saja yang memiliki link".');
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await res.arrayBuffer(), { type: "array" });
  const read = (kind: "RTD" | "RTS") => {
    const names = wb.SheetNames.filter((n) => n.toUpperCase().includes(kind));
    const name = names.find((n) => /TARGET/i.test(n)) ?? names[0];
    if (!name) throw new Error(`Sheet target ${kind} tidak ditemukan (nama sheet harus memuat "${kind}").`);
    const ws = wb.Sheets[name]!;
    return parseTargetGrid(
      XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: "" }),
      XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: "" }),
    );
  };
  return { rtd: read("RTD"), rts: read("RTS") };
}
