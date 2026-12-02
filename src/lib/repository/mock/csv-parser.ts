import {
  DOC_STATUSES,
  type Doc,
  type DocStatus,
  type DocVersion,
  type Note,
} from "@/lib/domain/types";

export interface ParsedSeedStore {
  docs: Doc[];
  versionsByDocId: Map<string, DocVersion[]>;
  notesByDocId: Map<string, Note[]>;
}

const VALID_STATUS_SET = new Set<string>(DOC_STATUSES);

const DOC_TI_003_SIZE_BYTES = Math.round(2.8 * 1024 * 1024);
const DOC_TI_003_UPLOADED_AT = "2026-11-03T03:15:00.000Z"; // 3 Nov 2026, 10.15 WIB
const DOC_TI_003_DESCRIPTION =
  "Laporan evaluasi pelaksanaan pembelajaran Semester Ganjil 2025/2026.";

/**
 * Mengurai satu baris CSV berformat RFC-4180 (mendukung tanda kutip ganda untuk nilai berkoma).
 */
export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }

  fields.push(current);
  return fields;
}

function parseRegistrationNumber(docId: string): number {
  const match = /-(\d+)$/.exec(docId);
  return match ? Number.parseInt(match[1] ?? "0", 10) : 0;
}

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function deterministicSha256(docId: string, versionNumber: number): string {
  const seed = `${docId}-v${versionNumber}`;
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;

  for (let i = 0; i < seed.length; i += 1) {
    const code = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }

  const hex1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const hex2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `${hex1}${hex2}`.repeat(4);
}

function deterministicTimestamp(docId: string, regNumber: number): string {
  if (docId === "DOC-TI-001") {
    return "2026-11-05T02:30:00.000Z";
  }
  if (docId === "DOC-TI-002") {
    return "2026-11-04T06:45:00.000Z";
  }
  if (docId === "DOC-TI-003") {
    return DOC_TI_003_UPLOADED_AT;
  }

  // Untuk DOC-TI-004 s.d. DOC-TI-250: waktu deterministik sebelum 3 Nov 2026
  const baseMs = Date.UTC(2026, 10, 2, 9, 0, 0); // 2 Nov 2026 09:00 UTC
  const offsetMinutes = regNumber * 197;
  return new Date(baseMs - offsetMinutes * 60_000).toISOString();
}

function deterministicSizeBytes(docId: string, regNumber: number): number {
  if (docId === "DOC-TI-003") {
    return DOC_TI_003_SIZE_BYTES;
  }
  const kilobytes = 420 + ((regNumber * 173) % 3400);
  return kilobytes * 1024;
}

function deterministicDescription(
  docId: string,
  namaDokumen: string,
  subkriteriaId: string,
): string {
  if (docId === "DOC-TI-003") {
    return DOC_TI_003_DESCRIPTION;
  }
  return `Dokumen bukti akreditasi ${namaDokumen} pada subkriteria ${subkriteriaId}.`;
}

/**
 * Mengurai seluruh isi berkas CSV seed menjadi struktur penyimpanan memori deterministik.
 */
export function parseSeedCsv(csvContent: string): ParsedSeedStore {
  const rawLines = csvContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (rawLines.length < 2) {
    throw new Error("Berkas CSV seed kosong atau tidak memiliki baris data.");
  }

  const headerFields = parseCsvLine(rawLines[0] ?? "");
  const expectedHeaders = [
    "doc_id",
    "prodi_id",
    "kriteria_id",
    "subkriteria_id",
    "nama_dokumen",
    "status",
    "versi_terkini",
  ];

  if (headerFields.join(",") !== expectedHeaders.join(",")) {
    throw new Error(`Header CSV tidak sesuai spesifikasi: ${headerFields.join(",")}`);
  }

  const docs: Doc[] = [];
  const versionsByDocId = new Map<string, DocVersion[]>();
  const notesByDocId = new Map<string, Note[]>();
  const seenIds = new Set<string>();

  for (let lineIdx = 1; lineIdx < rawLines.length; lineIdx += 1) {
    const line = rawLines[lineIdx] ?? "";
    const cols = parseCsvLine(line);
    if (cols.length !== 7) {
      throw new Error(`Baris CSV ke-${lineIdx + 1} tidak memiliki 7 kolom: ${line}`);
    }

    const [docId, prodiId, kriteriaId, subkriteriaId, namaDokumen, rawStatus, rawVersi] = cols as [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];

    if (seenIds.has(docId)) {
      throw new Error(`Ditemukan doc_id duplikat pada CSV seed: ${docId}`);
    }
    seenIds.add(docId);

    if (!VALID_STATUS_SET.has(rawStatus)) {
      throw new Error(`Status dokumen tidak sah pada ${docId}: ${rawStatus}`);
    }

    const status = rawStatus as DocStatus;
    const regNumber = parseRegistrationNumber(docId);
    const timestamp = deterministicTimestamp(docId, regNumber);
    const deskripsi = deterministicDescription(docId, namaDokumen, subkriteriaId);

    const isUploaded = status !== "BELUM_DIUNGGAH";
    const versiTerkini = isUploaded ? rawVersi || "v1" : "";
    const currentVersionId = isUploaded ? `${docId}-${versiTerkini}` : "";

    const doc: Doc = {
      docId,
      prodiId,
      kriteriaId,
      subkriteriaId,
      namaDokumen,
      status,
      versiTerkini,
      currentVersionId,
      deskripsi: isUploaded ? deskripsi : "",
      diperbaruiPada: timestamp,
      rowVersion: 1,
    };

    docs.push(doc);

    if (isUploaded) {
      const nomorVersi = Number.parseInt(versiTerkini.replace(/^v/i, ""), 10) || 1;
      const version: DocVersion = {
        versionId: currentVersionId,
        docId,
        nomorVersi,
        driveFileId: `mock-drive-${docId.toLowerCase()}-v${nomorVersi}`,
        namaBerkas: `${docId}_v${nomorVersi}_${toSlug(namaDokumen)}.pdf`,
        mimeType: "application/pdf",
        ukuranByte: deterministicSizeBytes(docId, regNumber),
        diunggahOleh: "Operator TI",
        diunggahPada: timestamp,
        deskripsi,
        sha256: deterministicSha256(docId, nomorVersi),
      };
      versionsByDocId.set(docId, [version]);
    } else {
      versionsByDocId.set(docId, []);
    }

    if (status === "PERLU_REVISI") {
      const noteText =
        docId === "DOC-TI-003"
          ? "Mohon lengkapi lampiran rekapitulasi tindak lanjut hasil evaluasi pembelajaran per mata kuliah beserta bukti sosialisasinya."
          : `Mohon perbarui lampiran pengesahan dan kelengkapan bukti pada dokumen ${namaDokumen}.`;

      notesByDocId.set(docId, [
        {
          noteId: `NOTE-${docId}-1`,
          docId,
          versionId: currentVersionId,
          penulis: "Dekan",
          peranPenulis: "DEKAN",
          jenis: "VERIFIKASI",
          isi: noteText,
          dibuatPada: timestamp,
        },
      ]);
    } else {
      notesByDocId.set(docId, []);
    }
  }

  return {
    docs,
    versionsByDocId,
    notesByDocId,
  };
}
