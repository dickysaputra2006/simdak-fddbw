import { beforeEach, describe, expect, it } from "vitest";
import { resetMockRepositoryState } from "@/lib/repository/mock/mock-repository";
import { getDocumentRepository } from "@/lib/repository";
import {
  listUploadHistory,
  listVerificationHistory,
  listVotesForDocuments,
  maskVotesForViewer,
  MIN_HISTORY_DATE,
  normalizeHistoryDateRange,
  recordUploadHistory,
  recordVerificationHistory,
} from "@/features/governance/store";
import { formatDateOnlyWib } from "@/lib/format";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import {
  computeTwoSidedStatus,
  getVerificationSideForRole,
  hasCrossSideSameUserConflict,
  hasSideAlreadyVoted,
} from "@/features/verification/rules";

describe("Fase 3 — Verifikasi Dua Sisi, Hapus Admin, & Riwayat Append-Only", () => {
  beforeEach(() => {
    resetMockRepositoryState();
  });

  it("memetakan peran ke sisi verifikasi dan menghitung matriks status dua sisi dengan tepat", () => {
    expect(getVerificationSideForRole("DEKAN")).toBe("PIMPINAN");
    expect(getVerificationSideForRole("WADEK")).toBe("PIMPINAN");
    expect(getVerificationSideForRole("LPM")).toBe("LPM");
    expect(getVerificationSideForRole("OPERATOR_PRODI")).toBeNull();
    expect(getVerificationSideForRole("SUPER_ADMIN")).toBeNull();

    expect(computeTwoSidedStatus(null, null)).toBe("MENUNGGU_VERIFIKASI");
    expect(computeTwoSidedStatus("SETUJU", null)).toBe("MENUNGGU_VERIFIKASI");
    expect(computeTwoSidedStatus(null, "SETUJU")).toBe("MENUNGGU_VERIFIKASI");
    expect(computeTwoSidedStatus("SETUJU", "SETUJU")).toBe("DISETUJUI");
    expect(computeTwoSidedStatus("TOLAK", null)).toBe("PERLU_REVISI");
    expect(computeTwoSidedStatus(null, "TOLAK")).toBe("PERLU_REVISI");
    expect(computeTwoSidedStatus("SETUJU", "TOLAK")).toBe("PERLU_REVISI");
  });

  it("menolak satu pengguna memberikan suara di kedua sisi sekaligus pada versi yang sama", () => {
    const existingVotes = [
      {
        verifikasiId: "VER-1",
        docId: "DOC-TI-007",
        versionId: "DOC-TI-007-v1",
        sisi: "PIMPINAN" as const,
        userId: "usr-dual-role",
        userNama: "Pengguna Ganda",
        userRole: "DEKAN" as const,
        keputusan: "SETUJU" as const,
        catatan: "",
        dibuatPada: "2026-12-01T10:00:00.000Z",
        diperbaruiPada: "2026-12-01T10:00:00.000Z",
      },
    ];

    expect(hasCrossSideSameUserConflict(existingVotes, "LPM", "usr-dual-role")).toBe(true);
    expect(hasCrossSideSameUserConflict(existingVotes, "LPM", "usr-lpm-1")).toBe(false);
    expect(hasCrossSideSameUserConflict(existingVotes, "PIMPINAN", "usr-dual-role")).toBe(false);
  });

  it("mewajibkan persetujuan Pimpinan + LPM dan mereset suara aktif saat versi baru diunggah sementara riwayat lama tetap utuh", async () => {
    const repo = getDocumentRepository();

    // Unggah v1 pada DOC-TI-007
    const afterV1 = await repo.createVersion(
      "DOC-TI-007",
      {
        namaBerkas: "SK_v1.pdf",
        mimeType: "application/pdf",
        ukuranByte: 1024 * 120,
        deskripsi: "Berkas versi pertama.",
        contentBytes: new Uint8Array(Buffer.from("%PDF-1.4 v1")),
      },
      DEMO_USERS.OPERATOR_PRODI,
      1,
    );
    expect(afterV1.status).toBe("MENUNGGU_VERIFIKASI");

    // Wadek menyetujui dari sisi Pimpinan -> masih menunggu LPM
    const afterWadek = await repo.transition(
      "DOC-TI-007",
      "APPROVE",
      DEMO_USERS.WADEK,
      "Disetujui Wakil Dekan.",
      afterV1.rowVersion,
    );
    expect(afterWadek.status).toBe("MENUNGGU_VERIFIKASI");

    // LPM menolak -> status menjadi PERLU_REVISI
    const afterLpmReject = await repo.transition(
      "DOC-TI-007",
      "REQUEST_REVISION",
      DEMO_USERS.LPM,
      "Lampiran pengesahan belum terbubuhi stempel.",
      afterWadek.rowVersion,
    );
    expect(afterLpmReject.status).toBe("PERLU_REVISI");

    const detailV1 = await repo.getDocument("DOC-TI-007");
    expect(detailV1?.verifications).toHaveLength(2);

    // Operator mengunggah v2 -> suara aktif v2 mulai kosong (reset otomatis per versionId)
    const afterV2 = await repo.createVersion(
      "DOC-TI-007",
      {
        namaBerkas: "SK_v2.pdf",
        mimeType: "application/pdf",
        ukuranByte: 1024 * 140,
        deskripsi: "Berkas versi perbaikan.",
        contentBytes: new Uint8Array(Buffer.from("%PDF-1.4 v2")),
      },
      DEMO_USERS.OPERATOR_PRODI,
      afterLpmReject.rowVersion,
      "Sudah diperbaiki dan dibubuhi stempel.",
    );
    expect(afterV2.status).toBe("MENUNGGU_VERIFIKASI");
    expect(afterV2.versiTerkini).toBe("v2");

    const detailAfterV2 = await repo.getDocument("DOC-TI-007");
    expect(detailAfterV2?.verifications).toEqual([]);

    // Kedua sisi menyetujui v2 -> status menjadi DISETUJUI
    const afterDekanV2 = await repo.transition(
      "DOC-TI-007",
      "APPROVE",
      DEMO_USERS.DEKAN,
      "OK Dekan.",
      afterV2.rowVersion,
    );
    expect(afterDekanV2.status).toBe("MENUNGGU_VERIFIKASI");

    const afterLpmV2 = await repo.transition(
      "DOC-TI-007",
      "APPROVE",
      DEMO_USERS.LPM,
      "OK LPM.",
      afterDekanV2.rowVersion,
    );
    expect(afterLpmV2.status).toBe("DISETUJUI");

    // Riwayat append-only tetap menyimpan seluruh unggahan (2) & seluruh keputusan (4)
    const uploadHist = await listUploadHistory({ prodiId: "TI" });
    expect(uploadHist.filter((h) => h.docId === "DOC-TI-007")).toHaveLength(2);

    const verifHist = await listVerificationHistory({ prodiId: "TI" });
    expect(verifHist.filter((h) => h.docId === "DOC-TI-007")).toHaveLength(4);
  });

  it("mengizinkan Super Admin mereset verifikasi & menghapus berkas/dokumen dengan tetap mempertahankan riwayat append-only", async () => {
    const repo = getDocumentRepository();

    const afterV1 = await repo.createVersion(
      "DOC-TI-007",
      {
        namaBerkas: "Berkas_A_v1.pdf",
        mimeType: "application/pdf",
        ukuranByte: 1024 * 100,
        deskripsi: "Berkas A versi 1.",
        contentBytes: new Uint8Array(Buffer.from("%PDF-1.4 a1")),
      },
      DEMO_USERS.OPERATOR_PRODI,
      1,
    );
    const afterRevReq = await repo.transition(
      "DOC-TI-007",
      "REQUEST_REVISION",
      DEMO_USERS.DEKAN,
      "Perlu perbaikan lampiran.",
      afterV1.rowVersion,
    );
    const afterV2 = await repo.createVersion(
      "DOC-TI-007",
      {
        namaBerkas: "Berkas_A_v2.pdf",
        mimeType: "application/pdf",
        ukuranByte: 1024 * 110,
        deskripsi: "Berkas A versi 2.",
        contentBytes: new Uint8Array(Buffer.from("%PDF-1.4 a2")),
      },
      DEMO_USERS.OPERATOR_PRODI,
      afterRevReq.rowVersion,
      "Sudah diperbaiki.",
    );
    const afterDekan = await repo.transition(
      "DOC-TI-007",
      "APPROVE",
      DEMO_USERS.DEKAN,
      "Setuju v2",
      afterV2.rowVersion,
    );
    const afterLpm = await repo.transition(
      "DOC-TI-007",
      "APPROVE",
      DEMO_USERS.LPM,
      "Setuju v2 LPM",
      afterDekan.rowVersion,
    );
    expect(afterLpm.status).toBe("DISETUJUI");

    // Peran non-Super Admin ditolak
    await expect(
      repo.resetDocumentVerification("DOC-TI-007", DEMO_USERS.DEKAN, undefined, "Coba reset"),
    ).rejects.toThrow();
    await expect(
      repo.deleteDocumentOrFile("DOC-TI-007", "file", DEMO_USERS.OPERATOR_PRODI),
    ).rejects.toThrow();

    // Super Admin mereset verifikasi -> kembali MENUNGGU_VERIFIKASI & catatan RESET_ADMIN tercatat
    const afterReset = await repo.resetDocumentVerification(
      "DOC-TI-007",
      DEMO_USERS.SUPER_ADMIN,
      undefined,
      "Verifikasi perlu diulang setelah pembaruan instrumen.",
    );
    expect(afterReset.status).toBe("MENUNGGU_VERIFIKASI");

    // Super Admin menghapus berkas terbaru (v2) -> mundur ke v1 (dengan status PERLU_REVISI sesuai suara v1)
    const afterDeleteFile = await repo.deleteDocumentOrFile(
      "DOC-TI-007",
      "file",
      DEMO_USERS.SUPER_ADMIN,
      "Salah unggah berkas revisi.",
    );
    expect(afterDeleteFile.deleted).toBe(true);
    expect(afterDeleteFile.doc?.versiTerkini).toBe("v1");
    expect(afterDeleteFile.doc?.status).toBe("PERLU_REVISI");

    // Super Admin menghapus berkas tersisa (v1) -> kembali BELUM_DIUNGGAH
    const afterDeleteV1 = await repo.deleteDocumentOrFile(
      "DOC-TI-007",
      "file",
      DEMO_USERS.SUPER_ADMIN,
    );
    expect(afterDeleteV1.deleted).toBe(true);
    expect(afterDeleteV1.doc?.versiTerkini).toBe("-");
    expect(afterDeleteV1.doc?.status).toBe("BELUM_DIUNGGAH");

    // Super Admin menghapus dokumen beserta entri aktifnya -> riwayat append-only tetap utuh
    const afterDeleteDoc = await repo.deleteDocumentOrFile(
      "DOC-TI-007",
      "document",
      DEMO_USERS.SUPER_ADMIN,
      "Butir duplikat",
    );
    expect(afterDeleteDoc).toEqual({ deleted: true, doc: null });
    expect(await repo.getDocument("DOC-TI-007")).toBeNull();

    const uploadHistAfterDelete = await listUploadHistory({ userQuery: "DOC-TI-007" });
    expect(uploadHistAfterDelete).toHaveLength(2);
    const verifHistAfterDelete = await listVerificationHistory({ userQuery: "DOC-TI-007" });
    expect(verifHistAfterDelete).toHaveLength(4); // Dekan v1 (TOLAK), Dekan v2, LPM v2, + RESET_ADMIN
    expect(verifHistAfterDelete[0]?.keputusan).toBe("RESET_ADMIN");
  });

  it("menyaring riwayat unggah dan verifikasi berdasarkan prodi, pengguna, dan rentang tanggal", async () => {
    await recordUploadHistory({
      docId: "DOC-FIL-001",
      prodiId: "FIL",
      kriteriaId: "K1",
      versionId: "DOC-FIL-001-v1",
      nomorVersi: 1,
      userId: "usr-fil-1",
      userNama: "Dosen Filsafat",
      userRole: "OPERATOR_PRODI",
      namaBerkas: "Visi_Filsafat.pdf",
      ukuranByte: 5000,
      mimeType: "application/pdf",
      driveFileId: "drv-1",
      waktu: "2026-11-10T08:00:00.000Z",
    });
    await recordUploadHistory({
      docId: "DOC-TI-099",
      prodiId: "TI",
      kriteriaId: "K2",
      versionId: "DOC-TI-099-v1",
      nomorVersi: 1,
      userId: "usr-ti-1",
      userNama: "Dosen TI Khusus",
      userRole: "OPERATOR_PRODI",
      namaBerkas: "Renstra_TI.pdf",
      ukuranByte: 8000,
      mimeType: "application/pdf",
      driveFileId: "drv-2",
      waktu: "2026-12-01T09:00:00.000Z",
    });

    await recordVerificationHistory({
      docId: "DOC-TI-099",
      prodiId: "TI",
      versionId: "DOC-TI-099-v1",
      sisi: "LPM",
      userId: "usr-lpm-1",
      userNama: "Tim LPM",
      userRole: "LPM",
      keputusan: "SETUJU",
      catatan: "Lengkap",
      waktu: "2026-12-01T10:00:00.000Z",
    });

    const filteredByProdi = await listUploadHistory({ prodiId: "TI" });
    expect(filteredByProdi.every((entry) => entry.prodiId === "TI")).toBe(true);
    expect(filteredByProdi.some((entry) => entry.docId === "DOC-TI-099")).toBe(true);

    const filteredByDateAndUser = await listUploadHistory({
      userQuery: "Filsafat",
      fromDate: "2026-11-01",
      toDate: "2026-11-15",
    });
    expect(filteredByDateAndUser).toHaveLength(1);
    expect(filteredByDateAndUser[0]?.docId).toBe("DOC-FIL-001");

    const verifFiltered = await listVerificationHistory({
      prodiId: "TI",
      userQuery: "Tim LPM",
      fromDate: "2026-12-01",
    });
    expect(verifFiltered).toHaveLength(1);
    expect(verifFiltered[0]?.sisi).toBe("LPM");
  });

  it("listVotesForDocuments mengembalikan peta suara aktif per docId dan melewati dokumen tanpa versi terkini", async () => {
    const repo = getDocumentRepository();

    const afterV1 = await repo.createVersion(
      "DOC-TI-007",
      {
        namaBerkas: "SK_v1.pdf",
        mimeType: "application/pdf",
        ukuranByte: 2048,
        deskripsi: "Berkas versi 1",
        contentBytes: new Uint8Array(Buffer.from("%PDF-1.4 v1")),
      },
      DEMO_USERS.OPERATOR_PRODI,
      1,
    );

    await repo.transition(
      "DOC-TI-007",
      "APPROVE",
      DEMO_USERS.WADEK,
      "Sudah lengkap dari sisi pimpinan.",
      afterV1.rowVersion,
    );

    const detailV1 = await repo.getDocument("DOC-TI-007");
    const docEmpty = await repo.getDocument("DOC-TI-008");

    const votesByDocId = await listVotesForDocuments([
      {
        docId: "DOC-TI-007",
        currentVersionId: detailV1?.doc.currentVersionId,
      },
      {
        docId: docEmpty?.doc.docId ?? "DOC-TI-008",
        currentVersionId: docEmpty?.doc.currentVersionId,
      },
    ]);

    expect(votesByDocId["DOC-TI-007"]).toHaveLength(1);
    expect(votesByDocId["DOC-TI-007"]?.[0]?.sisi).toBe("PIMPINAN");
    expect(votesByDocId["DOC-TI-007"]?.[0]?.userNama).toBe(DEMO_USERS.WADEK.nama);
    expect(votesByDocId["DOC-TI-008"]).toBeUndefined();

    const maskedForDekan = maskVotesForViewer(votesByDocId, "DEKAN");
    expect(maskedForDekan["DOC-TI-007"]?.[0]?.userNama).toBe("");
    expect(maskedForDekan["DOC-TI-007"]?.[0]?.sisi).toBe("PIMPINAN");

    const unmaskedForAdmin = maskVotesForViewer(votesByDocId, "SUPER_ADMIN");
    expect(unmaskedForAdmin["DOC-TI-007"]?.[0]?.userNama).toBe(DEMO_USERS.WADEK.nama);
  });

  it("menolak verifikasi ganda dari sisi yang sama (Wadek ACC -> Dekan ditolak) dan mendeteksi status sisi pada hasSideAlreadyVoted", async () => {
    const repo = getDocumentRepository();

    const afterV1 = await repo.createVersion(
      "DOC-TI-007",
      {
        namaBerkas: "SK_v1.pdf",
        mimeType: "application/pdf",
        ukuranByte: 4096,
        deskripsi: "Berkas versi 1",
        contentBytes: new Uint8Array(Buffer.from("%PDF-1.4 v1")),
      },
      DEMO_USERS.OPERATOR_PRODI,
      1,
    );

    const afterWadek = await repo.transition(
      "DOC-TI-007",
      "APPROVE",
      DEMO_USERS.WADEK,
      "Disetujui oleh Wadek.",
      afterV1.rowVersion,
    );

    const detail = await repo.getDocument("DOC-TI-007");
    const activeVotes = detail?.verifications ?? [];
    expect(hasSideAlreadyVoted(activeVotes, "WADEK")).toBe(true);
    expect(hasSideAlreadyVoted(activeVotes, "DEKAN")).toBe(true);
    expect(hasSideAlreadyVoted(activeVotes, "LPM")).toBe(false);

    // Dekan berada di sisi PIMPINAN yang sama dengan Wadek, sehingga verifikasi ulang ditolak server
    await expect(
      repo.transition("DOC-TI-007", "APPROVE", DEMO_USERS.DEKAN, "", afterWadek.rowVersion),
    ).rejects.toThrow("Sisi Pimpinan");
  });

  it("normalizeHistoryDateRange membatasi rentang tanggal riwayat antara 2026-01-01 s.d. hari ini dan menolak rentang terbalik", () => {
    const clamped = normalizeHistoryDateRange("2025-11-01", "2027-05-01", "2026-12-08");
    expect(clamped).toEqual({
      ok: true,
      fromDate: MIN_HISTORY_DATE,
      toDate: "2026-12-08",
    });

    const invalid = normalizeHistoryDateRange("2026-12-08", "2026-11-01", "2026-12-08");
    expect(invalid.ok).toBe(false);

    expect(formatDateOnlyWib("2026-01-01")).toContain("2026");
  });
});
