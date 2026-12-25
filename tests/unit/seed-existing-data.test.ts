import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  seedSpreadsheetFromParsedSeed,
  setupSpreadsheetTabsAndHeaders,
} from "@/lib/google/sheets-client";
import { SHEET_TAB_NAMES } from "@/lib/google/sheets-schema";
import { parseSeedCsv, type ParsedSeedStore } from "@/lib/repository/mock/csv-parser";
import { FakeSheetsTransport } from "./fake-google-transports";

const demoSeed = parseSeedCsv(
  fs.readFileSync(path.resolve(process.cwd(), "data/documents.seed.csv"), "utf8"),
);
const emptySeed: ParsedSeedStore = {
  docs: [],
  versionsByDocId: new Map(),
  notesByDocId: new Map(),
};

function filledRows(sheets: FakeSheetsTransport): Record<string, string[][]> {
  return Object.fromEntries(
    SHEET_TAB_NAMES.map((tab) => [tab, sheets.rows(tab).filter((row) => row.some(Boolean))]),
  );
}

async function freshSeed(parsed: ParsedSeedStore): Promise<Record<string, string[][]>> {
  const sheets = new FakeSheetsTransport();
  await seedSpreadsheetFromParsedSeed(sheets, parsed);
  return filledRows(sheets);
}

describe("seed pada spreadsheet yang sudah berisi", () => {
  let sheets: FakeSheetsTransport;

  beforeEach(async () => {
    sheets = new FakeSheetsTransport();
    await seedSpreadsheetFromParsedSeed(sheets, demoSeed);
    await sheets.appendRows("AuditLog", [["LOG-LAMA", "2026-11-05T00:00:00.000Z"]]);
    await sheets.appendRows("Notifications", [["NOTIF-LAMA", "USR-LAMA"]]);
    await sheets.appendRows("Users", [["USR-LAMA", "lama@example.org", "Lama", "SUPER_ADMIN"]]);
  });

  it("menolak dan tidak mengubah apa pun tanpa izin menimpa", async () => {
    const before = structuredClone(sheets.tabs);

    await expect(seedSpreadsheetFromParsedSeed(sheets, emptySeed)).rejects.toThrow(/--reset/);
    expect(sheets.tabs).toEqual(before);
  });

  for (const [nama, parsed] of [
    ["data contoh", demoSeed],
    ["mode kosong", emptySeed],
  ] as const) {
    it(`dengan izin menimpa, hasilnya sama dengan spreadsheet baru (${nama})`, async () => {
      await seedSpreadsheetFromParsedSeed(sheets, parsed, undefined, { replaceExisting: true });

      expect(filledRows(sheets)).toEqual(await freshSeed(parsed));
    });
  }

  it("tidak meminta izin bila tab baru berisi header", async () => {
    const headerOnly = new FakeSheetsTransport();
    await setupSpreadsheetTabsAndHeaders(headerOnly);

    await seedSpreadsheetFromParsedSeed(headerOnly, demoSeed);
    expect(filledRows(headerOnly)).toEqual(await freshSeed(demoSeed));
  });
});
