import { google } from "googleapis";
import { MOCK_KRITERIA_LIST, MOCK_SUBKRITERIA_LIST } from "@/lib/repository/mock/criteria-catalog";
import type { ParsedSeedStore } from "@/lib/repository/mock/csv-parser";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import { DEFAULT_INSTRUMEN, INITIAL_PRODI_LIST } from "@/features/master-data/prodi-catalog";
import type { UserProfile } from "@/lib/domain/types";
import { withExponentialBackoff, type BackoffOptions } from "./backoff";
import { type GoogleIntegrationConfig } from "./config";
import { createGoogleAuthClient } from "./drive-client";
import {
  formatSheetBoolean,
  SHEET_HEADERS,
  SHEET_TAB_NAMES,
  sheetDataRange,
  type SheetTabName,
} from "./sheets-schema";

export interface SheetRangeValues {
  range: string;
  values: string[][];
}

export interface SheetsTransport {
  listTabNames(): Promise<string[]>;
  createTabs(tabNames: readonly string[]): Promise<void>;
  batchGetRanges(ranges: readonly string[]): Promise<Record<string, string[][]>>;
  batchUpdateRanges(updates: readonly SheetRangeValues[]): Promise<void>;
  appendRows(tabName: SheetTabName, rows: readonly string[][]): Promise<void>;
}

export class GoogleApisSheetsTransport implements SheetsTransport {
  private readonly config: GoogleIntegrationConfig;
  private sheetsClient: ReturnType<typeof google.sheets> | null = null;
  private sheetIdsRequest: Promise<Map<string, number>> | null = null;

  constructor(config: GoogleIntegrationConfig) {
    this.config = config;
  }

  private getSheetsClient() {
    if (!this.sheetsClient) {
      const auth = createGoogleAuthClient(this.config);
      this.sheetsClient = google.sheets({ version: "v4", auth });
    }
    return this.sheetsClient;
  }

  async listTabNames(): Promise<string[]> {
    const sheets = this.getSheetsClient();
    const res = await sheets.spreadsheets.get({
      spreadsheetId: this.config.spreadsheetId,
      fields: "sheets.properties.title",
    });

    return (
      res.data.sheets?.map((s) => s.properties?.title).filter((t): t is string => Boolean(t)) ?? []
    );
  }

  async createTabs(tabNames: readonly string[]): Promise<void> {
    if (tabNames.length === 0) {
      return;
    }
    const sheets = this.getSheetsClient();
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: this.config.spreadsheetId,
      requestBody: {
        requests: tabNames.map((title) => ({
          addSheet: {
            properties: { title },
          },
        })),
      },
    });
  }

  async batchGetRanges(ranges: readonly string[]): Promise<Record<string, string[][]>> {
    const sheets = this.getSheetsClient();
    const res = await sheets.spreadsheets.values.batchGet({
      spreadsheetId: this.config.spreadsheetId,
      ranges: [...ranges],
    });

    const output: Record<string, string[][]> = {};
    const valueRanges = res.data.valueRanges ?? [];

    ranges.forEach((requestedRange, idx) => {
      const vr = valueRanges[idx];
      if (!vr) {
        // Biarkan kuncinya kosong agar pemanggil dapat membedakan rentang hilang dari tab kosong.
        return;
      }
      const rawRows = (vr.values ?? []) as unknown[][];
      output[requestedRange] = rawRows.map((row) =>
        row.map((cell) => (cell === null || cell === undefined ? "" : String(cell))),
      );
    });

    return output;
  }

  async batchUpdateRanges(updates: readonly SheetRangeValues[]): Promise<void> {
    if (updates.length === 0) {
      return;
    }
    const sheets = this.getSheetsClient();
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: this.config.spreadsheetId,
      requestBody: {
        valueInputOption: "RAW",
        data: updates.map((u) => ({
          range: u.range,
          values: u.values,
        })),
      },
    });
  }

  /**
   * Menambah baris di bawah baris berisi terakhir. Sengaja tidak memakai `values.append`: metode itu
   * menyisipkan baris di celah kosong pertama dan menggeser baris di bawahnya, sehingga penulisan lain
   * yang memakai nomor baris bisa menimpa dokumen yang salah.
   */
  async appendRows(tabName: SheetTabName, rows: readonly string[][]): Promise<void> {
    if (rows.length === 0) {
      return;
    }
    const sheetId = await this.getSheetId(tabName);
    const sheets = this.getSheetsClient();
    try {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: this.config.spreadsheetId,
        requestBody: {
          requests: [
            {
              appendCells: {
                sheetId,
                fields: "userEnteredValue",
                rows: rows.map((row) => ({
                  values: row.map((cell) =>
                    cell === "" ? {} : { userEnteredValue: { stringValue: cell } },
                  ),
                })),
              },
            },
          ],
        },
      });
    } catch (err) {
      // ID tab bisa berubah bila tabnya dibuat ulang; cari lagi pada penambahan berikutnya.
      this.sheetIdsRequest = null;
      throw err;
    }
  }

  private async getSheetId(tabName: SheetTabName): Promise<number> {
    this.sheetIdsRequest ??= withExponentialBackoff(() => this.fetchSheetIds());
    try {
      const sheetId = (await this.sheetIdsRequest).get(tabName);
      if (sheetId === undefined) {
        throw new Error(`Tab '${tabName}' tidak ditemukan di spreadsheet.`);
      }
      return sheetId;
    } catch (err) {
      this.sheetIdsRequest = null;
      throw err;
    }
  }

  private async fetchSheetIds(): Promise<Map<string, number>> {
    const res = await this.getSheetsClient().spreadsheets.get({
      spreadsheetId: this.config.spreadsheetId,
      fields: "sheets.properties(sheetId,title)",
    });
    const sheetIds = new Map<string, number>();
    for (const { properties } of res.data.sheets ?? []) {
      if (properties?.title && typeof properties.sheetId === "number") {
        sheetIds.set(properties.title, properties.sheetId);
      }
    }
    return sheetIds;
  }
}

/**
 * Membuat tab Google Sheets yang belum tersedia beserta baris header kolom standarnya.
 */
export async function setupSpreadsheetTabsAndHeaders(
  transport: SheetsTransport,
  backoffOptions?: BackoffOptions,
): Promise<{ createdTabs: SheetTabName[]; updatedHeaderTabs: SheetTabName[] }> {
  const existingTabs = await withExponentialBackoff(() => transport.listTabNames(), backoffOptions);
  const existingSet = new Set(existingTabs);

  const missingTabs = SHEET_TAB_NAMES.filter((tab) => !existingSet.has(tab));
  if (missingTabs.length > 0) {
    await withExponentialBackoff(() => transport.createTabs(missingTabs), backoffOptions);
  }

  const headerUpdates: SheetRangeValues[] = SHEET_TAB_NAMES.map((tab) => ({
    range: `${tab}!A1`,
    values: [[...SHEET_HEADERS[tab]]],
  }));

  await withExponentialBackoff(() => transport.batchUpdateRanges(headerUpdates), backoffOptions);

  return {
    createdTabs: [...missingTabs],
    updatedHeaderTabs: [...SHEET_TAB_NAMES],
  };
}

export interface SeedSpreadsheetOptions {
  extraUsers?: readonly UserProfile[];
  /** Mengganti seluruh isi lama. Tanpa ini, spreadsheet yang sudah berisi data ditolak. */
  replaceExisting?: boolean;
}

/** Jumlah baris data (tanpa header) yang sudah ada pada setiap tab. */
export async function countExistingRows(
  transport: SheetsTransport,
  backoffOptions?: BackoffOptions,
): Promise<Map<SheetTabName, number>> {
  const existingNames = new Set(
    await withExponentialBackoff(() => transport.listTabNames(), backoffOptions),
  );
  const tabs = SHEET_TAB_NAMES.filter((tab) => existingNames.has(tab));
  if (tabs.length === 0) {
    return new Map();
  }
  const rows = await withExponentialBackoff(
    () => transport.batchGetRanges(tabs.map(sheetDataRange)),
    backoffOptions,
  );
  return new Map(
    tabs.map((tab) => {
      const tabRows = rows[sheetDataRange(tab)];
      if (!tabRows) {
        throw new Error(`Isi tab '${tab}' tidak dapat dibaca, sehingga proses dibatalkan.`);
      }
      return [tab, tabRows.length];
    }),
  );
}

/**
 * Menyusun penulisan yang mengganti seluruh isi setiap tab. `rowsByTab` memuat header. Sel yang kosong dan
 * sisa baris lama ikut dikosongkan dalam permintaan yang sama, sehingga isi lama dan baru tidak bercampur.
 */
export function buildReplacementUpdates(
  rowsByTab: Readonly<Record<SheetTabName, readonly string[][]>>,
  existingRows: ReadonlyMap<SheetTabName, number>,
): SheetRangeValues[] {
  return SHEET_TAB_NAMES.map((tab) => {
    const rows = rowsByTab[tab];
    const rowCount = Math.max(rows.length, (existingRows.get(tab) ?? 0) + 1);
    const values = Array.from({ length: rowCount }, (_, rowIndex) => {
      const row = rows[rowIndex] ?? [];
      const columnCount = Math.max(row.length, SHEET_HEADERS[tab].length);
      return Array.from({ length: columnCount }, (_, column) => row[column] ?? "");
    });
    return { range: `${tab}!A1`, values };
  });
}

/**
 * Mengisi data awal spreadsheet dari hasil parse `data/documents.seed.csv` atau mode kosong dalam satu batch.
 */
export async function seedSpreadsheetFromParsedSeed(
  transport: SheetsTransport,
  parsed: ParsedSeedStore,
  backoffOptions?: BackoffOptions,
  options?: SeedSpreadsheetOptions,
): Promise<{
  documentsCount: number;
  versionsCount: number;
  notesCount: number;
  usersCount: number;
}> {
  const existingRows = await countExistingRows(transport, backoffOptions);
  const filledTabs = [...existingRows].filter(([, count]) => count > 0);
  if (filledTabs.length > 0 && !options?.replaceExisting) {
    const summary = filledTabs.map(([tab, count]) => `${tab} (${count} baris)`).join(", ");
    throw new Error(
      `Spreadsheet sudah berisi data: ${summary}. Tidak ada yang diubah. Buat cadangan dengan 'pnpm backup-sheets', lalu jalankan ulang dengan --reset bila seluruh isinya memang ingin diganti.`,
    );
  }

  await setupSpreadsheetTabsAndHeaders(transport, backoffOptions);

  const instrumenRows: string[][] = [
    [...SHEET_HEADERS.Instrumen],
    [
      DEFAULT_INSTRUMEN.instrumenId,
      DEFAULT_INSTRUMEN.nama,
      DEFAULT_INSTRUMEN.versi,
      String(DEFAULT_INSTRUMEN.jumlahKriteria),
      formatSheetBoolean(DEFAULT_INSTRUMEN.simulasi),
    ],
  ];

  const prodiRows: string[][] = [
    [...SHEET_HEADERS.Prodi],
    ...INITIAL_PRODI_LIST.map((p) => [
      p.prodiId,
      p.kodeProdi,
      p.nama,
      formatSheetBoolean(p.aktif),
      p.instrumenId,
      p.driveFolderId ?? "",
    ]),
  ];

  const kriteriaRows: string[][] = [
    [...SHEET_HEADERS.Kriteria],
    ...MOCK_KRITERIA_LIST.map((k) => [
      k.kriteriaId,
      k.instrumenId,
      k.nama,
      String(k.urutan),
      k.ikon,
    ]),
  ];

  const subkriteriaRows: string[][] = [
    [...SHEET_HEADERS.Subkriteria],
    ...MOCK_SUBKRITERIA_LIST.map((s) => [s.subkriteriaId, s.kriteriaId, s.nama, String(s.urutan)]),
  ];

  const documentRows: string[][] = [
    [...SHEET_HEADERS.Documents],
    ...parsed.docs.map((d) => [
      d.docId,
      d.prodiId,
      d.kriteriaId,
      d.subkriteriaId,
      d.namaDokumen,
      d.status,
      d.versiTerkini,
      d.currentVersionId,
      d.deskripsi,
      d.diperbaruiPada,
      String(d.rowVersion),
    ]),
  ];

  const allVersions = Array.from(parsed.versionsByDocId.values()).flat();
  const versionRows: string[][] = [
    [...SHEET_HEADERS.Versions],
    ...allVersions.map((v) => [
      v.versionId,
      v.docId,
      String(v.nomorVersi),
      v.driveFileId,
      v.namaBerkas,
      v.mimeType,
      String(v.ukuranByte),
      v.diunggahOleh,
      v.diunggahPada,
      v.deskripsi,
      v.sha256,
    ]),
  ];

  const allNotes = Array.from(parsed.notesByDocId.values()).flat();
  const noteRows: string[][] = [
    [...SHEET_HEADERS.Notes],
    ...allNotes.map((n) => [
      n.noteId,
      n.docId,
      n.versionId,
      n.penulis,
      n.peranPenulis,
      n.jenis,
      n.isi,
      n.dibuatPada,
    ]),
  ];

  const userMap = new Map<string, UserProfile>();
  for (const u of Object.values(DEMO_USERS)) {
    userMap.set(u.email.toLowerCase(), u);
  }
  for (const extra of options?.extraUsers ?? []) {
    userMap.set(extra.email.toLowerCase(), extra);
  }
  const usersList = Array.from(userMap.values());
  const userRows: string[][] = [
    [...SHEET_HEADERS.Users],
    ...usersList.map((u) => [
      u.userId,
      u.email,
      u.nama,
      u.role,
      u.prodiId ?? "",
      formatSheetBoolean(u.aktif),
    ]),
  ];

  const auditRows: string[][] =
    parsed.docs.length === 0
      ? [[...SHEET_HEADERS.AuditLog]]
      : [
          [...SHEET_HEADERS.AuditLog],
          [
            "LOG-DOC-TI-003-REVISION",
            "2026-11-03T03:15:00.000Z",
            DEMO_USERS.DEKAN.userId,
            "REQUEST_REVISION",
            "Documents",
            "DOC-TI-003",
            "MENUNGGU_VERIFIKASI",
            "PERLU_REVISI",
          ],
        ];

  const notifRows: string[][] =
    parsed.docs.length === 0
      ? [[...SHEET_HEADERS.Notifications]]
      : [
          [...SHEET_HEADERS.Notifications],
          [
            "NOTIF-INIT-001",
            DEMO_USERS.OPERATOR_PRODI.userId,
            "DOC-TI-003",
            "Dokumen DOC-TI-003 (Laporan Evaluasi Pembelajaran) memerlukan revisi.",
            "FALSE",
            "2026-11-04T02:30:00.000Z",
          ],
        ];

  const seedRows: Record<SheetTabName, string[][]> = {
    Instrumen: instrumenRows,
    Prodi: prodiRows,
    Kriteria: kriteriaRows,
    Subkriteria: subkriteriaRows,
    Documents: documentRows,
    Versions: versionRows,
    Notes: noteRows,
    Users: userRows,
    AuditLog: auditRows,
    Notifications: notifRows,
  };
  const updates = buildReplacementUpdates(seedRows, existingRows);
  await withExponentialBackoff(() => transport.batchUpdateRanges(updates), backoffOptions);

  return {
    documentsCount: parsed.docs.length,
    versionsCount: allVersions.length,
    notesCount: allNotes.length,
    usersCount: usersList.length,
  };
}
