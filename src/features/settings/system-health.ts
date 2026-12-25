import { getMysqlPool, isMysqlConfigured } from "@/lib/db/mysql";
import { getEffectiveGoogleConfigSync } from "@/features/settings/settings-store";
import {
  testGoogleConnection,
  type GoogleConnectionTestResult,
} from "@/lib/google/connection-test";

export const HEALTH_CACHE_TTL_MS = 10 * 60 * 1000;
export const BACKUP_REMINDER_DAYS = 7;

export interface SystemHealthSnapshot {
  checkedAt: string;
  dataSource: "mock" | "google";
  mysql: {
    configured: boolean;
    ok: boolean;
    message: string;
  };
  google: {
    configured: boolean;
    ok: boolean;
    tokenExpired: boolean;
    driveAuthMode: string;
    spreadsheetTitle?: string;
    driveFolderName?: string;
    message: string;
  };
  backup: {
    lastBackupAt: string | null;
    overdue: boolean;
    reminderDays: number;
  };
}

interface HealthRuntimeState {
  cached: { value: SystemHealthSnapshot; expiresAt: number } | null;
  lastBackupAt: string | null;
}

const globalHealthState = globalThis as typeof globalThis & {
  __simdakHealthState?: HealthRuntimeState;
};

function getHealthRuntimeState(): HealthRuntimeState {
  if (!globalHealthState.__simdakHealthState) {
    globalHealthState.__simdakHealthState = {
      cached: null,
      lastBackupAt: null,
    };
  }
  return globalHealthState.__simdakHealthState;
}

export function recordBackupDownloaded(nowIso: string = new Date().toISOString()): void {
  const state = getHealthRuntimeState();
  state.lastBackupAt = nowIso;
  if (state.cached) {
    state.cached = {
      ...state.cached,
      value: {
        ...state.cached.value,
        backup: {
          ...state.cached.value.backup,
          lastBackupAt: nowIso,
          overdue: false,
        },
      },
    };
  }
}

export function resetSystemHealthCacheForTest(): void {
  const state = getHealthRuntimeState();
  state.cached = null;
  state.lastBackupAt = null;
}

function isBackupOverdue(
  lastBackupAt: string | null,
  dataSource: "mock" | "google",
  nowMs: number,
): boolean {
  if (dataSource !== "google") {
    return false;
  }
  if (!lastBackupAt) {
    return true;
  }
  const parsed = new Date(lastBackupAt).getTime();
  if (Number.isNaN(parsed)) {
    return true;
  }
  return nowMs - parsed > BACKUP_REMINDER_DAYS * 24 * 60 * 60 * 1000;
}

export interface SystemHealthDeps {
  checkMysql?: () => Promise<{ configured: boolean; ok: boolean; message: string }>;
  checkGoogle?: (
    config: ReturnType<typeof getEffectiveGoogleConfigSync>,
  ) => Promise<GoogleConnectionTestResult>;
}

async function defaultCheckMysql(
  dataSource: SystemHealthSnapshot["dataSource"],
): Promise<SystemHealthSnapshot["mysql"]> {
  if (!isMysqlConfigured()) {
    if (dataSource === "google") {
      return {
        configured: false,
        ok: false,
        message:
          "DATABASE_URL belum diatur. Akun, suara verifikasi, riwayat, dan pengaturan hanya disimpan di memori server dan akan hilang saat server dimulai ulang.",
      };
    }
    return {
      configured: false,
      ok: true,
      message: "Mode simulasi lokal (tanpa basis data MySQL).",
    };
  }
  const pool = getMysqlPool();
  if (!pool) {
    return {
      configured: true,
      ok: false,
      message: "Pool koneksi MySQL tidak tersedia.",
    };
  }
  try {
    await pool.query("SELECT 1 AS ok");
    return {
      configured: true,
      ok: true,
      message: "Basis data MySQL terhubung dan merespons normal.",
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      configured: true,
      ok: false,
      message: `Koneksi MySQL bermasalah: ${detail}`,
    };
  }
}

/**
 * Mengambil ringkasan kesehatan sistem (Google API, Token OAuth, MySQL, & pengingat cadangan)
 * dengan cache 10 menit agar tidak membebani kuota Google API saat Super Admin berpindah halaman.
 */
export async function getSystemHealth(
  forceRefresh = false,
  deps: SystemHealthDeps = {},
): Promise<SystemHealthSnapshot> {
  const state = getHealthRuntimeState();
  const nowMs = Date.now();

  if (!forceRefresh && state.cached && state.cached.expiresAt > nowMs) {
    return state.cached.value;
  }

  const config = getEffectiveGoogleConfigSync();
  const mysqlPromise = deps.checkMysql ? deps.checkMysql() : defaultCheckMysql(config.dataSource);

  const googlePromise =
    config.dataSource !== "google"
      ? Promise.resolve<SystemHealthSnapshot["google"]>({
          configured: false,
          ok: true,
          tokenExpired: false,
          driveAuthMode: config.driveAuthMode,
          message: "Mode data simulasi aktif (Google Drive & Sheets tidak dipanggil).",
        })
      : (deps.checkGoogle ? deps.checkGoogle(config) : testGoogleConnection(config)).then(
          (res): SystemHealthSnapshot["google"] => ({
            configured: true,
            ok: res.ok,
            tokenExpired: Boolean(res.tokenExpired),
            driveAuthMode: res.driveAuthMode,
            spreadsheetTitle: res.spreadsheetTitle,
            driveFolderName: res.driveFolderName,
            message: res.message,
          }),
        );

  const [mysqlStatus, googleStatus] = await Promise.all([mysqlPromise, googlePromise]);

  const snapshot: SystemHealthSnapshot = {
    checkedAt: new Date(nowMs).toISOString(),
    dataSource: config.dataSource,
    mysql: mysqlStatus,
    google: googleStatus,
    backup: {
      lastBackupAt: state.lastBackupAt,
      overdue: isBackupOverdue(state.lastBackupAt, config.dataSource, nowMs),
      reminderDays: BACKUP_REMINDER_DAYS,
    },
  };

  state.cached = {
    value: snapshot,
    expiresAt: nowMs + HEALTH_CACHE_TTL_MS,
  };

  return snapshot;
}
