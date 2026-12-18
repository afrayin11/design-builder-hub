import { namedGroup } from "@/lib/dms";
import { parseNum } from "@/lib/num";

export type MonthTargets = number[]; // 12 values, Jan..Dec, raw Rupiah
/** `scale` is the multiplier applied because the sheet was written in thousands (1.000) or millions (1.000.000); 1 = full Rupiah. */
export interface TargetSheet { by: Record<string, MonthTargets>; total: MonthTargets; scale: number }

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
/** The multiplier (1.000 or 1.000.000) that brings a too-small monthly average closest to the usual monthly sales. */
export function unitScale(avg: number, ref: number): number {
  if (!(avg > 0) || avg >= 1e6 || !(ref >= 1e6)) return 1;
  const off = (k: number) => Math.abs(Math.log10((avg * k) / ref));
  return off(1e3) <= off(1e6) ? 1e3 : 1e6;
}

/**
 * Read one target sheet. `text` holds the cells as displayed, `raw` the stored values.
 * Month columns are the Jan-26 .. Dec-26 headers. When a month has several columns the Rupiah
 * value column is taken, never the carton volume. Each row is mapped to a salesman group.
 * `ref` = usual monthly sales in Rupiah; with it, a sheet written in thousands or millions is scaled up.
 */
export function parseTargetGrid(text: unknown[][], raw: unknown[][] = text, ref?: number): TargetSheet {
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
  let salesCol = -1;
  for (const r of text.slice(0, hi + 1)) { const i = r.findIndex((c) => /SALES/i.test(String(c ?? ""))); if (i >= 0 && !monthCols.has(i)) salesCol = i; }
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
  // a sheet written in thousands or millions: monthly average far below the usual monthly sales
  let scale = 1;
  const filledMonths = total.filter((v) => v > 0), avg = filledMonths.reduce((a, v) => a + v, 0) / (filledMonths.length || 1);
  if (ref && avg > 0 && avg < 1e6) {
    const note = text.slice(0, hi + 3).flat().filter((c) => typeof c === "string" && /[A-Za-z]/.test(c)).map(up).join(" | ");
    scale = /JUTA|MILLION|\bMIO\b|\bJT\b/.test(note) ? 1e6 : /RIBU|THOUSAND|RP\.?\s*'?000|\(\s*'?000\s*\)|(IN|DALAM)\s*'?000/.test(note) ? 1e3 : unitScale(avg, ref);
  }
  if (scale !== 1) { for (const t of groups) t.forEach((v, i) => { t[i] = v * scale; }); if (!groups.length) total.forEach((v, i) => { total[i] = v * scale; }); }
  return { by, total: groups.length ? Array.from({ length: 12 }, (_, i) => groups.reduce((a, t) => a + t[i]!, 0)) : total, scale };
}

/** Load the Target 2026 workbook from a Google Sheets link: one RTD sheet and one RTS sheet. */
export async function loadTargets(url: string, ref?: { rtd: number; rts: number }): Promise<{ rtd: TargetSheet; rts: TargetSheet }> {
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
      kind === "RTD" ? ref?.rtd : ref?.rts,
    );
  };
  return { rtd: read("RTD"), rts: read("RTS") };
}
