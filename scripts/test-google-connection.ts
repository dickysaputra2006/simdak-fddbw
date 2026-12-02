import { google } from "googleapis";
import { getGoogleIntegrationConfig, validateGoogleConfig } from "../src/lib/google/config.ts";
import { createGoogleAuthClient } from "../src/lib/google/drive-client.ts";
import { SHEET_TAB_NAMES } from "../src/lib/google/sheets-schema.ts";

const KEY_HINTS: Record<string, string> = {
  DRIVE_ROOT_FOLDER_ID: "ID folder akar Google Drive tempat dokumen akan disimpan.",
  SHEETS_SPREADSHEET_ID: "ID Google Sheets kosong yang dijadikan database SIMDAK.",
  GOOGLE_SA_EMAIL: "Email Service Account (jika memakai mode service_account).",
  GOOGLE_SA_PRIVATE_KEY: "Private key Service Account (jika memakai mode service_account).",
  GOOGLE_CLIENT_ID: "OAuth Client ID dari Google Cloud Console.",
  GOOGLE_CLIENT_SECRET: "OAuth Client Secret dari Google Cloud Console.",
  GOOGLE_OAUTH_REFRESH_TOKEN:
    "Refresh Token akun Drive pribadi (jalankan `pnpm google:auth -- --save`).",
};

async function main() {
  const config = getGoogleIntegrationConfig(process.env);

  console.info(
    `[google:check] Mode saat ini: DATA_SOURCE=${config.dataSource}, GOOGLE_DRIVE_AUTH_MODE=${config.driveAuthMode}`,
  );
  if (config.dataSource !== "google") {
    console.info(
      "[google:check] Catatan: DATA_SOURCE di .env.local masih 'mock'. Setelah pemeriksaan lulus, ubah ke DATA_SOURCE=google agar aplikasi memakai Drive & Sheets.",
    );
  }

  const check = validateGoogleConfig(config);
  if (!check.valid) {
    console.error("[google:check] Konfigurasi Google di .env.local belum lengkap:");
    for (const missingKey of check.missingKeys) {
      const hint = KEY_HINTS[missingKey] ?? "";
      console.error(`  - ${missingKey}${hint ? `: ${hint}` : ""}`);
    }
    process.exitCode = 1;
    return;
  }

  const auth = createGoogleAuthClient(config);

  // 1. Uji koneksi Google Sheets API v4
  const sheets = google.sheets({ version: "v4", auth });
  const sheetMeta = await sheets.spreadsheets.get({
    spreadsheetId: config.spreadsheetId,
    fields: "properties(title),sheets(properties(title))",
  });
  const spreadsheetTitle = sheetMeta.data.properties?.title ?? "(Tanpa Judul)";
  const existingTabs = (sheetMeta.data.sheets ?? [])
    .map((s) => s.properties?.title ?? "")
    .filter(Boolean);
  const missingTabs = SHEET_TAB_NAMES.filter((tab) => !existingTabs.includes(tab));

  console.info(`[google:check] OK — Terhubung ke Spreadsheet: "${spreadsheetTitle}"`);
  console.info(
    `[google:check]    Tab ditemukan (${existingTabs.length}): ${existingTabs.join(", ") || "-"}`,
  );
  if (missingTabs.length > 0) {
    console.info(
      `[google:check]    Tab belum dibuat (${missingTabs.length}): ${missingTabs.join(", ")}. Jalankan \`pnpm setup-sheets\` lalu \`pnpm seed -- --empty\`.`,
    );
  }

  // 2. Uji koneksi Google Drive API v3
  const drive = google.drive({ version: "v3", auth });
  const folderMeta = await drive.files.get({
    fileId: config.driveRootFolderId,
    supportsAllDrives: true,
    fields: "id, name, mimeType, capabilities(canAddChildren)",
  });

  const isFolder = folderMeta.data.mimeType === "application/vnd.google-apps.folder";
  const canWrite = folderMeta.data.capabilities?.canAddChildren === true;

  if (!isFolder) {
    console.error(
      `[google:check] GALAT — DRIVE_ROOT_FOLDER_ID (${config.driveRootFolderId}) bukan sebuah folder Google Drive.`,
    );
    process.exitCode = 1;
    return;
  }

  console.info(
    `[google:check] OK — Terhubung ke Folder Drive: "${folderMeta.data.name ?? folderMeta.data.id}" (izin buat subfolder/file: ${canWrite ? "Ya" : "Terbatas"})`,
  );
  if (!canWrite) {
    console.error(
      "[google:check] PERINGATAN — Akun tidak memiliki izin tulis (canAddChildren=false) pada folder tersebut.",
    );
    process.exitCode = 1;
  }
}

const isDirectExecution = process.argv[1]
  ?.replace(/\\/g, "/")
  .endsWith("scripts/test-google-connection.ts");
if (isDirectExecution) {
  main().catch((err: unknown) => {
    console.error(
      "[google:check] Gagal memeriksa koneksi Google:",
      err instanceof Error ? err.message : String(err),
    );
    process.exitCode = 1;
  });
}
