import { describe, expect, it } from "vitest";
import { loadSummary, parseDms, saveSummary } from "@/lib/dms";

const head = "TANGGAL,BULAN,NAMASALESMAN,BRAND,NAMAPRODUK,DPP";
const record = '2/1/2026,2,EDY,SOSRO,TEH BOTOL KOTAK,1000';

describe("DMS carton volume", () => {
  it.each(["QTYSOLDCRT", "QTY_SOLD_CRT", "QTY SOLD CRT", "QTYSOLD", "QTYCTN", "QTY_CTN", "CTN", "KRAT", "VOLUME", " qty_sold_crt "])("reads header %s", async (header) => {
    const rows = await parseDms(`${head},${header}\n${record},"1,234.56"`);
    expect(rows[0]?.ctn).toBe(1234.56);
  });
  it.each([
    ["1.234,56", 1234.56], ["1,234.56", 1234.56], ["1.234", 1234], ["1,234", 1234],
    ["1.234.567,89", 1234567.89], ["1,234,567.89", 1234567.89],
    ["0,125", 0.125], ["0.125", 0.125], ["12,5", 12.5], ["12.5", 12.5], ["-2,5", -2.5],
  ])("reads carton amount %s", async (raw, expected) => {
    const rows = await parseDms(`${head},KRAT\n${record},"${raw}"`);
    expect(rows[0]?.ctn).toBe(expected);
    expect(rows[0]?.amt).toBe(1000);
  });
  it("uses priority order rather than adding alternate columns", async () => {
    const rows = await parseDms(`${head},VOLUME,KRAT,CTN,QTY_CTN,QTYSOLD,QTY_SOLD_CRT\n${record},60,50,40,30,20,10`);
    expect(rows[0]?.ctn).toBe(10);
  });
  it("keeps zero in the preferred carton column instead of falling back to pieces", async () => {
    const rows = await parseDms(`${head},QTYSOLDCRT,QTYSOLD\n${record},0,24`);
    expect(rows[0]?.ctn).toBe(0);
  });
  it("falls back when the preferred column is empty", async () => {
    const rows = await parseDms(`${head},QTYSOLDCRT,QTYSOLD,QTYCTN\n${record},,12.5,50`);
    expect(rows[0]?.ctn).toBe(12.5);
  });
  it("persists aggregated carton decimals for MTD and YTD without customer double counting", async () => {
    const rows = await parseDms(`${head},CTN\n1/1/2026,1,EDY,SOSRO,TEH BOTOL KOTAK,1000,10.25\n${record},0.125\n${record},0.125`);
    saveSummary(rows);
    const saved = loadSummary() ?? [];
    const values = saved.filter((r) => r.only === "v");
    expect(values.filter((r) => r.m === 2).reduce((sum, r) => sum + r.ctn, 0)).toBe(0.25);
    expect(values.reduce((sum, r) => sum + r.ctn, 0)).toBe(10.5);
    expect(saved.filter((r) => r.only === "c").every((r) => r.ctn === 0)).toBe(true);
    localStorage.removeItem("sosro_aggregated_sales");
  });
});