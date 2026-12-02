import { z } from "zod";

export const loginPayloadSchema = z.object({
  identifier: z.string().trim().min(1, "Email atau username wajib diisi."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
  next: z.string().optional(),
});

export const googleAllowlistSchema = z.object({
  email: z.string().trim().optional().default(""),
});

export const demoRoleSwitchSchema = z.object({
  role: z.string().optional(),
  resetSeed: z.boolean().optional(),
  seedMode: z.enum(["demo", "empty", "env"]).optional(),
});
