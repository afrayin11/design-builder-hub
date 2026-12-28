import { describe, expect, it } from "vitest";
import { buildAlerts, type AlertIn } from "@/lib/alerts";

const base: AlertIn = { sample: false, stockSample: false, period: "MTD Oktober 2026", prevYear: 2025, fmt: (v) => `Rp ${v}`, real: 100, target: 100, ly: 0, reps: [], missingTarget: [], critical: [], criticalN: 0, overN: 0, overValue: 0, packs: [], outlets: [] };
const ids = (x: Partial<AlertIn>) => buildAlerts({ ...base, ...x }).map((a) => `${a.id}:${a.priority}`);

describe("buildAlerts", () => {
  it("example data yields no sales or stock findings, only the connect-data alerts", () => {
    expect(ids({ sample: true, stockSample: true, real: 10, target: 100, criticalN: 5, overN: 3 })).toEqual(["no-sales:tinggi", "no-stock:sedang"]);
  });
  it("achievement below 90% is high priority, 90-100% medium, reached is low", () => {
    expect(ids({ real: 89 })).toEqual(["ach:tinggi"]);
    expect(ids({ real: 95 })).toEqual(["ach:sedang"]);
    expect(ids({ real: 120 })).toEqual(["ach:rendah"]);
  });
  it("states the deficit against target", () => {
    expect(buildAlerts({ ...base, real: 80 })[0]!.impact).toContain("Defisit Rp 20");
  });
  it("no target means no achievement alert", () => {
    expect(ids({ target: 0 })).toEqual([]);
  });
  it("flags a decline against last year only when last year exists", () => {
    expect(ids({ ly: 150 })).toContain("yoy:tinggi");
    expect(ids({ ly: 105 })).toContain("yoy:sedang");
    expect(ids({ ly: 0 })).not.toContain("yoy:sedang");
  });
  it("counts salesmen below target and ignores those without a target", () => {
    const a = buildAlerts({ ...base, reps: [{ name: "A", real: 70, target: 100 }, { name: "B", real: 95, target: 100 }, { name: "C", real: 5, target: 0 }, { name: "D", real: 130, target: 100 }] }).find((x) => x.id === "reps")!;
    expect(a.title).toBe("2 dari 4 salesman di bawah target");
    expect(a.priority).toBe("tinggi");
    expect(a.impact).toBe("A 70.0% · B 95.0%");
  });
  it("critical stock is high priority, overstock medium", () => {
    expect(ids({ criticalN: 2, critical: [{ code: "X", name: "X", doi: 3 }], overN: 1, overValue: 500 })).toEqual(["critical:tinggi", "ach:rendah", "over:sedang"].sort((a, b) => ["tinggi", "sedang", "rendah"].indexOf(a.split(":")[1]!) - ["tinggi", "sedang", "rendah"].indexOf(b.split(":")[1]!)));
  });
  it("an outlet is only called declining when it has a last-year figure above this year", () => {
    expect(ids({ outlets: [{ name: "A", value: 10 }, { name: "B", value: 10, ly: 0 }] })).not.toContain("outlet:sedang");
    expect(ids({ outlets: [{ name: "A", value: 10, ly: 30 }] })).toContain("outlet:sedang");
  });
});
