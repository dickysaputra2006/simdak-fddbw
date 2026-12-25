import mysql, { type Pool, type PoolOptions } from "mysql2/promise";

export const DEFAULT_LOCAL_DATABASE_URL = "mysql://root@127.0.0.1:3306/simdak_fddbw";

export interface ParsedMysqlConfig {
  database: string;
  baseOptions: PoolOptions;
}

const globalForMysql = globalThis as unknown as {
  __simdakMysqlPool?: Pool;
  __simdakMysqlUrl?: string;
};

/**
 * Mengambil string koneksi MySQL dari variabel lingkungan `DATABASE_URL` jika diatur.
 */
export function getDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = env.DATABASE_URL?.trim();
  return raw && raw.length > 0 ? raw : null;
}

export function isMysqlConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getDatabaseUrl(env) !== null;
}

/**
 * Mengurai URL koneksi MySQL dan memvalidasi nama database agar aman dipakai pada DDL.
 */
export function parseMysqlConnectionConfig(databaseUrl: string): ParsedMysqlConfig {
  const parsed = new URL(databaseUrl);
  if (parsed.protocol !== "mysql:" && parsed.protocol !== "mysql2:") {
    throw new Error(`Protokol DATABASE_URL tidak didukung: ${parsed.protocol}`);
  }

  const rawDb = parsed.pathname.replace(/^\//, "").trim() || "simdak_fddbw";
  if (!/^[a-zA-Z0-9_]+$/.test(rawDb)) {
    throw new Error(
      `Nama database tidak valid (${rawDb}): hanya huruf, angka, dan garis bawah yang diizinkan.`,
    );
  }

  const port = parsed.port ? Number.parseInt(parsed.port, 10) : 3306;
  const user = parsed.username ? decodeURIComponent(parsed.username) : "root";
  const password = parsed.password ? decodeURIComponent(parsed.password) : undefined;

  const baseOptions: PoolOptions = {
    host: parsed.hostname || "127.0.0.1",
    port: Number.isFinite(port) ? port : 3306,
    user,
    waitForConnections: true,
    connectionLimit: 10,
    charset: "utf8mb4",
  };

  if (password !== undefined) {
    baseOptions.password = password;
  }

  return {
    database: rawDb,
    baseOptions,
  };
}

/**
 * Mengembalikan pool koneksi MySQL yang di-reuse di memori server bila `DATABASE_URL` tersedia.
 */
export function getMysqlPool(env: NodeJS.ProcessEnv = process.env): Pool | null {
  const databaseUrl = getDatabaseUrl(env);
  if (!databaseUrl) {
    return null;
  }

  if (globalForMysql.__simdakMysqlPool && globalForMysql.__simdakMysqlUrl === databaseUrl) {
    return globalForMysql.__simdakMysqlPool;
  }

  const { database, baseOptions } = parseMysqlConnectionConfig(databaseUrl);
  const pool = mysql.createPool({
    ...baseOptions,
    database,
  });

  globalForMysql.__simdakMysqlPool = pool;
  globalForMysql.__simdakMysqlUrl = databaseUrl;
  return pool;
}

/** Semua tabel SIMDAK, sesuai `SCHEMA_STATEMENTS`. Kolom pertama setiap tabel adalah kunci utamanya. */
export const MYSQL_TABLES = [
  "users",
  "prodi",
  "kriteria",
  "prodi_bagian",
  "verifikasi",
  "riwayat_upload",
  "riwayat_verifikasi",
  "settings",
] as const;

export type MysqlTableName = (typeof MYSQL_TABLES)[number];

const SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    user_id VARCHAR(64) NOT NULL PRIMARY KEY,
    username VARCHAR(100) NOT NULL,
    email VARCHAR(191) NOT NULL,
    nama VARCHAR(191) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL,
    prodi_id VARCHAR(64) NULL,
    aktif TINYINT(1) NOT NULL DEFAULT 1,
    must_change_password TINYINT(1) NOT NULL DEFAULT 1,
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,
    UNIQUE KEY uq_users_username (username),
    UNIQUE KEY uq_users_email (email),
    KEY idx_users_role_prodi (role, prodi_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS prodi (
    prodi_id VARCHAR(64) NOT NULL PRIMARY KEY,
    kode_prodi VARCHAR(16) NOT NULL,
    nama VARCHAR(191) NOT NULL,
    urutan INT NOT NULL DEFAULT 1,
    aktif TINYINT(1) NOT NULL DEFAULT 1,
    instrumen_id VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS kriteria (
    kriteria_id VARCHAR(64) NOT NULL PRIMARY KEY,
    instrumen_id VARCHAR(64) NOT NULL,
    nama VARCHAR(191) NOT NULL,
    urutan INT NOT NULL DEFAULT 1,
    ikon VARCHAR(64) NOT NULL DEFAULT 'book-open',
    aktif TINYINT(1) NOT NULL DEFAULT 1,
    updated_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS prodi_bagian (
    bagian_id VARCHAR(128) NOT NULL PRIMARY KEY,
    prodi_id VARCHAR(64) NOT NULL,
    kriteria_id VARCHAR(64) NOT NULL,
    subkriteria_id VARCHAR(64) NOT NULL,
    nama VARCHAR(191) NOT NULL,
    urutan INT NOT NULL DEFAULT 1,
    aktif TINYINT(1) NOT NULL DEFAULT 1,
    updated_at VARCHAR(64) NOT NULL,
    UNIQUE KEY uq_prodi_subkriteria (prodi_id, subkriteria_id),
    KEY idx_prodi_bagian_prodi (prodi_id, kriteria_id, aktif)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS verifikasi (
    verifikasi_id VARCHAR(64) NOT NULL PRIMARY KEY,
    doc_id VARCHAR(64) NOT NULL,
    version_id VARCHAR(64) NOT NULL,
    sisi VARCHAR(32) NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    user_nama VARCHAR(191) NOT NULL,
    user_role VARCHAR(32) NOT NULL,
    keputusan VARCHAR(32) NOT NULL,
    catatan TEXT NOT NULL,
    dibuat_pada VARCHAR(64) NOT NULL,
    diperbarui_pada VARCHAR(64) NOT NULL,
    UNIQUE KEY uq_verifikasi_doc_ver_sisi (doc_id, version_id, sisi),
    KEY idx_verifikasi_doc (doc_id, version_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS riwayat_upload (
    history_id VARCHAR(64) NOT NULL PRIMARY KEY,
    doc_id VARCHAR(64) NOT NULL,
    prodi_id VARCHAR(64) NOT NULL,
    kriteria_id VARCHAR(64) NOT NULL,
    version_id VARCHAR(64) NOT NULL,
    nomor_versi INT NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    user_nama VARCHAR(191) NOT NULL,
    user_role VARCHAR(32) NOT NULL,
    nama_berkas VARCHAR(255) NOT NULL,
    ukuran_byte BIGINT NOT NULL,
    mime_type VARCHAR(128) NOT NULL,
    drive_file_id VARCHAR(191) NOT NULL,
    waktu VARCHAR(64) NOT NULL,
    KEY idx_riwayat_upload_filter (prodi_id, waktu, user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS riwayat_verifikasi (
    history_id VARCHAR(64) NOT NULL PRIMARY KEY,
    doc_id VARCHAR(64) NOT NULL,
    prodi_id VARCHAR(64) NOT NULL,
    version_id VARCHAR(64) NOT NULL,
    sisi VARCHAR(32) NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    user_nama VARCHAR(191) NOT NULL,
    user_role VARCHAR(32) NOT NULL,
    keputusan VARCHAR(32) NOT NULL,
    catatan TEXT NOT NULL,
    waktu VARCHAR(64) NOT NULL,
    KEY idx_riwayat_verifikasi_filter (prodi_id, waktu, user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS settings (
    setting_key VARCHAR(128) NOT NULL PRIMARY KEY,
    setting_value TEXT NOT NULL,
    is_secret TINYINT(1) NOT NULL DEFAULT 0,
    updated_by VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

/**
 * Memastikan database tujuan dan seluruh tabel inti SIMDAK sudah terbentuk secara idempotent.
 */
export async function ensureMysqlDatabaseAndSchema(
  databaseUrl: string = DEFAULT_LOCAL_DATABASE_URL,
): Promise<Pool> {
  const { database, baseOptions } = parseMysqlConnectionConfig(databaseUrl);

  const adminConn = await mysql.createConnection(baseOptions);
  try {
    await adminConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await adminConn.end();
  }

  const pool = mysql.createPool({
    ...baseOptions,
    database,
  });

  for (const ddl of SCHEMA_STATEMENTS) {
    await pool.query(ddl);
  }

  return pool;
}
