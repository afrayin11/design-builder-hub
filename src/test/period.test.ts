import { describe, expect, it } from "vitest";
import { sumSpan, type YD } from "@/lib/period";

// month i: target RTD 100 / RTS 10, real RTD 80 / RTS 5, last year RTD 50 / RTS 2
const yd: YD[] = Array.from({ length: 12 }, () => ({ rtdT: 100, rtsT: 10, rtdR: 80, rtsR: 5, rtdLY: 50, rtsLY: 2 }));

describe("sumSpan", () => {
  it("MTD is the selected month only", () => {
    expect(sumSpan(yd, 3, "mtd", "all")).toMatchObject({ real: 85, target: 110, ly: 52 });
  });
  it("YTD is January to the selected month", () => {
    expect(sumSpan(yd, 3, "ytd", "all")).toMatchObject({ real: 340, target: 440, ly: 208 });
  });
  it("Full Year sets twelve months of target against realisation to date", () => {
    expect(sumSpan(yd, 3, "fy", "all")).toMatchObject({ real: 340, target: 1320, ly: 208 });
  });
  it("RTD / RTS narrows target, realisation and last year alike", () => {
    expect(sumSpan(yd, 0, "mtd", "rtd")).toMatchObject({ real: 80, target: 100, ly: 50 });
    expect(sumSpan(yd, 0, "mtd", "rts")).toMatchObject({ real: 5, target: 10, ly: 2 });
  });
});
