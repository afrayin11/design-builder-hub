import { describe, expect, it } from "vitest";
import { buildInsights } from "@/lib/insights";

const base = { period: "Oktober 2026", prevYear: 2025, fmt: (v: number) => `Rp ${v}`, outlets: [] as { name: string; value: number }[] };

describe("buildInsights", () => {
  it("reports achievement and deficit against target", () => {
    const [a] = buildInsights({ ...base, real: 80, target: 100, ly: 0, rtd: 80 });
    expect(a).toMatchObject({ tone: "bad" });
    expect(a!.text).toContain("80.0%");
    expect(a!.text).toContain("defisit Rp 20");
  });
  it("reports surplus when above target", () => {
    const [a] = buildInsights({ ...base, real: 120, target: 100, ly: 0, rtd: 120 });
    expect(a!.tone).toBe("good");
    expect(a!.text).toContain("surplus Rp 20");
  });
  it("reports YoY growth vs the same period last year", () => {
    const r = buildInsights({ ...base, real: 110, target: 100, ly: 100, rtd: 110 });
    expect(r[1]!.text).toContain("tumbuh 10.0%");
    const d = buildInsights({ ...base, real: 90, target: 100, ly: 100, rtd: 90 });
    expect(d[1]).toMatchObject({ tone: "bad" });
    expect(d[1]!.text).toContain("turun 10.0%");
  });
  it("names the larger of RTD / RTS with its share", () => {
    const r = buildInsights({ ...base, real: 100, target: 100, ly: 100, rtd: 30 });
    expect(r[2]!.text).toContain("RTS dengan 70.0%");
  });
  it("mentions the top two outlets only when outlets exist", () => {
    const none = buildInsights({ ...base, real: 100, target: 100, ly: 100, rtd: 60 });
    expect(none).toHaveLength(3);
    const r = buildInsights({ ...base, real: 100, target: 100, ly: 100, rtd: 60, outlets: [{ name: "B", value: 5 }, { name: "A", value: 9 }, { name: "C", value: 1 }] });
    expect(r[3]!.text).toContain("A (Rp 9) dan B (Rp 5)");
    expect(r[3]!.text).not.toContain("C (");
  });
});
