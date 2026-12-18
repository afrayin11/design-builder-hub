import { describe, expect, it } from "vitest";
import { catOfGroup, parseStockGrid } from "@/lib/stock";

const HEAD = ["Branch", "Divisi", "Product Grup Level 3", "Product Code", "Product Name", "Packaging", "UOM Conversion", "Stock", "Stock (Pcs)", "Value @Selling"];
const grid: unknown[][] = [
  ["Laporan Stok"], [], [], [], [], [],
  HEAD,
  ["DEPO", "SOSRO", "FRUIT TEA CAN", "FTC20", "Fruit Tea Apel Can", "24 / 318 Ml", "24-1-1-1", "100.12.0.0", 2412, 11859000],
  ["DEPO", "SOSRO", "", "FTC21", "Fruit Tea Blackcurrant Can", "24 / 318 Ml", "", "56.9.0.0", "", "6.608.000"],
  ["", "", "SUBTOTAL FRUIT TEA CAN", "", "", "", "", "", 9999, 99999],
  [],
  ["DEPO", "GS", "Poci Gold", "TPG80", "Teh Poci Gold 80 Gr", "20 / 80 Gr", "200-10-1-1", "55.8.0.0", 11080, 9639600],
  ["DEPO", "GS", "", "GTP", "GTP - Gelas Teh Poci", "PCS", "1-1-1-1", "40.0.0.0", 40, 0],
  ["", "", "GRAND TOTAL", "X1", "", "", "", "", 1, 1],
];

describe("parseStockGrid", () => {
  const rows = parseStockGrid(grid);
  const by = (c: string) => rows.find((r) => r.code === c)!;
  it("finds the header on row 7, forward-fills the group and skips subtotal, grand total and empty rows", () => {
    expect(rows.map((r) => r.code)).toEqual(["FTC20", "FTC21", "TPG80", "GTP"]);
    expect(by("FTC21").group).toBe("FRUIT TEA CAN");
    expect(by("GTP").group).toBe("Poci Gold");
  });
  it("CTN = Stock (Pcs) / first UOM number, e.g. 55.8.0.0 with 200-10-1-1 is 11.080 pcs = 55,4 CTN", () => {
    expect(by("TPG80").ctn).toBeCloseTo(55.4, 6);
    expect(by("FTC20").ctn).toBeCloseTo(100.5, 6);
  });
  it("falls back to the number before the first dot of Stock when UOM Conversion is empty", () => {
    expect(by("FTC21").ctn).toBe(56);
  });
  it("uses Value @Selling as inventory value and price per CTN = value / CTN", () => {
    expect(by("FTC21").value).toBe(6608000);
    expect(by("FTC20").price).toBeCloseTo(11859000 / 100.5, 6);
    expect(by("TPG80").price).toBeCloseTo(174000, 6);
  });
  it("splits RTD and RTS and flags zero-value non-sale items", () => {
    expect(by("FTC20").macro).toBe("RTD");
    expect(by("TPG80").macro).toBe("RTS");
    expect(by("GTP").nonSale).toBe(true);
    expect(by("TPG80").nonSale).toBe(false);
    expect(catOfGroup("TEH BUBUK SOSRO")).toBe("RTS");
    expect(catOfGroup("TEH BOTOL PET K24")).toBe("PET");
    expect(catOfGroup("BOTOL KACA")).toBe("RGB");
  });
});

import { parseNum } from "@/lib/num";
import { skuDemand } from "@/lib/stock";
import type { DmsRow } from "@/lib/dms";

describe("Value @Selling", () => {
  it("reads Indonesian and international number formats", () => {
    expect(parseNum("Rp 1.234.567.890")).toBe(1234567890);
    expect(parseNum("1.234.567,891")).toBeCloseTo(1234567.891, 6);
    expect(parseNum("1,234,567.89")).toBeCloseTo(1234567.89, 6);
    expect(parseNum("1 234 567")).toBe(1234567);
    expect(parseNum("448,604,205")).toBe(448604205);
    expect(parseNum("0,5")).toBe(0.5);
  });
  const head = ["Product Grup Level 3", "Product Code", "Product Name", "Packaging", "UOM Conversion", "Stock", "Stock (Pcs)", " value @ selling "];
  const rows = parseStockGrid([head,
    ["TEBS PET K12", "TEBS2", "Tebs Pet Regular", "12 / 500 Ml", "12-1-1-1", "2000.0.0.0", 24000, "Rp 1.234.567.890,50"],
    ["", "TBE04", "Teh Botol Pet Regular", "12 / 450 Ml", "12-1-1-1", "1000.0.0.0", 12000, ""],
    ["", "TBE02", "Teh Botol Pet Regular", "24 / 350 Ml", "24-1-1-1", "10.0.0.0", 240, 0],
  ]);
  it("finds the column whatever the header case or spacing, and reads large values", () => {
    expect(rows[0]!.value).toBeCloseTo(1234567890.5, 3);
    expect(rows[0]!.nonSale).toBe(false);
  });
  it("does not flag a product as non-sale when its value is blank or unreadable, only when the file says 0", () => {
    expect(rows[1]!.nonSale).toBe(false);
    expect(rows[2]!.nonSale).toBe(true);
  });
});

describe("skuDemand", () => {
  const sale = (code: string, sku: string, ctn: number, d = 1): DmsRow => ({ y: 2026, m: 9, d, ch: "GT", sales: "EDY", cust: "A", sku, brand: "FRUIT TEA PET K12", cat: "PET", rts: false, amt: 1, ctn, code, sale: true });
  const stock = [
    { code: "FTA45", name: "Fruit Tea Apel Pet 450 Ml", group: "FRUIT TEA PET K12", pack: "12 / 450 Ml" },
    { code: "FTA50", name: "Fruit Tea Apel Pet 500 Ml", group: "FRUIT TEA PET K12", pack: "12 / 500 Ml" },
    { code: "FTS45", name: "Fruit Tea Strawberry Pet 450 Ml", group: "FRUIT TEA PET K12", pack: "12 / 450 Ml" },
    { code: "TBE-04", name: "Teh Botol Pet", group: "TEH BOTOL PET K12", pack: "" },
    { code: "X9", name: "Tebs  Pet Regular", group: "TEBS PET K12", pack: "" },
  ];
  const { avg, merged } = skuDemand(stock, [
    sale("FTA45", "FRUIT TEA APEL PET 450 ML", 90, 30), sale("FTA50", "FRUIT TEA APEL PET 500 ML", 180),
    sale("FTS50", "FRUIT TEA STRAWBERRY PET 500ML", 90), sale(" tbe04 ", "whatever", 45), sale("", "TEBS PET REGULAR", 9),
  ]);
  it("adds Fruit Tea 500 ml sales to the 450 ml SKU of the same flavour", () => {
    expect(avg["FTA45"]!.a3).toBeCloseTo(3, 6); // (90 + 180) / 90
    expect(avg["FTA50"]!.a3).toBe(0);
    expect(merged["FTA50"]).toBe("FTA45");
    expect(avg["FTS45"]!.a3).toBeCloseTo(1, 6); // old SKU no longer in the stock file
  });
  it("matches by normalized product code first, then by normalized product name", () => {
    expect(avg["TBE-04"]!.a3).toBeCloseTo(0.5, 6);
    expect(avg["X9"]!.a3).toBeCloseTo(0.1, 6);
  });
});

import { typedInt } from "@/lib/num";
import { dmsNum } from "@/lib/dms";
describe("amounts typed, pasted or read from the sales file", () => {
  it("a pasted target keeps its full Rupiah amount and drops the decimal part", () => {
    expect(typedInt("Rp 448.604.205")).toBe(448604205);
    expect(typedInt("448.604.205,00")).toBe(448604205);
    expect(typedInt("448,604,205.00")).toBe(448604205);
    expect(typedInt("1.23")).toBe(123); // mid-typing after a backspace
  });
  it("sales amounts with Indonesian thousands marks are not read as 0", () => {
    expect(dmsNum("1.234.567")).toBe(1234567);
    expect(dmsNum("1.234.567,89")).toBeCloseTo(1234567.89, 6);
    expect(dmsNum("1234567.5")).toBe(1234567.5);
    expect(dmsNum("1,234,567")).toBe(1234567);
  });
});
