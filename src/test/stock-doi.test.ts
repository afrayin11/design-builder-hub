import { describe, expect, it } from "vitest";
import { weightedDoi } from "@/lib/stock";

describe("weightedDoi", () => {
  it("is total effective stock / total daily demand, not the mean of per-SKU DOI", () => {
    // per-SKU DOI: 10 and 4000 -> a plain mean would be 2005
    expect(weightedDoi([{ eff: 1000, avg: 100 }, { eff: 2000, avg: 0.5 }])).toBeCloseTo(3000 / 100.5, 6);
  });
  it("ignores SKUs without sales, including their stock", () => {
    expect(weightedDoi([{ eff: 450, avg: 10 }, { eff: 9999, avg: 0 }])).toBe(45);
  });
  it("returns null when no SKU has sales", () => {
    expect(weightedDoi([{ eff: 500, avg: 0 }])).toBeNull();
    expect(weightedDoi([])).toBeNull();
  });
});
