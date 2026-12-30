import { z } from "zod";

export const accountLogin = z.object({
  username: z.string().trim().toLowerCase().min(1).max(64),
  password: z.string().min(1).max(256),
});
export const accountPassword = z.string().min(12, "Password minimal 12 karakter.").max(256);