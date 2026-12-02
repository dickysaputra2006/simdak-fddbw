import { DEFAULT_ACTIVE_PRODI_ID } from "@/features/master-data/prodi-catalog";
import type { Role, UserProfile } from "@/lib/domain/types";

export const DEMO_USERS: Record<Role, UserProfile> = {
  OPERATOR_PRODI: {
    userId: "usr-dosen-ti",
    email: "dosen.ti@fddbw.ac.id",
    nama: "Dosen Teknologi Informasi",
    role: "OPERATOR_PRODI",
    prodiId: DEFAULT_ACTIVE_PRODI_ID,
    aktif: true,
  },
  WADEK: {
    userId: "usr-wadek",
    email: "wadek@fddbw.ac.id",
    nama: "Wakil Dekan",
    role: "WADEK",
    aktif: true,
  },
  DEKAN: {
    userId: "usr-dekan",
    email: "dekan@fddbw.ac.id",
    nama: "Dekan",
    role: "DEKAN",
    aktif: true,
  },
  LPM: {
    userId: "usr-lpm-1",
    email: "lpm1@fddbw.ac.id",
    nama: "Tim Lembaga Penjaminan Mutu",
    role: "LPM",
    aktif: true,
  },
  SUPER_ADMIN: {
    userId: "usr-admin-fddbw",
    email: "admin@fddbw.ac.id",
    nama: "Super Admin Fakultas",
    role: "SUPER_ADMIN",
    aktif: true,
  },
};

/**
 * Profil pengguna bawaan untuk mode prototipe/simulasi lokal.
 * Memakai Dosen TI agar seluruh 6 menu Sidebar dan sapaan Dosen dapat diuji;
 * pengalih peran interaktif (RoleSwitcher) pada header aplikasi.
 */
export const DEFAULT_DEMO_USER: UserProfile = DEMO_USERS.OPERATOR_PRODI;

export function getUserInitials(nama: string): string {
  const parts = nama
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) {
    return "SF";
  }
  if (parts.length === 1) {
    return (parts[0] ?? "SF").slice(0, 2).toUpperCase();
  }
  const first = parts[0]?.[0] ?? "S";
  const second = parts[1]?.[0] ?? "F";
  return `${first}${second}`.toUpperCase();
}
