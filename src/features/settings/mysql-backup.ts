import crypto from "node:crypto";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import { MYSQL_TABLES, type MysqlTableName } from "@/lib/db/mysql";

export const MYSQL_BACKUP_KIND = "simdak-mysql";
export const MYSQL_BACKUP_SCHEMA_VERSION = "1.0.0";
const INSERT_BATCH_SIZE = 500;

type BackupCell = string | number | null;
export type MysqlBackupRow = Record<string, BackupCell>;
export type MysqlBackupTables = Record<MysqlTableName, MysqlBackupRow[]>;

/** Memuat hash kata sandi dan pengaturan terenkripsi, jadi berkasnya harus diperlakukan sebagai rahasia. */
export interface MysqlBackupSnapshot {
  kind: typeof MYSQL_BACKUP_KIND;
  schemaVersion: string;
  createdAt: string;
  sha256Checksum: string;
  tables: MysqlBackupTables;
}

export interface RestoreMysqlOptions {
  /** Mengganti seluruh isi lama. Tanpa ini, database yang sudah berisi ditolak. */
  replaceExisting?: boolean;
}

export function computeMysqlBackupChecksum(tables: MysqlBackupTables): string {
  const ordered = MYSQL_TABLES.map((table) => [table, tables[table]]);
  return crypto.createHash("sha256").update(JSON.stringify(ordered), "utf8").digest("hex");
}

export function countMysqlBackupRows(tables: MysqlBackupTables): Record<MysqlTableName, number> {
  return Object.fromEntries(MYSQL_TABLES.map((table) => [table, tables[table].length])) as Record<
    MysqlTableName,
    number
  >;
}

function isBackupRow(value: unknown): value is MysqlBackupRow {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (cell) => cell === null || typeof cell === "string" || typeof cell === "number",
    )
  );
}

/** Mengembalikan pesan kesalahan, atau `null` bila berkas cadangan utuh. */
export function verifyMysqlBackupIntegrity(candidate: unknown): string | null {
  const snapshot = candidate as Partial<MysqlBackupSnapshot> | null;
  if (typeof snapshot !== "object" || snapshot?.kind !== MYSQL_BACKUP_KIND) {
    return "Berkas ini bukan cadangan MySQL SIMDAK.";
  }
  if (snapshot.schemaVersion !== MYSQL_BACKUP_SCHEMA_VERSION) {
    return `Versi skema cadangan tidak didukung: ${String(snapshot.schemaVersion ?? "kosong")}.`;
  }
  const tables: Partial<Record<MysqlTableName, unknown>> = snapshot.tables ?? {};
  for (const table of MYSQL_TABLES) {
    const rows = tables[table];
    if (!Array.isArray(rows) || !rows.every(isBackupRow)) {
      return `Isi tabel '${table}' hilang atau tidak sah pada berkas cadangan.`;
    }
  }
  if (computeMysqlBackupChecksum(tables as MysqlBackupTables) !== snapshot.sha256Checksum) {
    return "Checksum berkas cadangan tidak cocok. Berkasnya rusak atau pernah diubah.";
  }
  return null;
}

/** Menyalin semua tabel dari satu titik waktu yang sama, walaupun aplikasi sedang menulis. */
export async function createMysqlBackupSnapshot(pool: Pool): Promise<MysqlBackupSnapshot> {
  const connection = await pool.getConnection();
  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    const tables = {} as MysqlBackupTables;
    for (const table of MYSQL_TABLES) {
      const [rows] = await connection.query<RowDataPacket[]>(
        `SELECT * FROM \`${table}\` ORDER BY 1`,
      );
      tables[table] = rows.map((row) => {
        const copy: unknown = { ...row };
        if (!isBackupRow(copy)) {
          throw new Error(`Tabel '${table}' memuat jenis data yang belum didukung cadangan.`);
        }
        return copy;
      });
    }
    return {
      kind: MYSQL_BACKUP_KIND,
      schemaVersion: MYSQL_BACKUP_SCHEMA_VERSION,
      createdAt: new Date().toISOString(),
      sha256Checksum: computeMysqlBackupChecksum(tables),
      tables,
    };
  } finally {
    await connection.query("ROLLBACK").catch(() => {});
    connection.release();
  }
}

async function countRows(connection: PoolConnection, table: MysqlTableName): Promise<number> {
  const [rows] = await connection.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM \`${table}\``,
  );
  return Number(rows[0]?.total ?? 0);
}

/** Nama kolom dari berkas ikut masuk ke SQL, jadi hanya kolom yang benar-benar ada yang diterima. */
async function assertKnownColumns(
  connection: PoolConnection,
  tables: MysqlBackupTables,
): Promise<void> {
  for (const table of MYSQL_TABLES) {
    const [columns] = await connection.query<RowDataPacket[]>(`SHOW COLUMNS FROM \`${table}\``);
    const known = new Set(columns.map((column) => String(column.Field)));
    for (const row of tables[table]) {
      const names = Object.keys(row);
      if (names.length !== known.size || names.some((name) => !known.has(name))) {
        throw new Error(`Kolom tabel '${table}' pada cadangan tidak sesuai dengan database.`);
      }
    }
  }
}

async function insertRows(
  connection: PoolConnection,
  table: MysqlTableName,
  rows: readonly MysqlBackupRow[],
): Promise<void> {
  const columns = Object.keys(rows[0] ?? {});
  const columnSql = columns.map((column) => `\`${column}\``).join(", ");
  for (let start = 0; start < rows.length; start += INSERT_BATCH_SIZE) {
    const values = rows
      .slice(start, start + INSERT_BATCH_SIZE)
      .map((row) => columns.map((column) => row[column]));
    await connection.query(`INSERT INTO \`${table}\` (${columnSql}) VALUES ?`, [values]);
  }
}

/**
 * Mengganti isi semua tabel dengan isi cadangan dalam satu transaksi: berhasil seluruhnya atau tidak
 * mengubah apa pun. Mengembalikan jumlah baris yang dipulihkan.
 */
export async function restoreMysqlFromBackupSnapshot(
  pool: Pool,
  snapshot: MysqlBackupSnapshot,
  options: RestoreMysqlOptions = {},
): Promise<number> {
  const problem = verifyMysqlBackupIntegrity(snapshot);
  if (problem) {
    throw new Error(problem);
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await assertKnownColumns(connection, snapshot.tables);

    if (!options.replaceExisting) {
      const filled: string[] = [];
      for (const table of MYSQL_TABLES) {
        const total = await countRows(connection, table);
        if (total > 0) {
          filled.push(`${table} (${total} baris)`);
        }
      }
      if (filled.length > 0) {
        throw new Error(
          `Database sudah berisi data: ${filled.join(", ")}. Tidak ada yang diubah. Buat cadangan dengan 'pnpm backup-mysql', lalu jalankan ulang dengan --reset bila seluruh isinya memang ingin diganti.`,
        );
      }
    }

    let restored = 0;
    for (const table of MYSQL_TABLES) {
      const rows = snapshot.tables[table];
      await connection.query(`DELETE FROM \`${table}\``);
      await insertRows(connection, table, rows);
      if ((await countRows(connection, table)) !== rows.length) {
        throw new Error(
          `Jumlah baris tabel '${table}' tidak sesuai cadangan. Pemulihan dibatalkan.`,
        );
      }
      restored += rows.length;
    }
    await connection.commit();
    return restored;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}
