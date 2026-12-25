import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSpreadsheetBackupSnapshot,
  restoreSpreadsheetFromBackupSnapshot,
} from "@/features/settings/backup";
import { seedSpreadsheetFromParsedSeed } from "@/lib/google/sheets-client";
import { SHEET_TAB_NAMES } from "@/lib/google/sheets-schema";
import { parseSeedCsv } from "@/lib/repository/mock/csv-parser";
import { FakeSheetsTransport } from "./fake-google-transports";

const parsedSeed = parseSeedCsv(
  fs.readFileSync(path.resolve(process.cwd(), "data/documents.seed.csv"), "utf8"),
);

/** Google tidak mengembalikan sel kosong di ujung baris; transport palsu mengembalikannya. */
function withoutTrailingBlanks(rows: readonly string[][]): string[][] {
  return rows.map((row) => row.slice(0, row.findLastIndex((cell) => cell !== "") + 1));
}

describe("memulihkan cadangan ke spreadsheet yang sudah berisi", () => {
  let sheets: FakeSheetsTransport;

  beforeEach(async () => {
    sheets = new FakeSheetsTransport();
    await seedSpreadsheetFromParsedSeed(sheets, parsedSeed);
  });

  async function expectRestoredExactly(change: () => Promise<void>): Promise<void> {
    const snapshot = await createSpreadsheetBackupSnapshot(sheets, "uji");
    await change();
    await restoreSpreadsheetFromBackupSnapshot(sheets, snapshot);

    const restored = await createSpreadsheetBackupSnapshot(sheets, "uji");
    for (const tab of SHEET_TAB_NAMES) {
      expect(withoutTrailingBlanks(restored.tabs[tab]), tab).toEqual(
        withoutTrailingBlanks(snapshot.tabs[tab]),
      );
    }
  }

  it("baris yang ditambahkan setelah cadangan dibuat tidak tertinggal", async () => {
    await expectRestoredExactly(async () => {
      await sheets.appendRows("Documents", [["DOC-TI-999", "TI"]]);
      await sheets.appendRows("Users", [["USR-BARU", "baru@example.org", "Baru", "SUPER_ADMIN"]]);
      await sheets.appendRows("AuditLog", [["LOG-BARU"], ["LOG-BARU-2"]]);
    });
  });

  it("baris yang kosong di cadangan ikut dikosongkan", async () => {
    const filledRow = [...sheets.rows("Documents")[100]!];
    // Google menghilangkan sel kosong di ujung baris, sehingga baris terhapus terbaca sebagai [].
    sheets.rows("Documents")[100] = [];
    await expectRestoredExactly(async () => {
      sheets.rows("Documents")[100] = filledRow;
    });
  });

  it("sel terakhir yang kosong di cadangan ikut dikosongkan", async () => {
    sheets.rows("Versions")[1] = sheets.rows("Versions")[1]!.slice(0, 9);
    await expectRestoredExactly(async () => {
      sheets.rows("Versions")[1]![9] = "Deskripsi yang ditulis belakangan";
    });
  });

  it("tidak menulis apa pun bila isi lama tidak dapat dibaca", async () => {
    const snapshot = await createSpreadsheetBackupSnapshot(sheets, "uji");
    const before = structuredClone(sheets.tabs);
    vi.spyOn(sheets, "batchGetRanges").mockResolvedValue({});

    await expect(restoreSpreadsheetFromBackupSnapshot(sheets, snapshot)).rejects.toThrow(
      /tidak dapat dibaca/,
    );
    expect(sheets.tabs).toEqual(before);
  });
});
