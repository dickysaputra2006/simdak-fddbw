import { z } from "zod";

export const exportReportQuerySchema = z.object({
  prodiId: z.string().trim().optional(),
  format: z.enum(["xlsx", "csv"]).optional().default("xlsx"),
});
