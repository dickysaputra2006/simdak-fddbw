export type GoogleDriveAuthMode = "service_account" | "oauth";

export interface GoogleIntegrationConfig {
  dataSource: "mock" | "google";
  driveAuthMode: GoogleDriveAuthMode;
  serviceAccountEmail: string;
  serviceAccountPrivateKey: string;
  oauthClientId: string;
  oauthClientSecret: string;
  oauthRefreshToken: string;
  driveRootFolderId: string;
  spreadsheetId: string;
  uploadMaxMb: number;
  allowedEmailDomain?: string;
}

/**
 * Cakupan (scope) minimum resmi Google Drive v3 dan Google Sheets v4:
 * - Service Account pada Shared Drive memerlukan `drive` (karena folder induk dibuat oleh admin
 *   Workspace lalu dibagikan ke Service Account) dan `spreadsheets`.
 * - Mode OAuth pada Drive pribadi dapat memakai `drive.file` untuk berkas buatan aplikasi,
 *   atau `oauthDriveFull` (`drive` + `spreadsheets`) apabila folder akar (`DRIVE_ROOT_FOLDER_ID`)
 *   dibuat secara manual di Google Drive web agar aplikasi bisa membuat subfolder & mengunggah.
 */
export const GOOGLE_API_SCOPES = {
  serviceAccount: [
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/spreadsheets",
  ] as const,
  oauthMinimal: [
    "https://www.googleapis.com/auth/drive.file",
    "https://www.googleapis.com/auth/spreadsheets",
  ] as const,
  oauthDriveFull: [
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/spreadsheets",
  ] as const,
} as const;

export function getGoogleIntegrationConfig(
  env: NodeJS.ProcessEnv = process.env,
): GoogleIntegrationConfig {
  const dataSource = env.DATA_SOURCE === "google" ? "google" : "mock";
  const driveAuthMode: GoogleDriveAuthMode =
    env.GOOGLE_DRIVE_AUTH_MODE === "oauth" ? "oauth" : "service_account";

  const rawPrivateKey = env.GOOGLE_SA_PRIVATE_KEY ?? "";
  const serviceAccountPrivateKey = rawPrivateKey.replace(/\\n/g, "\n");

  const parsedMaxMb = Number.parseInt(env.UPLOAD_MAX_MB ?? "25", 10);
  const uploadMaxMb = Number.isFinite(parsedMaxMb) && parsedMaxMb > 0 ? parsedMaxMb : 25;

  return {
    dataSource,
    driveAuthMode,
    serviceAccountEmail: (env.GOOGLE_SA_EMAIL ?? "").trim(),
    serviceAccountPrivateKey,
    oauthClientId: (env.GOOGLE_CLIENT_ID ?? "").trim(),
    oauthClientSecret: (env.GOOGLE_CLIENT_SECRET ?? "").trim(),
    oauthRefreshToken: (env.GOOGLE_OAUTH_REFRESH_TOKEN ?? "").trim(),
    driveRootFolderId: (env.DRIVE_ROOT_FOLDER_ID ?? "").trim(),
    spreadsheetId: (env.SHEETS_SPREADSHEET_ID ?? "").trim(),
    uploadMaxMb,
    allowedEmailDomain: env.ALLOWED_EMAIL_DOMAIN?.trim() || undefined,
  };
}

export function validateGoogleConfig(config: GoogleIntegrationConfig): {
  valid: boolean;
  missingKeys: string[];
} {
  const missingKeys: string[] = [];

  if (!config.driveRootFolderId) {
    missingKeys.push("DRIVE_ROOT_FOLDER_ID");
  }
  if (!config.spreadsheetId) {
    missingKeys.push("SHEETS_SPREADSHEET_ID");
  }

  if (config.driveAuthMode === "service_account") {
    if (!config.serviceAccountEmail) {
      missingKeys.push("GOOGLE_SA_EMAIL");
    }
    if (!config.serviceAccountPrivateKey) {
      missingKeys.push("GOOGLE_SA_PRIVATE_KEY");
    }
  } else {
    if (!config.oauthClientId) {
      missingKeys.push("GOOGLE_CLIENT_ID");
    }
    if (!config.oauthClientSecret) {
      missingKeys.push("GOOGLE_CLIENT_SECRET");
    }
    if (!config.oauthRefreshToken) {
      missingKeys.push("GOOGLE_OAUTH_REFRESH_TOKEN");
    }
  }

  return {
    valid: missingKeys.length === 0,
    missingKeys,
  };
}
