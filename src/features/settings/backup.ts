import crypto from "node:crypto";
import {
  GOOGLE_WRITE_TIMEOUT_MS,
  withExponentialBackoff,
  type BackoffOptions,
} from "@/lib/google/backoff";
import {
  formatSheetBoolean,
  SHEET_HEADERS,
  SHEET_TAB_NAMES,
  type SheetTabName,
} from "@/lib/google/sheets-schema";
import {
  setupSpreadsheetTabsAndHeaders,
  type SheetRangeValues,
  type SheetsTransport,
} from "@/lib/google/sheets-client";
import type { DocumentRepository } from "@/lib/repository";
import { DEMO_USERS } from "@/lib/domain/demo-users";

export const BACKUP_SCHEMA_VERSION = "1.0.0";

export type BackupTabsPayload = Record<SheetTabName, string[][]>;

export interface SpreadsheetBackupSnapshot {
  schemaVersion: string;
  createdAt: string;
  createdBy: string;
  dataSource: "mock" | "google";
  sha256Checksum: string;
  rowCounts: Record<SheetTabName, number>;
  tabs: BackupTabsPayload;
}

export function computeBackupTabsChecksum(tabs: BackupTabsPayload): string {
  const orderedEntries: Array<[SheetTabName, string[][]]> = SHEET_TAB_NAMES.map((tabName) => [
    tabName,
    tabs[tabName] ?? [],
  ]);
  const canonicalJson = JSON.stringify(orderedEntries);
  return crypto.createHash("sha256").update(canonicalJson, "utf8").digest("hex");
}

function calculateRowCounts(tabs: BackupTabsPayload): Record<SheetTabName, number> {
  const counts = {} as Record<SheetTabName, number>;
  for (const tabName of SHEET_TAB_NAMES) {
    const rows = tabs[tabName] ?? [];
    // Kurangi baris header (baris ke-1)
    counts[tabName] = Math.max(0, rows.length - 1);
  }
  return counts;
}

/**
 * Membuat cadangan penuh (10 tab) langsung dari Google Sheets melalui SheetsTransport.
 */
export async function createSpreadsheetBackupSnapshot(
  transport: SheetsTransport,
  createdBy: string,
  backoffOptions?: BackoffOptions,
): Promise<SpreadsheetBackupSnapshot> {
  const ranges = SHEET_TAB_NAMES.map((name) => `${name}!A1:Z2000`);
  const raw = await withExponentialBackoff(() => transport.batchGetRanges(ranges), backoffOptions);

  const tabs = {} as BackupTabsPayload;
  for (const tabName of SHEET_TAB_NAMES) {
    const existingRows = raw[tabName] ?? [];
    tabs[tabName] =
      existingRows.length > 0 ? existingRows.map((r) => [...r]) : [[...SHEET_HEADERS[tabName]]];
  }

  const sha256Checksum = computeBackupTabsChecksum(tabs);
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    createdBy,
    dataSource: "google",
    sha256Checksum,
    rowCounts: calculateRowCounts(tabs),
    tabs,
  };
}

/**
 * Membuat cadangan penuh (10 tab) dari DocumentRepository aktif (baik mock maupun google).
 */
export async function createRepositoryBackupSnapshot(
  repo: DocumentRepository,
  createdBy: string,
): Promise<SpreadsheetBackupSnapshot> {
  const [instrumen, prodiList, subcriteria, auditLogs] = await Promise.all([
    repo.getInstrumen(),
    repo.listProdi(),
    repo.listSubcriteria(),
    repo.listAuditLogs(500),
  ]);

  const activeProdi = prodiList.find((p) => p.aktif) ?? prodiList[0];
  const criteria = activeProdi ? await repo.listCriteria(activeProdi.prodiId) : [];

  const allDocs: import("@/lib/domain/types").Doc[] = [];
  for (const prodi of prodiList) {
    const page = await repo.listDocuments({
      prodiId: prodi.prodiId,
      page: 1,
      pageSize: 1000,
    });
    allDocs.push(...page.items);
  }

  const allVersions: import("@/lib/domain/types").DocVersion[] = [];
  const allNotes: import("@/lib/domain/types").Note[] = [];
  for (const doc of allDocs) {
    const detail = await repo.getDocument(doc.docId);
    if (detail) {
      allVersions.push(...detail.versions);
      allNotes.push(...detail.notes);
    }
  }

  const usersList = Object.values(DEMO_USERS);
  const allNotifications: import("@/lib/domain/types").NotificationItem[] = [];
  for (const u of usersList) {
    const userNotifs = await repo.listNotifications(u.userId);
    allNotifications.push(...userNotifs);
  }

  const tabs: BackupTabsPayload = {
    Instrumen: [
      [...SHEET_HEADERS.Instrumen],
      [
        instrumen.instrumenId,
        instrumen.nama,
        instrumen.versi,
        String(instrumen.jumlahKriteria),
        formatSheetBoolean(instrumen.simulasi),
      ],
    ],
    Prodi: [
      [...SHEET_HEADERS.Prodi],
      ...prodiList.map((p) => [
        p.prodiId,
        p.kodeProdi,
        p.nama,
        formatSheetBoolean(p.aktif),
        p.instrumenId,
      ]),
    ],
    Kriteria: [
      [...SHEET_HEADERS.Kriteria],
      ...criteria.map((k) => [k.kriteriaId, k.instrumenId, k.nama, String(k.urutan), k.ikon]),
    ],
    Subkriteria: [
      [...SHEET_HEADERS.Subkriteria],
      ...subcriteria.map((s) => [s.subkriteriaId, s.kriteriaId, s.nama, String(s.urutan)]),
    ],
    Documents: [
      [...SHEET_HEADERS.Documents],
      ...allDocs.map((d) => [
        d.docId,
        d.prodiId,
        d.kriteriaId,
        d.subkriteriaId,
        d.namaDokumen,
        d.status,
        d.versiTerkini,
        d.currentVersionId,
        d.deskripsi,
        d.diperbaruiPada,
        String(d.rowVersion),
      ]),
    ],
    Versions: [
      [...SHEET_HEADERS.Versions],
      ...allVersions.map((v) => [
        v.versionId,
        v.docId,
        String(v.nomorVersi),
        v.driveFileId,
        v.namaBerkas,
        v.mimeType,
        String(v.ukuranByte),
        v.diunggahOleh,
        v.diunggahPada,
        v.deskripsi,
        v.sha256,
      ]),
    ],
    Notes: [
      [...SHEET_HEADERS.Notes],
      ...allNotes.map((n) => [
        n.noteId,
        n.docId,
        n.versionId,
        n.penulis,
        n.peranPenulis,
        n.jenis,
        n.isi,
        n.dibuatPada,
      ]),
    ],
    Users: [
      [...SHEET_HEADERS.Users],
      ...usersList.map((u) => [
        u.userId,
        u.email,
        u.nama,
        u.role,
        u.prodiId ?? "",
        formatSheetBoolean(u.aktif),
      ]),
    ],
    AuditLog: [
      [...SHEET_HEADERS.AuditLog],
      ...auditLogs.map((l) => [
        l.logId,
        l.waktu,
        l.userId,
        l.aksi,
        l.entitas,
        l.entitasId,
        l.sebelum,
        l.sesudah,
      ]),
    ],
    Notifications: [
      [...SHEET_HEADERS.Notifications],
      ...allNotifications.map((n) => [
        n.notifId,
        n.userId,
        n.docId,
        n.pesan,
        formatSheetBoolean(n.dibaca),
        n.dibuatPada,
      ]),
    ],
  };

  const sha256Checksum = computeBackupTabsChecksum(tabs);
  const dataSource = process.env.DATA_SOURCE === "google" ? "google" : "mock";

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    createdBy,
    dataSource,
    sha256Checksum,
    rowCounts: calculateRowCounts(tabs),
    tabs,
  };
}

export interface BackupVerificationResult {
  valid: boolean;
  error?: string;
  computedChecksum?: string;
}

export function verifyBackupSnapshotIntegrity(candidate: unknown): BackupVerificationResult {
  if (!candidate || typeof candidate !== "object") {
    return { valid: false, error: "Berkas cadangan bukan objek JSON yang sah." };
  }

  const snap = candidate as Partial<SpreadsheetBackupSnapshot>;
  if (snap.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return {
      valid: false,
      error: `Versi skema cadangan tidak didukung: ${String(snap.schemaVersion ?? "kosong")}.`,
    };
  }

  if (!snap.tabs || typeof snap.tabs !== "object") {
    return { valid: false, error: "Struktur tab cadangan tidak ditemukan." };
  }

  for (const tabName of SHEET_TAB_NAMES) {
    const rows = snap.tabs[tabName];
    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        valid: false,
        error: `Tab wajib '${tabName}' hilang atau tidak memiliki baris header pada berkas cadangan.`,
      };
    }
  }

  const computedChecksum = computeBackupTabsChecksum(snap.tabs as BackupTabsPayload);
  if (computedChecksum !== snap.sha256Checksum) {
    return {
      valid: false,
      error:
        "Checksum SHA-256 berkas cadangan tidak cocok (data terindikasi rusak atau dimodifikasi).",
      computedChecksum,
    };
  }

  return { valid: true, computedChecksum };
}

/**
 * Memulihkan seluruh 10 tab Google Sheets dari berkas cadangan yang telah diverifikasi checksum-nya.
 */
export async function restoreSpreadsheetFromBackupSnapshot(
  transport: SheetsTransport,
  snapshot: SpreadsheetBackupSnapshot,
  backoffOptions?: BackoffOptions,
): Promise<{ restoredTabs: SheetTabName[]; totalDataRows: number }> {
  const check = verifyBackupSnapshotIntegrity(snapshot);
  if (!check.valid) {
    throw new Error(check.error ?? "Berkas cadangan tidak lolos verifikasi integritas.");
  }

  await setupSpreadsheetTabsAndHeaders(transport, backoffOptions);

  const updates: SheetRangeValues[] = SHEET_TAB_NAMES.map((tabName) => ({
    range: `${tabName}!A1`,
    values: snapshot.tabs[tabName].map((row) => [...row]),
  }));

  await withExponentialBackoff(() => transport.batchUpdateRanges(updates), {
    ...backoffOptions,
    timeoutMs: backoffOptions?.timeoutMs ?? GOOGLE_WRITE_TIMEOUT_MS,
  });

  const totalDataRows = Object.values(snapshot.rowCounts).reduce((acc, n) => acc + n, 0);
  return {
    restoredTabs: [...SHEET_TAB_NAMES],
    totalDataRows,
  };
}
