import { beforeEach, describe, expect, it } from "vitest";
import { resetMockRepositoryState } from "@/lib/repository/mock/mock-repository";
import { getDocumentRepository } from "@/lib/repository";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import {
  MAX_UPLOAD_SIZE_BYTES,
  validateStatusTransition,
  validateUploadedFileInput,
  validateUploadTransition,
} from "@/features/documents/state-machine";

describe("State Machine Status & Validasi Unggahan (DATA_MODEL.md)", () => {
  beforeEach(() => {
    resetMockRepositoryState();
  });

  it("mengizinkan transisi sah dan menolak transisi tidak sah atau tanpa catatan revisi", () => {
    // MENUNGGU_VERIFIKASI -> Setujui oleh Dekan (catatan opsional)
    expect(validateStatusTransition("MENUNGGU_VERIFIKASI", "APPROVE", "DEKAN")).toEqual({
      valid: true,
      nextStatus: "DISETUJUI",
    });

    // MENUNGGU_VERIFIKASI -> Minta revisi tanpa catatan wajib ditolak
    const revisionNoNote = validateStatusTransition(
      "MENUNGGU_VERIFIKASI",
      "REQUEST_REVISION",
      "DEKAN",
      "   ",
    );
    expect(revisionNoNote.valid).toBe(false);

    // MENUNGGU_VERIFIKASI -> Minta revisi dengan catatan sah
    expect(
      validateStatusTransition(
        "MENUNGGU_VERIFIKASI",
        "REQUEST_REVISION",
        "DEKAN",
        "Perbaiki tabel halaman 4.",
      ),
    ).toEqual({
      valid: true,
      nextStatus: "PERLU_REVISI",
    });

    // DISETUJUI -> Cabut persetujuan tanpa catatan ditolak, dengan catatan sah
    expect(validateStatusTransition("DISETUJUI", "REVOKE_APPROVAL", "DEKAN", "").valid).toBe(false);
    expect(
      validateStatusTransition(
        "DISETUJUI",
        "REVOKE_APPROVAL",
        "DEKAN",
        "Perlu pembaruan lampiran SK.",
      ),
    ).toEqual({
      valid: true,
      nextStatus: "PERLU_REVISI",
    });

    // Verifikator yang sah (Dekan, Wadek, LPM) diizinkan; Operator Prodi & Super Admin ditolak
    expect(validateStatusTransition("MENUNGGU_VERIFIKASI", "APPROVE", "WADEK").valid).toBe(true);
    expect(validateStatusTransition("MENUNGGU_VERIFIKASI", "APPROVE", "LPM").valid).toBe(true);
    expect(validateStatusTransition("MENUNGGU_VERIFIKASI", "APPROVE", "OPERATOR_PRODI").valid).toBe(
      false,
    );
    expect(validateStatusTransition("MENUNGGU_VERIFIKASI", "APPROVE", "SUPER_ADMIN").valid).toBe(
      false,
    );

    // Unggah berkas oleh Operator & Super Admin sah; verifikator ditolak
    expect(validateUploadTransition("BELUM_DIUNGGAH", "OPERATOR_PRODI").valid).toBe(true);
    expect(validateUploadTransition("BELUM_DIUNGGAH", "SUPER_ADMIN").valid).toBe(true);
    expect(validateUploadTransition("BELUM_DIUNGGAH", "DEKAN").valid).toBe(false);
    expect(validateUploadTransition("PERLU_REVISI", "OPERATOR_PRODI").valid).toBe(true);
    expect(validateUploadTransition("DISETUJUI", "OPERATOR_PRODI").valid).toBe(true);
    expect(validateUploadTransition("MENUNGGU_VERIFIKASI", "OPERATOR_PRODI").valid).toBe(false);
  });

  it("memvalidasi ekstensi berkas (pdf/docx/xlsx) dan batas ukuran 25 MB", () => {
    expect(
      validateUploadedFileInput({
        namaBerkas: "Laporan Evaluasi 2026.pdf",
        mimeType: "application/pdf",
        ukuranByte: 1024 * 500,
      }).valid,
    ).toBe(true);

    expect(
      validateUploadedFileInput({
        namaBerkas: "script.exe",
        ukuranByte: 1024,
      }).valid,
    ).toBe(false);

    expect(
      validateUploadedFileInput({
        namaBerkas: "Terlalu_Besar.pdf",
        ukuranByte: MAX_UPLOAD_SIZE_BYTES + 1,
      }).valid,
    ).toBe(false);
  });

  it("menjalankan siklus lengkap di repository: unggah -> minta revisi -> unggah v2 -> setujui, menyimpan versi lama, AuditLog, dan notifikasi", async () => {
    const repo = getDocumentRepository();

    // DOC-TI-007 awalnya BELUM_DIUNGGAH
    const initialDetail = await repo.getDocument("DOC-TI-007");
    expect(initialDetail?.doc.status).toBe("BELUM_DIUNGGAH");
    expect(initialDetail?.versions).toHaveLength(0);

    // 1. Operator mengunggah v1
    const afterUploadV1 = await repo.createVersion(
      "DOC-TI-007",
      {
        namaBerkas: "Visi_Misi_FDDBW_v1.pdf",
        mimeType: "application/pdf",
        ukuranByte: 1_250_000,
        deskripsi: "Unggahan awal dokumen visi dan misi fakultas.",
      },
      DEMO_USERS.OPERATOR_PRODI,
      initialDetail?.doc.rowVersion ?? 1,
    );
    expect(afterUploadV1.status).toBe("MENUNGGU_VERIFIKASI");
    expect(afterUploadV1.versiTerkini).toBe("v1");

    // 2. Dekan meminta revisi tanpa catatan -> harus ditolak
    await expect(
      repo.transition(
        "DOC-TI-007",
        "REQUEST_REVISION",
        DEMO_USERS.DEKAN,
        "",
        afterUploadV1.rowVersion,
      ),
    ).rejects.toThrow(/Catatan/);

    // 3. Dekan meminta revisi dengan catatan -> status PERLU_REVISI
    const afterRevision = await repo.transition(
      "DOC-TI-007",
      "REQUEST_REVISION",
      DEMO_USERS.DEKAN,
      "Mohon tambahkan nomor pengesahan Senat Fakultas.",
      afterUploadV1.rowVersion,
    );
    expect(afterRevision.status).toBe("PERLU_REVISI");

    // 4. Operator mengunggah versi baru (v2) beserta catatan balasan revisi
    const afterUploadV2 = await repo.createVersion(
      "DOC-TI-007",
      {
        namaBerkas: "Visi_Misi_FDDBW_v2.pdf",
        mimeType: "application/pdf",
        ukuranByte: 1_310_000,
        deskripsi: "Revisi penambahan nomor pengesahan Senat Fakultas.",
      },
      DEMO_USERS.OPERATOR_PRODI,
      afterRevision.rowVersion,
      "Nomor pengesahan Senat Fakultas telah ditambahkan pada halaman 2.",
    );
    expect(afterUploadV2.status).toBe("MENUNGGU_VERIFIKASI");
    expect(afterUploadV2.versiTerkini).toBe("v2");

    // 5. Dekan menyetujui dari sisi Pimpinan -> status tetap MENUNGGU_VERIFIKASI (menunggu LPM)
    const afterDekanApprove = await repo.transition(
      "DOC-TI-007",
      "APPROVE",
      DEMO_USERS.DEKAN,
      "Dokumen telah lengkap dan sesuai standar.",
      afterUploadV2.rowVersion,
    );
    expect(afterDekanApprove.status).toBe("MENUNGGU_VERIFIKASI");

    // 6. LPM menyetujui dari sisi LPM -> status berubah menjadi DISETUJUI
    const afterLpmApprove = await repo.transition(
      "DOC-TI-007",
      "APPROVE",
      DEMO_USERS.LPM,
      "Verifikasi LPM selesai dan disetujui.",
      afterDekanApprove.rowVersion,
    );
    expect(afterLpmApprove.status).toBe("DISETUJUI");

    // Pastikan versi lama (v1) tetap tersimpan di Riwayat bersama v2
    const finalDetail = await repo.getDocument("DOC-TI-007");
    expect(finalDetail?.versions.map((v) => v.versionId)).toEqual([
      "DOC-TI-007-v1",
      "DOC-TI-007-v2",
    ]);
    expect(finalDetail?.notes).toHaveLength(4);

    // Pastikan AuditLog dan Notifikasi terbentuk
    const logs = await repo.listAuditLogs(10);
    expect(logs.some((l) => l.entitasId === "DOC-TI-007" && l.aksi === "APPROVE_PIMPINAN")).toBe(
      true,
    );
    expect(logs.some((l) => l.entitasId === "DOC-TI-007" && l.aksi === "APPROVE_LPM")).toBe(true);

    const operatorNotifs = await repo.listNotifications(DEMO_USERS.OPERATOR_PRODI.userId);
    expect(operatorNotifs.some((n) => n.docId === "DOC-TI-007" && !n.dibaca)).toBe(true);
  });
});
