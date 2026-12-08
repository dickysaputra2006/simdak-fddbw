import type { AllowedMimeType, DocStatus, Role, StatusAction } from "@/lib/domain/types";

export const MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024; // Batas maksimal unggahan berkas 25 MB

export const ALLOWED_MIME_TYPES: readonly AllowedMimeType[] = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".xlsx"] as const;

export interface TransitionValidationResult {
  valid: boolean;
  nextStatus?: DocStatus;
  error?: string;
}

/**
 * Memvalidasi transisi status dokumen oleh pihak verifikator (Dekan, Wakil Dekan, atau LPM)
 * sesuai alur status verifikasi dua sisi (Pimpinan dan LPM).
 */
export function validateStatusTransition(
  currentStatus: DocStatus,
  action: StatusAction,
  actorRole: Role,
  note?: string,
): TransitionValidationResult {
  if (actorRole !== "DEKAN" && actorRole !== "WADEK" && actorRole !== "LPM") {
    return {
      valid: false,
      error: "Hanya Dekan, Wakil Dekan, atau LPM yang berwenang memverifikasi dokumen.",
    };
  }

  const trimmedNote = note?.trim() ?? "";

  switch (action) {
    case "APPROVE": {
      if (currentStatus !== "MENUNGGU_VERIFIKASI") {
        return {
          valid: false,
          error: `Dokumen berstatus ${currentStatus} tidak dapat disetujui secara langsung; status harus Menunggu LPM.`,
        };
      }
      return { valid: true, nextStatus: "DISETUJUI" };
    }

    case "REQUEST_REVISION": {
      if (currentStatus !== "MENUNGGU_VERIFIKASI") {
        return {
          valid: false,
          error: `Permintaan revisi hanya dapat diajukan untuk dokumen berstatus Menunggu LPM (saat ini: ${currentStatus}).`,
        };
      }
      if (trimmedNote.length === 0) {
        return {
          valid: false,
          error: "Catatan alasan revisi wajib diisi saat meminta revisi dokumen.",
        };
      }
      return { valid: true, nextStatus: "PERLU_REVISI" };
    }

    case "REVOKE_APPROVAL": {
      if (currentStatus !== "DISETUJUI") {
        return {
          valid: false,
          error: `Pencabutan persetujuan hanya berlaku untuk dokumen berstatus Disetujui (saat ini: ${currentStatus}).`,
        };
      }
      if (trimmedNote.length === 0) {
        return {
          valid: false,
          error: "Catatan alasan pencabutan persetujuan wajib diisi.",
        };
      }
      return { valid: true, nextStatus: "PERLU_REVISI" };
    }
  }
}

/**
 * Memvalidasi apakah status saat ini mengizinkan unggahan berkas oleh Dosen Prodi atau Super Admin
 * (dari Belum Diunggah, Perlu Revisi, atau Disetujui menjadi Menunggu LPM).
 */
export function validateUploadTransition(
  currentStatus: DocStatus,
  actorRole: Role,
): TransitionValidationResult {
  if (actorRole !== "OPERATOR_PRODI" && actorRole !== "SUPER_ADMIN") {
    return {
      valid: false,
      error: "Hanya Dosen Program Studi atau Super Admin yang berwenang mengunggah berkas dokumen.",
    };
  }

  if (
    currentStatus !== "BELUM_DIUNGGAH" &&
    currentStatus !== "PERLU_REVISI" &&
    currentStatus !== "DISETUJUI"
  ) {
    return {
      valid: false,
      error:
        "Dokumen sedang berstatus Menunggu LPM. Unggahan versi baru hanya diizinkan saat status Belum Diunggah, Perlu Revisi, atau Disetujui.",
    };
  }

  return { valid: true, nextStatus: "MENUNGGU_VERIFIKASI" };
}

/**
 * Membersihkan nama berkas dari karakter berbahaya atau traversal direktori.
 */
export function sanitizeFileName(rawName: string): string {
  const baseName = rawName.replace(/^.*[\\/]/, "").trim();
  const cleaned = baseName
    .replace(/[^a-zA-Z0-9._\-\s()]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_");
  return cleaned.length > 0 ? cleaned : "dokumen_akreditasi.pdf";
}

export interface FileUploadValidationResult {
  valid: boolean;
  sanitizedFileName?: string;
  mimeType?: AllowedMimeType;
  error?: string;
}

export function inferAllowedMimeType(
  fileName: string,
  providedMimeType?: string,
): AllowedMimeType | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf") || providedMimeType === "application/pdf") {
    return "application/pdf";
  }
  if (
    lower.endsWith(".docx") ||
    providedMimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (
    lower.endsWith(".xlsx") ||
    providedMimeType === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  ) {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  return null;
}

const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // %PDF-
const OOXML_ZIP_MAGIC_BYTES = [0x50, 0x4b, 0x03, 0x04] as const; // PK\x03\x04

function startsWithBytes(data: Uint8Array, signature: readonly number[]): boolean {
  if (data.length < signature.length) {
    return false;
  }
  return signature.every((byte, idx) => data[idx] === byte);
}

/**
 * Memvalidasi header magic bytes isi berkas sesuai tipe MIME yang diharapkan.
 */
export function hasValidFileMagicBytes(
  mimeType: AllowedMimeType,
  contentBytes: Uint8Array,
): boolean {
  if (mimeType === "application/pdf") {
    return startsWithBytes(contentBytes, PDF_MAGIC_BYTES);
  }
  return startsWithBytes(contentBytes, OOXML_ZIP_MAGIC_BYTES);
}

/**
 * Memvalidasi tipe ekstensi/MIME, magic bytes (jika tersedia), dan batas ukuran berkas unggahan.
 */
export function validateUploadedFileInput(input: {
  namaBerkas: string;
  mimeType?: string;
  ukuranByte: number;
  maxSizeBytes?: number;
  contentBytes?: Uint8Array;
}): FileUploadValidationResult {
  const sanitizedFileName = sanitizeFileName(input.namaBerkas);
  const lower = sanitizedFileName.toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));

  if (!hasValidExt) {
    return {
      valid: false,
      error: "Format berkas tidak didukung. Gunakan berkas berformat PDF, DOCX, atau XLSX.",
    };
  }

  const inferredMime = inferAllowedMimeType(sanitizedFileName, input.mimeType);
  if (!inferredMime) {
    return {
      valid: false,
      error: "Tipe MIME berkas tidak sesuai dengan standar dokumen akreditasi (PDF, DOCX, XLSX).",
    };
  }

  if (!Number.isFinite(input.ukuranByte) || input.ukuranByte <= 0) {
    return {
      valid: false,
      error: "Ukuran berkas tidak valid atau berkas kosong (0 byte).",
    };
  }

  const effectiveMaxBytes =
    typeof input.maxSizeBytes === "number" &&
    Number.isFinite(input.maxSizeBytes) &&
    input.maxSizeBytes > 0
      ? input.maxSizeBytes
      : MAX_UPLOAD_SIZE_BYTES;

  if (input.ukuranByte > effectiveMaxBytes) {
    const maxMb = Math.max(1, Math.round(effectiveMaxBytes / (1024 * 1024)));
    return {
      valid: false,
      error: `Ukuran berkas melebihi batas maksimum ${maxMb} MB.`,
    };
  }

  if (input.contentBytes && !hasValidFileMagicBytes(inferredMime, input.contentBytes)) {
    return {
      valid: false,
      error:
        "Isi berkas tidak sesuai dengan format yang dipilih (header berkas PDF/DOCX/XLSX tidak valid).",
    };
  }

  return {
    valid: true,
    sanitizedFileName,
    mimeType: inferredMime,
  };
}
