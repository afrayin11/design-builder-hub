import Papa from "papaparse";
import { classifyBrand, type Channel, type PackCat } from "@/lib/sosro-data";
import { parseNum } from "@/lib/num";

export interface DmsRow {
  y: number; m: number; d: number; ch: Channel; sales: string; cust: string; sku: string;
  brand: string; cat: PackCat | null; rts: boolean; amt: number; ctn: number; code: string; sale: boolean;
  /** PACKAGING text, kept only for Fruit Tea rows (500 ml -> 450 ml packaging change) */
  pk?: string;
  /** persisted summary rows: "v" = value only (no customer), "c" = customer total only */
  only?: "v" | "c";
}

/** Salesman master: name -> filter channel + display badge */
export const SALES_MASTER: { key: string; name: string; channel: Channel; badge: string }[] = [
  { key: "NANANG", name: "Nanang", channel: "Horeca", badge: "HORECA" },
  { key: "NOVITA", name: "Novita", channel: "MT", badge: "MOT" },
  { key: "NKA SOS", name: "NKA SOS", channel: "NKA", badge: "NKA" },
  { key: "BACHTIAR", name: "Bachtiar", channel: "GT", badge: "GT" },
  { key: "EDY", name: "Edy", channel: "GT", badge: "GT" },
  { key: "KANTOR", name: "Kantor", channel: "GT", badge: "KANTOR" },
  { key: "OTHERS", name: "Others", channel: "GT", badge: "OTHERS" },
];
/** One of the six named salesman groups, or null when the name belongs to none of them. */
export function namedGroup(raw: string): string | null {
  const s = String(raw ?? "").toUpperCase().trim();
  if (s.includes("NANANG")) return "NANANG";
  if (s.includes("NOVITA")) return "NOVITA";
  if (s.includes("NKA")) return "NKA SOS";
  if (s.includes("BACHTIAR") || s.includes("BAHTIAR") || s.includes("TIAR L")) return "BACHTIAR";
  if (/\bED[YI]\b/.test(s)) return "EDY";
  if (s.includes("KANTOR") || s.includes("DISTER") || s.includes("EVENT")) return "KANTOR";
  return null;
}
/** Every salesman name falls into exactly one of the 7 groups; unknown names are OTHERS. */
export const salesGroup = (raw: string) => namedGroup(raw) ?? "OTHERS";
export function masterOf(raw: string) {
  const k = salesGroup(raw);
  return SALES_MASTER.find((m) => m.key === k)!;
}
export function classifyChannel(raw: string): Channel {
  const s = raw.toUpperCase();
  if (s.includes("NKA") || s.includes("KEY ACC")) return "NKA";
  if (s.includes("HORECA") || s.includes("HOTEL") || s.includes("RESTO")) return "Horeca";
  if (s.includes("MT") || s.includes("MODERN") || s.includes("LOKMAN") || s.includes("MOT")) return "MT";
  return "GT";
}
/** Normalized salesman id used for filtering */
export const salesId = (raw: string) => salesGroup(raw);

export const dmsNum = (v: unknown) => {
  if (v == null) return 0;
  let s = String(v).replace(/[^0-9,.-]/g, "");
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  // several dots can only be Indonesian thousands marks ("1.234.567"), never a decimal
  else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, "");
  else s = s.replace(/,/g, "");
  return Number(s) || 0;
};
/** TANGGAL is M/D/YYYY; also reads ISO dates, Excel serial dates and, when BULAN says so, D/M/YYYY. */
function parseDate(v: string, bulan = 0): { y: number; m: number; d: number } | null {
  const raw = String(v || "").trim();
  if (/^\d+([.,]\d+)?$/.test(raw)) {
    const n = Math.floor(Number(raw.replace(",", ".")));
    if (n <= 30000) return null;
    const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000); // Excel serial date
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }
  const p = raw.split(/[T ]/)[0]!.split(/[/\-.]/).map(Number);
  if (p.length < 3 || p.some(isNaN)) return null;
  if (p[0]! > 1000) return { y: p[0]!, m: p[1]!, d: p[2]! }; // ISO
  let [a, b, y] = p as [number, number, number];
  if (y < 100) y += 2000;
  const dayFirst = a > 12 || (bulan >= 1 && bulan <= 12 && a !== bulan && b === bulan);
  return dayFirst ? { y, m: b, d: a } : { y, m: a, d: b };
}

const num = dmsNum;
const RTS_KEYS = ["GUNUNG SLAMAT", "BOTOL BIRU", "BOTOL HIJAU", "POCI", "CELUP"];
// KARTONUTUH is authoritative when its header exists (even for an empty or zero cell).
// Legacy files without it retain the normalized fallback order and decimal volumes.
const VOLUME_KEYS = ["QTYSOLDCRT", "QTYSOLD", "QTYCTN", "CTN", "KRAT", "VOLUME"];
function cartonVolume(r: Record<string, string>): number {
  if (Object.prototype.hasOwnProperty.call(r, "KARTONUTUH")) return Math.trunc(parseNum(r["KARTONUTUH"]));
  for (const key of VOLUME_KEYS) {
    const raw = r[key];
    if (raw != null && raw.trim() !== "") return parseNum(raw);
  }
  return 0;
}

function mapRow(r: Record<string, string>): DmsRow | null {
  const g = (k: string) => r[k] ?? "";
  // packaging / empties (crates, empty bottles) are not sales
  if (/KEMASAN/i.test(g("PRODUCTGROUP2")) || /KEMASAN/i.test(g("BRAND"))) return null;
  const bulan = num(g("BULAN"));
  const dt = parseDate(g("TANGGAL"), bulan);
  // year comes from TAHUN-BULAN first, month from BULAN first; TANGGAL only fills what they lack
  const tb = g("TAHUN-BULAN").match(/(\d{4})\D*(\d{1,2})?/);
  const y = tb ? +tb[1]! : dt?.y;
  const m = bulan >= 1 && bulan <= 12 ? bulan : tb?.[2] && +tb[2] >= 1 && +tb[2] <= 12 ? +tb[2] : dt?.m;
  if (!y || !m) return null;
  const brand = g("BRAND") || g("PRODUCTGROUP3");
  const cls = `${g("BRAND")} ${g("PRODUCTGROUP3")} ${g("NAMAPRODUK")} ${g("PACKAGING")}`;
  // Revenue basis = raw DPP summed directly (no division); fallback NETAMOUNT
  const dppRaw = g("DPP").trim();
  let amt = dppRaw ? num(dppRaw) : num(g("NETAMOUNT"));
  const tipe = g("TIPETRANS").toLowerCase();
  const isReturn = /retur/.test(tipe);
  if (isReturn && amt > 0) amt = -amt; // returns reduce net sales (no double-negation)
  const sales = g("NAMASALESMAN") || g("KODESALESMAN");
  const master = masterOf(sales);
  const up = cls.toUpperCase();
  const rts = RTS_KEYS.some((k) => up.includes(k));
  return {
    y, m, d: dt?.d ?? 1,
    ch: master.channel,
    sales: salesId(sales), cust: g("NAMACUSTOMER") || g("KODECUSTOMER"), sku: g("NAMAPRODUK") || g("KODEPRODUK"),
    brand, cat: rts ? "RTS" : classifyBrand(cls), rts, amt, ctn: cartonVolume(r),
    code: g("KODEPRODUK").trim(), sale: !isReturn && amt > 0 && (!tipe || tipe.includes("sales")),
    ...(/FRUIT\s*TEA/.test(up) && g("PACKAGING") ? { pk: g("PACKAGING") } : {}),
  };
}

/** Turn any Google Sheets URL into a CORS-friendly CSV export URL. */
export function toCsvUrl(url: string) {
  const id = url.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1];
  if (!id) return url;
  const gid = url.match(/[#&?]gid=(\d+)/)?.[1];
  return `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv${gid ? `&gid=${gid}` : ""}`;
}

export function parseDms(input: string | File): Promise<DmsRow[]> {
  return new Promise((resolve, reject) => {
    const out: DmsRow[] = [];
    Papa.parse<Record<string, string>>(input as File, {
      header: true, skipEmptyLines: true, worker: false,
      transformHeader: (h) => h.trim().toUpperCase().replace(/[\s_]+/g, ""),
      chunk: (res) => { for (const r of res.data) { const x = mapRow(r); if (x) out.push(x); } },
      complete: () => resolve(out), error: (e: Error) => reject(e),
    });
  });
}

export async function fetchDms(url: string): Promise<DmsRow[]> {
  const res = await fetch(toCsvUrl(url));
  if (!res.ok) throw new Error(`Gagal mengambil sheet [${res.status}] — pastikan sheet dibagikan "Siapa saja yang memiliki link".`);
  const text = await res.text();
  if (text.trimStart().startsWith("<")) throw new Error("Sheet tidak publik — bagikan ke \"Siapa saja yang memiliki link\".");
  return parseDms(text);
}

/**
 * Join the two sales sources without counting a month twice: when the second
 * source (current-year realisation) has a year-month, that month is taken from it alone.
 */
export function mergeParts(a: DmsRow[] | null, b: DmsRow[] | null): DmsRow[] | null {
  if (!a || !b) return a ?? b;
  const ym = new Set<number>();
  for (const r of b) ym.add(r.y * 100 + r.m);
  const out = a.filter((r) => !ym.has(r.y * 100 + r.m));
  for (const r of b) out.push(r);
  return out;
}

const SUMMARY_KEY = "sosro_aggregated_sales";
type Summary = { v: 1; byMonth: Record<string, Record<string, { rtd: number; rts: number; salesmen: Record<string, { rtd: number; rts: number }> }>>; rows: (string | number | null)[][]; cust: (string | number)[][] };

/** Compress raw DMS rows into a lightweight summary and persist it. */
export function saveSummary(rows: DmsRow[]) {
  const byMonth: Summary["byMonth"] = {};
  const v = new Map<string, DmsRow>(), c = new Map<string, DmsRow>();
  for (const r of rows) {
    const mo = ((byMonth[r.y] ??= {})[MONTHS_S[r.m - 1]!] ??= { rtd: 0, rts: 0, salesmen: {} });
    const sm = (mo.salesmen[r.sales] ??= { rtd: 0, rts: 0 });
    if (r.rts) { mo.rts += r.amt; sm.rts += r.amt; } else { mo.rtd += r.amt; sm.rtd += r.amt; }
    const kv = `${r.y}|${r.m}|${r.d}|${r.sales}|${r.ch}|${r.cat}|${r.rts}`;
    const a = v.get(kv); if (a) { a.amt += r.amt; a.ctn += r.ctn; } else v.set(kv, { ...r, cust: "", sku: "", brand: "", code: "", only: "v" });
    const kc = `${r.y}|${r.m}|${r.sales}|${r.ch}|${r.cust}`;
    const b = c.get(kc); if (b) b.amt += r.amt; else c.set(kc, { ...r, d: 1, sku: "", brand: "", code: "", cat: null, ctn: 0, only: "c" });
  }
  const sum: Summary = {
    v: 1, byMonth,
    rows: [...v.values()].map((r) => [r.y, r.m, r.d, r.sales, r.ch, r.cat, r.rts ? 1 : 0, Math.round(r.amt), r.ctn]),
    cust: [...c.values()].filter((r) => r.amt).map((r) => [r.y, r.m, r.sales, r.ch, r.cust, Math.round(r.amt)]),
  };
  try { localStorage.setItem(SUMMARY_KEY, JSON.stringify(sum)); } catch { /* quota */ }
}
export function loadSummary(): DmsRow[] | null {
  try {
    const s = JSON.parse(localStorage.getItem(SUMMARY_KEY) || "null") as Summary | null;
    if (!s?.rows) return null;
    const base = { sku: "", brand: "", code: "", sale: false };
    return [
      ...s.rows.map(([y, m, d, sales, , cat, rts, amt, ctn]) => ({ ...base, y: +y!, m: +m!, d: +d!, sales: salesId(String(sales)), ch: masterOf(String(sales)).channel, cat: (cat as PackCat) || null, rts: !!rts, amt: +amt!, ctn: +ctn!, cust: "", only: "v" as const })),
      ...s.cust.map(([y, m, sales, , cust, amt]) => ({ ...base, y: +y!, m: +m!, d: 1, sales: salesId(String(sales)), ch: masterOf(String(sales)).channel, cat: null, rts: false, amt: +amt!, ctn: 0, cust: String(cust), only: "c" as const })),
    ];
  } catch { return null; }
}
const MONTHS_S = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
