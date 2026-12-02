import { beforeEach, describe, expect, it } from "vitest";
import { resetMockRepositoryState } from "@/lib/repository/mock/mock-repository";
import { getDocumentRepository } from "@/lib/repository";
import { formatDateTimeWib, formatFileSize } from "@/lib/format";
import { calculateStats } from "@/lib/stats";

describe("Perhitungan statistik dashboard (src/lib/stats.ts) & Repository Mock (SEED_DATA.md)", () => {
  beforeEach(() => {
    resetMockRepositoryState();
  });

  it("menangani daftar dokumen kosong tanpa pembagian nol", () => {
    const empty = calculateStats([]);
    expect(empty).toEqual({
      kebutuhan: 0,
      terunggah: 0,
      disetujui: 0,
      menunggu: 0,
      revisi: 0,
      belum: 0,
      progresUnggah: 0,
      progresPersetujuan: 0,
      persenDisetujui: 0,
      persenMenunggu: 0,
      persenRevisi: 0,
      persenBelum: 0,
    });
  });

  it("menghasilkan angka total Prodi TI yang sama persis dengan SEED_DATA.md dan mockup", async () => {
    const repo = getDocumentRepository();
    const tiStats = await repo.stats({ prodiId: "TI" });

    expect(tiStats).toEqual({
      kebutuhan: 250,
      terunggah: 195,
      disetujui: 155,
      menunggu: 30,
      revisi: 10,
      belum: 55,
      progresUnggah: 78,
      progresPersetujuan: 62,
      persenDisetujui: 62,
      persenMenunggu: 12,
      persenRevisi: 4,
      persenBelum: 22,
    });

    // Pastikan total persentase per status = 100% sesuai DESIGN_SYSTEM.md §6 #2
    expect(
      tiStats.persenDisetujui + tiStats.persenMenunggu + tiStats.persenRevisi + tiStats.persenBelum,
    ).toBe(100);
  });

  it("menghasilkan angka kartu kriteria K1 s.d. K9 yang sama persis dengan tabel SEED_DATA.md", async () => {
    const repo = getDocumentRepository();
    const criteriaStats = await repo.listCriteriaStats("TI");

    expect(criteriaStats).toHaveLength(9);

    const compact = criteriaStats.map((item) => ({
      kode: item.kriteria.kriteriaId,
      nama: item.kriteria.nama,
      ikon: item.kriteria.ikon,
      kebutuhan: item.stats.kebutuhan,
      terunggah: item.stats.terunggah,
      disetujui: item.stats.disetujui,
      menunggu: item.stats.menunggu,
      revisi: item.stats.revisi,
      belum: item.stats.belum,
      progresUnggah: item.stats.progresUnggah,
      progresPersetujuan: item.stats.progresPersetujuan,
    }));

    expect(compact).toEqual([
      {
        kode: "K1",
        nama: "Visi, Misi, Tujuan, Strategi",
        ikon: "target",
        kebutuhan: 25,
        terunggah: 20,
        disetujui: 16,
        menunggu: 3,
        revisi: 1,
        belum: 5,
        progresUnggah: 80,
        progresPersetujuan: 64,
      },
      {
        kode: "K2",
        nama: "Tata Pamong & Kerja Sama",
        ikon: "network",
        kebutuhan: 25,
        terunggah: 20,
        disetujui: 16,
        menunggu: 4,
        revisi: 0,
        belum: 5,
        progresUnggah: 80,
        progresPersetujuan: 64,
      },
      {
        kode: "K3",
        nama: "Mahasiswa",
        ikon: "users",
        kebutuhan: 30,
        terunggah: 23,
        disetujui: 18,
        menunggu: 3,
        revisi: 2,
        belum: 7,
        progresUnggah: 77,
        progresPersetujuan: 60,
      },
      {
        kode: "K4",
        nama: "Sumber Daya Manusia",
        ikon: "user-check",
        kebutuhan: 25,
        terunggah: 18,
        disetujui: 14,
        menunggu: 3,
        revisi: 1,
        belum: 7,
        progresUnggah: 72,
        progresPersetujuan: 56,
      },
      {
        kode: "K5",
        nama: "Keuangan & Sarana Prasarana",
        ikon: "database",
        kebutuhan: 35,
        terunggah: 28,
        disetujui: 22,
        menunggu: 4,
        revisi: 2,
        belum: 7,
        progresUnggah: 80,
        progresPersetujuan: 63,
      },
      {
        kode: "K6",
        nama: "Pendidikan",
        ikon: "book-open",
        kebutuhan: 35,
        terunggah: 29,
        disetujui: 24,
        menunggu: 4,
        revisi: 1,
        belum: 6,
        progresUnggah: 83,
        progresPersetujuan: 69,
      },
      {
        kode: "K7",
        nama: "Penelitian",
        ikon: "flask-conical",
        kebutuhan: 25,
        terunggah: 19,
        disetujui: 15,
        menunggu: 3,
        revisi: 1,
        belum: 6,
        progresUnggah: 76,
        progresPersetujuan: 60,
      },
      {
        kode: "K8",
        nama: "Pengabdian kepada Masyarakat",
        ikon: "hand-heart",
        kebutuhan: 25,
        terunggah: 20,
        disetujui: 16,
        menunggu: 3,
        revisi: 1,
        belum: 5,
        progresUnggah: 80,
        progresPersetujuan: 64,
      },
      {
        kode: "K9",
        nama: "Luaran & Capaian",
        ikon: "trophy",
        kebutuhan: 25,
        terunggah: 18,
        disetujui: 14,
        menunggu: 3,
        revisi: 1,
        belum: 7,
        progresUnggah: 72,
        progresPersetujuan: 56,
      },
    ]);
  });

  it("memastikan 250 doc_id unik serta mengunci DOC-TI-001, DOC-TI-002, dan DOC-TI-003 sesuai SEED_DATA.md", async () => {
    const repo = getDocumentRepository();
    const allPage = await repo.listDocuments({ prodiId: "TI", page: 1, pageSize: 500 });

    expect(allPage.total).toBe(250);
    const uniqueIds = new Set(allPage.items.map((doc) => doc.docId));
    expect(uniqueIds.size).toBe(250);

    // Semua dokumen terunggah wajib memiliki versi v1 dan pengunggah Operator TI
    for (const doc of allPage.items) {
      const detail = await repo.getDocument(doc.docId);
      expect(detail).not.toBeNull();
      if (doc.status === "BELUM_DIUNGGAH") {
        expect(detail?.versions).toHaveLength(0);
      } else {
        expect(detail?.versions.length).toBeGreaterThanOrEqual(1);
        expect(detail?.versions[0]?.diunggahOleh).toBe("Operator TI");
      }
    }

    // Dokumen terbaru mobile: DOC-TI-001 dan DOC-TI-002 di urutan teratas
    const recent = await repo.listRecentDocuments("TI", 2);
    expect(recent.map((d) => d.docId)).toEqual(["DOC-TI-001", "DOC-TI-002"]);
    expect(recent[0]?.namaDokumen).toBe("SK Kurikulum Prodi TI 2026");
    expect(recent[0]?.status).toBe("MENUNGGU_VERIFIKASI");
    expect(recent[1]?.namaDokumen).toBe("Rencana Pembelajaran Semester");
    expect(recent[1]?.status).toBe("DISETUJUI");

    // Detail DOC-TI-003 terkunci sesuai mockup mobile
    const doc003 = await repo.getDocument("DOC-TI-003");
    expect(doc003).not.toBeNull();
    expect(doc003?.doc.namaDokumen).toBe("Laporan Evaluasi Pembelajaran");
    expect(doc003?.doc.status).toBe("PERLU_REVISI");
    expect(doc003?.kriteria.kriteriaId).toBe("K6");
    expect(doc003?.subkriteria.subkriteriaId).toBe("K6.3");
    expect(doc003?.versions[0]?.diunggahOleh).toBe("Operator TI");
    expect(formatFileSize(doc003?.versions[0]?.ukuranByte ?? 0)).toBe("2,8 MB");
    expect(formatDateTimeWib(doc003?.versions[0]?.diunggahPada ?? "")).toBe(
      "3 Nov 2026, 10.15 WIB",
    );
    expect(doc003?.doc.deskripsi).toBe(
      "Laporan evaluasi pelaksanaan pembelajaran Semester Ganjil 2025/2026.",
    );
    expect(doc003?.notes).toHaveLength(1);
    expect(doc003?.notes[0]?.peranPenulis).toBe("DEKAN");
  });
});
