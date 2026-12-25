import crypto from "node:crypto";
import { listNotificationAccounts } from "@/features/documents/notification-recipients";
import {
  buildNoteNotifications,
  buildVerificationNotifications,
} from "@/features/documents/review-notifications";
import { buildUploadNotifications } from "@/features/documents/upload-notifications";
import { MOCK_KRITERIA_LIST, MOCK_SUBKRITERIA_LIST } from "@/lib/repository/mock/criteria-catalog";
import {
  RepositoryConflictError,
  RepositoryValidationError,
  RepositoryWriteError,
  type CreateDocumentInput,
  type DocumentListQuery,
  type DocumentRepository,
  type ProdiUpdateInput,
  type RepositoryBackupData,
} from "@/lib/repository";
import { buildNextDocumentId } from "@/lib/repository/document-id";
import { compareDocsByLatestUpdate, sortAuditLogsNewestFirst } from "@/lib/repository/ordering";
import {
  applyTwoSidedVerificationVote,
  clearVotesForVersion,
  discardDormantVotes,
  findUnrecordedVote,
  getVotesForVersion,
  recordUploadHistory,
  recordVerificationHistory,
  recordVoteHistory,
} from "@/features/governance/store";
import {
  withDocumentCreation,
  withVerificationWrite,
} from "@/features/governance/verification-lock";
import {
  listMasterCriteria,
  listMasterProdi,
  listProdiSections,
} from "@/features/master-data/master-store";
import { isMysqlConfigured } from "@/lib/db/mysql";
import { getEffectiveGoogleConfigSync } from "@/features/settings/settings-store";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import { DEFAULT_INSTRUMEN, INITIAL_PRODI_LIST } from "@/features/master-data/prodi-catalog";
import { assertAuthorized } from "@/lib/authz/authorize";
import {
  validateUploadedFileInput,
  validateUploadTransition,
} from "@/features/documents/state-machine";
import type {
  AllowedMimeType,
  AuditLogEntry,
  CriteriaIconName,
  CriterionStats,
  Doc,
  DocDetail,
  DocStatus,
  DocVersion,
  Instrumen,
  Kriteria,
  NewNote,
  Note,
  NoteKind,
  NotificationItem,
  Page,
  Prodi,
  Role,
  Stats,
  StatusAction,
  Subkriteria,
  UploadedFile,
  UserProfile,
  VerificationFollowUp,
  VerificationSide,
  VerificationVote,
  VerifiedDoc,
} from "@/lib/domain/types";
import { computeStatusFromVotes, selectEffectiveVotes } from "@/features/verification/rules";
import { calculateCriteriaStats, calculateStats, filterDocsByScope } from "@/lib/stats";
import {
  GOOGLE_WRITE_TIMEOUT_MS,
  GoogleNetworkError,
  GoogleTimeoutError,
  isTransientNetworkError,
  withExponentialBackoff,
  type BackoffOptions,
} from "@/lib/google/backoff";
import { GoogleReadCache } from "@/lib/google/cache";
import { type GoogleIntegrationConfig } from "@/lib/google/config";
import {
  DriveService,
  GoogleApisDriveTransport,
  type DriveTransport,
} from "@/lib/google/drive-client";
import {
  formatSheetBoolean,
  parseSheetBoolean,
  SHEET_TAB_NAMES,
  sheetDataRange,
  type SheetTabName,
} from "@/lib/google/sheets-schema";
import {
  GoogleApisSheetsTransport,
  type SheetRangeValues,
  type SheetsTransport,
} from "@/lib/google/sheets-client";

export interface OrphanDriveFileRecord {
  driveFileId: string;
  docId: string;
  versionId: string;
  occurredAt: string;
  reason: string;
}

interface ParsedSheetsSnapshot {
  instrumen: Instrumen;
  prodiList: Prodi[];
  criteriaList: Kriteria[];
  subcriteriaList: Subkriteria[];
  docs: Array<{ doc: Doc; sheetRowNumber: number }>;
  versions: DocVersion[];
  versionRowNumberById: Map<string, number>;
  notes: Note[];
  users: UserProfile[];
  auditLogs: AuditLogEntry[];
  notifications: Array<{ item: NotificationItem; sheetRowNumber: number }>;
}

interface FollowUpStep {
  part: VerificationFollowUp;
  write: () => Promise<void>;
  isSaved: (snap: ParsedSheetsSnapshot) => boolean;
}

const UNCONFIRMED_DECISION_MESSAGE =
  "Layanan Google belum memastikan keputusan ini tersimpan. Tunggu sebentar, lalu kirim ulang keputusan yang sama dari jendela ini. Keputusan Anda tidak akan tercatat dua kali.";
const UNCONFIRMED_ADMIN_MESSAGE =
  "Layanan Google belum memastikan perubahan ini tersimpan. Muat ulang halaman dan periksa keadaan dokumen sebelum mencoba lagi.";
const PARTIAL_RESET_MESSAGE =
  "Status verifikasi sudah diatur ulang, tetapi suara lama, riwayat, atau log belum diperbarui seluruhnya. Muat ulang halaman, lalu ulangi bila suara lama masih tampil.";
const PARTIAL_FILE_DELETE_MESSAGE =
  "Berkas sudah dihapus, tetapi suara lama atau log belum diperbarui seluruhnya. Muat ulang halaman dan jangan ulangi penghapusan, karena versi sebelumnya akan ikut terhapus.";
const PARTIAL_DOCUMENT_DELETE_MESSAGE =
  "Dokumen sudah dihapus, tetapi suara lama atau log belum diperbarui seluruhnya. Muat ulang halaman untuk melihat daftar terbaru.";

/** Menjalankan semua langkah lanjutan setelah data utama tersimpan, lalu melaporkan bila ada yang gagal. */
async function completeAfterSave(
  partialMessage: string,
  steps: ReadonlyArray<() => Promise<unknown>>,
): Promise<void> {
  const results = await Promise.allSettled(steps.map((step) => step()));
  const failure = results.find((result) => result.status === "rejected");
  if (failure) {
    throw new RepositoryWriteError(partialMessage, { cause: failure.reason });
  }
}

function hasSavedDocument(snap: ParsedSheetsSnapshot, expected: Doc): boolean {
  return snap.docs.some(
    ({ doc }) =>
      doc.docId === expected.docId &&
      doc.rowVersion === expected.rowVersion &&
      doc.status === expected.status &&
      doc.currentVersionId === expected.currentVersionId &&
      doc.diperbaruiPada === expected.diperbaruiPada,
  );
}

const SNAPSHOT_CACHE_KEY = "sheets_full_snapshot";
export const DEFAULT_GOOGLE_CACHE_TTL_MS = 45_000;
const DEFAULT_STALE_FALLBACK_MAX_AGE_MS = 5 * 60_000;
/** Koneksi ke Google sesekali macet; permintaan baru biasanya langsung dijawab. */
const SNAPSHOT_TIMEOUT_RETRIES = 1;

function toNotificationRow(item: NotificationItem): string[] {
  return [
    item.notifId,
    item.userId,
    item.docId,
    item.pesan,
    formatSheetBoolean(item.dibaca),
    item.dibuatPada,
  ];
}

export interface GoogleDocumentRepositoryOptions {
  config?: GoogleIntegrationConfig;
  sheetsTransport?: SheetsTransport;
  driveTransport?: DriveTransport;
  cacheTtlMs?: number;
  staleFallbackMaxAgeMs?: number;
  chunkSizeBytes?: number;
  backoffOptions?: BackoffOptions;
}

export class GoogleDocumentRepository implements DocumentRepository {
  private readonly config: GoogleIntegrationConfig;
  private readonly sheetsTransport: SheetsTransport;
  private readonly driveService: DriveService;
  private readonly cache: GoogleReadCache;
  private readonly staleFallbackMaxAgeMs: number;
  private readonly backoffOptions: BackoffOptions;
  private readonly orphanFiles: OrphanDriveFileRecord[] = [];
  private inFlightSnapshot: Promise<ParsedSheetsSnapshot> | null = null;
  private cacheGeneration = 0;
  private lastGoodSnapshot: { value: ParsedSheetsSnapshot; savedAt: number } | null = null;

  constructor(options: GoogleDocumentRepositoryOptions = {}) {
    this.config = options.config ?? getEffectiveGoogleConfigSync();
    this.sheetsTransport = options.sheetsTransport ?? new GoogleApisSheetsTransport(this.config);
    const driveTransport = options.driveTransport ?? new GoogleApisDriveTransport(this.config);
    this.backoffOptions = options.backoffOptions ?? {};
    this.driveService = new DriveService({
      rootFolderId: this.config.driveRootFolderId || "ROOT-FOLDER-SIMDAK",
      transport: driveTransport,
      chunkSizeBytes: options.chunkSizeBytes,
      backoffOptions: this.backoffOptions,
    });
    this.cache = new GoogleReadCache(options.cacheTtlMs ?? DEFAULT_GOOGLE_CACHE_TTL_MS);
    this.staleFallbackMaxAgeMs = options.staleFallbackMaxAgeMs ?? DEFAULT_STALE_FALLBACK_MAX_AGE_MS;
  }

  getOrphanDriveFiles(): readonly OrphanDriveFileRecord[] {
    return this.orphanFiles;
  }

  invalidateCache(): void {
    this.cacheGeneration += 1;
    this.cache.invalidateAll();
    this.inFlightSnapshot = null;
    this.lastGoodSnapshot = null;
  }

  private writeBackoffOptions(idempotent: boolean): BackoffOptions {
    return {
      ...this.backoffOptions,
      timeoutMs: this.backoffOptions.timeoutMs ?? GOOGLE_WRITE_TIMEOUT_MS,
      idempotent,
    };
  }

  /** Cache dibuang walaupun penulisan gagal, karena datanya bisa saja sudah sampai di Google. */
  private async appendRows(tabName: SheetTabName, rows: readonly string[][]): Promise<void> {
    try {
      await withExponentialBackoff(
        () => this.sheetsTransport.appendRows(tabName, rows),
        this.writeBackoffOptions(false),
      );
    } finally {
      this.invalidateCache();
    }
  }

  /** Sama seperti `appendRows`: cache selalu dibuang, berhasil ataupun gagal. */
  private async updateRanges(updates: readonly SheetRangeValues[]): Promise<void> {
    try {
      await withExponentialBackoff(
        () => this.sheetsTransport.batchUpdateRanges(updates),
        this.writeBackoffOptions(true),
      );
    } finally {
      this.invalidateCache();
    }
  }

  /**
   * Menulis baris dokumen. Bila gagal, baris dibaca ulang lebih dulu: penulisan yang ternyata sudah
   * sampai dianggap berhasil, dan yang belum pasti dilaporkan dengan `unconfirmedMessage`.
   */
  private async writeDocumentRows(
    updates: readonly SheetRangeValues[],
    isSaved: (snap: ParsedSheetsSnapshot) => boolean,
    unconfirmedMessage: string,
  ): Promise<void> {
    try {
      await this.updateRanges(updates);
    } catch (writeErr) {
      const saved = await this.loadSnapshot(true).then(isSaved, () => null);
      if (saved) {
        return;
      }
      // Setelah timeout, Google masih bisa menuliskan datanya belakangan.
      if (saved === null || writeErr instanceof GoogleTimeoutError) {
        throw new RepositoryWriteError(unconfirmedMessage, { cause: writeErr });
      }
      throw writeErr;
    }
  }

  private async appendNotifications(items: readonly NotificationItem[]): Promise<void> {
    if (items.length === 0) {
      return;
    }
    await this.appendRows("Notifications", items.map(toNotificationRow));
  }

  private async loadSnapshot(forceRefresh = false): Promise<ParsedSheetsSnapshot> {
    if (!forceRefresh) {
      const cached = this.cache.get<ParsedSheetsSnapshot>(SNAPSHOT_CACHE_KEY);
      if (cached) {
        return cached;
      }
      if (this.inFlightSnapshot) {
        return this.inFlightSnapshot;
      }
    }

    const startedGeneration = this.cacheGeneration;
    const fetchAndParse = async (): Promise<ParsedSheetsSnapshot> => {
      try {
        const ranges = SHEET_TAB_NAMES.map(sheetDataRange);
        const rawMap = await withExponentialBackoff(
          () => this.sheetsTransport.batchGetRanges(ranges),
          { timeoutRetries: SNAPSHOT_TIMEOUT_RETRIES, ...this.backoffOptions },
        );
        const snapshot = this.parseRawSnapshot(rawMap);
        // Ada penulisan sejak baca ini dimulai: hasilnya mungkin usang, jangan disimpan.
        if (startedGeneration === this.cacheGeneration) {
          this.cache.set(SNAPSHOT_CACHE_KEY, snapshot);
          this.lastGoodSnapshot = { value: snapshot, savedAt: Date.now() };
        }
        return snapshot;
      } catch (err) {
        if (
          !forceRefresh &&
          (err instanceof GoogleNetworkError ||
            err instanceof GoogleTimeoutError ||
            isTransientNetworkError(err)) &&
          this.lastGoodSnapshot &&
          Date.now() - this.lastGoodSnapshot.savedAt <= this.staleFallbackMaxAgeMs
        ) {
          return this.lastGoodSnapshot.value;
        }
        throw err;
      }
    };

    if (forceRefresh) {
      return fetchAndParse();
    }

    const promise = fetchAndParse().finally(() => {
      if (this.inFlightSnapshot === promise) {
        this.inFlightSnapshot = null;
      }
    });
    this.inFlightSnapshot = promise;
    return promise;
  }

  private parseRawSnapshot(rawMap: Record<string, string[][]>): ParsedSheetsSnapshot {
    const instrumenRows = rawMap[sheetDataRange("Instrumen")] ?? [];
    const firstInstrumen = instrumenRows[0];
    const instrumen: Instrumen = firstInstrumen
      ? {
          instrumenId: firstInstrumen[0] || DEFAULT_INSTRUMEN.instrumenId,
          nama: firstInstrumen[1] || DEFAULT_INSTRUMEN.nama,
          versi: firstInstrumen[2] || DEFAULT_INSTRUMEN.versi,
          jumlahKriteria:
            Number.parseInt(firstInstrumen[3] ?? "9", 10) || DEFAULT_INSTRUMEN.jumlahKriteria,
          simulasi: parseSheetBoolean(firstInstrumen[4] ?? "TRUE"),
        }
      : { ...DEFAULT_INSTRUMEN };

    const prodiRows = rawMap[sheetDataRange("Prodi")] ?? [];
    const prodiList: Prodi[] =
      prodiRows.length > 0
        ? prodiRows
            .filter((r) => Boolean(r[0]))
            .map((r) => {
              const rawProdiId = r[0]!;
              const rawNama = (r[2] || rawProdiId).trim();
              const officialMatch = INITIAL_PRODI_LIST.find(
                (item) => item.prodiId.toUpperCase() === rawProdiId.toUpperCase(),
              );
              const isPlaceholderName =
                /\(Sementara\)/i.test(rawNama) || /^Program Studi Uji/i.test(rawNama);
              return {
                prodiId: rawProdiId,
                kodeProdi: r[1] || officialMatch?.kodeProdi || "4",
                nama: isPlaceholderName && officialMatch ? officialMatch.nama : rawNama,
                aktif: parseSheetBoolean(r[3]),
                instrumenId: r[4] || instrumen.instrumenId,
                driveFolderId: r[5] || undefined,
              };
            })
        : INITIAL_PRODI_LIST.map((p) => ({ ...p }));

    const kriteriaRows = rawMap[sheetDataRange("Kriteria")] ?? [];
    const criteriaList: Kriteria[] =
      kriteriaRows.length > 0
        ? kriteriaRows
            .filter((r) => Boolean(r[0]))
            .map((r) => ({
              kriteriaId: r[0]!,
              instrumenId: r[1] || instrumen.instrumenId,
              nama: r[2] || r[0]!,
              urutan: Number.parseInt(r[3] ?? "1", 10) || 1,
              ikon: (r[4] as CriteriaIconName) || "book-open",
            }))
        : MOCK_KRITERIA_LIST.map((k) => ({ ...k }));

    const subkriteriaRows = rawMap[sheetDataRange("Subkriteria")] ?? [];
    const subcriteriaList: Subkriteria[] =
      subkriteriaRows.length > 0
        ? subkriteriaRows
            .filter((r) => Boolean(r[0]))
            .map((r) => ({
              subkriteriaId: r[0]!,
              kriteriaId: r[1] || "",
              nama: r[2] || r[0]!,
              urutan: Number.parseInt(r[3] ?? "1", 10) || 1,
            }))
        : MOCK_SUBKRITERIA_LIST.map((s) => ({ ...s }));

    const docRows = rawMap[sheetDataRange("Documents")] ?? [];
    const docs: Array<{ doc: Doc; sheetRowNumber: number }> = [];
    docRows.forEach((r, idx) => {
      if (!r[0]) {
        return;
      }
      docs.push({
        sheetRowNumber: idx + 2,
        doc: {
          docId: r[0],
          prodiId: r[1] || "TI",
          kriteriaId: r[2] || "K1",
          subkriteriaId: r[3] || "K1.1",
          namaDokumen: r[4] || r[0],
          status: (r[5] as DocStatus) || "BELUM_DIUNGGAH",
          versiTerkini: r[6] || "-",
          currentVersionId: r[7] || "",
          deskripsi: r[8] || "",
          diperbaruiPada: r[9] || "-",
          rowVersion: Number.parseInt(r[10] ?? "1", 10) || 1,
        },
      });
    });

    const versionRows = rawMap[sheetDataRange("Versions")] ?? [];
    const versions: DocVersion[] = [];
    const versionRowNumberById = new Map<string, number>();
    versionRows.forEach((r, idx) => {
      if (!r[0]) {
        return;
      }
      const versionId = r[0];
      versionRowNumberById.set(versionId, idx + 2);
      versions.push({
        versionId,
        docId: r[1] || "",
        nomorVersi: Number.parseInt(r[2] ?? "1", 10) || 1,
        driveFileId: r[3] || "",
        namaBerkas: r[4] || "",
        mimeType: (r[5] as AllowedMimeType) || "application/pdf",
        ukuranByte: Number.parseInt(r[6] ?? "0", 10) || 0,
        diunggahOleh: r[7] || "",
        diunggahPada: r[8] || "",
        deskripsi: r[9] || "",
        sha256: r[10] || "",
      });
    });

    const noteRows = rawMap[sheetDataRange("Notes")] ?? [];
    const notes: Note[] = noteRows
      .filter((r) => Boolean(r[0]))
      .map((r) => ({
        noteId: r[0]!,
        docId: r[1] || "",
        versionId: r[2] || "",
        penulis: r[3] || "",
        peranPenulis: (r[4] as Role) || "DEKAN",
        jenis: (r[5] as NoteKind) || "VERIFIKASI",
        isi: r[6] || "",
        dibuatPada: r[7] || "",
      }));

    const userRows = rawMap[sheetDataRange("Users")] ?? [];
    const users: UserProfile[] =
      userRows.length > 0
        ? userRows
            .filter((r) => Boolean(r[0]) && Boolean(r[1]))
            .map((r) => ({
              userId: r[0]!,
              email: r[1]!.trim().toLowerCase(),
              nama: r[2] || r[1]!,
              role: (r[3] as Role) || "OPERATOR_PRODI",
              prodiId: r[4]?.trim() ? r[4].trim() : undefined,
              aktif: parseSheetBoolean(r[5]),
            }))
        : [];

    const auditRows = rawMap[sheetDataRange("AuditLog")] ?? [];
    const auditLogs: AuditLogEntry[] = auditRows
      .filter((r) => Boolean(r[0]))
      .map((r) => ({
        logId: r[0]!,
        waktu: r[1] || "",
        userId: r[2] || "",
        aksi: r[3] || "",
        entitas: r[4] || "Documents",
        entitasId: r[5] || "",
        sebelum: r[6] || "",
        sesudah: r[7] || "",
      }));

    const notifRows = rawMap[sheetDataRange("Notifications")] ?? [];
    const notifications: Array<{ item: NotificationItem; sheetRowNumber: number }> = [];
    notifRows.forEach((r, idx) => {
      if (!r[0]) {
        return;
      }
      notifications.push({
        sheetRowNumber: idx + 2,
        item: {
          notifId: r[0],
          userId: r[1] || "",
          docId: r[2] || "",
          pesan: r[3] || "",
          dibaca: parseSheetBoolean(r[4]),
          dibuatPada: r[5] || "",
        },
      });
    });

    return {
      instrumen,
      prodiList,
      criteriaList,
      subcriteriaList,
      docs,
      versions,
      versionRowNumberById,
      notes,
      users,
      auditLogs,
      notifications,
    };
  }

  async getInstrumen(instrumenId?: string): Promise<Instrumen> {
    const snap = await this.loadSnapshot();
    if (instrumenId && instrumenId !== snap.instrumen.instrumenId) {
      return { ...snap.instrumen, instrumenId };
    }
    return { ...snap.instrumen };
  }

  async listProdi(): Promise<Prodi[]> {
    const snap = await this.loadSnapshot();
    const sheetProdiMap = new Map(snap.prodiList.map((p) => [p.prodiId.toUpperCase(), p] as const));
    if (isMysqlConfigured()) {
      const masterList = await listMasterProdi();
      return masterList.map((p) => ({
        ...p,
        driveFolderId: p.driveFolderId ?? sheetProdiMap.get(p.prodiId.toUpperCase())?.driveFolderId,
      }));
    }
    return snap.prodiList.map((p) => ({ ...p }));
  }

  async updateProdi(prodiId: string, patch: ProdiUpdateInput, by: UserProfile): Promise<Prodi> {
    const snap = await this.loadSnapshot(true);
    const index = snap.prodiList.findIndex(
      (p) => p.prodiId.toUpperCase() === prodiId.trim().toUpperCase(),
    );
    if (index < 0) {
      throw new RepositoryValidationError(`Program Studi tidak ditemukan: ${prodiId}`);
    }

    const current = snap.prodiList[index]!;
    const updated: Prodi = {
      ...current,
      nama:
        patch.nama !== undefined && patch.nama.trim().length > 0 ? patch.nama.trim() : current.nama,
      instrumenId:
        patch.instrumenId !== undefined && patch.instrumenId.trim().length > 0
          ? patch.instrumenId.trim()
          : current.instrumenId,
      aktif: patch.aktif !== undefined ? patch.aktif : current.aktif,
    };

    const sheetRowNumber = index + 2;
    const updatedRow: string[] = [
      updated.prodiId,
      updated.kodeProdi,
      updated.nama,
      formatSheetBoolean(updated.aktif),
      updated.instrumenId,
    ];

    await this.updateRanges([
      { range: `Prodi!A${sheetRowNumber}:E${sheetRowNumber}`, values: [updatedRow] },
    ]);

    const nowIso = new Date().toISOString();
    const auditRow: string[] = [
      `LOG-${crypto.randomUUID()}`,
      nowIso,
      by.userId,
      "UBAH_PRODI",
      "Prodi",
      updated.prodiId,
      `${current.nama} (aktif=${current.aktif}, instrumen=${current.instrumenId})`,
      `${updated.nama} (aktif=${updated.aktif}, instrumen=${updated.instrumenId})`,
    ];
    await this.appendRows("AuditLog", [auditRow]);
    return { ...updated };
  }

  async listCriteria(prodiId: string): Promise<Kriteria[]> {
    const [snap, prodiList] = await Promise.all([this.loadSnapshot(), this.listProdi()]);
    const prodi = prodiList.find((p) => p.prodiId.toUpperCase() === prodiId.toUpperCase());
    if (!prodi || !prodi.aktif) {
      return [];
    }
    if (isMysqlConfigured()) {
      const masterCriteria = await listMasterCriteria(false);
      if (masterCriteria.length > 0) {
        return masterCriteria.map((k) => ({ ...k }));
      }
    }
    return snap.criteriaList.map((k) => ({ ...k }));
  }

  async listSubcriteria(kriteriaId?: string, prodiId?: string): Promise<Subkriteria[]> {
    if (prodiId && isMysqlConfigured()) {
      const sections = await listProdiSections(prodiId, false, kriteriaId);
      return sections.map((s) => ({
        subkriteriaId: s.subkriteriaId,
        kriteriaId: s.kriteriaId,
        nama: s.nama,
        urutan: s.urutan,
      }));
    }

    const snap = await this.loadSnapshot();
    const filtered = kriteriaId
      ? snap.subcriteriaList.filter((s) => s.kriteriaId.toUpperCase() === kriteriaId.toUpperCase())
      : snap.subcriteriaList;
    return filtered.map((s) => ({ ...s }));
  }

  async listDocuments(q: DocumentListQuery): Promise<Page<Doc>> {
    const snap = await this.loadSnapshot();
    const allDocs = snap.docs.map((entry) => entry.doc);

    const searchNormalized = q.search?.trim().toLowerCase() ?? "";
    const filtered = allDocs.filter((doc) => {
      if (doc.prodiId.toUpperCase() !== q.prodiId.toUpperCase()) {
        return false;
      }
      if (q.kriteriaId && doc.kriteriaId.toUpperCase() !== q.kriteriaId.toUpperCase()) {
        return false;
      }
      if (q.subkriteriaId && doc.subkriteriaId.toUpperCase() !== q.subkriteriaId.toUpperCase()) {
        return false;
      }
      if (q.status && doc.status !== q.status) {
        return false;
      }
      if (searchNormalized.length > 0) {
        const hay =
          `${doc.docId} ${doc.namaDokumen} ${doc.subkriteriaId} ${doc.kriteriaId}`.toLowerCase();
        if (!hay.includes(searchNormalized)) {
          return false;
        }
      }
      return true;
    });

    const pageSize = q.pageSize && q.pageSize > 0 ? q.pageSize : 25;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, q.page ?? 1), totalPages);
    const startIndex = (page - 1) * pageSize;
    const items = filtered.slice(startIndex, startIndex + pageSize).map((item) => ({ ...item }));

    return { items, total, page, pageSize, totalPages };
  }

  async getDocument(docId: string): Promise<DocDetail | null> {
    const snap = await this.loadSnapshot();
    const normalizedId = docId.trim().toUpperCase();
    const docEntry = snap.docs.find((entry) => entry.doc.docId.toUpperCase() === normalizedId);
    if (!docEntry) {
      return null;
    }

    const { doc } = docEntry;
    const [prodiList, criteriaForProdi, subcriteriaForDoc] = await Promise.all([
      this.listProdi(),
      this.listCriteria(doc.prodiId),
      this.listSubcriteria(doc.kriteriaId, doc.prodiId),
    ]);
    const prodi =
      prodiList.find((p) => p.prodiId.toUpperCase() === doc.prodiId.toUpperCase()) ??
      snap.prodiList.find((p) => p.prodiId === doc.prodiId) ??
      snap.prodiList[0]!;
    const kriteria =
      criteriaForProdi.find((k) => k.kriteriaId.toUpperCase() === doc.kriteriaId.toUpperCase()) ??
      snap.criteriaList.find((k) => k.kriteriaId === doc.kriteriaId) ??
      snap.criteriaList[0]!;
    const subkriteria =
      subcriteriaForDoc.find(
        (s) => s.subkriteriaId.toUpperCase() === doc.subkriteriaId.toUpperCase(),
      ) ??
      snap.subcriteriaList.find((s) => s.subkriteriaId === doc.subkriteriaId) ??
      snap.subcriteriaList[0]!;

    const versions = snap.versions
      .filter((v) => v.docId === doc.docId)
      .sort((a, b) => a.nomorVersi - b.nomorVersi)
      .map((v) => ({ ...v }));

    const notes = snap.notes.filter((n) => n.docId === doc.docId).map((n) => ({ ...n }));

    const effectiveVersionId =
      doc.currentVersionId ||
      (versions.length > 0 ? (versions[versions.length - 1]?.versionId ?? "") : "");
    const verifications = effectiveVersionId
      ? selectEffectiveVotes(doc, await getVotesForVersion(doc.docId, effectiveVersionId))
      : [];

    return {
      doc: { ...doc },
      prodi: { ...prodi },
      kriteria: { ...kriteria },
      subkriteria: { ...subkriteria },
      versions,
      notes,
      verifications,
    };
  }

  createDocument(input: CreateDocumentInput, by: UserProfile): Promise<Doc> {
    return withDocumentCreation(input.prodiId, () => this.saveNewDocument(input, by));
  }

  private async saveNewDocument(input: CreateDocumentInput, by: UserProfile): Promise<Doc> {
    const snap = await this.loadSnapshot(true);
    const prodiList = await this.listProdi();
    const prodi = prodiList.find(
      (p) => p.prodiId.toUpperCase() === input.prodiId.trim().toUpperCase(),
    );
    if (!prodi || !prodi.aktif) {
      throw new RepositoryValidationError(
        `Program Studi tidak ditemukan atau belum aktif: ${input.prodiId}`,
      );
    }

    const criteriaList = await this.listCriteria(prodi.prodiId);
    const kriteria = criteriaList.find(
      (k) => k.kriteriaId.toUpperCase() === input.kriteriaId.trim().toUpperCase(),
    );
    if (!kriteria) {
      throw new RepositoryValidationError(`Kriteria tidak valid: ${input.kriteriaId}`);
    }

    const subcriteriaList = await this.listSubcriteria(kriteria.kriteriaId, prodi.prodiId);
    const subkriteria = subcriteriaList.find(
      (s) =>
        s.subkriteriaId.toUpperCase() === input.subkriteriaId.trim().toUpperCase() &&
        s.kriteriaId.toUpperCase() === kriteria.kriteriaId.toUpperCase(),
    );
    if (!subkriteria) {
      throw new RepositoryValidationError(
        `Subkriteria tidak valid untuk kriteria ${kriteria.kriteriaId}: ${input.subkriteriaId}`,
      );
    }

    const trimmedName = input.namaDokumen.trim();
    if (trimmedName.length < 3) {
      throw new RepositoryValidationError("Nama dokumen minimal 3 karakter.");
    }

    const docId = buildNextDocumentId(prodi.prodiId, [
      ...snap.docs.map((entry) => entry.doc.docId),
      ...snap.versions.map((version) => version.docId),
      ...snap.notes.map((note) => note.docId),
      ...snap.auditLogs.map((log) => log.entitasId),
    ]);
    const nowIso = new Date().toISOString();

    const newDoc: Doc = {
      docId,
      prodiId: prodi.prodiId,
      kriteriaId: kriteria.kriteriaId,
      subkriteriaId: subkriteria.subkriteriaId,
      namaDokumen: trimmedName,
      status: "BELUM_DIUNGGAH",
      versiTerkini: "-",
      currentVersionId: "",
      deskripsi: input.deskripsi?.trim() || `Kebutuhan bukti ${trimmedName}.`,
      diperbaruiPada: "-",
      rowVersion: 1,
    };

    const docRow: string[] = [
      newDoc.docId,
      newDoc.prodiId,
      newDoc.kriteriaId,
      newDoc.subkriteriaId,
      newDoc.namaDokumen,
      newDoc.status,
      newDoc.versiTerkini,
      newDoc.currentVersionId,
      newDoc.deskripsi,
      newDoc.diperbaruiPada,
      String(newDoc.rowVersion),
    ];

    const auditRow: string[] = [
      `LOG-${crypto.randomUUID()}`,
      nowIso,
      by.userId,
      "TAMBAH_DOKUMEN",
      "Documents",
      newDoc.docId,
      "BELUM_ADA",
      `BELUM_DIUNGGAH (${newDoc.namaDokumen})`,
    ];

    await this.appendRows("Documents", [docRow]);
    await this.appendRows("AuditLog", [auditRow]);
    return newDoc;
  }

  createVersion(
    docId: string,
    file: UploadedFile,
    by: UserProfile,
    expectedRowVersion: number,
    replyNote?: string,
  ): Promise<Doc> {
    return withVerificationWrite(docId, () =>
      this.saveUploadedVersion(docId, file, by, expectedRowVersion, replyNote),
    );
  }

  private async saveUploadedVersion(
    docId: string,
    file: UploadedFile,
    by: UserProfile,
    expectedRowVersion: number,
    replyNote?: string,
  ): Promise<Doc> {
    const snap = await this.loadSnapshot(true);
    const normalizedId = docId.trim().toUpperCase();
    const docEntry = snap.docs.find((entry) => entry.doc.docId.toUpperCase() === normalizedId);
    if (!docEntry) {
      throw new Error(`Dokumen ${docId} tidak ditemukan.`);
    }

    const current = docEntry.doc;
    if (current.rowVersion !== expectedRowVersion) {
      throw new RepositoryConflictError(current.docId, expectedRowVersion, current.rowVersion);
    }

    const uploadTransition = validateUploadTransition(current.status, by.role);
    if (!uploadTransition.valid || !uploadTransition.nextStatus) {
      throw new RepositoryValidationError(uploadTransition.error ?? "Transisi unggahan tidak sah.");
    }

    const maxBytes = this.config.uploadMaxMb * 1024 * 1024;
    const fileValidation = validateUploadedFileInput({
      namaBerkas: file.namaBerkas,
      mimeType: file.mimeType,
      ukuranByte: file.ukuranByte,
    });
    if (!fileValidation.valid) {
      throw new RepositoryValidationError(fileValidation.error ?? "Berkas tidak valid.");
    }
    if (file.ukuranByte > maxBytes) {
      throw new RepositoryValidationError(
        `Ukuran berkas melampaui batas maksimum konfigurasi (${this.config.uploadMaxMb} MB).`,
      );
    }

    const existingVersions = snap.versions.filter((v) => v.docId === current.docId);
    const nextVersionNumber = existingVersions.length + 1;
    const versionId = `${current.docId}-v${nextVersionNumber}`;
    const nowIso = new Date().toISOString();

    const kriteria = snap.criteriaList.find((k) => k.kriteriaId === current.kriteriaId);
    const subkriteria = snap.subcriteriaList.find((s) => s.subkriteriaId === current.subkriteriaId);

    const prodiFolderLabel = `Prodi ${current.prodiId}`;
    const kriteriaFolderLabel = kriteria
      ? `${kriteria.kriteriaId} ${kriteria.nama}`
      : current.kriteriaId;
    const subkriteriaFolderLabel = subkriteria
      ? `${subkriteria.subkriteriaId} ${subkriteria.nama}`
      : current.subkriteriaId;

    const updatedDoc: Doc = {
      ...current,
      status: uploadTransition.nextStatus,
      versiTerkini: `v${nextVersionNumber}`,
      currentVersionId: versionId,
      deskripsi: file.deskripsi || current.deskripsi,
      diperbaruiPada: nowIso,
      rowVersion: current.rowVersion + 1,
    };

    const prodiList = isMysqlConfigured() ? await listMasterProdi() : snap.prodiList;
    const prodiName = prodiList.find((prodi) => prodi.prodiId === current.prodiId)?.nama;
    const notifications = await buildUploadNotifications(
      updatedDoc,
      prodiName ?? current.prodiId,
      snap.users,
    );
    const existingNotificationIds = new Set(snap.notifications.map(({ item }) => item.notifId));
    const notificationRows = notifications
      .filter((item) => !existingNotificationIds.has(item.notifId))
      .map(toNotificationRow);

    const rawBytes =
      file.contentBytes ??
      new Uint8Array(
        Buffer.from(`%PDF-1.4\n% SIMDAK FDDBW ${versionId} (${file.ukuranByte} bytes)\n`, "utf8"),
      );

    // Nomor versi dapat terpakai ulang setelah berkas dihapus; versi baru harus mulai tanpa suara.
    await clearVotesForVersion(current.docId, versionId);

    // Unggah berkas ke folder subkriteria di Google Drive (resumable upload)
    const driveUpload = await this.driveService.uploadVersionResumable({
      prodiFolderLabel,
      kriteriaFolderLabel,
      subkriteriaFolderLabel,
      docId: current.docId,
      nomorVersi: nextVersionNumber,
      namaDokumenOrBerkas: file.namaBerkas || current.namaDokumen,
      mimeType: file.mimeType,
      content: rawBytes,
      description: file.deskripsi || current.deskripsi,
    });

    const newVersionRow: string[] = [
      versionId,
      current.docId,
      String(nextVersionNumber),
      driveUpload.driveFileId,
      driveUpload.standardizedFileName,
      file.mimeType,
      String(file.ukuranByte),
      by.nama,
      nowIso,
      file.deskripsi || current.deskripsi,
      file.sha256 ?? driveUpload.sha256,
    ];

    const updatedDocRow: string[] = [
      updatedDoc.docId,
      updatedDoc.prodiId,
      updatedDoc.kriteriaId,
      updatedDoc.subkriteriaId,
      updatedDoc.namaDokumen,
      updatedDoc.status,
      updatedDoc.versiTerkini,
      updatedDoc.currentVersionId,
      updatedDoc.deskripsi,
      updatedDoc.diperbaruiPada,
      String(updatedDoc.rowVersion),
    ];

    const auditAction = current.status === "BELUM_DIUNGGAH" ? "UNGGAH_BERKAS" : "UNGGAH_VERSI_BARU";
    const auditRow: string[] = [
      `LOG-${crypto.randomUUID()}`,
      nowIso,
      by.userId,
      auditAction,
      "Documents",
      current.docId,
      `${current.status} (${current.versiTerkini})`,
      `${updatedDoc.status} (${updatedDoc.versiTerkini})`,
    ];

    // Catat versi berkas di Google Sheets; bila gagal setelah unggah Drive, tandai berkas yatim
    try {
      const docRange = `Documents!A${docEntry.sheetRowNumber}:K${docEntry.sheetRowNumber}`;
      await this.updateRanges([{ range: docRange, values: [updatedDocRow] }]);

      await this.appendRows("Versions", [newVersionRow]);

      const trimmedReply = replyNote?.trim() ?? "";
      if (trimmedReply.length > 0) {
        const replyRow: string[] = [
          `NOTE-${crypto.randomUUID()}`,
          current.docId,
          versionId,
          by.nama,
          by.role,
          "BALASAN_REVISI",
          trimmedReply,
          nowIso,
        ];
        await this.appendRows("Notes", [replyRow]);
      }

      await this.appendRows("AuditLog", [auditRow]);
      await recordUploadHistory({
        docId: current.docId,
        prodiId: current.prodiId,
        kriteriaId: current.kriteriaId,
        versionId,
        nomorVersi: nextVersionNumber,
        userId: by.userId,
        userNama: by.nama,
        userRole: by.role,
        namaBerkas: driveUpload.standardizedFileName,
        ukuranByte: file.ukuranByte,
        mimeType: file.mimeType,
        driveFileId: driveUpload.driveFileId,
        waktu: nowIso,
      });
      if (notificationRows.length > 0) {
        await this.appendRows("Notifications", notificationRows);
      }
    } catch (sheetErr) {
      this.orphanFiles.push({
        driveFileId: driveUpload.driveFileId,
        docId: current.docId,
        versionId,
        occurredAt: nowIso,
        reason:
          sheetErr instanceof Error
            ? sheetErr.message
            : "Kegagalan penulisan Google Sheets pasca-unggah Drive.",
      });
      throw sheetErr;
    }
    return { ...updatedDoc };
  }

  transition(
    docId: string,
    action: StatusAction,
    by: UserProfile,
    note: string | undefined,
    expectedRowVersion: number,
  ): Promise<VerifiedDoc> {
    return withVerificationWrite(docId, () =>
      this.saveVerificationDecision(docId, action, by, note, expectedRowVersion),
    );
  }

  private async saveVerificationDecision(
    docId: string,
    action: StatusAction,
    by: UserProfile,
    note: string | undefined,
    expectedRowVersion: number,
  ): Promise<VerifiedDoc> {
    const snap = await this.loadSnapshot(true);
    const normalizedId = docId.trim().toUpperCase();
    const docEntry = snap.docs.find((entry) => entry.doc.docId.toUpperCase() === normalizedId);
    if (!docEntry) {
      throw new Error(`Dokumen ${docId} tidak ditemukan.`);
    }

    const current = docEntry.doc;
    const accounts = await listNotificationAccounts(snap.users);
    if (current.rowVersion !== expectedRowVersion) {
      const unrecordedVote = await findUnrecordedVote({
        doc: current,
        action,
        by,
        expectedRowVersion,
      });
      if (!unrecordedVote) {
        throw new RepositoryConflictError(current.docId, expectedRowVersion, current.rowVersion);
      }
      return this.recordDecision({ doc: current, action, vote: unrecordedVote, by, accounts });
    }

    const nowIso = new Date().toISOString();
    const voteOutcome = await applyTwoSidedVerificationVote({
      doc: current,
      action,
      by,
      note,
      waktu: nowIso,
    });
    if (!voteOutcome.ok) {
      throw new RepositoryValidationError(voteOutcome.error);
    }
    const { vote } = voteOutcome;

    const updatedDoc: Doc = {
      ...current,
      status: voteOutcome.nextStatus,
      diperbaruiPada: nowIso,
      rowVersion: current.rowVersion + 1,
    };

    const updatedDocRow: string[] = [
      updatedDoc.docId,
      updatedDoc.prodiId,
      updatedDoc.kriteriaId,
      updatedDoc.subkriteriaId,
      updatedDoc.namaDokumen,
      updatedDoc.status,
      updatedDoc.versiTerkini,
      updatedDoc.currentVersionId,
      updatedDoc.deskripsi,
      updatedDoc.diperbaruiPada,
      String(updatedDoc.rowVersion),
    ];

    const docRange = `Documents!A${docEntry.sheetRowNumber}:K${docEntry.sheetRowNumber}`;
    try {
      await this.writeDocumentRows(
        [{ range: docRange, values: [updatedDocRow] }],
        (saved) => hasSavedDocument(saved, updatedDoc),
        UNCONFIRMED_DECISION_MESSAGE,
      );
    } catch (err) {
      // Hasil belum pasti: suara dibiarkan karena baru berlaku bila barisnya ternyata tertulis.
      if (!(err instanceof RepositoryWriteError)) {
        // Bila pembatalan ini juga gagal, suara tetap tidak berlaku dan dibuang pada percobaan ulang.
        await clearVotesForVersion(vote.docId, vote.versionId, vote.sisi).catch(() => undefined);
      }
      throw err;
    }

    return this.recordDecision({ doc: updatedDoc, action, vote, by, accounts });
  }

  /**
   * Mencatat catatan, log, notifikasi, dan riwayat setelah status tersimpan. Kegagalan di sini tidak
   * membatalkan keputusan; bagian yang gagal dikembalikan lewat `failedFollowUps`.
   */
  private async recordDecision(params: {
    doc: Doc;
    action: StatusAction;
    vote: VerificationVote;
    by: UserProfile;
    accounts: readonly UserProfile[];
  }): Promise<VerifiedDoc> {
    const { doc, action, vote, by, accounts } = params;
    const waktu = vote.diperbaruiPada;
    const noteId = `NOTE-${crypto.randomUUID()}`;
    const logId = `LOG-${crypto.randomUUID()}`;
    const statusBefore: DocStatus = "MENUNGGU_VERIFIKASI";
    const notifications = buildVerificationNotifications({
      doc,
      sisi: vote.sisi,
      by,
      note: vote.catatan,
      accounts,
    });

    const steps: FollowUpStep[] = [
      {
        part: "log",
        write: () =>
          this.appendRows("AuditLog", [
            [
              logId,
              waktu,
              by.userId,
              `${action}_${vote.sisi}`,
              "Documents",
              doc.docId,
              statusBefore,
              doc.status,
            ],
          ]),
        isSaved: (snap) => snap.auditLogs.some((log) => log.logId === logId),
      },
      {
        part: "notifikasi",
        write: () => this.appendNotifications(notifications),
        isSaved: (snap) =>
          notifications.every(({ notifId }) =>
            snap.notifications.some(({ item }) => item.notifId === notifId),
          ),
      },
    ];
    if (vote.catatan) {
      steps.unshift({
        part: "catatan",
        write: () =>
          this.appendRows("Notes", [
            [
              noteId,
              doc.docId,
              vote.versionId,
              by.nama,
              by.role,
              "VERIFIKASI",
              vote.catatan,
              waktu,
            ],
          ]),
        isSaved: (snap) => snap.notes.some((note) => note.noteId === noteId),
      });
    }

    const results = await Promise.allSettled(steps.map((step) => step.write()));
    const unconfirmedSteps = steps.filter((_, index) => results[index]?.status === "rejected");
    const failedFollowUps: VerificationFollowUp[] = [];
    if (unconfirmedSteps.length > 0) {
      const saved = await this.loadSnapshot(true).catch(() => null);
      failedFollowUps.push(
        ...unconfirmedSteps
          .filter((step) => !saved || !step.isSaved(saved))
          .map((step) => step.part),
      );
    }

    // Riwayat dicatat terakhir: keberadaannya menandai bahwa keputusan ini selesai diproses.
    try {
      await recordVoteHistory(doc, vote);
    } catch {
      failedFollowUps.push("riwayat");
    }

    return failedFollowUps.length > 0 ? { ...doc, failedFollowUps } : { ...doc };
  }

  resetDocumentVerification(
    docId: string,
    by: UserProfile,
    side?: VerificationSide,
    reason?: string,
  ): Promise<Doc> {
    return withVerificationWrite(docId, () => this.resetVerification(docId, by, side, reason));
  }

  private async resetVerification(
    docId: string,
    by: UserProfile,
    side?: VerificationSide,
    reason?: string,
  ): Promise<Doc> {
    assertAuthorized(by, "DELETE_DOCUMENT_OR_VERIFICATION");
    const noteText = reason?.trim();
    if (!noteText) {
      throw new RepositoryValidationError("Alasan pengaturan ulang verifikasi wajib diisi.");
    }

    const snap = await this.loadSnapshot(true);
    const normalizedId = docId.trim().toUpperCase();
    const docEntry = snap.docs.find((entry) => entry.doc.docId.toUpperCase() === normalizedId);
    if (!docEntry) {
      throw new RepositoryValidationError(`Dokumen ${docId} tidak ditemukan.`);
    }

    const current = docEntry.doc;
    const versions = snap.versions
      .filter((v) => v.docId === current.docId)
      .sort((a, b) => a.nomorVersi - b.nomorVersi);
    const targetVersionId =
      current.currentVersionId ||
      (versions.length > 0 ? (versions[versions.length - 1]?.versionId ?? "") : "");

    if (!targetVersionId || current.status === "BELUM_DIUNGGAH") {
      throw new RepositoryValidationError(
        "Dokumen belum memiliki berkas terunggah untuk direset verifikasinya.",
      );
    }

    const currentVotes = await discardDormantVotes(current, targetVersionId);
    const remainingVotes = side ? currentVotes.filter((vote) => vote.sisi !== side) : [];
    const nextStatus = computeStatusFromVotes(remainingVotes);
    const nowIso = new Date().toISOString();

    const updatedDoc: Doc = {
      ...current,
      status: nextStatus,
      diperbaruiPada: nowIso,
      rowVersion: current.rowVersion + 1,
    };

    const updatedDocRow: string[] = [
      updatedDoc.docId,
      updatedDoc.prodiId,
      updatedDoc.kriteriaId,
      updatedDoc.subkriteriaId,
      updatedDoc.namaDokumen,
      updatedDoc.status,
      updatedDoc.versiTerkini,
      updatedDoc.currentVersionId,
      updatedDoc.deskripsi,
      updatedDoc.diperbaruiPada,
      String(updatedDoc.rowVersion),
    ];

    const docRange = `Documents!A${docEntry.sheetRowNumber}:K${docEntry.sheetRowNumber}`;
    await this.writeDocumentRows(
      [{ range: docRange, values: [updatedDocRow] }],
      (saved) => hasSavedDocument(saved, updatedDoc),
      UNCONFIRMED_ADMIN_MESSAGE,
    );

    // Suara baru dihapus setelah status tersimpan, supaya kegagalan menulis tidak menghilangkannya.
    const auditRow: string[] = [
      `LOG-${crypto.randomUUID()}`,
      nowIso,
      by.userId,
      "HAPUS_VERIFIKASI",
      "Verifikasi",
      current.docId,
      current.status,
      updatedDoc.status,
    ];
    await completeAfterSave(PARTIAL_RESET_MESSAGE, [
      () => clearVotesForVersion(current.docId, targetVersionId, side),
      () =>
        recordVerificationHistory({
          docId: current.docId,
          prodiId: current.prodiId,
          versionId: targetVersionId,
          sisi: side ?? "SEMUA",
          userId: by.userId,
          userNama: by.nama,
          userRole: by.role,
          keputusan: "RESET_ADMIN",
          catatan: noteText,
          waktu: nowIso,
        }),
      () => this.appendRows("AuditLog", [auditRow]),
    ]);

    return { ...updatedDoc };
  }

  deleteDocumentOrFile(
    docId: string,
    mode: "file" | "document",
    by: UserProfile,
    reason?: string,
    expectedRowVersion?: number,
  ): Promise<{ deleted: boolean; doc: Doc | null }> {
    return withVerificationWrite(docId, () =>
      this.removeDocumentOrFile(docId, mode, by, reason, expectedRowVersion),
    );
  }

  private async removeDocumentOrFile(
    docId: string,
    mode: "file" | "document",
    by: UserProfile,
    reason?: string,
    expectedRowVersion?: number,
  ): Promise<{ deleted: boolean; doc: Doc | null }> {
    assertAuthorized(by, "DELETE_DOCUMENT_OR_VERIFICATION");

    const snap = await this.loadSnapshot(true);
    const normalizedId = docId.trim().toUpperCase();
    const docEntry = snap.docs.find((entry) => entry.doc.docId.toUpperCase() === normalizedId);
    if (!docEntry) {
      throw new RepositoryValidationError(`Dokumen ${docId} tidak ditemukan.`);
    }

    const current = docEntry.doc;
    const nowIso = new Date().toISOString();
    const docRange = `Documents!A${docEntry.sheetRowNumber}:K${docEntry.sheetRowNumber}`;

    if (mode === "document") {
      const emptyRow = new Array<string>(11).fill("");
      await this.writeDocumentRows(
        [{ range: docRange, values: [emptyRow] }],
        (saved) => !saved.docs.some(({ doc }) => doc.docId === current.docId),
        UNCONFIRMED_ADMIN_MESSAGE,
      );

      const auditRow: string[] = [
        `LOG-${crypto.randomUUID()}`,
        nowIso,
        by.userId,
        "HAPUS_DOKUMEN",
        "Documents",
        current.docId,
        `${current.status} (${current.versiTerkini})`,
        reason?.trim() ? `DIHAPUS (${reason.trim()})` : "DIHAPUS",
      ];
      await completeAfterSave(PARTIAL_DOCUMENT_DELETE_MESSAGE, [
        () => clearVotesForVersion(current.docId, current.currentVersionId),
        () => this.appendRows("AuditLog", [auditRow]),
      ]);
      return { deleted: true, doc: null };
    }

    if (expectedRowVersion !== undefined && expectedRowVersion !== current.rowVersion) {
      throw new RepositoryConflictError(current.docId, expectedRowVersion, current.rowVersion);
    }
    const versions = snap.versions
      .filter((v) => v.docId === current.docId)
      .sort((a, b) => a.nomorVersi - b.nomorVersi);
    if (versions.length === 0) {
      throw new RepositoryValidationError("Dokumen belum memiliki berkas versi untuk dihapus.");
    }

    const removed = versions.pop()!;
    const prevVersion = versions[versions.length - 1];
    let updatedDoc: Doc;
    if (prevVersion) {
      const prevVotes = await getVotesForVersion(current.docId, prevVersion.versionId);
      updatedDoc = {
        ...current,
        status: computeStatusFromVotes(prevVotes),
        versiTerkini: `v${prevVersion.nomorVersi}`,
        currentVersionId: prevVersion.versionId,
        diperbaruiPada: prevVersion.diunggahPada,
        rowVersion: current.rowVersion + 1,
      };
    } else {
      updatedDoc = {
        ...current,
        status: "BELUM_DIUNGGAH",
        versiTerkini: "-",
        currentVersionId: "",
        diperbaruiPada: "-",
        rowVersion: current.rowVersion + 1,
      };
    }

    const updatedDocRow: string[] = [
      updatedDoc.docId,
      updatedDoc.prodiId,
      updatedDoc.kriteriaId,
      updatedDoc.subkriteriaId,
      updatedDoc.namaDokumen,
      updatedDoc.status,
      updatedDoc.versiTerkini,
      updatedDoc.currentVersionId,
      updatedDoc.deskripsi,
      updatedDoc.diperbaruiPada,
      String(updatedDoc.rowVersion),
    ];

    const batchRanges: SheetRangeValues[] = [{ range: docRange, values: [updatedDocRow] }];
    const removedRowNumber = snap.versionRowNumberById.get(removed.versionId);
    if (removedRowNumber) {
      batchRanges.push({
        range: `Versions!A${removedRowNumber}:K${removedRowNumber}`,
        values: [new Array<string>(11).fill("")],
      });
    }

    await this.writeDocumentRows(
      batchRanges,
      (saved) => hasSavedDocument(saved, updatedDoc),
      UNCONFIRMED_ADMIN_MESSAGE,
    );

    const auditRow: string[] = [
      `LOG-${crypto.randomUUID()}`,
      nowIso,
      by.userId,
      "HAPUS_BERKAS",
      "Versions",
      current.docId,
      `${current.status} (${removed.versionId})`,
      `${updatedDoc.status} (${updatedDoc.versiTerkini})`,
    ];
    // Suara baru dihapus setelah berkas terhapus, supaya kegagalan menulis tidak menghilangkannya.
    await completeAfterSave(PARTIAL_FILE_DELETE_MESSAGE, [
      () => clearVotesForVersion(current.docId, removed.versionId),
      () => this.appendRows("AuditLog", [auditRow]),
    ]);
    return { deleted: true, doc: { ...updatedDoc } };
  }

  async addNote(docId: string, note: NewNote, by: UserProfile): Promise<Note> {
    const snap = await this.loadSnapshot(true);
    const normalizedId = docId.trim().toUpperCase();
    const docEntry = snap.docs.find((entry) => entry.doc.docId.toUpperCase() === normalizedId);
    if (!docEntry) {
      throw new Error(`Dokumen ${docId} tidak ditemukan.`);
    }

    const trimmed = note.isi.trim();
    if (trimmed.length === 0) {
      throw new RepositoryValidationError("Isi catatan tidak boleh kosong.");
    }

    const current = docEntry.doc;
    const nowIso = new Date().toISOString();
    const created: Note = {
      noteId: `NOTE-${crypto.randomUUID()}`,
      docId: current.docId,
      versionId: note.versionId ?? (current.currentVersionId || `${current.docId}-v1`),
      penulis: by.nama,
      peranPenulis: by.role,
      jenis: note.jenis,
      isi: trimmed,
      dibuatPada: nowIso,
    };

    const noteRow: string[] = [
      created.noteId,
      created.docId,
      created.versionId,
      created.penulis,
      created.peranPenulis,
      created.jenis,
      created.isi,
      created.dibuatPada,
    ];

    const auditRow: string[] = [
      `LOG-${crypto.randomUUID()}`,
      nowIso,
      by.userId,
      `TAMBAH_CATATAN_${note.jenis}`,
      "Notes",
      current.docId,
      "-",
      trimmed.slice(0, 80),
    ];

    const notifications = buildNoteNotifications({
      doc: current,
      note: created,
      by,
      accounts: await listNotificationAccounts(snap.users),
    });

    await this.appendRows("Notes", [noteRow]);
    await this.appendRows("AuditLog", [auditRow]);
    await this.appendNotifications(notifications);
    return { ...created };
  }

  async stats(scope: { prodiId?: string; kriteriaId?: string }): Promise<Stats> {
    const snap = await this.loadSnapshot();
    const docs = snap.docs.map((entry) => entry.doc);
    const scopedDocs = filterDocsByScope(docs, scope);
    return calculateStats(scopedDocs);
  }

  async listCriteriaStats(prodiId: string): Promise<CriterionStats[]> {
    const [snap, prodiList, criteriaList] = await Promise.all([
      this.loadSnapshot(),
      this.listProdi(),
      this.listCriteria(prodiId),
    ]);
    const prodi = prodiList.find((p) => p.prodiId.toUpperCase() === prodiId.toUpperCase());
    if (!prodi || !prodi.aktif || criteriaList.length === 0) {
      return [];
    }
    const docs = snap.docs.map((entry) => entry.doc);
    const prodiDocs = filterDocsByScope(docs, { prodiId: prodi.prodiId });
    return calculateCriteriaStats(criteriaList, prodiDocs);
  }

  async listRecentDocuments(prodiId: string, limit = 5): Promise<Doc[]> {
    const snap = await this.loadSnapshot();
    const docs = snap.docs.map((entry) => entry.doc);
    const prodiDocs = filterDocsByScope(docs, { prodiId }).filter(
      (d) => d.status !== "BELUM_DIUNGGAH",
    );
    return prodiDocs
      .sort(compareDocsByLatestUpdate)
      .slice(0, limit)
      .map((item) => ({ ...item }));
  }

  async listRecentActivity(prodiId: string, limit = 10): Promise<AuditLogEntry[]> {
    const snap = await this.loadSnapshot();
    const prefix = `DOC-${prodiId.toUpperCase()}-`;
    return sortAuditLogsNewestFirst(
      snap.auditLogs.filter((entry) => entry.entitasId.startsWith(prefix)),
    )
      .slice(0, limit)
      .map((entry) => ({ ...entry }));
  }

  async listAuditLogs(limit = 50): Promise<AuditLogEntry[]> {
    const snap = await this.loadSnapshot();
    return sortAuditLogsNewestFirst(snap.auditLogs)
      .slice(0, limit)
      .map((entry) => ({ ...entry }));
  }

  async recordAuditLog(entry: Omit<AuditLogEntry, "logId" | "waktu">): Promise<void> {
    const auditRow: string[] = [
      `LOG-${crypto.randomUUID()}`,
      new Date().toISOString(),
      entry.userId,
      entry.aksi,
      entry.entitas,
      entry.entitasId,
      entry.sebelum,
      entry.sesudah,
    ];
    await this.appendRows("AuditLog", [auditRow]);
  }

  async listNotifications(userId: string): Promise<NotificationItem[]> {
    const snap = await this.loadSnapshot();
    return snap.notifications
      .map((n) => n.item)
      .filter((item) => item.userId === userId)
      .sort((a, b) => b.dibuatPada.localeCompare(a.dibuatPada))
      .map((item) => ({ ...item }));
  }

  async markNotificationsRead(userId: string): Promise<void> {
    const snap = await this.loadSnapshot(true);
    const updates: SheetRangeValues[] = [];

    for (const entry of snap.notifications) {
      if (entry.item.userId === userId && !entry.item.dibaca) {
        const updatedRow = toNotificationRow({ ...entry.item, dibaca: true });
        updates.push({
          range: `Notifications!A${entry.sheetRowNumber}:F${entry.sheetRowNumber}`,
          values: [updatedRow],
        });
      }
    }

    if (updates.length > 0) {
      await this.updateRanges(updates);
    }
  }

  async exportBackupData(): Promise<RepositoryBackupData> {
    const snap = await this.loadSnapshot(true);
    return {
      docs: snap.docs.map(({ doc }) => ({ ...doc })),
      versions: snap.versions.map((version) => ({ ...version })),
      notes: snap.notes.map((note) => ({ ...note })),
      users: snap.users.map((user) => ({ ...user })),
      auditLogs: snap.auditLogs.map((log) => ({ ...log })),
      notifications: snap.notifications.map(({ item }) => ({ ...item })),
    };
  }

  async findUserByEmail(email: string): Promise<UserProfile | null> {
    const snap = await this.loadSnapshot();
    const normalized = email.trim().toLowerCase();
    const accounts = snap.users.length > 0 ? snap.users : Object.values(DEMO_USERS);
    const found = accounts.find((u) => u.email.toLowerCase() === normalized);
    return found ? { ...found } : null;
  }

  async downloadVersionFile(
    docId: string,
    versionNumber?: number,
  ): Promise<{ version: DocVersion; content: Uint8Array } | null> {
    const detail = await this.getDocument(docId);
    if (!detail || detail.versions.length === 0) {
      return null;
    }

    const targetVersion =
      versionNumber !== undefined
        ? detail.versions.find((v) => v.nomorVersi === versionNumber)
        : detail.versions[detail.versions.length - 1];

    if (!targetVersion) {
      return null;
    }

    const downloaded = await this.driveService.downloadFile(targetVersion.driveFileId);
    return {
      version: targetVersion,
      content: downloaded.content,
    };
  }
}
