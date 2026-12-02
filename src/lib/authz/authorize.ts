import type { DocStatus, Role, UserProfile } from "@/lib/domain/types";

export const AUTH_ACTIONS = [
  "VIEW_PRODI_DASHBOARD",
  "VIEW_CROSS_PRODI_DASHBOARD",
  "VIEW_DOCUMENTS",
  "PREVIEW_FILE",
  "UPLOAD_INITIAL_DOCUMENT",
  "UPLOAD_NEW_VERSION",
  "ADD_NOTE",
  "REPLY_REVISION_NOTE",
  "VERIFY_DOCUMENT",
  "DELETE_DOCUMENT_OR_VERIFICATION",
  "EXPORT_REPORT",
  "MANAGE_USERS_AND_PRODI",
  "VIEW_AUDIT_LOG",
] as const;

export type AuthAction = (typeof AUTH_ACTIONS)[number];

export interface AuthResource {
  prodiId?: string;
  docStatus?: DocStatus;
}

export interface AuthorizationDecision {
  allowed: boolean;
  reason?: string;
}

const PUBLIC_READ_ACTIONS = new Set<AuthAction>([
  "VIEW_PRODI_DASHBOARD",
  "VIEW_CROSS_PRODI_DASHBOARD",
  "VIEW_DOCUMENTS",
  "PREVIEW_FILE",
]);

function isPublicVisitor(user: UserProfile | null | undefined): boolean {
  return !user || user.userId === "UNAUTHENTICATED";
}

export function isAuthenticatedUser(user: UserProfile | null | undefined): boolean {
  return Boolean(user && user.aktif && user.userId !== "UNAUTHENTICATED");
}

function isSameProdi(user: UserProfile, resource?: AuthResource): boolean {
  if (!user.prodiId || !resource?.prodiId) {
    return false;
  }
  return user.prodiId.toUpperCase() === resource.prodiId.toUpperCase();
}

/**
 * Fungsi pusat otorisasi server dan antarmuka berdasarkan matriks hak akses peran.
 * Seluruh route handler / server action wajib memanggil fungsi ini sebelum mengakses data mutasi/terproteksi.
 */
export function authorize(
  user: UserProfile | null | undefined,
  action: AuthAction,
  resource?: AuthResource,
): AuthorizationDecision {
  if (isPublicVisitor(user)) {
    if (PUBLIC_READ_ACTIONS.has(action)) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: "Silakan masuk terlebih dahulu untuk melakukan tindakan ini.",
    };
  }

  if (!user || !user.aktif) {
    return {
      allowed: false,
      reason: "Akun pengguna sedang dinonaktifkan atau belum terverifikasi.",
    };
  }

  const role: Role = user.role;

  switch (action) {
    case "VIEW_PRODI_DASHBOARD":
    case "VIEW_CROSS_PRODI_DASHBOARD":
    case "VIEW_DOCUMENTS":
    case "PREVIEW_FILE": {
      return { allowed: true };
    }

    case "EXPORT_REPORT": {
      if (role === "WADEK" || role === "DEKAN" || role === "LPM" || role === "SUPER_ADMIN") {
        return { allowed: true };
      }
      if (role === "OPERATOR_PRODI") {
        if (isSameProdi(user, resource)) {
          return { allowed: true };
        }
        return {
          allowed: false,
          reason: "Dosen Program Studi hanya dapat mengekspor laporan program studinya sendiri.",
        };
      }
      return { allowed: false, reason: "Peran tidak dikenali." };
    }

    case "UPLOAD_INITIAL_DOCUMENT": {
      if (role !== "OPERATOR_PRODI" && role !== "SUPER_ADMIN") {
        return {
          allowed: false,
          reason: "Hanya Dosen Program Studi atau Super Admin yang berwenang mengunggah dokumen.",
        };
      }
      if (role === "OPERATOR_PRODI" && !isSameProdi(user, resource)) {
        return {
          allowed: false,
          reason: "Dosen hanya dapat mengunggah dokumen pada program studinya sendiri.",
        };
      }
      if (resource?.docStatus && resource.docStatus !== "BELUM_DIUNGGAH") {
        return {
          allowed: false,
          reason: "Dokumen sudah memiliki unggahan awal; silakan gunakan unggah versi baru.",
        };
      }
      return { allowed: true };
    }

    case "UPLOAD_NEW_VERSION": {
      if (role !== "OPERATOR_PRODI" && role !== "SUPER_ADMIN") {
        return {
          allowed: false,
          reason:
            "Hanya Dosen Program Studi atau Super Admin yang berwenang mengunggah versi baru dokumen.",
        };
      }
      if (role === "OPERATOR_PRODI" && !isSameProdi(user, resource)) {
        return {
          allowed: false,
          reason: "Dosen hanya dapat mengunggah versi baru pada program studinya sendiri.",
        };
      }
      if (
        resource?.docStatus &&
        resource.docStatus !== "PERLU_REVISI" &&
        resource.docStatus !== "DISETUJUI" &&
        resource.docStatus !== "BELUM_DIUNGGAH"
      ) {
        return {
          allowed: false,
          reason:
            "Dokumen sedang menunggu verifikasi; tunggu hasil pemeriksaan sebelum mengunggah versi baru.",
        };
      }
      return { allowed: true };
    }

    case "ADD_NOTE": {
      if (role === "WADEK" || role === "DEKAN" || role === "LPM") {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: "Penambahan catatan pemeriksaan hanya dapat dilakukan oleh Dekan, Wadek, atau LPM.",
      };
    }

    case "REPLY_REVISION_NOTE": {
      if (role !== "OPERATOR_PRODI" && role !== "SUPER_ADMIN") {
        return {
          allowed: false,
          reason: "Balasan catatan revisi hanya dapat dikirim oleh Dosen atau Super Admin.",
        };
      }
      if (role === "OPERATOR_PRODI" && !isSameProdi(user, resource)) {
        return {
          allowed: false,
          reason: "Dosen hanya dapat membalas catatan revisi pada program studinya sendiri.",
        };
      }
      if (resource?.docStatus && resource.docStatus !== "PERLU_REVISI") {
        return {
          allowed: false,
          reason: "Balasan catatan revisi hanya tersedia ketika dokumen berstatus Perlu Revisi.",
        };
      }
      return { allowed: true };
    }

    case "VERIFY_DOCUMENT": {
      if (role === "DEKAN" || role === "WADEK" || role === "LPM") {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason:
          "Keputusan verifikasi dokumen hanya dapat dilakukan oleh Dekan, Wakil Dekan, atau LPM.",
      };
    }

    case "DELETE_DOCUMENT_OR_VERIFICATION": {
      if (role === "SUPER_ADMIN") {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: "Penghapusan dokumen, berkas, atau verifikasi hanya diizinkan untuk Super Admin.",
      };
    }

    case "MANAGE_USERS_AND_PRODI": {
      if (role === "SUPER_ADMIN") {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason:
          "Pengelolaan pengguna, kriteria, program studi, dan pengaturan hanya untuk Super Admin.",
      };
    }

    case "VIEW_AUDIT_LOG": {
      if (role === "SUPER_ADMIN") {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason:
          "Riwayat unggahan, riwayat verifikasi, dan log audit hanya dapat dilihat oleh Super Admin.",
      };
    }
  }
}

export function canPerform(
  user: UserProfile | null | undefined,
  action: AuthAction,
  resource?: AuthResource,
): boolean {
  return authorize(user, action, resource).allowed;
}

export class AuthorizationError extends Error {
  readonly statusCode = 403;

  constructor(message = "Anda tidak memiliki izin untuk melakukan tindakan ini.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/**
 * Penegakan hak akses terpusat untuk lapisan domain/repository agar tidak terjadi duplikasi cek role.
 */
export function assertAuthorized(
  user: UserProfile | null | undefined,
  action: AuthAction,
  resource?: AuthResource,
): void {
  const decision = authorize(user, action, resource);
  if (!decision.allowed) {
    throw new AuthorizationError(decision.reason);
  }
}
