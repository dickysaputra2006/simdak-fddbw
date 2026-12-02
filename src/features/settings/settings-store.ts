import type { RowDataPacket } from "mysql2/promise";
import { getGoogleIntegrationConfig, type GoogleIntegrationConfig } from "@/lib/google/config";
import { getMysqlPool, isMysqlConfigured } from "@/lib/db/mysql";
import type { EncryptedSettingRecord, UserProfile } from "@/lib/domain/types";
import {
  decryptSecretValue,
  encryptSecretValue,
  isMaskedPlaceholder,
  maskSecretValue,
} from "@/lib/security/crypto";

export const MANAGED_SETTING_KEYS = [
  "DATA_SOURCE",
  "GOOGLE_DRIVE_AUTH_MODE",
  "DRIVE_ROOT_FOLDER_ID",
  "SHEETS_SPREADSHEET_ID",
  "GOOGLE_SA_EMAIL",
  "GOOGLE_SA_PRIVATE_KEY",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_OAUTH_REFRESH_TOKEN",
  "UPLOAD_MAX_MB",
  "ALLOWED_EMAIL_DOMAIN",
] as const;

export type ManagedSettingKey = (typeof MANAGED_SETTING_KEYS)[number];

export interface ManagedSettingDef {
  key: ManagedSettingKey;
  label: string;
  isSecret: boolean;
}

export const MANAGED_SETTING_DEFS: readonly ManagedSettingDef[] = [
  { key: "DATA_SOURCE", label: "Sumber Data Aktif", isSecret: false },
  { key: "GOOGLE_DRIVE_AUTH_MODE", label: "Mode Autentikasi Google Drive", isSecret: false },
  { key: "DRIVE_ROOT_FOLDER_ID", label: "ID Folder Akar Google Drive", isSecret: false },
  { key: "SHEETS_SPREADSHEET_ID", label: "ID Spreadsheet Google Sheets", isSecret: false },
  { key: "GOOGLE_SA_EMAIL", label: "Email Service Account", isSecret: false },
  { key: "GOOGLE_SA_PRIVATE_KEY", label: "Private Key Service Account", isSecret: true },
  { key: "GOOGLE_CLIENT_ID", label: "OAuth Client ID", isSecret: false },
  { key: "GOOGLE_CLIENT_SECRET", label: "OAuth Client Secret", isSecret: true },
  { key: "GOOGLE_OAUTH_REFRESH_TOKEN", label: "OAuth Refresh Token", isSecret: true },
  { key: "UPLOAD_MAX_MB", label: "Batas Ukuran Unggahan (MB)", isSecret: false },
  { key: "ALLOWED_EMAIL_DOMAIN", label: "Domain Email Diizinkan (Opsional)", isSecret: false },
];

export interface MaskedSettingView {
  key: ManagedSettingKey;
  label: string;
  isSecret: boolean;
  hasValue: boolean;
  displayValue: string;
  source: "database" | "env" | "unset";
  updatedBy?: string;
  updatedAt?: string;
}

interface SettingDbRow extends RowDataPacket {
  setting_key: string;
  setting_value: string;
  is_secret: number | boolean;
  updated_by: string;
  updated_at: string;
}

const globalForSettings = globalThis as unknown as {
  __simdakMockSettingsMap?: Map<string, EncryptedSettingRecord>;
  __simdakRuntimeSettingsOverrides?: Record<string, string>;
  __simdakSettingsRevision?: number;
  __simdakRuntimeSettingsLoaded?: boolean;
};

function getMockSettingsMap(): Map<string, EncryptedSettingRecord> {
  if (!globalForSettings.__simdakMockSettingsMap) {
    globalForSettings.__simdakMockSettingsMap = new Map();
  }
  return globalForSettings.__simdakMockSettingsMap;
}

function getRuntimeOverrideCache(): Record<string, string> {
  if (!globalForSettings.__simdakRuntimeSettingsOverrides) {
    globalForSettings.__simdakRuntimeSettingsOverrides = {};
  }
  return globalForSettings.__simdakRuntimeSettingsOverrides;
}

function bumpSettingsRevision(): void {
  globalForSettings.__simdakSettingsRevision =
    (globalForSettings.__simdakSettingsRevision ?? 0) + 1;
}

export function getSettingsRevision(): number {
  return globalForSettings.__simdakSettingsRevision ?? 0;
}

export function resetMockSettingsStore(): void {
  globalForSettings.__simdakMockSettingsMap = undefined;
  globalForSettings.__simdakRuntimeSettingsOverrides = undefined;
  globalForSettings.__simdakRuntimeSettingsLoaded = undefined;
  bumpSettingsRevision();
}

export async function ensureRuntimeSettingsLoaded(): Promise<void> {
  if (globalForSettings.__simdakRuntimeSettingsLoaded || !isMysqlConfigured()) {
    return;
  }
  try {
    await loadRuntimeSettingsOverrides();
  } catch {
    // Abaikan bila tabel settings belum tersedia pada boot awal sebelum migrasi
  }
}

function isManagedSettingKey(key: string): key is ManagedSettingKey {
  return (MANAGED_SETTING_KEYS as readonly string[]).includes(key);
}

async function listStoredSettingRecords(): Promise<Map<ManagedSettingKey, EncryptedSettingRecord>> {
  const result = new Map<ManagedSettingKey, EncryptedSettingRecord>();

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      const [rows] = await pool.query<SettingDbRow[]>(
        `SELECT setting_key, setting_value, is_secret, updated_by, updated_at FROM settings`,
      );
      for (const row of rows) {
        if (!isManagedSettingKey(row.setting_key)) {
          continue;
        }
        result.set(row.setting_key, {
          settingKey: row.setting_key,
          settingValue: row.setting_value,
          isSecret: Boolean(row.is_secret),
          updatedBy: row.updated_by,
          updatedAt: row.updated_at,
        });
      }
      return result;
    }
  }

  for (const [key, record] of getMockSettingsMap().entries()) {
    if (isManagedSettingKey(key)) {
      result.set(key, { ...record });
    }
  }
  return result;
}

/**
 * Memuat seluruh override pengaturan dari tabel `settings` (mendekripsi nilai rahasia)
 * ke cache runtime agar perubahan pengaturan langsung berlaku tanpa restart server.
 */
export async function loadRuntimeSettingsOverrides(): Promise<Record<string, string>> {
  const records = await listStoredSettingRecords();
  const nextOverrides: Record<string, string> = {};

  for (const def of MANAGED_SETTING_DEFS) {
    const rec = records.get(def.key);
    if (!rec) {
      continue;
    }
    const plainValue = rec.isSecret ? decryptSecretValue(rec.settingValue) : rec.settingValue;
    if (plainValue !== "") {
      nextOverrides[def.key] = plainValue;
    }
  }

  globalForSettings.__simdakRuntimeSettingsOverrides = nextOverrides;
  globalForSettings.__simdakRuntimeSettingsLoaded = true;
  return { ...nextOverrides };
}

function buildEffectiveEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const overrides = getRuntimeOverrideCache();
  return {
    ...env,
    ...overrides,
  };
}

export function getEffectiveGoogleConfigSync(
  env: NodeJS.ProcessEnv = process.env,
): GoogleIntegrationConfig {
  return getGoogleIntegrationConfig(buildEffectiveEnv(env));
}

export async function getEffectiveGoogleConfigAsync(
  env: NodeJS.ProcessEnv = process.env,
): Promise<GoogleIntegrationConfig> {
  await loadRuntimeSettingsOverrides();
  return getEffectiveGoogleConfigSync(env);
}

/**
 * Mengembalikan ringkasan pengaturan untuk UI Super Admin dengan seluruh nilai rahasia ter-mask (`••••abcd`).
 * Nilai rahasia penuh tidak pernah dikirim ke klien.
 */
export async function getMaskedSettingsSummary(
  env: NodeJS.ProcessEnv = process.env,
): Promise<MaskedSettingView[]> {
  const records = await listStoredSettingRecords();
  const overrides = await loadRuntimeSettingsOverrides();

  return MANAGED_SETTING_DEFS.map((def) => {
    const dbRec = records.get(def.key);
    const dbPlain = overrides[def.key];
    const envRaw = env[def.key]?.trim() ?? "";

    let rawValue = "";
    let source: "database" | "env" | "unset" = "unset";
    if (dbPlain !== undefined && dbPlain !== "") {
      rawValue = dbPlain;
      source = "database";
    } else if (envRaw !== "") {
      rawValue = def.key === "GOOGLE_SA_PRIVATE_KEY" ? envRaw.replace(/\\n/g, "\n") : envRaw;
      source = "env";
    }

    const hasValue = rawValue.trim().length > 0;
    const displayValue = def.isSecret ? maskSecretValue(rawValue) : rawValue;

    return {
      key: def.key,
      label: def.label,
      isSecret: def.isSecret,
      hasValue,
      displayValue,
      source,
      updatedBy: dbRec?.updatedBy,
      updatedAt: dbRec?.updatedAt,
    };
  });
}

function normalizeAndValidateSettingValue(key: ManagedSettingKey, rawValue: string): string {
  const trimmed = rawValue.trim();
  if (key === "DATA_SOURCE") {
    if (trimmed !== "mock" && trimmed !== "google") {
      throw new Error("Sumber data aktif harus bernilai 'mock' atau 'google'.");
    }
    return trimmed;
  }
  if (key === "GOOGLE_DRIVE_AUTH_MODE") {
    if (trimmed !== "oauth" && trimmed !== "service_account") {
      throw new Error("Mode autentikasi Drive harus bernilai 'oauth' atau 'service_account'.");
    }
    return trimmed;
  }
  if (key === "UPLOAD_MAX_MB" && trimmed !== "") {
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 250) {
      throw new Error("Batas ukuran unggahan harus berupa angka antara 1 hingga 250 MB.");
    }
    return String(parsed);
  }
  if (key === "GOOGLE_SA_PRIVATE_KEY") {
    return trimmed.replace(/\\n/g, "\n");
  }
  return trimmed;
}

export interface SaveSettingsResult {
  changedKeys: ManagedSettingKey[];
  summary: MaskedSettingView[];
}

/**
 * Menyimpan perubahan pengaturan ke database `settings` (mengenkripsi nilai rahasia),
 * memperbarui cache runtime, dan me-reset cache repositori aktif.
 * Field rahasia yang dikosongkan atau berisi masker `••••` tidak menimpa nilai tersimpan.
 */
export async function saveManagedSettings(
  updates: Partial<Record<ManagedSettingKey, string>>,
  by: UserProfile,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SaveSettingsResult> {
  const nowIso = new Date().toISOString();
  const changedKeys: ManagedSettingKey[] = [];
  const runtimeCache = getRuntimeOverrideCache();
  const useMysql = isMysqlConfigured();
  const pool = useMysql ? getMysqlPool() : null;
  const mockMap = getMockSettingsMap();

  for (const def of MANAGED_SETTING_DEFS) {
    if (!(def.key in updates)) {
      continue;
    }
    const rawIncoming = updates[def.key];
    if (rawIncoming === undefined) {
      continue;
    }

    if (def.isSecret) {
      if (rawIncoming.trim() === "" || isMaskedPlaceholder(rawIncoming)) {
        continue;
      }
    }

    const normalized = normalizeAndValidateSettingValue(def.key, rawIncoming);
    const storedValue = def.isSecret ? encryptSecretValue(normalized) : normalized;

    if (pool) {
      await pool.execute(
        `INSERT INTO settings (setting_key, setting_value, is_secret, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           setting_value = VALUES(setting_value),
           is_secret = VALUES(is_secret),
           updated_by = VALUES(updated_by),
           updated_at = VALUES(updated_at)`,
        [def.key, storedValue, def.isSecret ? 1 : 0, by.userId, nowIso],
      );
    } else {
      mockMap.set(def.key, {
        settingKey: def.key,
        settingValue: storedValue,
        isSecret: def.isSecret,
        updatedBy: by.userId,
        updatedAt: nowIso,
      });
    }

    if (normalized === "") {
      delete runtimeCache[def.key];
    } else {
      runtimeCache[def.key] = normalized;
    }
    changedKeys.push(def.key);
  }

  bumpSettingsRevision();
  const summary = await getMaskedSettingsSummary(env);
  return { changedKeys, summary };
}

/**
 * Menggabungkan draft input pengaturan (termasuk yang masih berbentuk masker/kosong)
 * dengan konfigurasi efektif saat ini untuk dipakai pada tombol "Uji Koneksi".
 */
export async function resolveDraftGoogleConfig(
  draft: Partial<Record<ManagedSettingKey, string>> | undefined,
  env: NodeJS.ProcessEnv = process.env,
): Promise<GoogleIntegrationConfig> {
  await loadRuntimeSettingsOverrides();
  if (!draft) {
    return getEffectiveGoogleConfigSync(env);
  }

  const effectiveEnv: NodeJS.ProcessEnv = { ...buildEffectiveEnv(env) };
  for (const def of MANAGED_SETTING_DEFS) {
    const incoming = draft[def.key];
    if (incoming === undefined) {
      continue;
    }
    if (def.isSecret && (incoming.trim() === "" || isMaskedPlaceholder(incoming))) {
      continue;
    }
    const normalized = normalizeAndValidateSettingValue(def.key, incoming);
    if (normalized !== "") {
      effectiveEnv[def.key] = normalized;
    } else if (!def.isSecret) {
      delete effectiveEnv[def.key];
    }
  }

  return getGoogleIntegrationConfig(effectiveEnv);
}
