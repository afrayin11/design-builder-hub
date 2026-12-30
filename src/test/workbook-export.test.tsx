import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { WorkbookExport } from "@/components/dcc/WorkbookExport";
import { deliverFile } from "@/lib/download";

vi.mock("@/lib/download", () => ({ deliverFile: vi.fn().mockResolvedValue(undefined) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
describe("Filtered Excel report", () => {
  it("downloads the same numeric figures and reporting context passed by the dashboard", async () => {
    render(<WorkbookExport filename="dcc.xlsx" tables={[
      { name: "Konteks", rows: [["Periode", "MTD Januari 2026"], ["Filter", "NKA SOS"]] },
      { name: "Kemasan", rows: [["Kategori", "Volume CTN", "Omset"], ["PET", 90, 217964887]] },
    ]} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Unduh Excel" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Unduh Excel" }));
    expect(deliverFile).toHaveBeenCalledTimes(1);
    const [blob, filename] = vi.mocked(deliverFile).mock.calls[0]!;
    expect(filename).toBe("dcc.xlsx");
    expect(blob.size).toBeGreaterThan(0);
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(blob);
    });
    const wb = XLSX.read(bytes, { type: "array" });
    expect(XLSX.utils.sheet_to_json(wb.Sheets["Konteks"]!, { header: 1 })).toEqual([["Periode", "MTD Januari 2026"], ["Filter", "NKA SOS"]]);
    expect(XLSX.utils.sheet_to_json(wb.Sheets["Kemasan"]!, { header: 1 })).toEqual([["Kategori", "Volume CTN", "Omset"], ["PET", 90, 217964887]]);
  });
});