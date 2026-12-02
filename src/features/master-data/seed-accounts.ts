import { INITIAL_PRODI_LIST } from "@/features/master-data/prodi-catalog";
import type { UserProfile } from "@/lib/domain/types";

export interface SeedAccountRecord extends UserProfile {
  username: string;
  mustChangePassword: boolean;
}

const PRODI_USERNAME_SLUGS: Record<string, string> = {
  "PRODI-1": "filsafat",
  "PRODI-2": "pramuwisata",
  "PRODI-3": "kepanditaan",
  TI: "ti",
  "PRODI-5": "ilkom",
};

/**
 * Membentuk daftar 23 akun awal bawaan aplikasi:
 * - 1 Super Admin
 * - 15 Dosen (3 akun untuk masing-masing dari 5 Program Studi)
 * - 3 Dekan
 * - 3 Wakil Dekan (Wadek 1/2/3)
 * - 1 LPM
 */
export function buildInitialSeedUsers(): SeedAccountRecord[] {
  const users: SeedAccountRecord[] = [
    {
      userId: "usr-superadmin-1",
      username: "superadmin",
      email: "superadmin@fddbw.ac.id",
      nama: "Super Admin Fakultas",
      role: "SUPER_ADMIN",
      aktif: true,
      mustChangePassword: true,
    },
  ];

  for (const prodi of INITIAL_PRODI_LIST) {
    const slug = PRODI_USERNAME_SLUGS[prodi.prodiId] ?? prodi.prodiId.toLowerCase();
    for (let index = 1; index <= 3; index += 1) {
      users.push({
        userId: `usr-dosen-${slug}-${index}`,
        username: `dosen${index}.${slug}`,
        email: `dosen${index}.${slug}@fddbw.ac.id`,
        nama: `Dosen ${index} ${prodi.nama}`,
        role: "OPERATOR_PRODI",
        prodiId: prodi.prodiId,
        aktif: true,
        mustChangePassword: true,
      });
    }
  }

  for (let index = 1; index <= 3; index += 1) {
    users.push({
      userId: `usr-dekan-${index}`,
      username: `dekan${index}`,
      email: `dekan${index}@fddbw.ac.id`,
      nama: `Dekan ${index}`,
      role: "DEKAN",
      aktif: true,
      mustChangePassword: true,
    });
  }

  for (let index = 1; index <= 3; index += 1) {
    users.push({
      userId: `usr-wadek-${index}`,
      username: `wadek${index}`,
      email: `wadek${index}@fddbw.ac.id`,
      nama: `Wakil Dekan ${index}`,
      role: "WADEK",
      aktif: true,
      mustChangePassword: true,
    });
  }

  users.push({
    userId: "usr-lpm-1",
    username: "lpm1",
    email: "lpm1@fddbw.ac.id",
    nama: "Tim Penjaminan Mutu (LPM) 1",
    role: "LPM",
    aktif: true,
    mustChangePassword: true,
  });

  return users;
}
