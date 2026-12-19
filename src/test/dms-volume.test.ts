import { describe, expect, it } from "vitest";
import { loadSummary, parseDms, saveSummary } from "@/lib/dms";
import { skuDemand } from "@/lib/stock";

const head = "TANGGAL,BULAN,NAMASALESMAN,BRAND,NAMAPRODUK,DPP";
const record = '2/1/2026,2,EDY,SOSRO,TEH BOTOL KOTAK,1000';

describe("DMS carton volume", () => {
  it.each(["KARTONUTUH", "KARTON UTUH", "KARTON_UTUH", " karton_utuh "])("prioritizes whole cartons from %s over all legacy columns", async (header) => {
    const rows = await parseDms(`${head},${header},QTYSOLDCRT,QTYSOLD,QTYCTN,CTN,KRAT,VOLUME\n${record},90,999,888,777,666,555,444`);
    expect(rows[0]?.ctn).toBe(90);
    expect(rows[0]?.amt).toBe(1000);
  });
  it.each([["1,234", 1234], ["1 234", 1234], ["1,234,567", 1234567], ["1234.9", 1234], ["-90", -90]])("reads KARTONUTUH %s as an integer", async (raw, expected) => {
    const rows = await parseDms(`${head},KARTONUTUH\n${record},"${raw}"`);
    expect(rows[0]?.ctn).toBe(expected);
  });
  it.each(["0", "", "invalid"])("does not fall back when KARTONUTUH exists with value '%s'", async (raw) => {
    const rows = await parseDms(`${head},KARTONUTUH,QTYSOLDCRT\n${record},${raw},999`);
    expect(rows[0]?.ctn).toBe(0);
  });
  it("keeps QTYSOLDCRT as fallback only for files without KARTONUTUH", async () => {
    const rows = await parseDms(`${head},QTYSOLDCRT,QTYSOLD\n${record},12.5,999`);
    expect(rows[0]?.ctn).toBe(12.5);
  });
  it("preserves whole-carton MTD and YTD totals through summary storage", async () => {
    const rows = await parseDms(`${head},KARTONUTUH,QTYSOLDCRT\n1/1/2026,1,EDY,SOSRO,TEH BOTOL KOTAK,1000,180,999\n${record},90,999\n${record},45,999`);
    saveSummary(rows);
    const values = (loadSummary() ?? []).filter((r) => r.only === "v");
    expect(values.filter((r) => r.m === 2).reduce((sum, r) => sum + r.ctn, 0)).toBe(135);
    expect(values.reduce((sum, r) => sum + r.ctn, 0)).toBe(315);
    localStorage.removeItem("sosro_aggregated_sales");
  });
  it("feeds whole-carton volume into stock AVG/Hari for both demand bases", async () => {
    const rows = await parseDms(`${head},KODEPRODUK,KARTONUTUH,QTYSOLDCRT\n${record},SKU1,180,999`);
    const { avg } = skuDemand([{ code: "SKU1", name: "TEH BOTOL KOTAK", group: "SOSRO", pack: "" }], rows);
    expect(avg["SKU1"]?.a3).toBe(2);
    expect(avg["SKU1"]?.a6).toBe(1);
  });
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