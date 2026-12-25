import type { Pool, RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  computeMysqlBackupChecksum,
  createMysqlBackupSnapshot,
  type MysqlBackupSnapshot,
  restoreMysqlFromBackupSnapshot,
  verifyMysqlBackupIntegrity,
} from "@/features/settings/mysql-backup";
import { ensureMysqlDatabaseAndSchema, MYSQL_TABLES } from "@/lib/db/mysql";

function emptySnapshot(): MysqlBackupSnapshot {
  const tables = Object.fromEntries(
    MYSQL_TABLES.map((table) => [table, [] as MysqlBackupSnapshot["tables"]["users"]]),
  ) as MysqlBackupSnapshot["tables"];
  return {
    kind: "simdak-mysql",
    schemaVersion: "1.0.0",
    createdAt: "2026-12-25T00:00:00.000Z",
    sha256Checksum: computeMysqlBackupChecksum(tables),
    tables,
  };
}

/** Mengubah isi cadangan lalu memperbarui checksum-nya, seolah berkasnya memang dibuat seperti itu. */
function withTables(
  snapshot: MysqlBackupSnapshot,
  change: Partial<MysqlBackupSnapshot["tables"]>,
): MysqlBackupSnapshot {
  const tables = { ...snapshot.tables, ...change };
  return { ...snapshot, tables, sha256Checksum: computeMysqlBackupChecksum(tables) };
}

describe("pemeriksaan berkas cadangan MySQL", () => {
  it("menerima berkas yang utuh, juga setelah disimpan sebagai JSON", () => {
    expect(verifyMysqlBackupIntegrity(JSON.parse(JSON.stringify(emptySnapshot())))).toBeNull();
  });

  it("menolak berkas yang isinya berubah", () => {
    const snapshot = emptySnapshot();
    snapshot.tables.users.push({ user_id: "USR-SUSUPAN" });
    expect(verifyMysqlBackupIntegrity(snapshot)).toMatch(/[Cc]hecksum/);
  });

  it("menolak berkas tanpa salah satu tabel", () => {
    const snapshot = emptySnapshot();
    Reflect.deleteProperty(snapshot.tables, "verifikasi");
    expect(verifyMysqlBackupIntegrity(snapshot)).toMatch(/verifikasi/);
  });

  it("menolak cadangan spreadsheet", () => {
    expect(verifyMysqlBackupIntegrity({ schemaVersion: "1.0.0", tabs: {} })).toMatch(
      /bukan cadangan MySQL/,
    );
  });
});

/**
 * Butuh server MySQL/MariaDB uji: TEST_DATABASE_URL=mysql://root@127.0.0.1:3399/simdak_uji.
 * Isi databasenya dihapus, jadi namanya wajib berakhiran `_uji`.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("cadangan dan pemulihan pada MySQL sungguhan", () => {
  let pool: Pool;

  beforeAll(async () => {
    if (!new URL(testDatabaseUrl!).pathname.endsWith("_uji")) {
      throw new Error("Nama database pada TEST_DATABASE_URL harus berakhiran _uji.");
    }
    pool = await ensureMysqlDatabaseAndSchema(testDatabaseUrl);
  });

  afterAll(async () => {
    await pool?.end();
  });

  async function addUser(id: string, nama = "Dosen Uji", prodiId: string | null = "TI") {
    await pool.execute(
      `INSERT INTO users (user_id, username, email, nama, password_hash, role, prodi_id, aktif,
         must_change_password, created_at, updated_at)
       VALUES (?, ?, ?, ?, '$2b$10$hash', 'OPERATOR_PRODI', ?, 1, 0, 'awal', 'awal')`,
      [id, id.toLowerCase(), `${id}@example.org`, nama, prodiId],
    );
  }

  beforeEach(async () => {
    for (const table of MYSQL_TABLES) {
      await pool.query(`DELETE FROM \`${table}\``);
    }
    await addUser("USR-1", 'I Gusti "Ayu" O\'Neil 👋 ᬒᬁ', null);
    await addUser("USR-2");
    await pool.query(
      `INSERT INTO verifikasi VALUES ('V-1', 'DOC-TI-001', 'DOC-TI-001-v1', 'PIMPINAN', 'USR-1',
         'Dekan', 'DEKAN', 'SETUJU', 'Baris satu\\nbaris dua \\\\ selesai', 'awal', 'awal')`,
    );
    await pool.query(
      `INSERT INTO riwayat_upload VALUES ('H-1', 'DOC-TI-001', 'TI', 'K1', 'DOC-TI-001-v1', 1,
         'USR-2', 'Dosen', 'OPERATOR_PRODI', 'bukti.pdf', 5368709120, 'application/pdf', 'F-1', 'awal')`,
    );
    await pool.query(`INSERT INTO settings VALUES ('RAHASIA', 'enc:v1:abc', 1, 'USR-1', 'awal')`);
  });

  it("mengembalikan isi persis seperti saat dicadangkan", async () => {
    const saved = JSON.parse(JSON.stringify(await createMysqlBackupSnapshot(pool)));
    await pool.query("DELETE FROM users WHERE user_id = 'USR-1'");
    await pool.query("UPDATE verifikasi SET keputusan = 'TOLAK'");
    await addUser("USR-BARU");

    const total = await restoreMysqlFromBackupSnapshot(pool, saved, { replaceExisting: true });

    expect(total).toBe(5);
    expect((await createMysqlBackupSnapshot(pool)).tables).toEqual(saved.tables);
  });

  it("memulihkan ke database kosong tanpa izin menimpa", async () => {
    const saved = await createMysqlBackupSnapshot(pool);
    for (const table of MYSQL_TABLES) {
      await pool.query(`DELETE FROM \`${table}\``);
    }

    await restoreMysqlFromBackupSnapshot(pool, saved);
    expect((await createMysqlBackupSnapshot(pool)).tables).toEqual(saved.tables);
  });

  it("memulihkan ribuan baris", async () => {
    const saved = await createMysqlBackupSnapshot(pool);
    const template = saved.tables.riwayat_upload[0]!;
    const many = withTables(saved, {
      riwayat_upload: Array.from({ length: 2_500 }, (_, i) => ({
        ...template,
        history_id: `H-${String(i).padStart(5, "0")}`,
      })),
    });

    await restoreMysqlFromBackupSnapshot(pool, many, { replaceExisting: true });
    expect((await createMysqlBackupSnapshot(pool)).tables).toEqual(many.tables);
  });

  async function expectRejectedUnchanged(
    snapshot: MysqlBackupSnapshot,
    message: RegExp,
    replaceExisting = true,
  ): Promise<void> {
    const before = await createMysqlBackupSnapshot(pool);
    await expect(
      restoreMysqlFromBackupSnapshot(pool, snapshot, { replaceExisting }),
    ).rejects.toThrow(message);
    expect((await createMysqlBackupSnapshot(pool)).tables).toEqual(before.tables);
  }

  it("menolak database yang sudah berisi tanpa izin menimpa", async () => {
    await expectRejectedUnchanged(await createMysqlBackupSnapshot(pool), /--reset/, false);
  });

  it("membatalkan semuanya bila gagal di tengah jalan", async () => {
    const saved = await createMysqlBackupSnapshot(pool);
    const setting = saved.tables.settings[0]!;
    await expectRejectedUnchanged(
      withTables(saved, { users: [], settings: [setting, setting] }),
      /Duplicate/,
    );
  });

  it("menolak kolom yang tidak dikenal", async () => {
    const saved = await createMysqlBackupSnapshot(pool);
    await expectRejectedUnchanged(
      withTables(saved, { settings: [{ "setting_key`) --": "x" }] }),
      /[Kk]olom/,
    );
  });

  it("menolak berkas rusak", async () => {
    const saved = await createMysqlBackupSnapshot(pool);
    saved.tables.users.pop();
    await expectRejectedUnchanged(saved, /[Cc]hecksum/);
  });

  it("server uji benar-benar dipakai", async () => {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT DATABASE() AS nama");
    expect(rows[0]?.nama).toMatch(/_uji$/);
  });
});
