import { google } from "googleapis";
import { scrubPiiForLog } from "@/lib/security/headers";
import { GoogleTimeoutError, isGoogleAuthTokenError, withTimeout } from "./backoff";
import { validateGoogleConfig, type GoogleIntegrationConfig } from "./config";
import { createGoogleAuthClient } from "./drive-client";
import { SHEET_TAB_NAMES } from "./sheets-schema";

const GOOGLE_CONNECTION_TEST_TIMEOUT_MS = 10_000;

export interface GoogleConnectionTestResult {
  ok: boolean;
  tokenExpired?: boolean;
  checkedAt: string;
  driveAuthMode: string;
  dataSource: string;
  missingKeys: string[];
  spreadsheetTitle?: string;
  existingTabs?: string[];
  missingTabs?: string[];
  driveFolderName?: string;
  canWriteDrive?: boolean;
  message: string;
}

export interface GoogleConnectionTestDeps {
  inspectSpreadsheet: (
    config: GoogleIntegrationConfig,
  ) => Promise<{ title: string; tabs: string[] }>;
  inspectDriveFolder: (
    config: GoogleIntegrationConfig,
  ) => Promise<{ name: string; mimeType: string; canAddChildren: boolean }>;
}

const DEFAULT_DEPS: GoogleConnectionTestDeps = {
  async inspectSpreadsheet(config) {
    const auth = createGoogleAuthClient(config);
    const sheets = google.sheets({ version: "v4", auth });
    const meta = await sheets.spreadsheets.get({
      spreadsheetId: config.spreadsheetId,
      fields: "properties(title),sheets(properties(title))",
    });
    return {
      title: meta.data.properties?.title ?? "(Tanpa Judul)",
      tabs: (meta.data.sheets ?? []).map((sheet) => sheet.properties?.title ?? "").filter(Boolean),
    };
  },
  async inspectDriveFolder(config) {
    const auth = createGoogleAuthClient(config);
    const drive = google.drive({ version: "v3", auth });
    const meta = await drive.files.get({
      fileId: config.driveRootFolderId,
      supportsAllDrives: true,
      fields: "id, name, mimeType, capabilities(canAddChildren)",
    });
    return {
      name: meta.data.name ?? meta.data.id ?? config.driveRootFolderId,
      mimeType: meta.data.mimeType ?? "",
      canAddChildren: meta.data.capabilities?.canAddChildren === true,
    };
  },
};

/**
 * Menguji koneksi langsung ke Google Sheets dan Google Drive sesuai konfigurasi saat ini.
 */
export async function testGoogleConnection(
  config: GoogleIntegrationConfig,
  deps: GoogleConnectionTestDeps = DEFAULT_DEPS,
): Promise<GoogleConnectionTestResult> {
  const checkedAt = new Date().toISOString();
  const check = validateGoogleConfig(config);

  if (!check.valid) {
    return {
      ok: false,
      checkedAt,
      driveAuthMode: config.driveAuthMode,
      dataSource: config.dataSource,
      missingKeys: check.missingKeys,
      message: `Konfigurasi Google belum lengkap: ${check.missingKeys.join(", ")}.`,
    };
  }

  try {
    const sheetMeta = await withTimeout(
      deps.inspectSpreadsheet(config),
      GOOGLE_CONNECTION_TEST_TIMEOUT_MS,
    );
    const missingTabs = SHEET_TAB_NAMES.filter((tab) => !sheetMeta.tabs.includes(tab));

    const folderMeta = await withTimeout(
      deps.inspectDriveFolder(config),
      GOOGLE_CONNECTION_TEST_TIMEOUT_MS,
    );
    if (folderMeta.mimeType !== "application/vnd.google-apps.folder") {
      return {
        ok: false,
        checkedAt,
        driveAuthMode: config.driveAuthMode,
        dataSource: config.dataSource,
        missingKeys: [],
        spreadsheetTitle: sheetMeta.title,
        existingTabs: sheetMeta.tabs,
        missingTabs,
        driveFolderName: folderMeta.name,
        canWriteDrive: false,
        message:
          "ID Folder Akar Google Drive yang dimasukkan bukan sebuah folder Drive yang valid.",
      };
    }

    const writeNote = folderMeta.canAddChildren
      ? "izin unggah aktif"
      : "izin tulis terbatas (periksa hak akses folder)";
    const tabsNote =
      missingTabs.length > 0
        ? ` (${missingTabs.length} tab belum dibuat)`
        : " (seluruh 10 tab siap)";

    return {
      ok: folderMeta.canAddChildren,
      checkedAt,
      driveAuthMode: config.driveAuthMode,
      dataSource: config.dataSource,
      missingKeys: [],
      spreadsheetTitle: sheetMeta.title,
      existingTabs: sheetMeta.tabs,
      missingTabs,
      driveFolderName: folderMeta.name,
      canWriteDrive: folderMeta.canAddChildren,
      message: `Terhubung ke Spreadsheet "${sheetMeta.title}"${tabsNote} dan Folder Drive "${folderMeta.name}" (${writeNote}).`,
    };
  } catch (err) {
    const isTokenExpired = isGoogleAuthTokenError(err);
    const isTimeout = err instanceof GoogleTimeoutError;
    const rawDetail = err instanceof Error ? err.message : String(err);
    const safeDetail = scrubPiiForLog(rawDetail)
      .replace(/refresh_token[^,\s]*/gi, "[REDACTED]")
      .slice(0, 200);
    return {
      ok: false,
      tokenExpired: isTokenExpired,
      checkedAt,
      driveAuthMode: config.driveAuthMode,
      dataSource: config.dataSource,
      missingKeys: [],
      message: isTokenExpired
        ? "Token OAuth Google pemilik kedaluwarsa atau dicabut (invalid_grant). Segera buat ulang token baru dengan perintah `pnpm google:token`."
        : isTimeout
          ? "Pemeriksaan koneksi ke Google API melewati batas waktu tunggu. Silakan coba lagi."
          : `Gagal terhubung ke Google API: ${safeDetail}`,
    };
  }
}
