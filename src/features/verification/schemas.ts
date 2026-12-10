import { z } from "zod";
import { STATUS_ACTIONS, VERIFICATION_SIDES } from "@/lib/domain/types";

export const transitionDocumentSchema = z.object({
  action: z.enum(STATUS_ACTIONS, {
    error: "Tindakan verifikasi tidak dikenali.",
  }),
  note: z.string().optional(),
  expectedRowVersion: z.number().int().nonnegative().optional(),
});

export const resetVerificationSchema = z.object({
  side: z.enum(VERIFICATION_SIDES).optional(),
  reason: z
    .string({ error: "Alasan pengaturan ulang verifikasi wajib diisi." })
    .trim()
    .min(1, "Alasan pengaturan ulang verifikasi wajib diisi."),
});
