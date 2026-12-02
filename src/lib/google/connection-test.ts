import { google } from "googleapis";
import { validateGoogleConfig, type GoogleIntegrationConfig } from "./config";
import { createGoogleAuthClient } from "./drive-client";
import { SHEET_TAB_NAMES } from "./sheets-schema";

export interface GoogleConnectionTestResult {
  ok: boolean;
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
    const sheetMeta = await deps.inspectSpreadsheet(config);
    const missingTabs = SHEET_TAB_NAMES.filter((tab) => !sheetMeta.tabs.includes(tab));

    const folderMeta = await deps.inspectDriveFolder(config);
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
    const detail = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      checkedAt,
      driveAuthMode: config.driveAuthMode,
      dataSource: config.dataSource,
      missingKeys: [],
      message: `Gagal terhubung ke Google API: ${detail}`,
    };
  }
}
