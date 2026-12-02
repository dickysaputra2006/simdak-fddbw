import fs from "node:fs";
import path from "node:path";
import {
  createRepositoryBackupSnapshot,
  createSpreadsheetBackupSnapshot,
} from "../src/features/settings/backup.ts";
import { getGoogleIntegrationConfig, validateGoogleConfig } from "../src/lib/google/config.ts";
import { GoogleApisSheetsTransport } from "../src/lib/google/sheets-client.ts";
import { MockDocumentRepository } from "../src/lib/repository/mock/mock-repository.ts";

async function main() {
  const outArg = process.argv[2];
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outputPath = path.resolve(
    process.cwd(),
    outArg ?? `backups/simdak-backup-${timestamp}.json`,
  );

  const config = getGoogleIntegrationConfig();
  let snapshot;

  if (config.dataSource === "google") {
    const check = validateGoogleConfig(config);
    if (!check.valid) {
      console.error("[backup-sheets] Konfigurasi Google belum lengkap:");
      for (const key of check.missingKeys) {
        console.error(`  - ${key}`);
      }
      process.exit(1);
    }
    const transport = new GoogleApisSheetsTransport(config);
    snapshot = await createSpreadsheetBackupSnapshot(transport, "cli-backup-sheets");
  } else {
    const mockRepo = new MockDocumentRepository();
    snapshot = await createRepositoryBackupSnapshot(mockRepo, "cli-backup-mock");
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(snapshot, null, 2), "utf8");

  console.log(`[backup-sheets] Cadangan berhasil dibuat: ${outputPath}`);
  console.log(`[backup-sheets] Checksum SHA-256: ${snapshot.sha256Checksum}`);
}

main().catch((err: unknown) => {
  console.error(
    "[backup-sheets] Gagal membuat cadangan:",
    err instanceof Error ? err.message : String(err),
  );
  process.exit(1);
});
