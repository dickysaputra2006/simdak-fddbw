import fs from "node:fs";
import path from "node:path";
import {
  countMysqlBackupRows,
  createMysqlBackupSnapshot,
} from "../src/features/settings/mysql-backup.ts";
import { getMysqlPool } from "../src/lib/db/mysql.ts";

/** Berkas memuat hash kata sandi: hanya pemilik yang boleh membacanya (berlaku di Linux/VPS). */
const OWNER_ONLY_MODE = 0o600;

async function main(): Promise<void> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outputPath = path.resolve(
    process.cwd(),
    process.argv[2] ?? `backups/simdak-mysql-${timestamp}.json`,
  );

  if (fs.existsSync(outputPath)) {
    throw new Error(`Berkas sudah ada dan tidak ditimpa: ${outputPath}`);
  }

  const pool = getMysqlPool();
  if (!pool) {
    throw new Error("DATABASE_URL belum diatur, jadi tidak ada database untuk dicadangkan.");
  }
  try {
    const snapshot = await createMysqlBackupSnapshot(pool);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    // "wx": cadangan lama tidak pernah tertimpa.
    fs.writeFileSync(outputPath, JSON.stringify(snapshot, null, 2), {
      encoding: "utf8",
      flag: "wx",
      mode: OWNER_ONLY_MODE,
    });
    const counts = Object.entries(countMysqlBackupRows(snapshot.tables));
    console.info(`[backup-mysql] Cadangan berhasil dibuat: ${outputPath}`);
    console.info(
      `[backup-mysql] Isi: ${counts.map(([table, total]) => `${table} ${total}`).join(", ")}.`,
    );
    console.info(
      "[backup-mysql] Berkas ini memuat hash kata sandi. Simpan di tempat aman dan jangan dibagikan.",
    );
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(
    "[backup-mysql] Gagal membuat cadangan:",
    err instanceof Error ? err.message : String(err),
  );
  process.exitCode = 1;
});
