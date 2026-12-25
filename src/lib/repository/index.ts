import { GoogleDocumentRepository } from "./google-repository";
import { MockDocumentRepository } from "./mock/mock-repository";
import {
  getEffectiveGoogleConfigSync,
  getSettingsRevision,
} from "@/features/settings/settings-store";
import type {
  AuditLogEntry,
  CriterionStats,
  Doc,
  DocDetail,
  DocStatus,
  DocVersion,
  Instrumen,
  Kriteria,
  NewNote,
  Note,
  NotificationItem,
  Page,
  Prodi,
  Stats,
  StatusAction,
  Subkriteria,
  UploadedFile,
  UserProfile,
  VerifiedDoc,
  VerificationSide,
} from "@/lib/domain/types";

export interface DocumentListQuery {
  prodiId: string;
  kriteriaId?: string;
  subkriteriaId?: string;
  status?: DocStatus;
  search?: string;
  page?: number;
  pageSize?: number;
}

export class RepositoryConflictError extends Error {
  readonly statusCode = 409;

  constructor(docId: string, expectedRowVersion: number, actualRowVersion: number) {
    super(
      `Konflik versi baris untuk dokumen ${docId}: diharapkan ${expectedRowVersion}, ditemukan ${actualRowVersion}.`,
    );
    this.name = "RepositoryConflictError";
  }
}

export class RepositoryValidationError extends Error {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "RepositoryValidationError";
  }
}

/**
 * Penulisan yang hasilnya belum pasti atau baru tersimpan sebagian. Pesannya menjelaskan keadaan data
 * dan langkah berikutnya, sehingga aman ditampilkan kepada pengguna.
 */
export class RepositoryWriteError extends Error {
  readonly statusCode = 503;

  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "RepositoryWriteError";
  }
}

/**
 * Antarmuka utama repositori dokumen dan administrasi akreditasi.
 * Seluruh lapisan UI dan API wajib mengakses data melalui antarmuka ini tanpa mengetahui
 * apakah sumber aktif adalah mock (CSV) atau Google Sheets + Drive.
 */
export interface ProdiUpdateInput {
  nama?: string;
  instrumenId?: string;
  aktif?: boolean;
}

export interface CreateDocumentInput {
  prodiId: string;
  kriteriaId: string;
  subkriteriaId: string;
  namaDokumen: string;
  deskripsi?: string;
}

/** Seluruh data transaksi tanpa batas jumlah, dengan log berurutan dari yang terlama. */
export interface RepositoryBackupData {
  docs: Doc[];
  versions: DocVersion[];
  notes: Note[];
  users: UserProfile[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
}

export interface DocumentRepository {
  getInstrumen(instrumenId?: string): Promise<Instrumen>;
  listProdi(): Promise<Prodi[]>;
  updateProdi(prodiId: string, patch: ProdiUpdateInput, by: UserProfile): Promise<Prodi>;
  listCriteria(prodiId: string): Promise<Kriteria[]>;
  listSubcriteria(kriteriaId?: string, prodiId?: string): Promise<Subkriteria[]>;
  listDocuments(q: DocumentListQuery): Promise<Page<Doc>>;
  createDocument(input: CreateDocumentInput, by: UserProfile): Promise<Doc>;
  getDocument(docId: string): Promise<DocDetail | null>;
  createVersion(
    docId: string,
    file: UploadedFile,
    by: UserProfile,
    expectedRowVersion: number,
    replyNote?: string,
  ): Promise<Doc>;
  transition(
    docId: string,
    action: StatusAction,
    by: UserProfile,
    note: string | undefined,
    expectedRowVersion: number,
  ): Promise<VerifiedDoc>;
  resetDocumentVerification(
    docId: string,
    by: UserProfile,
    side?: VerificationSide,
    reason?: string,
  ): Promise<Doc>;
  /** `expectedRowVersion` hanya diperiksa pada mode "file", agar versi yang belum dilihat tidak terhapus. */
  deleteDocumentOrFile(
    docId: string,
    mode: "file" | "document",
    by: UserProfile,
    reason?: string,
    expectedRowVersion?: number,
  ): Promise<{ deleted: boolean; doc: Doc | null }>;
  addNote(docId: string, note: NewNote, by: UserProfile): Promise<Note>;
  stats(scope: { prodiId?: string; kriteriaId?: string }): Promise<Stats>;
  listCriteriaStats(prodiId: string): Promise<CriterionStats[]>;
  listRecentDocuments(prodiId: string, limit?: number): Promise<Doc[]>;
  listRecentActivity(prodiId: string, limit?: number): Promise<AuditLogEntry[]>;
  listAuditLogs(limit?: number): Promise<AuditLogEntry[]>;
  recordAuditLog(entry: Omit<AuditLogEntry, "logId" | "waktu">): Promise<void>;
  listNotifications(userId: string): Promise<NotificationItem[]>;
  markNotificationsRead(userId: string): Promise<void>;
  exportBackupData(): Promise<RepositoryBackupData>;
  findUserByEmail(email: string): Promise<UserProfile | null>;
  downloadVersionFile(
    docId: string,
    versionNumber?: number,
  ): Promise<{ version: DocVersion; content: Uint8Array } | null>;
}

const globalForRepo = globalThis as unknown as {
  __simdakActiveRepository?: DocumentRepository;
  __simdakActiveDataSource?: string;
  __simdakActiveSettingsRevision?: number;
};

export function resetActiveDocumentRepository(): void {
  globalForRepo.__simdakActiveRepository = undefined;
  globalForRepo.__simdakActiveDataSource = undefined;
  globalForRepo.__simdakActiveSettingsRevision = undefined;
}

/**
 * Mengembalikan implementasi DocumentRepository sesuai konfigurasi runtime efektif (settings + env).
 * - DATA_SOURCE=mock   -> MockDocumentRepository (CSV seed di memori)
 * - DATA_SOURCE=google -> GoogleDocumentRepository (Google Sheets v4 + Drive v3)
 */
export function getDocumentRepository(): DocumentRepository {
  const effectiveConfig = getEffectiveGoogleConfigSync();
  const desiredSource = effectiveConfig.dataSource;
  const currentRevision = getSettingsRevision();
  if (
    !globalForRepo.__simdakActiveRepository ||
    globalForRepo.__simdakActiveDataSource !== desiredSource ||
    globalForRepo.__simdakActiveSettingsRevision !== currentRevision
  ) {
    globalForRepo.__simdakActiveRepository =
      desiredSource === "google"
        ? new GoogleDocumentRepository({ config: effectiveConfig })
        : new MockDocumentRepository();
    globalForRepo.__simdakActiveDataSource = desiredSource;
    globalForRepo.__simdakActiveSettingsRevision = currentRevision;
  }
  return globalForRepo.__simdakActiveRepository;
}
