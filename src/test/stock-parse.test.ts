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
