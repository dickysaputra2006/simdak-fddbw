import ExcelJS from "exceljs";
import type { CsvExportRow } from "@/features/reporting/csv-builder";
import { calculateStats } from "@/lib/stats";
import type { Doc } from "@/lib/domain/types";

export interface ExcelSummaryProdiEntry {
  prodiNama: string;
  docs: readonly Doc[];
}

export interface BuildAccreditationExcelOptions {
  scopeLabel: string;
  exportedAtWib: string;
  prodiGroups: ReadonlyArray<{
    prodiNama: string;
    docs: readonly Doc[];
    rows: readonly CsvExportRow[];
  }>;
}

const FORMULA_INJECTION_PREFIX_RE = /^[=+\-@\t\r]/;
const INVALID_SHEET_CHARS_RE = /[:\\/?*\[\]]/g;

const DETAIL_HEADERS = [
  "No",
  "Kriteria",
  "Bagian / Subkriteria",
  "Kode Dokumen",
  "Nama Dokumen",
  "Diunggah Oleh",
  "Tanggal Upload",
  "Status",
  "Diverifikasi Oleh (Pimpinan)",
  "Diverifikasi Oleh (LPM)",
  "Catatan",
] as const;

const SUMMARY_HEADERS = [
  "No",
  "Program Studi",
  "Kebutuhan",
  "Terunggah",
  "Disetujui",
  "Menunggu Verifikasi",
  "Perlu Revisi",
  "Belum Diunggah",
  "Progres Unggah (%)",
  "Progres Disetujui (%)",
] as const;

export function escapeExcelCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return "-";
  }
  const raw = String(value).replace(/\r\n/g, "\n").trim();
  if (!raw) {
    return "-";
  }
  return raw !== "-" && FORMULA_INJECTION_PREFIX_RE.test(raw) ? `'${raw}` : raw;
}

function sanitizeWorksheetName(rawName: string, usedNames: Set<string>): string {
  const cleaned = rawName.replace(INVALID_SHEET_CHARS_RE, " ").trim() || "Program Studi";
  const base = cleaned.slice(0, 31);
  let candidate = base;
  let counter = 2;

  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` (${counter})`;
    candidate = `${base.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
    counter += 1;
  }

  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function getStatusCellStyle(statusLabel: string): { fillArgb: string; fontArgb: string } {
  const normalized = statusLabel.trim().toLowerCase();
  if (normalized === "disetujui") {
    return { fillArgb: "FFDCFCE7", fontArgb: "FF166534" };
  }
  if (normalized.includes("menunggu")) {
    return { fillArgb: "FFFEF3C7", fontArgb: "FF92400E" };
  }
  if (normalized.includes("revisi")) {
    return { fillArgb: "FFFEE2E2", fontArgb: "FF991B1B" };
  }
  return { fillArgb: "FFF1F5F9", fontArgb: "FF475569" };
}

function applyThinBorder(cell: ExcelJS.Cell): void {
  cell.border = {
    top: { style: "thin", color: { argb: "FFCBD5E1" } },
    left: { style: "thin", color: { argb: "FFCBD5E1" } },
    bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    right: { style: "thin", color: { argb: "FFCBD5E1" } },
  };
}

function styleHeaderRow(row: ExcelJS.Row, columnCount: number): void {
  row.height = 26;
  for (let col = 1; col <= columnCount; col += 1) {
    const cell = row.getCell(col);
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0B4F3A" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    applyThinBorder(cell);
  }
}

/**
 * Membangun buku kerja Excel (.xlsx) terformat rapi berisi sheet Ringkasan
 * serta sheet rincian dokumen terpisah per Program Studi.
 */
export async function buildAccreditationExcelBuffer(
  options: BuildAccreditationExcelOptions,
): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistem Dokumen Akreditasi Fakultas Dharma Duta dan Brahma Widya";
  workbook.created = new Date();

  const usedSheetNames = new Set<string>(["ringkasan"]);

  // 1. Sheet Ringkasan Progres Fakultas / Prodi
  const summarySheet = workbook.addWorksheet("Ringkasan", {
    views: [{ state: "frozen", ySplit: 4 }],
  });

  summarySheet.mergeCells("A1:J1");
  const titleCell = summarySheet.getCell("A1");
  titleCell.value = "REKAPITULASI DOKUMEN AKREDITASI — FAKULTAS DHARMA DUTA DAN BRAHMA WIDYA";
  titleCell.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FF0B4F3A" } };
  titleCell.alignment = { vertical: "middle", horizontal: "left" };
  summarySheet.getRow(1).height = 26;

  summarySheet.mergeCells("A2:J2");
  const subtitleCell = summarySheet.getCell("A2");
  subtitleCell.value = `Cakupan: ${options.scopeLabel}  |  Dicetak: ${options.exportedAtWib}`;
  subtitleCell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF475569" } };
  subtitleCell.alignment = { vertical: "middle", horizontal: "left" };
  summarySheet.getRow(2).height = 18;

  const summaryHeaderRow = summarySheet.getRow(4);
  summaryHeaderRow.values = [...SUMMARY_HEADERS];
  styleHeaderRow(summaryHeaderRow, SUMMARY_HEADERS.length);
  summarySheet.autoFilter = "A4:J4";

  let totalKebutuhan = 0;
  let totalTerunggah = 0;
  let totalDisetujui = 0;
  let totalMenunggu = 0;
  let totalRevisi = 0;
  let totalBelum = 0;

  options.prodiGroups.forEach((group, idx) => {
    const stats = calculateStats(group.docs);
    totalKebutuhan += stats.kebutuhan;
    totalTerunggah += stats.terunggah;
    totalDisetujui += stats.disetujui;
    totalMenunggu += stats.menunggu;
    totalRevisi += stats.revisi;
    totalBelum += stats.belum;

    const row = summarySheet.addRow([
      idx + 1,
      group.prodiNama,
      stats.kebutuhan,
      stats.terunggah,
      stats.disetujui,
      stats.menunggu,
      stats.revisi,
      stats.belum,
      stats.progresUnggah,
      stats.progresPersetujuan,
    ]);
    row.height = 21;
    const isEven = idx % 2 === 1;

    for (let col = 1; col <= SUMMARY_HEADERS.length; col += 1) {
      const cell = row.getCell(col);
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      if (isEven) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
      if (col === 1) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
      } else if (col === 2) {
        cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
        cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } };
      } else {
        cell.alignment = { vertical: "middle", horizontal: "right" };
        cell.numFmt = col >= 9 ? '0"%"' : "#,##0";
      }
      applyThinBorder(cell);
    }
  });

  const totalUnggahPct =
    totalKebutuhan > 0 ? Math.round((totalTerunggah / totalKebutuhan) * 100) : 0;
  const totalSetujuPct =
    totalKebutuhan > 0 ? Math.round((totalDisetujui / totalKebutuhan) * 100) : 0;

  const totalRow = summarySheet.addRow([
    "",
    "Total Keseluruhan",
    totalKebutuhan,
    totalTerunggah,
    totalDisetujui,
    totalMenunggu,
    totalRevisi,
    totalBelum,
    totalUnggahPct,
    totalSetujuPct,
  ]);
  totalRow.height = 23;
  for (let col = 1; col <= SUMMARY_HEADERS.length; col += 1) {
    const cell = totalRow.getCell(col);
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0B4F3A" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFECFDF5" } };
    cell.alignment =
      col <= 2
        ? { vertical: "middle", horizontal: "left" }
        : { vertical: "middle", horizontal: "right" };
    if (col >= 3) {
      cell.numFmt = col >= 9 ? '0"%"' : "#,##0";
    }
    applyThinBorder(cell);
  }

  const summaryWidths = [6, 32, 13, 13, 13, 21, 14, 16, 20, 21];
  summaryWidths.forEach((width, index) => {
    summarySheet.getColumn(index + 1).width = width;
  });

  // 2. Sheet Detail Terpisah per Program Studi
  for (const group of options.prodiGroups) {
    const sheetName = sanitizeWorksheetName(group.prodiNama, usedSheetNames);
    const sheet = workbook.addWorksheet(sheetName, {
      views: [{ state: "frozen", ySplit: 4 }],
    });

    sheet.mergeCells("A1:K1");
    const prodiTitle = sheet.getCell("A1");
    prodiTitle.value = `RINCIAN DOKUMEN AKREDITASI — ${group.prodiNama.toUpperCase()}`;
    prodiTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FF0B4F3A" } };
    prodiTitle.alignment = { vertical: "middle", horizontal: "left" };
    sheet.getRow(1).height = 24;

    sheet.mergeCells("A2:K2");
    const prodiMeta = sheet.getCell("A2");
    prodiMeta.value = `Dicetak: ${options.exportedAtWib}  |  Jumlah Dokumen: ${group.rows.length}`;
    prodiMeta.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF475569" } };
    prodiMeta.alignment = { vertical: "middle", horizontal: "left" };
    sheet.getRow(2).height = 18;

    const headerRow = sheet.getRow(4);
    headerRow.values = [...DETAIL_HEADERS];
    styleHeaderRow(headerRow, DETAIL_HEADERS.length);
    sheet.autoFilter = "A4:K4";

    const sortedRows = group.rows.slice().sort((a, b) => {
      if (a.kriteriaUrutan !== b.kriteriaUrutan) {
        return a.kriteriaUrutan - b.kriteriaUrutan;
      }
      return a.kodeDokumen.localeCompare(b.kodeDokumen, "id");
    });

    if (sortedRows.length === 0) {
      sheet.mergeCells("A5:K5");
      const emptyCell = sheet.getCell("A5");
      emptyCell.value = "Belum ada kebutuhan dokumen pada program studi ini.";
      emptyCell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF64748B" } };
      emptyCell.alignment = { vertical: "middle", horizontal: "center" };
      sheet.getRow(5).height = 24;
      for (let col = 1; col <= DETAIL_HEADERS.length; col += 1) {
        applyThinBorder(sheet.getRow(5).getCell(col));
      }
    } else {
      sortedRows.forEach((item, idx) => {
        const statusText = escapeExcelCell(item.statusLabel);
        const row = sheet.addRow([
          idx + 1,
          escapeExcelCell(item.kriteriaLabel),
          escapeExcelCell(item.subkriteriaLabel),
          escapeExcelCell(item.kodeDokumen),
          escapeExcelCell(item.namaDokumen),
          escapeExcelCell(item.diunggahOleh),
          escapeExcelCell(item.tanggalUpload),
          statusText,
          escapeExcelCell(item.verifikatorPimpinan),
          escapeExcelCell(item.verifikatorLpm),
          escapeExcelCell(item.catatan),
        ]);
        const isEven = idx % 2 === 1;
        row.height = 24;

        for (let col = 1; col <= DETAIL_HEADERS.length; col += 1) {
          const cell = row.getCell(col);
          cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
          if (isEven) {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
          }
          if (col === 1 || col === 4) {
            cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
          } else if (col === 8) {
            const style = getStatusCellStyle(statusText);
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: style.fillArgb } };
            cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: style.fontArgb } };
            cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
          } else {
            cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
          }
          applyThinBorder(cell);
        }
      });
    }

    const detailWidths = [6, 26, 26, 16, 38, 22, 22, 22, 26, 26, 36];
    detailWidths.forEach((width, index) => {
      sheet.getColumn(index + 1).width = width;
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(arrayBuffer);
}

export function buildExcelExportFileName(scopeName?: string): string {
  const baseName = scopeName?.trim() || "Fakultas Dharma Duta dan Brahma Widya";
  const sanitized = baseName
    .replace(/[^a-zA-Z0-9\s_-]/g, "")
    .trim()
    .replace(/\s+/g, "_");
  return `Rekapitulasi_Akreditasi_${sanitized || "Semua_Program_Studi"}.xlsx`;
}
