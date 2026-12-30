import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Slide, notes, type Snapshot } from "@/components/dcc/presentation";
import { stockSummary } from "@/lib/stock-calc";

afterEach(cleanup);
describe("Snapshot data availability", () => {
  it("does not turn missing stock into a claim that the warehouse has zero critical SKUs", () => {
    const snap: Snapshot = {
      at: "2026-12-30T00:00:00Z", title: "Business Review", role: "sm", anim: false, slides: ["stock"],
      period: "MTD Desember 2026", filters: ["Semua salesman"], sample: false, stockSample: true, year: 2026,
      kpi: { real: 100, target: 0, ly: 0, ach: null, growth: null, rtdShare: 1 },
      months: [], reps: [], channels: [], packs: [], outlets: [], outletTotal: 0,
      stock: stockSummary([]), alerts: [], insights: [],
    };
    render(<Slide s={snap} idx={0} step={0} zoom={null} />);
    expect(screen.getByRole("heading", { name: "Data persediaan belum tersedia untuk snapshot ini" })).toBeInTheDocument();
    expect(screen.queryByText(/0 SKU kritis/)).not.toBeInTheDocument();
    expect(notes("stock", snap).join(" ")).not.toContain("Tidak ada SKU overstock");
  });
});