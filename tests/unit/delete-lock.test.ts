import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import type { UploadedFile } from "@/lib/domain/types";
import { seedSpreadsheetFromParsedSeed } from "@/lib/google/sheets-client";
import type { DocumentRepository } from "@/lib/repository";
import { GoogleDocumentRepository } from "@/lib/repository/google-repository";
import { parseSeedCsv } from "@/lib/repository/mock/csv-parser";
import {
  MockDocumentRepository,
  resetMockRepositoryState,
} from "@/lib/repository/mock/mock-repository";
import { FakeDriveTransport, FakeSheetsTransport } from "./fake-google-transports";

const parsedSeed = parseSeedCsv(
  fs.readFileSync(path.resolve(process.cwd(), "data/documents.seed.csv"), "utf8"),
);
const { OPERATOR_PRODI, DEKAN, LPM, SUPER_ADMIN } = DEMO_USERS;

const DOC_ID = "DOC-TI-001";
const OTHER_DOC_ID = "DOC-TI-002";
const PDF: UploadedFile = {
  namaBerkas: "bukti.pdf",
  mimeType: "application/pdf",
  ukuranByte: 24,
  deskripsi: "Berkas uji.",
  contentBytes: new Uint8Array(Buffer.from("%PDF-1.4 berkas uji.....")),
};

async function rowVersionOf(repo: DocumentRepository): Promise<number> {
  return (await repo.getDocument(DOC_ID))!.doc.rowVersion;
}

/** Memberi kesempatan permintaan kedua berjalan sejauh yang ia bisa sebelum yang pertama dilepas. */
function letOthersRun(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 30));
}

describe("penghapusan memakai kunci dokumen yang sama (Google)", () => {
  let sheets: FakeSheetsTransport;
  let repo: GoogleDocumentRepository;

  beforeEach(async () => {
    resetMockRepositoryState("demo");
    sheets = new FakeSheetsTransport();
    await seedSpreadsheetFromParsedSeed(sheets, parsedSeed);
    repo = new GoogleDocumentRepository({
      sheetsTransport: sheets,
      driveTransport: new FakeDriveTransport(),
      cacheTtlMs: 0,
      backoffOptions: { maxRetries: 0, timeoutMs: 500 },
    });
  });

  function documentRow(): string[] | undefined {
    return sheets.rows("Documents").find((row) => row[0] === DOC_ID);
  }

  const WRITES = [
    {
      nama: "verifikasi",
      start: (rowVersion: number) =>
        repo.transition(DOC_ID, "APPROVE", DEKAN, undefined, rowVersion),
    },
    {
      nama: "reset verifikasi",
      start: () => repo.resetDocumentVerification(DOC_ID, SUPER_ADMIN, undefined, "Uji ulang."),
    },
  ];

  for (const { nama, start } of WRITES) {
    it(`${nama} yang sedang berjalan tidak menghidupkan lagi dokumen yang dihapus`, async () => {
      const rowVersion = await rowVersionOf(repo);
      const held = sheets.holdNextRead();
      const write = start(rowVersion);
      await held.started;

      const removal = repo.deleteDocumentOrFile(DOC_ID, "document", SUPER_ADMIN);
      await letOthersRun();
      held.release();
      await Promise.all([write, removal]);

      expect(documentRow()).toBeUndefined();
    });

    it(`${nama} ditolak bila dokumennya sedang dihapus lebih dulu`, async () => {
      const rowVersion = await rowVersionOf(repo);
      const held = sheets.holdNextRead();
      const removal = repo.deleteDocumentOrFile(DOC_ID, "document", SUPER_ADMIN);
      await held.started;

      const write = expect(start(rowVersion)).rejects.toThrow("tidak ditemukan");
      await letOthersRun();
      held.release();
      await Promise.all([write, removal]);

      expect(documentRow()).toBeUndefined();
    });
  }

  it("unggahan yang sedang berjalan tidak menghidupkan lagi dokumen yang dihapus", async () => {
    await repo.transition(DOC_ID, "REQUEST_REVISION", LPM, "Lengkapi.", await rowVersionOf(repo));
    const rowVersion = await rowVersionOf(repo);
    const held = sheets.holdNextRead();
    const upload = repo.createVersion(DOC_ID, PDF, OPERATOR_PRODI, rowVersion);
    await held.started;

    const removal = repo.deleteDocumentOrFile(DOC_ID, "document", SUPER_ADMIN);
    await letOthersRun();
    held.release();
    await Promise.all([upload, removal]);

    expect(documentRow()).toBeUndefined();
  });

  it("dua penghapusan berkas bersamaan menghapus dua versi, bukan versi yang sama dua kali", async () => {
    await repo.transition(DOC_ID, "REQUEST_REVISION", LPM, "Lengkapi.", await rowVersionOf(repo));
    await repo.createVersion(DOC_ID, PDF, OPERATOR_PRODI, await rowVersionOf(repo));

    await Promise.all([
      repo.deleteDocumentOrFile(DOC_ID, "file", SUPER_ADMIN),
      repo.deleteDocumentOrFile(` ${DOC_ID.toLowerCase()} `, "file", SUPER_ADMIN),
    ]);

    expect(documentRow()?.[5]).toBe("BELUM_DIUNGGAH");
    expect(sheets.rows("Versions").filter((row) => row[1] === DOC_ID)).toHaveLength(0);
  });

  it("kunci dilepas setelah penghapusan gagal, dan dokumen lain tidak ikut menunggu", async () => {
    const rowVersion = await rowVersionOf(repo);
    const held = sheets.holdNextRead();
    sheets.failNextWrite("Documents", "rejected");
    const removal = expect(
      repo.deleteDocumentOrFile(DOC_ID, "document", SUPER_ADMIN),
    ).rejects.toThrow();
    await held.started;
    const waiting = repo.transition(DOC_ID, "APPROVE", DEKAN, undefined, rowVersion);
    await repo.addNote(OTHER_DOC_ID, { isi: "Catatan lain.", jenis: "PRA_VERIFIKASI" }, DEKAN);
    held.release();
    await removal;

    expect((await waiting).rowVersion).toBe(rowVersion + 1);
  });
});

describe("penghapusan memakai kunci dokumen yang sama (mock)", () => {
  it("verifikasi yang sedang berjalan tidak mengubah dokumen yang berkasnya dihapus", async () => {
    resetMockRepositoryState("demo");
    const repo = new MockDocumentRepository();
    const rowVersion = await rowVersionOf(repo);

    await Promise.all([
      repo.transition(DOC_ID, "APPROVE", DEKAN, undefined, rowVersion),
      repo.deleteDocumentOrFile(DOC_ID, "file", SUPER_ADMIN),
    ]);

    const detail = await repo.getDocument(DOC_ID);
    expect(detail!.doc.status).toBe("BELUM_DIUNGGAH");
    expect(detail!.versions).toHaveLength(0);
  });
});
