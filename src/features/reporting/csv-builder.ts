export const CSV_EXPORT_HEADERS = [
  "Program Studi",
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

export interface CsvExportRow {
  prodiNama: string;
  kriteriaUrutan: number;
  kriteriaLabel: string;
  subkriteriaLabel: string;
  kodeDokumen: string;
  namaDokumen: string;
  diunggahOleh: string | null | undefined;
  tanggalUpload: string | null | undefined;
  statusLabel: string;
  verifikatorPimpinan: string | null | undefined;
  verifikatorLpm: string | null | undefined;
  catatan: string | null | undefined;
}

const FORMULA_INJECTION_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Meng-escape nilai sel CSV agar aman dibuka di Excel:
 * - Mengubah null/undefined/string kosong menjadi "-".
 * - Menetralisir formula injection Excel (=, +, -, @, tab, cr) kecuali tanda "-" tunggal.
 * - Membungkus dengan kutip ganda jika mengandung koma, kutip ganda, atau newline.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return "-";
  }
  const raw = String(value).replace(/\r\n/g, "\n").trim();
  if (!raw) {
    return "-";
  }

  const safe = raw !== "-" && FORMULA_INJECTION_PREFIX_RE.test(raw) ? `'${raw}` : raw;

  if (safe.includes(",") || safe.includes('"') || safe.includes("\n")) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Membangun isi file CSV UTF-8 dengan BOM, terurut konsisten (Program Studi -> Kriteria -> Kode Dokumen).
 */
export function buildAccreditationCsv(rows: readonly CsvExportRow[]): string {
  const sorted = rows.slice().sort((a, b) => {
    const byProdi = a.prodiNama.localeCompare(b.prodiNama, "id");
    if (byProdi !== 0) {
      return byProdi;
    }
    if (a.kriteriaUrutan !== b.kriteriaUrutan) {
      return a.kriteriaUrutan - b.kriteriaUrutan;
    }
    return a.kodeDokumen.localeCompare(b.kodeDokumen, "id");
  });

  const lines: string[] = [CSV_EXPORT_HEADERS.map((header) => escapeCsvCell(header)).join(",")];

  for (const row of sorted) {
    lines.push(
      [
        escapeCsvCell(row.prodiNama),
        escapeCsvCell(row.kriteriaLabel),
        escapeCsvCell(row.subkriteriaLabel),
        escapeCsvCell(row.kodeDokumen),
        escapeCsvCell(row.namaDokumen),
        escapeCsvCell(row.diunggahOleh),
        escapeCsvCell(row.tanggalUpload),
        escapeCsvCell(row.statusLabel),
        escapeCsvCell(row.verifikatorPimpinan),
        escapeCsvCell(row.verifikatorLpm),
        escapeCsvCell(row.catatan),
      ].join(","),
    );
  }

  return `\uFEFF${lines.join("\r\n")}`;
}

export function buildExportFileName(scopeName?: string): string {
  const baseName = scopeName?.trim() || "Fakultas Dharma Duta dan Brahma Widya";
  const sanitized = baseName
    .replace(/[^a-zA-Z0-9\s_-]/g, "")
    .trim()
    .replace(/\s+/g, "_");
  return `Rekapitulasi_Akreditasi_${sanitized || "Semua_Program_Studi"}.csv`;
}
