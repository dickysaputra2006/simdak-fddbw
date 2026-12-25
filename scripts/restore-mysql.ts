import fs from "node:fs";
import path from "node:path";
import {
  type MysqlBackupSnapshot,
  restoreMysqlFromBackupSnapshot,
  verifyMysqlBackupIntegrity,
} from "../src/features/settings/mysql-backup.ts";
import {
  ensureMysqlDatabaseAndSchema,
  getDatabaseUrl,
  parseMysqlConnectionConfig,
} from "../src/lib/db/mysql.ts";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const inputArg = args.find((arg) => !arg.startsWith("--"));
  if (!inputArg) {
    throw new Error("Penggunaan: pnpm restore-mysql <path-berkas-cadangan.json> [--reset]");
  }
  const databaseUrl = getDatabaseUrl();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL belum diatur, jadi tidak ada database tujuan.");
  }

  const parsed: unknown = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), inputArg), "utf8"),
  );
  const problem = verifyMysqlBackupIntegrity(parsed);
  if (problem) {
    throw new Error(problem);
  }

  const { database, baseOptions } = parseMysqlConnectionConfig(databaseUrl);
  console.info(`[restore-mysql] Database tujuan: ${database} di ${baseOptions.host}.`);
  const pool = await ensureMysqlDatabaseAndSchema(databaseUrl);
  try {
    const total = await restoreMysqlFromBackupSnapshot(pool, parsed as MysqlBackupSnapshot, {
      replaceExisting: args.includes("--reset"),
    });
    console.info(`[restore-mysql] Pemulihan selesai: ${total} baris.`);
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(
    "[restore-mysql] Gagal memulihkan database:",
    err instanceof Error ? err.message : String(err),
  );
  process.exitCode = 1;
});
