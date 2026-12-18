import { describe, expect, it } from "vitest";
import { mergeParts, parseDms, salesGroup } from "@/lib/dms";
import { parseTargetGrid } from "@/lib/targets";

describe("salesGroup: exactly 7 salesman groups", () => {
  it.each([
    ["Nanang SOS", "NANANG"], ["NOVITA 8 OKT 24", "NOVITA"], ["nka sos", "NKA SOS"],
    ["BACHTIAR", "BACHTIAR"], ["BAHTIAR SOS", "BACHTIAR"], ["TIAR L", "BACHTIAR"],
    ["EDY YUNUS TGL2 NOV24", "EDY"], ["EDI L", "EDY"], [" edi ", "EDY"],
    ["KANTOR", "KANTOR"], ["DISTER 1", "KANTOR"], ["Event Sosro", "KANTOR"],
    ["CASH", "OTHERS"], ["PB", "OTHERS"], ["FITRI YANI", "OTHERS"], ["", "OTHERS"],
  ])("%s -> %s", (name, group) => expect(salesGroup(name)).toBe(group));
});

const HEAD = "TANGGAL,TAHUN-BULAN,BULAN,NAMASALESMAN,BRAND,PRODUCTGROUP2,NAMAPRODUK,DPP,NETAMOUNT,TIPETRANS";
describe("DMS row parsing", () => {
  it("takes the year from TAHUN-BULAN and the month from BULAN, with TANGGAL as M/D/YYYY", async () => {
    const [r] = await parseDms(`${HEAD}\n1/6/2025,2025-01,1,CASH,SOSRO,RTD,TEH BOTOL KOTAK,1000,1110,Sales`);
    expect(r).toMatchObject({ y: 2025, m: 1, d: 6, sales: "OTHERS", amt: 1000 });
  });
  it("reads an Excel serial date", async () => {
    const [r] = await parseDms(`${HEAD}\n46023,,,EDI L,SOSRO,RTD,TEH BOTOL KOTAK,500,,Sales`);
    expect(r).toMatchObject({ y: 2026, m: 1, d: 1, sales: "EDY" });
  });
  it("uses DPP once, NETAMOUNT only when DPP is empty", async () => {
    const rows = await parseDms(`${HEAD}\n1/6/2025,2025-01,1,CASH,SOSRO,RTD,A,1000,1110,Sales\n1/7/2025,2025-01,1,CASH,SOSRO,RTD,A,,700,Sales`);
    expect(rows.map((r) => r.amt)).toEqual([1000, 700]);
  });
  it("skips KEMASAN rows (crates, empty bottles)", async () => {
    const rows = await parseDms(`${HEAD}\n1/6/2025,2025-01,1,CASH,KEMASAN,RTD,Krat TB,900,,Sales\n1/6/2025,2025-01,1,CASH,SOSRO,KEMASAN,Botol Kosong TB,900,,Sales\n1/6/2025,2025-01,1,CASH,SOSRO,RTD,A,100,,Sales`);
    expect(rows).toHaveLength(1);
  });
  it("never counts a month from both sources", async () => {
    const a = await parseDms(`${HEAD}\n1/6/2025,2025-01,1,CASH,S,RTD,A,100,,Sales\n1/6/2026,2026-01,1,CASH,S,RTD,A,200,,Sales`);
    const b = await parseDms(`${HEAD}\n1/6/2026,2026-01,1,CASH,S,RTD,A,250,,Sales`);
    expect(mergeParts(a, b)!.reduce((s, r) => s + r.amt, 0)).toBe(350);
  });
});

describe("target sheet", () => {
  const months = ["Jan-26", "Feb-26", "Mar-26", "Apr-26", "May-26", "Jun-26", "Jul-26", "Aug-26", "Sep-26", "Oct-26", "Nov-26", "Dec-26"];
  const row = (name: string, v: number) => [name, ...months.map(() => v)];
  it("maps rows to salesman groups, sums them for Total Depo and ignores the total row", () => {
    const t = parseTargetGrid([["TARGET SELLOUT 2026 (RTD)"], ["SALESMAN", ...months], row("BAHTIAR SOS", 100), row("TIAR L", 50), row("CASH", 10), row("PB", 5), row("TOTAL", 165)]);
    expect(t.by["BACHTIAR"]![0]).toBe(150);
    expect(t.by["OTHERS"]![11]).toBe(15);
    expect(t.total[0]).toBe(165);
  });
});

describe("target sheet with volume and value columns", () => {
  const mon = ["Jan-26", "Feb-26", "Mar-26", "Apr-26", "May-26", "Jun-26", "Jul-26", "Aug-26", "Sep-26", "Oct-26", "Nov-26", "Dec-26"];
  const head = ["SALESMAN", ...mon.flatMap((m) => [m, ""])];
  const sub = ["", ...mon.flatMap(() => ["CTN", "Sales Value in Rp"])];
  const row = (name: string, ctn: number, rp: number | string) => [name, ...mon.flatMap(() => [ctn, rp])];
  it("takes the Rupiah column of each month, not the carton column, and skips TOTAL rows", () => {
    const t = parseTargetGrid([head, sub, row("NANANG", 49116, "448.604.205"), row("EDY", 100, 1000000000), row("GRAND TOTAL", 49216, 1448604205)]);
    expect(t.by["NANANG"]![0]).toBe(448604205);
    expect(t.total[0]).toBe(1448604205);
    expect(t.scale).toBe(1);
  });
  it("picks the larger column when the sub-headers carry no label", () => {
    const t = parseTargetGrid([head, row("NANANG", 49116, 448604205)]);
    expect(t.total[11]).toBe(448604205);
  });
  it("scales a sheet written in thousands or millions up to full Rupiah when monthly sales are in the billions", () => {
    expect(parseTargetGrid([["SALESMAN", ...mon], ["EDY", ...mon.map(() => 448604)]], undefined, 1e9).total[0]).toBe(448604000);
    expect(parseTargetGrid([["SALESMAN", ...mon], ["EDY", ...mon.map(() => 448.6)]], undefined, 1e9).total[0]).toBeCloseTo(448600000, 0);
    expect(parseTargetGrid([["SALESMAN", ...mon], ["EDY", ...mon.map(() => 448604205)]], undefined, 1e9).scale).toBe(1);
  });
});
