import { describe, expect, it } from "vitest";
import { authorize, type AuthAction, type AuthResource } from "@/lib/authz/authorize";
import { UNAUTHENTICATED_USER } from "@/features/auth/session";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import type { Role, UserProfile } from "@/lib/domain/types";

describe("Matriks Otorisasi Server & UI (src/lib/authz/authorize.ts — LAPORAN_PERUBAHAN.MD §4)", () => {
  it("menolak seluruh aksi untuk akun nyata yang dinonaktifkan dan membatasi Publik ke mode baca", () => {
    const inactiveOperator: UserProfile = {
      ...DEMO_USERS.OPERATOR_PRODI,
      aktif: false,
    };

    expect(authorize(inactiveOperator, "VIEW_PRODI_DASHBOARD", { prodiId: "TI" }).allowed).toBe(
      false,
    );
    expect(authorize(inactiveOperator, "VIEW_DOCUMENTS", { prodiId: "TI" }).allowed).toBe(false);
    expect(authorize(inactiveOperator, "UPLOAD_INITIAL_DOCUMENT", { prodiId: "TI" }).allowed).toBe(
      false,
    );

    // Pengunjung Publik: hanya boleh baca & preview, ditolak pada semua aksi tulis/verifikasi/admin/export
    expect(authorize(null, "VIEW_PRODI_DASHBOARD", { prodiId: "TI" }).allowed).toBe(true);
    expect(authorize(UNAUTHENTICATED_USER, "VIEW_DOCUMENTS", { prodiId: "PRODI-1" }).allowed).toBe(
      true,
    );
    expect(authorize(UNAUTHENTICATED_USER, "PREVIEW_FILE", { prodiId: "TI" }).allowed).toBe(true);
    expect(authorize(UNAUTHENTICATED_USER, "EXPORT_REPORT", { prodiId: "TI" }).allowed).toBe(false);
    expect(
      authorize(UNAUTHENTICATED_USER, "UPLOAD_INITIAL_DOCUMENT", { prodiId: "TI" }).allowed,
    ).toBe(false);
    expect(authorize(UNAUTHENTICATED_USER, "VERIFY_DOCUMENT", { prodiId: "TI" }).allowed).toBe(
      false,
    );
    expect(authorize(UNAUTHENTICATED_USER, "MANAGE_USERS_AND_PRODI").allowed).toBe(false);
  });

  const matrixCases: ReadonlyArray<{
    description: string;
    action: AuthAction;
    resource?: AuthResource;
    expectedByRole: Record<Role, boolean>;
  }> = [
    {
      description: "Melihat dashboard Prodi sendiri (TI)",
      action: "VIEW_PRODI_DASHBOARD",
      resource: { prodiId: "TI" },
      expectedByRole: {
        OPERATOR_PRODI: true,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Melihat dashboard Prodi lain secara baca-saja (PRODI-1)",
      action: "VIEW_PRODI_DASHBOARD",
      resource: { prodiId: "PRODI-1" },
      expectedByRole: {
        OPERATOR_PRODI: true,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Melihat ringkasan lintas Prodi",
      action: "VIEW_CROSS_PRODI_DASHBOARD",
      expectedByRole: {
        OPERATOR_PRODI: true,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Melihat daftar dan detail dokumen Prodi sendiri (TI)",
      action: "VIEW_DOCUMENTS",
      resource: { prodiId: "TI" },
      expectedByRole: {
        OPERATOR_PRODI: true,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Melihat daftar dan detail dokumen Prodi lain secara baca-saja",
      action: "VIEW_DOCUMENTS",
      resource: { prodiId: "PRODI-1" },
      expectedByRole: {
        OPERATOR_PRODI: true,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Pratinjau berkas Prodi sendiri (TI)",
      action: "PREVIEW_FILE",
      resource: { prodiId: "TI" },
      expectedByRole: {
        OPERATOR_PRODI: true,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Pratinjau berkas Prodi lain (baca-saja)",
      action: "PREVIEW_FILE",
      resource: { prodiId: "PRODI-1" },
      expectedByRole: {
        OPERATOR_PRODI: true,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Unggah dokumen pertama (BELUM_DIUNGGAH) pada Prodi sendiri",
      action: "UPLOAD_INITIAL_DOCUMENT",
      resource: { prodiId: "TI", docStatus: "BELUM_DIUNGGAH" },
      expectedByRole: {
        OPERATOR_PRODI: true,
        WADEK: false,
        DEKAN: false,
        LPM: false,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Unggah dokumen pertama ke Prodi lain ditolak untuk Dosen Prodi",
      action: "UPLOAD_INITIAL_DOCUMENT",
      resource: { prodiId: "PRODI-1", docStatus: "BELUM_DIUNGGAH" },
      expectedByRole: {
        OPERATOR_PRODI: false,
        WADEK: false,
        DEKAN: false,
        LPM: false,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Unggah versi baru pada dokumen PERLU_REVISI",
      action: "UPLOAD_NEW_VERSION",
      resource: { prodiId: "TI", docStatus: "PERLU_REVISI" },
      expectedByRole: {
        OPERATOR_PRODI: true,
        WADEK: false,
        DEKAN: false,
        LPM: false,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Unggah versi baru ditolak saat status MENUNGGU_VERIFIKASI",
      action: "UPLOAD_NEW_VERSION",
      resource: { prodiId: "TI", docStatus: "MENUNGGU_VERIFIKASI" },
      expectedByRole: {
        OPERATOR_PRODI: false,
        WADEK: false,
        DEKAN: false,
        LPM: false,
        SUPER_ADMIN: false,
      },
    },
    {
      description: "Tambah catatan pemeriksaan (Wadek, Dekan, LPM)",
      action: "ADD_NOTE",
      resource: { prodiId: "TI" },
      expectedByRole: {
        OPERATOR_PRODI: false,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: false,
      },
    },
    {
      description: "Balas catatan revisi oleh Dosen & Super Admin saat PERLU_REVISI",
      action: "REPLY_REVISION_NOTE",
      resource: { prodiId: "TI", docStatus: "PERLU_REVISI" },
      expectedByRole: {
        OPERATOR_PRODI: true,
        WADEK: false,
        DEKAN: false,
        LPM: false,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Verifikasi dokumen (Dekan, Wadek, dan LPM)",
      action: "VERIFY_DOCUMENT",
      resource: { prodiId: "TI", docStatus: "MENUNGGU_VERIFIKASI" },
      expectedByRole: {
        OPERATOR_PRODI: false,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: false,
      },
    },
    {
      description: "Hapus file / dokumen / verifikasi (hanya Super Admin)",
      action: "DELETE_DOCUMENT_OR_VERIFICATION",
      resource: { prodiId: "TI" },
      expectedByRole: {
        OPERATOR_PRODI: false,
        WADEK: false,
        DEKAN: false,
        LPM: false,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Export laporan Prodi sendiri (TI)",
      action: "EXPORT_REPORT",
      resource: { prodiId: "TI" },
      expectedByRole: {
        OPERATOR_PRODI: true,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Export laporan Prodi lain",
      action: "EXPORT_REPORT",
      resource: { prodiId: "PRODI-1" },
      expectedByRole: {
        OPERATOR_PRODI: false,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Export laporan semua Prodi (tanpa prodiId spesifik / ALL)",
      action: "EXPORT_REPORT",
      expectedByRole: {
        OPERATOR_PRODI: false,
        WADEK: true,
        DEKAN: true,
        LPM: true,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Kelola pengguna, kriteria, Prodi, dan Settings (hanya Super Admin)",
      action: "MANAGE_USERS_AND_PRODI",
      expectedByRole: {
        OPERATOR_PRODI: false,
        WADEK: false,
        DEKAN: false,
        LPM: false,
        SUPER_ADMIN: true,
      },
    },
    {
      description: "Melihat Riwayat Upload, Riwayat Verifikasi, dan AuditLog (hanya Super Admin)",
      action: "VIEW_AUDIT_LOG",
      expectedByRole: {
        OPERATOR_PRODI: false,
        WADEK: false,
        DEKAN: false,
        LPM: false,
        SUPER_ADMIN: true,
      },
    },
  ];

  for (const testCase of matrixCases) {
    it(`memenuhi sel matriks: ${testCase.description}`, () => {
      for (const role of Object.keys(testCase.expectedByRole) as Role[]) {
        const user = DEMO_USERS[role];
        const decision = authorize(user, testCase.action, testCase.resource);
        expect(decision.allowed, `Role ${role} untuk ${testCase.description}`).toBe(
          testCase.expectedByRole[role],
        );
      }
    });
  }
});
