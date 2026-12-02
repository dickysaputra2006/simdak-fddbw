import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/db/password";
import { buildInitialSeedUsers } from "@/features/master-data/seed-accounts";
import { INITIAL_PRODI_LIST } from "@/features/master-data/prodi-catalog";

describe("Data master 5 Prodi resmi, bcrypt hash, dan seeder 23 akun (LAPORAN_PERUBAHAN.MD §2–3)", () => {
  it("memuat 5 program studi resmi aktif sesuai kode 01–05 tanpa tanda &", () => {
    expect(INITIAL_PRODI_LIST).toHaveLength(5);
    expect(
      INITIAL_PRODI_LIST.map((p) => ({
        prodiId: p.prodiId,
        kodeProdi: p.kodeProdi,
        nama: p.nama,
        aktif: p.aktif,
      })),
    ).toEqual([
      { prodiId: "PRODI-1", kodeProdi: "01", nama: "Filsafat", aktif: true },
      {
        prodiId: "PRODI-2",
        kodeProdi: "02",
        nama: "Pramuwisata dan Keagamaan",
        aktif: true,
      },
      { prodiId: "PRODI-3", kodeProdi: "03", nama: "Kepanditaan", aktif: true },
      { prodiId: "TI", kodeProdi: "04", nama: "Teknologi Informasi", aktif: true },
      { prodiId: "PRODI-5", kodeProdi: "05", nama: "Ilmu Komunikasi", aktif: true },
    ]);
  });

  it("membentuk 23 akun awal sesuai komposisi peran dan 3 dosen per prodi", () => {
    const users = buildInitialSeedUsers();
    expect(users).toHaveLength(23);

    const byRole = (role: string) => users.filter((u) => u.role === role);
    expect(byRole("SUPER_ADMIN")).toHaveLength(1);
    expect(byRole("OPERATOR_PRODI")).toHaveLength(15);
    expect(byRole("DEKAN")).toHaveLength(3);
    expect(byRole("WADEK")).toHaveLength(3);
    expect(byRole("LPM")).toHaveLength(1);

    for (const prodi of INITIAL_PRODI_LIST) {
      const dosenProdi = users.filter(
        (u) => u.role === "OPERATOR_PRODI" && u.prodiId === prodi.prodiId,
      );
      expect(dosenProdi).toHaveLength(3);
    }

    const emails = new Set(users.map((u) => u.email));
    const usernames = new Set(users.map((u) => u.username));
    expect(emails.size).toBe(23);
    expect(usernames.size).toBe(23);
  });

  it("meng-hash dan memverifikasi kata sandi memakai bcrypt dengan aman", async () => {
    const hash = await hashPassword("SimdakUji#2026");
    expect(hash.startsWith("$2a$") || hash.startsWith("$2b$")).toBe(true);
    expect(await verifyPassword("SimdakUji#2026", hash)).toBe(true);
    expect(await verifyPassword("KataSandiSalah", hash)).toBe(false);
  });
});
