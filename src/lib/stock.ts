import Papa from "papaparse";
import { toCsvUrl, type DmsRow } from "@/lib/dms";
import { parseNum as num } from "@/lib/num";

export type StockCat = "CAN" | "PET" | "AMDK" | "RGB" | "TETRA" | "RTS" | "LAIN";
export interface StockRow { code: string; name: string; group: string; pack: string; ctn: number; pcs: number; value: number; /** Value @Selling / stock CTN */ price: number; /** has stock and the file itself states a zero selling value (e.g. GTP - Gelas Teh Poci): kept out of DOI */ nonSale: boolean; cat: StockCat; macro: "RTD" | "RTS" }

const GROUP_CAT: [StockCat, string[]][] = [
  ["RTS", ["BOTOL BIRU", "BOTOL HIJAU", "ES TEH POCI", "POCI GOLD", "POCI KUNING", "POCI VANILA", "CELUP BOTOL", "CELUP POCI", "CELUP SOSRO"]],
  ["CAN", ["FRUIT TEA CAN", "TEBS CAN"]],
  ["TETRA", ["COUNTRY CHOICE 1LT", "COUNTRY CHOICE 1 LT", "COUNTRY CHOICE 250", "FRUIT TEA GENGGAM", "S-TEE KTK", "TEH BOTOL KOTAK"]],
  ["PET", ["FRUIT TEA PET K12", "FRUIT TEA PET K24", "JOY TEA 300", "S-TEE", "TEBS PET K12", "TEBS PET K24", "TEH BOTOL PET K12", "TEH BOTOL PET K24"]],
  ["AMDK", ["PRIM-A"]],
  ["RGB", ["BOTOL KACA"]],
];
export function catOfGroup(g: string): StockCat {
  const s = g.toUpperCase().trim();
  for (const [c, keys] of GROUP_CAT) if (keys.some((k) => s === k)) return c;
  // any other dry-tea group (celup / seduh / bubuk / poci / wangi) is RTS
  if (/POCI|CELUP|SEDUH|BUBUK|WANGI|BOTOL BIRU|BOTOL HIJAU|GUNUNG SLAMAT/.test(s)) return "RTS";
  // fuzzy fallback: longest contained key
  let best: [StockCat, number] | null = null;
  for (const [c, keys] of GROUP_CAT) for (const k of keys) if (s.includes(k) && (!best || k.length > best[1])) best = [c, k.length];
  return best?.[0] ?? "LAIN";
}

/** "1593.7.0.0" -> 1593 */
const ctnOf = (v: unknown) => (typeof v === "number" ? Math.floor(v) : parseInt(String(v ?? "").trim().split(".")[0]!.replace(/[^0-9-]/g, ""), 10) || 0);
/** "200-10-1-1" -> [200, 10, 1, 1] (pcs per Krt / Pack / Pcs / PCS) */
const uomOf = (v: unknown) => String(v ?? "").split("-").map((x) => parseInt(x.replace(/[^0-9]/g, ""), 10) || 0);
const isTotal = (s: string) => /SUB\s*TOTAL|GRAND\s*TOTAL/.test(s);

export function parseStockGrid(grid: unknown[][]): StockRow[] {
  const norm = (x: unknown) => String(x ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  // headers are matched by name, ignoring case, spaces and punctuation ("Value @ Selling" = "VALUE@SELLING")
  const key = (x: unknown) => String(x ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const hi = grid.findIndex((r) => { const h = r.map(key); return h.includes("PRODUCTCODE") && h.includes("PRODUCTNAME"); });
  if (hi < 0) throw new Error('Header "Product Code" dan "Product Name" tidak ditemukan (baris 7).');
  const H = grid[hi]!.map(key);
  const col = (n: string) => { let i = H.indexOf(n); if (i < 0) i = H.findIndex((h) => h.startsWith(n)); return i >= 0 ? i : H.findIndex((h) => h.includes(n)); };
  const ig = col("PRODUCTGRUPLEVEL3"), ic = col("PRODUCTCODE"), iname = col("PRODUCTNAME"), ip = col("PACKAGING"), idv = col("DIVISI"),
    is = H.indexOf("STOCK"), ipc = col("STOCKPCS"), iu = col("UOMCONVERSION");
  let iv = H.findIndex((h) => h.includes("VALUE") && h.includes("SELLING"));
  if (iv < 0) iv = H.findIndex((h) => h.startsWith("VALUE"));
  const out: StockRow[] = [];
  let group = "";
  for (const r of grid.slice(hi + 1)) {
    const g = String(r[ig] ?? "").trim(), code = String(r[ic] ?? "").trim();
    // subtotal / grand total lines never become SKUs and never name a group
    if (isTotal(norm(g)) || isTotal(norm(code)) || isTotal(norm(r[iname]))) continue;
    if (g) group = g;
    if (!code || !group || group.toUpperCase() === "KEMASAN") continue;
    const parts = String(r[is] ?? "").trim().split(".").map((x) => parseInt(x.replace(/[^0-9-]/g, ""), 10) || 0);
    const uom = iu >= 0 ? uomOf(r[iu]) : [], perCtn = uom[0] ?? 0;
    // Stock (Pcs) is the source of truth; rebuilt from Krt.Pack.Pcs x UOM only when that column is empty
    const pcs = num(r[ipc]) || (perCtn > 0 ? parts.reduce((a, q, i) => a + q * (uom[i] ?? 0), 0) : 0);
    const ctn = perCtn > 0 && pcs ? pcs / perCtn : ctnOf(r[is]);
    const value = num(r[iv]);
    let cat = catOfGroup(group);
    if (cat === "LAIN" && /GUNUNG SLAMAT|RTS/.test(norm(r[idv]))) cat = "RTS";
    const name = String(r[iname] ?? "").trim(), vc = r[iv];
    // non-sale only when the file really says zero, or for promo items; a blank or unreadable value never flags a product
    const statedZero = typeof vc === "number" ? vc === 0 : /^(rp\.?)?\s*(-|0+([.,]0+)?)\s*$/i.test(String(vc ?? "").trim());
    const promo = /\bGTP\b|GELAS|POSM|PROMO|HADIAH/.test(`${code} ${name}`.toUpperCase());
    out.push({ code, name, group, pack: String(r[ip] ?? "").trim(), ctn, pcs, value, price: ctn > 0 ? value / ctn : 0,
      nonSale: value === 0 && (pcs > 0 || ctn > 0) && (statedZero || promo), cat, macro: cat === "RTS" ? "RTS" : "RTD" });
  }
  return out;
}

export async function loadStock(src: string | File): Promise<StockRow[]> {
  if (typeof src === "string") {
    // the spreadsheet download keeps every number exactly as stored; the CSV view is only the fallback
    const id = src.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1];
    if (id) try {
      const gid = src.match(/[#&?]gid=(\d+)/)?.[1];
      const r = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx${gid ? `&gid=${gid}` : ""}`);
      if (r.ok && !(r.headers.get("content-type") ?? "").includes("text/html")) {
        const XLSX = await import("xlsx");
        const wb = XLSX.read(await r.arrayBuffer(), { type: "array" });
        for (const n of wb.SheetNames) {
          try { const rows = parseStockGrid(XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n]!, { header: 1, raw: true, defval: "" })); if (rows.length) return rows; } catch { /* next sheet */ }
        }
      }
    } catch { /* fall back to the CSV view */ }
    const res = await fetch(toCsvUrl(src));
    if (!res.ok) throw new Error(`Gagal mengambil sheet stok [${res.status}]`);
    const text = await res.text();
    if (text.trimStart().startsWith("<")) throw new Error('Sheet tidak publik — bagikan ke "Siapa saja yang memiliki link".');
    return parseStockGrid(Papa.parse<string[]>(text, { skipEmptyLines: false }).data);
  }
  if (/\.xlsx?$/i.test(src.name)) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await src.arrayBuffer(), { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]!]!;
    return parseStockGrid(XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: "" }));
  }
  return parseStockGrid(Papa.parse<string[]>(await src.text(), { skipEmptyLines: false }).data);
}

/**
 * Weighted days of inventory: total effective stock / total daily demand,
 * counting only SKUs that actually sell (avg > 0). Null when nothing sells.
 */
export function weightedDoi(list: { eff: number; avg: number }[]): number | null {
  let eff = 0, avg = 0;
  for (const s of list) if (s.avg > 0) { eff += s.eff; avg += s.avg; }
  return avg > 0 ? eff / avg : null;
}

export interface Demand { a3: number; a6: number }
/** Product code without spaces, punctuation or case: " ftc-20 " = "FTC20". */
export const codeKey = (s: unknown) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
/** Product name without extra spaces, punctuation or case. */
export const nameKey = (s: unknown) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
const SIZE = /(?<!\d)(450|500)(?!\d)/;
/** 450 or 500 for a Fruit Tea bottle of that size, otherwise 0. */
const ftSize = (text: string) => { const u = text.toUpperCase(); return /FRUIT\s*TEA/.test(u) ? +(u.match(SIZE)?.[1] ?? 0) : 0; };
/** Fruit Tea name without its bottle size, so the 500 ml and 450 ml of one flavour share a key. */
const ftFlavor = (name: string) => nameKey(name.toUpperCase().replace(/(?<!\d)(450|500)(?!\d)\s*(ML)?/g, " ").replace(/\b(NEW|BARU|LAMA|OLD)\b/g, " "));

/**
 * Daily demand per stock SKU from sales transactions (last 90 / 180 days before the latest sale).
 * A sale is matched by product code first, then by product name, both normalized.
 * Fruit Tea 500 ml sales are added to the 450 ml SKU of the same flavour (packaging change),
 * and a leftover 500 ml stock line then carries no demand of its own.
 */
export function skuDemand(stock: Pick<StockRow, "code" | "name" | "group" | "pack">[], dms: DmsRow[]): { avg: Record<string, Demand>; merged: Record<string, string> } {
  const t = (r: DmsRow) => Date.UTC(r.y, r.m - 1, r.d);
  let last = 0;
  for (const r of dms) if (r.sale) last = Math.max(last, t(r));
  type P = Demand & { code: string; name: string; brand: string; pk: string };
  const D = 86400000, raw = new Map<string, P>();
  for (const r of dms) {
    if (!r.sale || (!r.code && !r.sku)) continue;
    const age = (last - t(r)) / D;
    if (age < 0 || age >= 180) continue;
    const k = `${r.code}\u0001${r.sku}`;
    let p = raw.get(k);
    if (!p) raw.set(k, (p = { a3: 0, a6: 0, code: r.code, name: r.sku, brand: r.brand, pk: r.pk ?? "" }));
    p.a6 += r.ctn / 180; if (age < 90) p.a3 += r.ctn / 90;
  }
  const byCode = new Map<string, Demand>(), byName = new Map<string, Demand>(), old: (Demand & { flavor: string; brand: string; ck: string; nk: string })[] = [];
  const add = (m: Map<string, Demand>, k: string, p: Demand) => { if (!k) return; const o = m.get(k); if (o) { o.a3 += p.a3; o.a6 += p.a6; } else m.set(k, { a3: p.a3, a6: p.a6 }); };
  for (const p of raw.values()) {
    const ck = codeKey(p.code), nk = nameKey(p.name);
    add(byCode, ck, p); add(byName, nk, p);
    if (ftSize(`${p.brand} ${p.name} ${p.pk}`) === 500) old.push({ a3: p.a3, a6: p.a6, flavor: ftFlavor(p.name), brand: nameKey(p.brand), ck, nk });
  }
  const avg: Record<string, Demand> = {}, merged: Record<string, string> = {};
  const ft = stock.map((s) => ({ s, size: ftSize(`${s.group} ${s.name} ${s.pack}`), flavor: ftFlavor(s.name), group: nameKey(s.group) }));
  const newOf = (flavor: string, group: string) => { const c = ft.filter((x) => x.size === 450 && x.flavor === flavor); return (c.find((x) => x.group === group) ?? c[0])?.s; };
  const own = (s: { code: string; name: string }) => { const ck = codeKey(s.code), byC = byCode.get(ck); return byC ? { d: byC, ck, nk: "" } : { d: byName.get(nameKey(s.name)), ck: "", nk: nameKey(s.name) }; };
  for (const x of ft) { const d = own(x.s).d; avg[x.s.code] = { a3: d?.a3 ?? 0, a6: d?.a6 ?? 0 }; }
  // a 500 ml stock line hands its sales history to the 450 ml line of the same flavour
  const movedCode = new Set<string>(), movedName = new Set<string>();
  for (const x of ft) {
    const target = x.size === 500 ? newOf(x.flavor, x.group) : undefined;
    if (!target) continue;
    const o = own(x.s), from = avg[x.s.code]!, to = avg[target.code]!;
    to.a3 += from.a3; to.a6 += from.a6; from.a3 = 0; from.a6 = 0;
    merged[x.s.code] = target.code;
    if (o.ck) movedCode.add(o.ck); else movedName.add(o.nk);
  }
  // 500 ml sales whose SKU is no longer in the stock file
  const stockCodes = new Set(stock.map((s) => codeKey(s.code))), stockNames = new Set(stock.map((s) => nameKey(s.name)));
  for (const p of old) {
    if (movedCode.has(p.ck) || movedName.has(p.nk) || (p.ck ? stockCodes.has(p.ck) : stockNames.has(p.nk))) continue;
    const target = newOf(p.flavor, p.brand);
    if (!target) continue;
    const o = avg[target.code]!;
    o.a3 += p.a3; o.a6 += p.a6;
  }
  return { avg, merged };
}
