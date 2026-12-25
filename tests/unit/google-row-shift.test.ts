import fs from "node:fs";
import path from "node:path";
import type { sheets_v4 } from "googleapis";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import type { UploadedFile } from "@/lib/domain/types";
import { getGoogleIntegrationConfig } from "@/lib/google/config";
import {
  GoogleApisSheetsTransport,
  seedSpreadsheetFromParsedSeed,
  type SheetRangeValues,
} from "@/lib/google/sheets-client";
import type { SheetTabName } from "@/lib/google/sheets-schema";
import { GoogleDocumentRepository } from "@/lib/repository/google-repository";
import { parseSeedCsv } from "@/lib/repository/mock/csv-parser";
import { resetMockRepositoryState } from "@/lib/repository/mock/mock-repository";
import { FakeDriveTransport, FakeSheetsTransport } from "./fake-google-transports";

/**
 * Tiruan Google Sheets API untuk GoogleApisSheetsTransport. Dua cara menambah baris ditiru sesuai
 * perilaku Google: `values.append` menyisipkan baris setelah tabel yang memuat A1 (berhenti di baris
 * kosong pertama, sehingga baris di bawahnya bergeser), `appendCells` menulis setelah baris berisi terakhir.
 */
class FakeSheetsApi {
  readonly store = new FakeSheetsTransport();
  sheetIdOffset = 100;
  metadataReads = 0;
  failNextMetadataRead = false;

  private tabNames(): string[] {
    return [...this.store.tabs.keys()];
  }

  readonly spreadsheets = {
    get: async () => {
      this.metadataReads += 1;
      if (this.failNextMetadataRead) {
        this.failNextMetadataRead = false;
        throw Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" });
      }
      return {
        data: {
          sheets: this.tabNames().map((title, index) => ({
            properties: { title, sheetId: this.sheetIdOffset + index },
          })),
        },
      };
    },
    batchUpdate: async (params: {
      requestBody: sheets_v4.Schema$BatchUpdateSpreadsheetRequest;
    }) => {
      for (const { addSheet, appendCells } of params.requestBody.requests ?? []) {
        if (addSheet) {
          await this.store.createTabs([addSheet.properties!.title!]);
        }
        if (appendCells) {
          const title = this.tabNames()[appendCells.sheetId! - this.sheetIdOffset];
          if (!title) {
            throw Object.assign(new Error(`No grid with id: ${appendCells.sheetId}`), {
              status: 400,
            });
          }
          const rows = (appendCells.rows ?? []).map((row) =>
            (row.values ?? []).map((cell) => cell.userEnteredValue?.stringValue ?? ""),
          );
          await this.store.appendRows(title as SheetTabName, rows);
        }
      }
      return { data: {} };
    },
    values: {
      batchGet: async (params: { ranges: string[] }) => {
        const result = await this.store.batchGetRanges(params.ranges);
        return { data: { valueRanges: params.ranges.map((range) => ({ values: result[range] })) } };
      },
      batchUpdate: async (params: { requestBody: { data: SheetRangeValues[] } }) => {
        await this.store.batchUpdateRanges(params.requestBody.data);
        return { data: {} };
      },
      append: async (params: { range: string; requestBody: { values: string[][] } }) => {
        const rows = this.store.tabs.get(params.range.split("!")[0]!)!;
        const gap = rows.findIndex((row) => row.every((cell) => cell === ""));
        rows.splice(gap < 0 ? rows.length : gap, 0, ...params.requestBody.values);
        return { data: {} };
      },
    },
  };
}

let api: FakeSheetsApi;

vi.mock("googleapis", async (importOriginal) => {
  const original = await importOriginal<typeof import("googleapis")>();
  return {
    ...original,
    google: { auth: original.google.auth, sheets: () => api },
  };
});

const parsedSeed = parseSeedCsv(
  fs.readFileSync(path.resolve(process.cwd(), "data/documents.seed.csv"), "utf8"),
);
const { OPERATOR_PRODI, LPM, SUPER_ADMIN } = DEMO_USERS;
const DELETED_ID = "DOC-TI-100";
const PDF: UploadedFile = {
  namaBerkas: "bukti.pdf",
  mimeType: "application/pdf",
  ukuranByte: 24,
  deskripsi: "Berkas uji.",
  contentBytes: new Uint8Array(Buffer.from("%PDF-1.4 berkas uji.....")),
};

const config = getGoogleIntegrationConfig({
  NODE_ENV: "test",
  DATA_SOURCE: "google",
  GOOGLE_DRIVE_AUTH_MODE: "oauth",
});

function createRepo(transport = new GoogleApisSheetsTransport(config)): GoogleDocumentRepository {
  return new GoogleDocumentRepository({
    config,
    sheetsTransport: transport,
    driveTransport: new FakeDriveTransport(),
    cacheTtlMs: 0,
  });
}

/** Dokumen baru tersimpan tepat di sela antara membaca nomor baris dan menulis baris itu. */
function transportWithCreationBeforeWrite(): GoogleApisSheetsTransport {
  const transport = new GoogleApisSheetsTransport(config);
  const write = transport.batchUpdateRanges.bind(transport);
  let created = false;
  transport.batchUpdateRanges = async (updates) => {
    if (!created) {
      created = true;
      await createRepo().createDocument(
        { prodiId: "TI", kriteriaId: "K1", subkriteriaId: "K1.1", namaDokumen: "Dokumen baru" },
        OPERATOR_PRODI,
      );
    }
    await write(updates);
  };
  return transport;
}

function documentRows(): string[][] {
  return api.store.rows("Documents").slice(1);
}

function findBelowGap(status: string): { docId: string; rowVersion: number } {
  const row = documentRows().find((item, index) => index > 100 && item[5] === status)!;
  return { docId: row[0]!, rowVersion: Number(row[10]) };
}

function othersThan(docId: string): Map<string, string> {
  return new Map(
    documentRows()
      .filter((row) => row[0] && row[0] !== docId && row[4] !== "Dokumen baru")
      .map((row) => [row[0]!, row.join("|")]),
  );
}

describe("menambah baris tidak menggeser dokumen lain", () => {
  beforeEach(async () => {
    resetMockRepositoryState("demo");
    api = new FakeSheetsApi();
    await seedSpreadsheetFromParsedSeed(new GoogleApisSheetsTransport(config), parsedSeed);
    await createRepo().deleteDocumentOrFile(DELETED_ID, "document", SUPER_ADMIN);
  });

  const WRITES = [
    {
      nama: "verifikasi",
      status: "MENUNGGU_VERIFIKASI",
      nextStatus: "PERLU_REVISI",
      run: (repo: GoogleDocumentRepository, docId: string, rowVersion: number) =>
        repo.transition(docId, "REQUEST_REVISION", LPM, "Lengkapi.", rowVersion),
    },
    {
      nama: "unggah",
      status: "BELUM_DIUNGGAH",
      nextStatus: "MENUNGGU_VERIFIKASI",
      run: (repo: GoogleDocumentRepository, docId: string, rowVersion: number) =>
        repo.createVersion(docId, PDF, OPERATOR_PRODI, rowVersion),
    },
    {
      nama: "reset verifikasi",
      status: "DISETUJUI",
      nextStatus: "MENUNGGU_VERIFIKASI",
      run: (repo: GoogleDocumentRepository, docId: string) =>
        repo.resetDocumentVerification(docId, SUPER_ADMIN, undefined, "Periksa ulang."),
    },
    {
      nama: "hapus dokumen",
      status: "MENUNGGU_VERIFIKASI",
      nextStatus: null,
      run: (repo: GoogleDocumentRepository, docId: string) =>
        repo.deleteDocumentOrFile(docId, "document", SUPER_ADMIN),
    },
  ];

  for (const { nama, status, nextStatus, run } of WRITES) {
    it(`${nama} tidak menimpa dokumen lain bila ada dokumen baru di sela penulisannya`, async () => {
      const { docId, rowVersion } = findBelowGap(status);
      const others = othersThan(docId);

      await run(createRepo(transportWithCreationBeforeWrite()), docId, rowVersion);

      expect(othersThan(docId)).toEqual(others);
      expect(
        documentRows()
          .filter((row) => row[0] === docId)
          .map((row) => row[5]),
      ).toEqual(nextStatus ? [nextStatus] : []);
      expect(documentRows().filter((row) => row[4] === "Dokumen baru")).toHaveLength(1);
    });
  }

  it("dokumen baru ditulis di bawah baris terakhir walau ada baris kosong di tengah", async () => {
    const before = documentRows();
    const created = await createRepo().createDocument(
      { prodiId: "TI", kriteriaId: "K1", subkriteriaId: "K1.1", namaDokumen: "Dokumen baru" },
      OPERATOR_PRODI,
    );

    expect(documentRows().slice(0, before.length)).toEqual(before);
    expect(documentRows()[before.length]![0]).toBe(created.docId);
  });
});

describe("GoogleApisSheetsTransport.appendRows", () => {
  let transport: GoogleApisSheetsTransport;

  beforeEach(async () => {
    api = new FakeSheetsApi();
    await api.store.createTabs(["Documents", "Notes"]);
    transport = new GoogleApisSheetsTransport(config);
  });

  it("menyimpan nilai apa adanya sebagai teks, dan sel kosong tetap kosong", async () => {
    const row = ["N-1", "=1+1", "0012", "TRUE", "", "akhir"];
    await transport.appendRows("Notes", [row]);

    expect(api.store.rows("Notes")).toEqual([row]);
  });

  it("mencari ID tab sekali saja untuk banyak penambahan, juga yang bersamaan", async () => {
    await Promise.all([
      transport.appendRows("Documents", [["D-1"]]),
      transport.appendRows("Notes", [["N-1"]]),
    ]);
    await transport.appendRows("Notes", [["N-2"]]);

    expect(api.metadataReads).toBe(1);
    expect(api.store.rows("Notes")).toEqual([["N-1"], ["N-2"]]);
  });

  it("mengulang pencarian ID tab saat jaringan terputus, tanpa menulis dua kali", async () => {
    api.failNextMetadataRead = true;
    await transport.appendRows("Notes", [["N-1"]]);

    expect(api.store.rows("Notes")).toEqual([["N-1"]]);
  });

  it("memakai ID tab yang baru setelah tab dibuat ulang", async () => {
    await transport.appendRows("Notes", [["N-1"]]);
    api.sheetIdOffset = 500;
    await expect(transport.appendRows("Notes", [["N-2"]])).rejects.toThrow("No grid with id");
    await transport.appendRows("Notes", [["N-3"]]);

    expect(api.store.rows("Notes")).toEqual([["N-1"], ["N-3"]]);
  });

  it("menolak dengan pesan jelas bila tab tidak ada", async () => {
    await expect(transport.appendRows("AuditLog", [["L-1"]])).rejects.toThrow(
      "Tab 'AuditLog' tidak ditemukan",
    );
  });
});
