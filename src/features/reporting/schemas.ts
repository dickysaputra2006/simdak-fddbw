import { z } from "zod";

export const exportReportQuerySchema = z.object({
  prodiId: z.string().trim().optional(),
});
