import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PerspectiveSelection } from "@/components/dcc/PerspectiveSelection";
import { accountLogin, accountPassword } from "@/lib/account-schema";
import { permissions } from "@/lib/permissions";

afterEach(cleanup);
describe("Management perspectives", () => {
  it.each(["SPV", "ASM", "Sales Manager"])("selects %s without requesting an account change", (label) => {
    const onSelect = vi.fn(), onLogout = vi.fn();
    render(<PerspectiveSelection current={null} onSelect={onSelect} onLogout={onLogout} />);
    fireEvent.click(screen.getByRole("button", { name: `Pilih perspektif ${label}` }));
    expect(onSelect).toHaveBeenCalledWith(label === "SPV" ? "spv" : label === "ASM" ? "asm" : "sm");
    expect(onLogout).not.toHaveBeenCalled();
  });
  it("leaves account permissions read-only when an SPV chooses the SM view", () => {
    const onSelect = vi.fn();
    const account = { role: "spv" as const, admin: false };
    render(<PerspectiveSelection current="spv" onSelect={onSelect} onLogout={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Pilih perspektif Sales Manager" }));
    expect(onSelect).toHaveBeenCalledWith("sm");
    expect(permissions(account.role, account.admin).writeData).toBe(false);
    expect(permissions(account.role, account.admin).manageUsers).toBe(false);
  });
});
describe("Main account credentials", () => {
  it("normalizes username but never changes password characters", () => {
    expect(accountLogin.parse({ username: " YUSUF ", password: " password " })).toEqual({ username: "yusuf", password: " password " });
  });
  it("requires at least twelve characters for the main admin password", () => {
    expect(accountPassword.safeParse("a".repeat(11)).success).toBe(false);
    expect(accountPassword.safeParse("a".repeat(12)).success).toBe(true);
  });
});