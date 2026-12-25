export const DOC_STATUSES = [
  "DISETUJUI",
  "MENUNGGU_VERIFIKASI",
  "PERLU_REVISI",
  "BELUM_DIUNGGAH",
] as const;

export type DocStatus = (typeof DOC_STATUSES)[number];

export const ROLES = ["OPERATOR_PRODI", "WADEK", "DEKAN", "LPM", "SUPER_ADMIN"] as const;

export type Role = (typeof ROLES)[number];

export const VERIFICATION_SIDES = ["PIMPINAN", "LPM"] as const;

export type VerificationSide = (typeof VERIFICATION_SIDES)[number];

export const VERIFICATION_DECISIONS = ["SETUJU", "TOLAK"] as const;

export type VerificationDecision = (typeof VERIFICATION_DECISIONS)[number];

export const NOTE_KINDS = ["PRA_VERIFIKASI", "VERIFIKASI", "BALASAN_REVISI"] as const;

export type NoteKind = (typeof NOTE_KINDS)[number];

export const STATUS_ACTIONS = ["APPROVE", "REQUEST_REVISION", "REVOKE_APPROVAL"] as const;

export type StatusAction = (typeof STATUS_ACTIONS)[number];

export type AllowedMimeType =
  | "application/pdf"
  | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export type CriteriaIconName =
  | "target"
  | "network"
  | "users"
  | "user-check"
  | "database"
  | "book-open"
  | "flask-conical"
  | "hand-heart"
  | "trophy";

export interface Instrumen {
  instrumenId: string;
  nama: string;
  versi: string;
  jumlahKriteria: number;
  simulasi: boolean;
}

export interface Prodi {
  prodiId: string;
  kodeProdi: string;
  nama: string;
  aktif: boolean;
  instrumenId: string;
  driveFolderId?: string;
}

export interface Kriteria {
  kriteriaId: string;
  instrumenId: string;
  nama: string;
  urutan: number;
  ikon: CriteriaIconName;
}

export interface Subkriteria {
  subkriteriaId: string;
  kriteriaId: string;
  nama: string;
  urutan: number;
}

export interface Doc {
  docId: string;
  prodiId: string;
  kriteriaId: string;
  subkriteriaId: string;
  namaDokumen: string;
  status: DocStatus;
  versiTerkini: string;
  currentVersionId: string;
  deskripsi: string;
  diperbaruiPada: string;
  rowVersion: number;
}

export interface DocVersion {
  versionId: string;
  docId: string;
  nomorVersi: number;
  driveFileId: string;
  namaBerkas: string;
  mimeType: AllowedMimeType;
  ukuranByte: number;
  diunggahOleh: string;
  diunggahPada: string;
  deskripsi: string;
  sha256: string;
}

export interface Note {
  noteId: string;
  docId: string;
  versionId: string;
  penulis: string;
  peranPenulis: Role;
  jenis: NoteKind;
  isi: string;
  dibuatPada: string;
}

export interface DocDetail {
  doc: Doc;
  prodi: Prodi;
  kriteria: Kriteria;
  subkriteria: Subkriteria;
  versions: DocVersion[];
  notes: Note[];
  verifications?: VerificationVote[];
}

/** Pencatatan pendamping verifikasi yang boleh gagal tanpa membatalkan keputusan tersimpan. */
export type VerificationFollowUp = "catatan" | "log" | "notifikasi" | "riwayat";

export interface VerifiedDoc extends Doc {
  /** Hanya terisi bila keputusan sudah tersimpan tetapi sebagian pencatatannya gagal. */
  failedFollowUps?: VerificationFollowUp[];
}

export interface UploadedFile {
  namaBerkas: string;
  mimeType: AllowedMimeType;
  ukuranByte: number;
  deskripsi: string;
  sha256?: string;
  contentBytes?: Uint8Array;
}

export interface NewNote {
  versionId?: string;
  jenis: NoteKind;
  isi: string;
}

export interface AuditLogEntry {
  logId: string;
  waktu: string;
  userId: string;
  aksi: string;
  entitas: string;
  entitasId: string;
  sebelum: string;
  sesudah: string;
}

export interface NotificationItem {
  notifId: string;
  userId: string;
  docId: string;
  pesan: string;
  dibaca: boolean;
  dibuatPada: string;
}

export interface Stats {
  kebutuhan: number;
  terunggah: number;
  disetujui: number;
  menunggu: number;
  revisi: number;
  belum: number;
  progresUnggah: number;
  progresPersetujuan: number;
  persenDisetujui: number;
  persenMenunggu: number;
  persenRevisi: number;
  persenBelum: number;
}

export interface CriterionStats {
  kriteria: Kriteria;
  stats: Stats;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface UserProfile {
  userId: string;
  username?: string;
  email: string;
  nama: string;
  role: Role;
  prodiId?: string;
  aktif: boolean;
  mustChangePassword?: boolean;
}

export interface VerificationVote {
  verifikasiId: string;
  docId: string;
  versionId: string;
  sisi: VerificationSide;
  userId: string;
  userNama: string;
  userRole: Role;
  keputusan: VerificationDecision;
  catatan: string;
  dibuatPada: string;
  diperbaruiPada: string;
}

export interface UploadHistoryEntry {
  historyId: string;
  docId: string;
  prodiId: string;
  kriteriaId: string;
  versionId: string;
  nomorVersi: number;
  userId: string;
  userNama: string;
  userRole: Role;
  namaBerkas: string;
  ukuranByte: number;
  mimeType: AllowedMimeType;
  driveFileId: string;
  waktu: string;
}

export type VerificationHistoryDecision = VerificationDecision | "RESET_ADMIN";

export interface VerificationHistoryEntry {
  historyId: string;
  docId: string;
  prodiId: string;
  versionId: string;
  sisi: VerificationSide | "SEMUA";
  userId: string;
  userNama: string;
  userRole: Role;
  keputusan: VerificationHistoryDecision;
  catatan: string;
  waktu: string;
}

export interface ProdiSectionConfig {
  bagianId: string;
  prodiId: string;
  kriteriaId: string;
  subkriteriaId: string;
  nama: string;
  urutan: number;
  aktif: boolean;
}

export interface EncryptedSettingRecord {
  settingKey: string;
  settingValue: string;
  isSecret: boolean;
  updatedBy: string;
  updatedAt: string;
}

export type SidebarMenuKey =
  "beranda" | "programStudi" | "dokumenSaya" | "verifikasi" | "rekap" | "pengaturan";

export type ProgressVariant = "upload" | "approve";

export type ProdiDashboardTabKey = "kriteria" | "dokumen" | "ringkasan" | "riwayat";
