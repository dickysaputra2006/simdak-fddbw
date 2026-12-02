import { z } from "zod";
import { ROLES } from "@/lib/domain/types";

export const createUserSchema = z.object({
  username: z.string().trim().optional().default(""),
  email: z.string().trim().optional().default(""),
  nama: z.string().trim().optional().default(""),
  password: z.string().optional().default(""),
  role: z.enum(ROLES, { error: "Peran akun tidak dikenali." }).optional().default("OPERATOR_PRODI"),
  prodiId: z.string().trim().nullable().optional(),
  aktif: z.boolean().optional(),
});

export const updateUserSchema = z.object({
  username: z.string().trim().optional(),
  email: z.string().trim().optional(),
  nama: z.string().trim().optional(),
  password: z.string().optional(),
  role: z.enum(ROLES, { error: "Peran akun tidak dikenali." }).optional(),
  prodiId: z.string().trim().nullable().optional(),
  aktif: z.boolean().optional(),
});

export const createOrUpdateProdiSchema = z.object({
  mode: z.enum(["create", "update"]).optional(),
  prodiId: z
    .string()
    .trim()
    .min(1, { error: "Kode identitas Program Studi (prodiId) wajib diisi." }),
  kodeProdi: z.string().trim().optional(),
  nama: z.string().trim().optional(),
  instrumenId: z.string().trim().optional(),
  aktif: z.boolean().optional(),
});

export const updateProdiSchema = z.object({
  kodeProdi: z.string().trim().optional(),
  nama: z.string().trim().optional(),
  urutan: z.number().int().optional(),
  instrumenId: z.string().trim().optional(),
  aktif: z.boolean().optional(),
});

export const createCriterionSchema = z.object({
  kriteriaId: z.string().trim().optional().default(""),
  nama: z.string().trim().optional().default(""),
  urutan: z.number().int().optional(),
  ikon: z.string().trim().optional(),
});

export const updateCriterionSchema = z.object({
  nama: z.string().trim().optional(),
  urutan: z.number().int().optional(),
  ikon: z.string().trim().optional(),
  aktif: z.boolean().optional(),
});

export const createProdiSectionSchema = z.object({
  prodiId: z.string().trim().optional().default(""),
  kriteriaId: z.string().trim().optional().default(""),
  subkriteriaId: z.string().trim().optional().default(""),
  nama: z.string().trim().optional().default(""),
  urutan: z.number().int().optional(),
});

export const updateProdiSectionSchema = z.object({
  nama: z.string().trim().optional(),
  urutan: z.number().int().optional(),
  aktif: z.boolean().optional(),
});
