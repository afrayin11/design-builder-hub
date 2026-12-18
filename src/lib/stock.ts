import Papa from "papaparse";
import { toCsvUrl } from "@/lib/dms";

export type StockCat = "CAN" | "PET" | "AMDK" | "RGB" | "TETRA" | "RTS" | "LAIN";
export interface StockRow { code: string; name: string; group: string; pack: string; ctn: number; pcs: number; value: number; /** Value @Selling / stock CTN */ price: number; /** has stock but no selling value (e.g. GTP - Gelas Teh Poci): kept out of DOI and totals */ nonSale: boolean; cat: StockCat; macro: "RTD" | "RTS" }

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

const num = (v: unknown) => {
  if (typeof v === "number") return v;
  const s = String(v ?? "").replace(/[^0-9,.-]/g, "");
  if (/,\d{1,2}$/.test(s)) return Number(s.replace(/\./g, "").replace(",", ".")) || 0;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, "")) || 0;
  return Number(s.replace(/,/g, "")) || 0;
};
/** "1593.7.0.0" -> 1593 */
const ctnOf = (v: unknown) => (typeof v === "number" ? Math.floor(v) : parseInt(String(v ?? "").trim().split(".")[0]!.replace(/[^0-9-]/g, ""), 10) || 0);
/** "200-10-1-1" -> [200, 10, 1, 1] (pcs per Krt / Pack / Pcs / PCS) */
const uomOf = (v: unknown) => String(v ?? "").split("-").map((x) => parseInt(x.replace(/[^0-9]/g, ""), 10) || 0);
const isTotal = (s: string) => /SUB\s*TOTAL|GRAND\s*TOTAL/.test(s);

export function parseStockGrid(grid: unknown[][]): StockRow[] {
  const norm = (x: unknown) => String(x ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  const hi = grid.findIndex((r) => { const h = r.map(norm); return h.includes("PRODUCT CODE") && h.includes("PRODUCT NAME"); });
  if (hi < 0) throw new Error('Header "Product Code" dan "Product Name" tidak ditemukan (baris 7).');
  const H = grid[hi]!.map(norm);
  const col = (n: string) => { const i = H.indexOf(n); return i >= 0 ? i : H.findIndex((h) => h.startsWith(n)); };
  const ig = col("PRODUCT GRUP LEVEL 3"), ic = col("PRODUCT CODE"), iname = col("PRODUCT NAME"), ip = col("PACKAGING"), idv = col("DIVISI"),
    is = H.indexOf("STOCK"), ipc = col("STOCK (PCS)"), iv = col("VALUE @SELLING"), iu = col("UOM CONVERSION");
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
    out.push({ code, name: String(r[iname] ?? "").trim(), group, pack: String(r[ip] ?? "").trim(), ctn, pcs, value, price: ctn > 0 ? value / ctn : 0,
      nonSale: value === 0 && (pcs > 0 || ctn > 0), cat, macro: cat === "RTS" ? "RTS" : "RTD" });
  }
  return out;
}

export async function loadStock(src: string | File): Promise<StockRow[]> {
  if (typeof src === "string") {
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
