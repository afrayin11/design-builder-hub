import { namedGroup } from "@/lib/dms";
import { parseNum } from "@/lib/num";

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

/** A data cell as a number; header words such as "CTN" or "Value 2026" are never read as figures. */
const cell = (v: unknown) => {
  if (typeof v === "number") return v;
  const s = String(v ?? "");
  return /[A-Za-z]/.test(s.replace(/rp|idr/gi, "")) ? 0 : parseNum(s);
};
const VALUE_RE = /VALUE|RP|RUPIAH|IDR|NOMINAL|AMOUNT|NILAI|DPP|SALES|OMZET|OMSET/;
const VOLUME_RE = /CTN|CARTON|KARTON|KRT|CRT|QTY|VOL|BOX|CASE|PCS|UNIT|LITER|%|GROWTH|GWT|ACH|SHARE|KONTRIBUSI/;
// Target-only alias: leave transaction salesman classification unchanged.
const targetGroup = (name: string) => /\bMT SAMARINDA\b/.test(name.toUpperCase().replace(/\s+/g, " ")) ? "NKA SOS" : namedGroup(name);
/**
 * Read one target sheet. `text` holds the cells as displayed, `raw` the stored values.
 * Month columns are the Jan-26 .. Dec-26 headers. When a month has several columns the Rupiah
 * value column is taken, never the carton volume. Each row is mapped to a salesman group.
 * Figures are taken exactly as written in the sheet (full Rupiah): nothing is ever multiplied.
 */
export function parseTargetGrid(text: unknown[][], raw: unknown[][] = text): TargetSheet {
  const hi = text.findIndex((r, ri) => r.filter((c, ci) => monthOfHeader(c, raw[ri]?.[ci]) >= 0).length >= 6);
  if (hi < 0) throw new Error("Kolom bulan Jan-26 s/d Dec-26 tidak ditemukan.");
  const head = text[hi]!;
  const starts: [number, number][] = [];
  head.forEach((c, ci) => { const m = monthOfHeader(c, raw[hi]?.[ci]); if (m >= 0) starts.push([ci, m]); });
  // every month header owns the columns up to the next month header (merged header cells)
  let width = Infinity;
  for (let i = 1; i < starts.length; i++) width = Math.min(width, starts[i]![0] - starts[i - 1]![0]);
  if (!Number.isFinite(width) || width < 1) width = 1;
  const up = (v: unknown) => String(v ?? "").toUpperCase();
  const filled = (row: unknown[] | undefined, c: number) => { for (let i = c; i >= 0; i--) { const v = up(row?.[i]).trim(); if (v) return v; } return ""; };
  const labelOf = (c: number) => [up(text[hi + 1]?.[c]), up(text[hi + 2]?.[c]), filled(text[hi - 1], c), filled(text[hi - 2], c)].filter((x) => /[A-Z%]/.test(x)).join(" ");
  const score = (c: number) => { const l = labelOf(c); return VOLUME_RE.test(l) ? -2 : VALUE_RE.test(l) ? 1 : 0; };
  const colSum = (c: number) => { let s = 0; for (let ri = hi + 1; ri < text.length; ri++) s += Math.max(0, cell((raw[ri] ?? text[ri]!)[c])); return s; };
  const cols: number[] = Array(12).fill(-1), monthCols = new Set<number>();
  const best: ([number, number] | null)[] = Array(12).fill(null);
  for (const [ci, m] of starts) {
    for (let c = ci; c < ci + width; c++) {
      if (c > ci && up(head[c]).trim()) break;
      monthCols.add(c);
      const sc = score(c), sum = colSum(c), b = best[m];
      if (!b || sc > b[0] || (sc === b[0] && sum > b[1])) { best[m] = [sc, sum]; cols[m] = c; }
    }
  }
  // salesman columns: the name column decides the group, the code column only helps ("KODE SALESMAN" alone has no names)
  let salesCol = -1, codeCol = -1;
  for (const r of text.slice(0, hi + 1)) r.forEach((c, i) => {
    const h = up(c);
    if (monthCols.has(i) || !/SALES/.test(h) || /VALUE|TIPE|TYPE|SUPERVISOR|TARGET/.test(h)) return;
    if (/KODE|CODE/.test(h)) codeCol = i; else if (/NAMA|NAME/.test(h) || salesCol < 0) salesCol = i;
  });
  if (salesCol < 0) { salesCol = codeCol; codeCol = -1; }
  const by: Record<string, MonthTargets> = {};
  let totalRow: MonthTargets | null = null, last = "";
  for (let ri = hi + 1; ri < text.length; ri++) {
    const r = text[ri]!, rr = raw[ri] ?? r;
    const vals = cols.map((c) => (c < 0 ? 0 : Math.max(0, cell(rr[c]))));
    if (!vals.some(Boolean)) continue;
    const labels = r.filter((c, ci) => !monthCols.has(ci) && typeof c === "string" && /[A-Za-z]/.test(c)).map(String);
    // TOTAL / GRAND TOTAL lines are never added on top of the salesman rows
    if (labels.some((l) => /TOTAL|JUMLAH/i.test(l))) { totalRow = vals; continue; }
    let g: string | null;
    if (salesCol >= 0) {
      const own = `${String(r[salesCol] ?? "").trim()} ${codeCol >= 0 ? String(r[codeCol] ?? "").trim() : ""}`.trim();
      if (own) last = own;
      g = last ? targetGroup(last) ?? "OTHERS" : null;
    } else g = targetGroup(labels.join(" "));
    if (!g) continue;
    const t = (by[g] ??= Array(12).fill(0));
    vals.forEach((v, i) => { t[i] = t[i]! + v; });
  }
  const groups = Object.values(by);
  // TOTAL KPW is the authoritative depot total (its rounding can differ from the salesman rows by Rp1).
  // It is never added to those rows; their sum is only a fallback when the sheet has no total row.
  const total = totalRow ?? (groups.length ? Array.from({ length: 12 }, (_, i) => groups.reduce((a, t) => a + t[i]!, 0)) : null);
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
