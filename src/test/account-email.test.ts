import { describe, expect, it, vi } from "vitest";
import { mainAccountEmail } from "@/lib/account.server";

describe("retained account recovery email", () => {
  const id = "retained-account";
  it("follows the confirmed email of the same identity", async () => {
    const getUserById = vi.fn().mockResolvedValue({ data: { user: { id, email: "yusuf.yin118@gmail.com" } }, error: null });
    expect(await mainAccountEmail({ auth: { admin: { getUserById } } }, id)).toBe("yusuf.yin118@gmail.com");
    expect(getUserById).toHaveBeenCalledWith(id);
  });
  it("does not use an unconfirmed email change", async () => {
    const getUserById = vi.fn().mockResolvedValue({ data: { user: { id, email: "current@example.com", new_email: "yusuf.yin118@gmail.com" } }, error: null });
    expect(await mainAccountEmail({ auth: { admin: { getUserById } } }, id)).toBe("current@example.com");
  });
  it("fails closed if the directory returns another identity", async () => {
    const getUserById = vi.fn().mockResolvedValue({ data: { user: { id: "other", email: "other@example.com" } }, error: null });
    expect(await mainAccountEmail({ auth: { admin: { getUserById } } }, id)).toBeNull();
  });
  it("does not fall back to a stale address on lookup failure", async () => {
    const getUserById = vi.fn().mockResolvedValue({ data: { user: null }, error: new Error("Unavailable") });
    expect(await mainAccountEmail({ auth: { admin: { getUserById } } }, id)).toBeNull();
  });
});