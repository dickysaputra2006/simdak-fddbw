/**
 * Definisi struktur 10 tab dan kolom header pada spreadsheet Google Sheets.
 */
export const SHEET_TAB_NAMES = [
  "Instrumen",
  "Prodi",
  "Kriteria",
  "Subkriteria",
  "Documents",
  "Versions",
  "Notes",
  "Users",
  "AuditLog",
  "Notifications",
] as const;

export type SheetTabName = (typeof SHEET_TAB_NAMES)[number];

export const SHEET_HEADERS: Record<SheetTabName, readonly string[]> = {
  Instrumen: ["instrumen_id", "nama", "versi", "jumlah_kriteria", "simulasi"],
  Prodi: ["prodi_id", "kode_prodi", "nama", "aktif", "instrumen_id", "drive_folder_id"],
  Kriteria: ["kriteria_id", "instrumen_id", "nama", "urutan", "ikon"],
  Subkriteria: ["subkriteria_id", "kriteria_id", "nama", "urutan"],
  Documents: [
    "doc_id",
    "prodi_id",
    "kriteria_id",
    "subkriteria_id",
    "nama_dokumen",
    "status",
    "versi_terkini",
    "current_version_id",
    "deskripsi",
    "diperbarui_pada",
    "row_version",
  ],
  Versions: [
    "version_id",
    "doc_id",
    "nomor_versi",
    "drive_file_id",
    "nama_berkas",
    "mime_type",
    "ukuran_byte",
    "diunggah_oleh",
    "diunggah_pada",
    "deskripsi",
    "sha256",
  ],
  Notes: [
    "note_id",
    "doc_id",
    "version_id",
    "penulis",
    "peran_penulis",
    "jenis",
    "isi",
    "dibuat_pada",
  ],
  Users: ["user_id", "email", "nama", "role", "prodi_id", "aktif"],
  AuditLog: ["log_id", "waktu", "user_id", "aksi", "entitas", "entitas_id", "sebelum", "sesudah"],
  Notifications: ["notif_id", "user_id", "doc_id", "pesan", "dibaca", "dibuat_pada"],
} as const;

/** Semua baris data sebuah tab tanpa header. Tanpa batas baris bawah karena log terbaru ada di bawah. */
export function sheetDataRange(tabName: SheetTabName): string {
  return `${tabName}!A2:Z`;
}

/** Seluruh isi sebuah tab termasuk header, tanpa batas baris bawah. */
export function sheetFullRange(tabName: SheetTabName): string {
  return `${tabName}!A1:Z`;
}

export function parseSheetBoolean(raw: string | undefined): boolean {
  if (!raw) {
    return false;
  }
  const normalized = raw.trim().toUpperCase();
  return normalized === "TRUE" || normalized === "1" || normalized === "YA";
}

export function formatSheetBoolean(value: boolean): "TRUE" | "FALSE" {
  return value ? "TRUE" : "FALSE";
}
