import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  buildAccreditationCsv,
  buildExportFileName,
  CSV_EXPORT_HEADERS,
  escapeCsvCell,
} from "@/features/reporting/csv-builder";
import {
  buildAccreditationExcelBuffer,
  buildExcelExportFileName,
  escapeExcelCell,
} from "@/features/reporting/excel-builder";
import { formatDateTimeCsvWib } from "@/lib/format";

describe("Fase 5 — Format Tanggal CSV, Escape Excel, & Export CSV Rapi", () => {
  it("memformat tanggal ISO ke DD-MM-YYYY HH:mm zona Asia/Jakarta dan '-' untuk nilai kosong", () => {
    expect(formatDateTimeCsvWib("2026-11-03T03:15:00.000Z")).toBe("03-11-2026 10:15");
    expect(formatDateTimeCsvWib("-")).toBe("-");
    expect(formatDateTimeCsvWib("")).toBe("-");
    expect(formatDateTimeCsvWib(null)).toBe("-");
    expect(formatDateTimeCsvWib(undefined)).toBe("-");
  });

  it("meng-escape koma, kutip ganda, newline, null/undefined, dan menetralisir formula injection", () => {
    expect(escapeCsvCell(null)).toBe("-");
    expect(escapeCsvCell(undefined)).toBe("-");
    expect(escapeCsvCell("")).toBe("-");
    expect(escapeCsvCell("-")).toBe("-");
    expect(escapeCsvCell("Biasa, dengan koma")).toBe('"Biasa, dengan koma"');
    expect(escapeCsvCell('Judul "Khusus"')).toBe('"Judul ""Khusus"""');
    expect(escapeCsvCell("Baris 1\nBaris 2")).toBe('"Baris 1\nBaris 2"');
    expect(escapeCsvCell("=SUM(A1:A5)")).toBe("'=SUM(A1:A5)");
    expect(escapeCsvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
  });

  it("membangun CSV ber-BOM UTF-8 dengan header Bahasa Indonesia, pengurutan Prodi->Kriteria, dan tanpa singkatan FDDBW", () => {
    const csv = buildAccreditationCsv([
      {
        prodiNama: "Teknologi Informasi",
        kriteriaUrutan: 6,
        kriteriaLabel: "K6 — Pendidikan",
        subkriteriaLabel: "Kurikulum",
        kodeDokumen: "DOC-TI-002",
        namaDokumen: "Dokumen Kurikulum, RPS, dan Silabus",
        diunggahOleh: "Dosen Teknologi Informasi",
        tanggalUpload: "03-11-2026 10:15",
        statusLabel: "Disetujui",
        verifikatorPimpinan: "Dekan (Setuju)",
        verifikatorLpm: "Tim Lembaga Penjaminan Mutu (Setuju)",
        catatan: 'Sudah sesuai "standar" akreditasi',
      },
      {
        prodiNama: "Filsafat",
        kriteriaUrutan: 1,
        kriteriaLabel: "K1 — Visi, Misi, Tujuan, Strategi",
        subkriteriaLabel: "Visi, Misi, Tujuan, dan Strategi (VMTS)",
        kodeDokumen: "DOC-FIL-001",
        namaDokumen: "Dokumen VMTS Filsafat",
        diunggahOleh: undefined,
        tanggalUpload: null,
        statusLabel: "Belum Diunggah",
        verifikatorPimpinan: null,
        verifikatorLpm: undefined,
        catatan: "",
      },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).not.toContain("null");
    expect(csv).not.toContain("undefined");
    expect(csv).not.toContain("FDDBW");

    const lines = csv.slice(1).split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(CSV_EXPORT_HEADERS.join(","));

    // Filsafat harus tampil lebih dulu daripada Teknologi Informasi
    expect(lines[1]).toContain("Filsafat");
    expect(lines[1]).toContain("DOC-FIL-001");
    expect(lines[2]).toContain("Teknologi Informasi");
    expect(lines[2]).toContain("DOC-TI-002");
    expect(lines[2]).toContain("Dekan (Setuju)");
    expect(lines[2]).toContain("Tim Lembaga Penjaminan Mutu (Setuju)");
    expect(lines[2]).toContain('"Sudah sesuai ""standar"" akreditasi"');

    const fileName = buildExportFileName("Teknologi Informasi");
    expect(fileName).toBe("Rekapitulasi_Akreditasi_Teknologi_Informasi.csv");
    expect(fileName).not.toContain("FDDBW");
  });

  it("membangun file Excel (.xlsx) rapi dengan sheet Ringkasan dan sheet terpisah per Program Studi", async () => {
    expect(escapeExcelCell("=SUM(A1:B2)")).toBe("'=SUM(A1:B2)");
    expect(buildExcelExportFileName("Teknologi Informasi")).toBe(
      "Rekapitulasi_Akreditasi_Teknologi_Informasi.xlsx",
    );

    const bytes = await buildAccreditationExcelBuffer({
      scopeLabel: "Semua Program Studi",
      exportedAtWib: "08-12-2026 18:50",
      prodiGroups: [
        {
          prodiNama: "Teknologi Informasi",
          docs: [
            {
              docId: "DOC-TI-001",
              prodiId: "TI",
              kriteriaId: "K1",
              subkriteriaId: "K1.1",
              namaDokumen: "Dokumen Visi Misi",
              status: "MENUNGGU_VERIFIKASI",
              versiTerkini: "v1",
              currentVersionId: "VER-1",
              deskripsi: "Deskripsi",
              diperbaruiPada: "2026-12-08T10:00:00.000Z",
              rowVersion: 1,
            },
          ],
          rows: [
            {
              prodiNama: "Teknologi Informasi",
              kriteriaUrutan: 1,
              kriteriaLabel: "K1 — Visi, Misi, Tujuan, Strategi",
              subkriteriaLabel: "Visi dan Misi",
              kodeDokumen: "DOC-TI-001",
              namaDokumen: "Dokumen Visi Misi",
              diunggahOleh: "Dosen 1 Teknologi Informasi",
              tanggalUpload: "08-12-2026 17:00",
              statusLabel: "Menunggu Verifikasi",
              verifikatorPimpinan: "-",
              verifikatorLpm: "-",
              catatan: "=SUM(1,2)",
            },
          ],
        },
        {
          prodiNama: "Filsafat",
          docs: [],
          rows: [],
        },
      ],
    });

    // Penanda berkas ZIP/XLSX ("PK")
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);

    expect(wb.worksheets.map((ws) => ws.name)).toEqual([
      "Ringkasan",
      "Teknologi Informasi",
      "Filsafat",
    ]);

    const tiSheet = wb.getWorksheet("Teknologi Informasi")!;
    expect(tiSheet.getCell("D5").value).toBe("DOC-TI-001");
    expect(tiSheet.getCell("H5").value).toBe("Menunggu Verifikasi");
    expect(tiSheet.getCell("K5").value).toBe("'=SUM(1,2)");
  });
});
