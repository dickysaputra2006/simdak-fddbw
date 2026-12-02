import { getGoogleIntegrationConfig, validateGoogleConfig } from "../src/lib/google/config.ts";
import {
  GoogleApisSheetsTransport,
  setupSpreadsheetTabsAndHeaders,
} from "../src/lib/google/sheets-client.ts";

async function main() {
  const config = getGoogleIntegrationConfig(process.env);
  const check = validateGoogleConfig({
    ...config,
    // setup-sheets hanya memerlukan kredensial & SHEETS_SPREADSHEET_ID
    driveRootFolderId: config.driveRootFolderId || "NOT_REQUIRED_FOR_SHEETS_SETUP",
  });

  if (!check.valid) {
    console.error(
      `[setup-sheets] Konfigurasi belum lengkap. Variabel yang wajib diisi: ${check.missingKeys.join(", ")}`,
    );
    process.exitCode = 1;
    return;
  }

  const transport = new GoogleApisSheetsTransport(config);
  const result = await setupSpreadsheetTabsAndHeaders(transport);

  console.info(
    `[setup-sheets] Selesai menyiapkan spreadsheet (${config.spreadsheetId}). Tab baru: ${
      result.createdTabs.length > 0 ? result.createdTabs.join(", ") : "tidak ada (sudah lengkap)"
    }. Header diperbarui pada ${result.updatedHeaderTabs.length} tab.`,
  );
}

const isDirectExecution = process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/setup-sheets.ts");
if (isDirectExecution) {
  main().catch((err: unknown) => {
    console.error("[setup-sheets] Gagal menyiapkan Google Sheets:", err);
    process.exitCode = 1;
  });
}

export { main as runSetupSheets };
