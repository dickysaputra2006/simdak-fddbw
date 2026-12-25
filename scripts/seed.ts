import fs from "node:fs";
import path from "node:path";
import { getGoogleIntegrationConfig, validateGoogleConfig } from "../src/lib/google/config.ts";
import {
  GoogleApisSheetsTransport,
  seedSpreadsheetFromParsedSeed,
} from "../src/lib/google/sheets-client.ts";
import { parseSeedCsv, type ParsedSeedStore } from "../src/lib/repository/mock/csv-parser.ts";
import type { UserProfile } from "../src/lib/domain/types.ts";

async function main() {
  const args = process.argv.slice(2);
  const hasEmptyFlag = args.includes("--empty");
  const hasDemoFlag = args.includes("--demo");
  const replaceExisting = args.includes("--reset");
  const emailFlag = args.find((arg) => arg.startsWith("--email="));
  const ownerEmail = (
    emailFlag?.slice("--email=".length) ??
    process.env.GOOGLE_OWNER_EMAIL ??
    ""
  ).trim();

  const useEmptySeed = hasEmptyFlag || (!hasDemoFlag && process.env.MOCK_SEED_MODE === "empty");

  const config = getGoogleIntegrationConfig(process.env);
  const check = validateGoogleConfig({
    ...config,
    driveRootFolderId: config.driveRootFolderId || "NOT_REQUIRED_FOR_SHEETS_SEED",
  });

  if (!check.valid) {
    console.error(
      `[seed] Konfigurasi belum lengkap. Variabel yang wajib diisi: ${check.missingKeys.join(", ")}`,
    );
    process.exitCode = 1;
    return;
  }

  let parsed: ParsedSeedStore;
  if (useEmptySeed) {
    parsed = {
      docs: [],
      versionsByDocId: new Map(),
      notesByDocId: new Map(),
    };
  } else {
    const csvPath = path.resolve(process.cwd(), "data/documents.seed.csv");
    const csvContent = fs.readFileSync(csvPath, "utf8");
    parsed = parseSeedCsv(csvContent);
  }

  const extraUsers: UserProfile[] = ownerEmail
    ? [
        {
          userId: "USR-OWNER",
          email: ownerEmail,
          nama: "Admin Pengelola SIMDAK",
          role: "SUPER_ADMIN",
          aktif: true,
        },
      ]
    : [];

  const transport = new GoogleApisSheetsTransport(config);
  const summary = await seedSpreadsheetFromParsedSeed(transport, parsed, undefined, {
    extraUsers,
    replaceExisting,
  });

  console.info(
    `[seed] Berhasil mengisi spreadsheet (${config.spreadsheetId}) [mode=${useEmptySeed ? "empty" : "demo"}]: ${summary.documentsCount} dokumen, ${summary.versionsCount} versi, ${summary.notesCount} catatan, dan ${summary.usersCount} pengguna allowlist.`,
  );
}

const isDirectExecution = process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/seed.ts");
if (isDirectExecution) {
  main().catch((err: unknown) => {
    console.error(
      "[seed] Gagal mengisi seed Google Sheets:",
      err instanceof Error ? err.message : String(err),
    );
    process.exitCode = 1;
  });
}

export { main as runSeedSheets };
