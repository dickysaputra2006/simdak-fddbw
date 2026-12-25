import { z } from "zod";

export const createDocumentSchema = z.object({
  prodiId: z.string().trim().optional(),
  kriteriaId: z.string().trim().optional().default(""),
  subkriteriaId: z.string().trim().optional().default(""),
  namaDokumen: z.string().trim().optional().default(""),
  deskripsi: z.string().optional(),
});

export const createNoteSchema = z.object({
  isi: z.string().trim().optional().default(""),
  versionId: z.string().trim().optional(),
});

export const deleteDocumentBodySchema = z.object({
  mode: z.enum(["file", "document"]).optional(),
  reason: z.string().optional(),
  expectedRowVersion: z.number().int().nonnegative().optional(),
});

export const searchDocumentsQuerySchema = z.object({
  q: z.string().trim().optional().default(""),
  prodiId: z.string().trim().optional(),
});
