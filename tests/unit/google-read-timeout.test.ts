import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import { GoogleTimeoutError, withExponentialBackoff } from "@/lib/google/backoff";
import { seedSpreadsheetFromParsedSeed } from "@/lib/google/sheets-client";
import { GoogleDocumentRepository } from "@/lib/repository/google-repository";
import { parseSeedCsv } from "@/lib/repository/mock/csv-parser";
import { resetMockRepositoryState } from "@/lib/repository/mock/mock-repository";
import { FakeDriveTransport, FakeSheetsTransport } from "./fake-google-transports";

const parsedSeed = parseSeedCsv(
  fs.readFileSync(path.resolve(process.cwd(), "data/documents.seed.csv"), "utf8"),
);
const DOC_ID = "DOC-TI-001";

/** Sejumlah pembacaan berikutnya macet: jawabannya tidak pernah datang. */
class StallingSheetsTransport extends FakeSheetsTransport {
  stalledReads = 0;
  readCount = 0;

  override async batchGetRanges(ranges: readonly string[]): Promise<Record<string, string[][]>> {
    this.readCount += 1;
    if (this.stalledReads > 0) {
      this.stalledReads -= 1;
      return new Promise<never>(() => {});
    }
    return super.batchGetRanges(ranges);
  }
}

describe("pembacaan Google yang macet", () => {
  let sheets: StallingSheetsTransport;
  let repo: GoogleDocumentRepository;

  beforeEach(async () => {
    resetMockRepositoryState("demo");
    sheets = new StallingSheetsTransport();
    await seedSpreadsheetFromParsedSeed(sheets, parsedSeed);
    sheets.readCount = 0;
    repo = createRepo(60_000);
  });

  function createRepo(cacheTtlMs: number): GoogleDocumentRepository {
    return new GoogleDocumentRepository({
      sheetsTransport: sheets,
      driveTransport: new FakeDriveTransport(),
      cacheTtlMs,
      backoffOptions: { maxRetries: 0, timeoutMs: 25 },
    });
  }

  it("diulang sekali sehingga halaman tetap terbuka", async () => {
    sheets.stalledReads = 1;

    expect((await repo.getDocument(DOC_ID))?.doc.docId).toBe(DOC_ID);
    expect(sheets.readCount).toBe(2);
  });

  it("diulang juga tepat setelah penulisan, saat salinan cadangan sudah dibuang", async () => {
    await repo.addNote(
      DOC_ID,
      { isi: "Periksa lampiran.", jenis: "PRA_VERIFIKASI" },
      DEMO_USERS.OPERATOR_PRODI,
    );
    sheets.stalledReads = 1;

    const detail = await repo.getDocument(DOC_ID);
    expect(detail?.notes.some((note) => note.isi === "Periksa lampiran.")).toBe(true);
  });

  it("memakai data terakhir yang masih baru bila percobaan kedua juga macet", async () => {
    repo = createRepo(0);
    await repo.getDocument(DOC_ID);
    sheets.stalledReads = 2;

    expect((await repo.getDocument(DOC_ID))?.doc.docId).toBe(DOC_ID);
  });

  it("berhenti setelah dua kali bila tidak ada data cadangan", async () => {
    sheets.stalledReads = 5;

    await expect(repo.getDocument(DOC_ID)).rejects.toBeInstanceOf(GoogleTimeoutError);
    expect(sheets.readCount).toBe(2);
  });

  it("keputusan verifikasi tidak pernah memakai data cadangan", async () => {
    const { rowVersion } = (await repo.getDocument(DOC_ID))!.doc;
    const before = structuredClone(sheets.rows("Documents"));
    sheets.stalledReads = 2;

    await expect(
      repo.transition(DOC_ID, "APPROVE", DEMO_USERS.DEKAN, undefined, rowVersion),
    ).rejects.toBeInstanceOf(GoogleTimeoutError);
    expect(sheets.rows("Documents")).toEqual(before);
  });

  it("operasi lain tetap tidak diulang setelah melewati batas waktu", async () => {
    let calls = 0;
    const operation = () => {
      calls += 1;
      return new Promise<never>(() => {});
    };

    await expect(
      withExponentialBackoff(operation, { timeoutMs: 10, sleepFn: async () => {} }),
    ).rejects.toBeInstanceOf(GoogleTimeoutError);
    expect(calls).toBe(1);
  });
});
