import { MOCK_KRITERIA_LIST, MOCK_SUBKRITERIA_LIST } from "@/lib/repository/mock/criteria-catalog";
import { DEFAULT_LOCAL_DATABASE_URL, ensureMysqlDatabaseAndSchema } from "@/lib/db/mysql";
import { hashPassword } from "@/lib/db/password";
import { buildInitialSeedUsers } from "@/features/master-data/seed-accounts";
import { INITIAL_PRODI_LIST } from "@/features/master-data/prodi-catalog";
import type { RowDataPacket } from "mysql2/promise";

interface CountRow extends RowDataPacket {
  total: number;
}

async function runDbSeed(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim() || DEFAULT_LOCAL_DATABASE_URL;
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD?.trim() || "Simdak2026!";

  console.info("[db:seed] Menghubungkan dan menyiapkan skema MySQL...");
  const pool = await ensureMysqlDatabaseAndSchema(databaseUrl);

  try {
    const nowIso = new Date().toISOString();

    // 1. Seed 5 Program Studi resmi (idempotent)
    for (let idx = 0; idx < INITIAL_PRODI_LIST.length; idx += 1) {
      const prodi = INITIAL_PRODI_LIST[idx]!;
      await pool.execute(
        `INSERT INTO prodi (prodi_id, kode_prodi, nama, urutan, aktif, instrumen_id, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           kode_prodi = VALUES(kode_prodi),
           nama = VALUES(nama),
           urutan = VALUES(urutan),
           instrumen_id = VALUES(instrumen_id),
           updated_at = VALUES(updated_at)`,
        [
          prodi.prodiId,
          prodi.kodeProdi,
          prodi.nama,
          idx + 1,
          prodi.aktif ? 1 : 0,
          prodi.instrumenId,
          nowIso,
        ],
      );
    }

    // 2. Seed Kriteria standar (idempotent)
    for (const k of MOCK_KRITERIA_LIST) {
      await pool.execute(
        `INSERT INTO kriteria (kriteria_id, instrumen_id, nama, urutan, ikon, aktif, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)
         ON DUPLICATE KEY UPDATE
           instrumen_id = VALUES(instrumen_id),
           nama = VALUES(nama),
           urutan = VALUES(urutan),
           ikon = VALUES(ikon)`,
        [k.kriteriaId, k.instrumenId, k.nama, k.urutan, k.ikon, nowIso],
      );
    }

    // 3. Seed Bagian/Subkriteria per Prodi (INSERT IGNORE agar kustomisasi admin per prodi tidak tertimpa)
    for (const prodi of INITIAL_PRODI_LIST) {
      for (const sub of MOCK_SUBKRITERIA_LIST) {
        const bagianId = `${prodi.prodiId}::${sub.subkriteriaId}`;
        await pool.execute(
          `INSERT IGNORE INTO prodi_bagian
             (bagian_id, prodi_id, kriteria_id, subkriteria_id, nama, urutan, aktif, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
          [
            bagianId,
            prodi.prodiId,
            sub.kriteriaId,
            sub.subkriteriaId,
            sub.nama,
            sub.urutan,
            nowIso,
          ],
        );
      }
    }

    // 4. Seed 23 akun awal dengan password bcrypt (tanpa menimpa hash yang sudah diganti pengguna)
    const passwordHash = await hashPassword(defaultPassword);
    const seedUsers = buildInitialSeedUsers();

    for (const user of seedUsers) {
      await pool.execute(
        `INSERT INTO users
           (user_id, username, email, nama, password_hash, role, prodi_id, aktif, must_change_password, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           nama = VALUES(nama),
           role = VALUES(role),
           prodi_id = VALUES(prodi_id),
           updated_at = VALUES(updated_at)`,
        [
          user.userId,
          user.username,
          user.email.toLowerCase(),
          user.nama,
          passwordHash,
          user.role,
          user.prodiId ?? null,
          user.aktif ? 1 : 0,
          user.mustChangePassword ? 1 : 0,
          nowIso,
          nowIso,
        ],
      );
    }

    const [prodiCountRows] = await pool.query<CountRow[]>("SELECT COUNT(*) AS total FROM prodi");
    const [kriteriaCountRows] = await pool.query<CountRow[]>(
      "SELECT COUNT(*) AS total FROM kriteria",
    );
    const [bagianCountRows] = await pool.query<CountRow[]>(
      "SELECT COUNT(*) AS total FROM prodi_bagian",
    );
    const [userCountRows] = await pool.query<CountRow[]>("SELECT COUNT(*) AS total FROM users");

    console.info(
      `[db:seed] OK — Prodi: ${prodiCountRows[0]?.total ?? 0}, Kriteria: ${kriteriaCountRows[0]?.total ?? 0}, Bagian Prodi: ${bagianCountRows[0]?.total ?? 0}, Akun Pengguna: ${userCountRows[0]?.total ?? 0}.`,
    );
    console.info(
      "[db:seed] Catatan keamanan: Segera ubah kata sandi awal akun setelah login pertama atau melalui panel Super Admin.",
    );
  } finally {
    await pool.end();
  }
}

runDbSeed().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[db:seed] Gagal menjalankan seeder MySQL: ${message}`);
  process.exitCode = 1;
});
