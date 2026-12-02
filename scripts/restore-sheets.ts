import fs from "node:fs";
import path from "node:path";
import {
  restoreSpreadsheetFromBackupSnapshot,
  verifyBackupSnapshotIntegrity,
  type SpreadsheetBackupSnapshot,
} from "../src/features/settings/backup.ts";
import { getGoogleIntegrationConfig, validateGoogleConfig } from "../src/lib/google/config.ts";
import { GoogleApisSheetsTransport } from "../src/lib/google/sheets-client.ts";

async function main() {
  const inputArg = process.argv[2];
  if (!inputArg) {
    console.error("Penggunaan: pnpm restore-sheets <path-berkas-cadangan.json>");
    process.exit(1);
  }

  const inputPath = path.resolve(process.cwd(), inputArg);
  if (!fs.existsSync(inputPath)) {
    console.error(`[restore-sheets] Berkas cadangan tidak ditemukan: ${inputPath}`);
    process.exit(1);
  }

  const rawJson = fs.readFileSync(inputPath, "utf8");
  const parsed = JSON.parse(rawJson) as unknown;

  const verification = verifyBackupSnapshotIntegrity(parsed);
  if (!verification.valid) {
    console.error(`[restore-sheets] Verifikasi integritas gagal: ${verification.error}`);
    process.exit(1);
  }

  const config = getGoogleIntegrationConfig();
  const check = validateGoogleConfig(config);
  if (!check.valid) {
    console.error("[restore-sheets] Konfigurasi Google belum lengkap:");
    for (const key of check.missingKeys) {
      console.error(`  - ${key}`);
    }
    process.exit(1);
  }

  const transport = new GoogleApisSheetsTransport(config);
  const result = await restoreSpreadsheetFromBackupSnapshot(
    transport,
    parsed as SpreadsheetBackupSnapshot,
  );

  console.log(
    `[restore-sheets] Pemulihan selesai: ${result.restoredTabs.length} tab (${result.totalDataRows} baris data) berhasil dipulihkan.`,
  );
}

main().catch((err: unknown) => {
  console.error(
    "[restore-sheets] Gagal memulihkan spreadsheet:",
    err instanceof Error ? err.message : String(err),
  );
  process.exit(1);
});
