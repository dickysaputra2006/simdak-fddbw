import fs from "node:fs";
import path from "node:path";
import { google } from "googleapis";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createRepositoryBackupSnapshot,
  createSpreadsheetBackupSnapshot,
  verifyBackupSnapshotIntegrity,
} from "@/features/settings/backup";
import { getGoogleIntegrationConfig } from "@/lib/google/config";
import {
  GoogleApisSheetsTransport,
  seedSpreadsheetFromParsedSeed,
} from "@/lib/google/sheets-client";
import { SHEET_TAB_NAMES } from "@/lib/google/sheets-schema";
import { GoogleDocumentRepository } from "@/lib/repository/google-repository";
import { parseSeedCsv } from "@/lib/repository/mock/csv-parser";
import { FakeDriveTransport, FakeSheetsTransport } from "./fake-google-transports";

const parsedSeed = parseSeedCsv(
  fs.readFileSync(path.resolve(process.cwd(), "data/documents.seed.csv"), "utf8"),
);

let sheets: FakeSheetsTransport;

beforeEach(async () => {
  vi.stubEnv("DATABASE_URL", "");
  sheets = new FakeSheetsTransport();
  await seedSpreadsheetFromParsedSeed(sheets, parsedSeed);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function auditRows(count: number): string[][] {
  const start = Date.parse("2026-11-10T00:00:00.000Z");
  return Array.from({ length: count }, (_, i) => [
    `LOG-${i}`,
    new Date(start + i * 1_000).toISOString(),
    "usr-uji",
    "UJI",
    "Documents",
    "DOC-TI-001",
    "-",
    "-",
  ]);
}

describe("5. Backup CLI (createSpreadsheetBackupSnapshot)", () => {
  it("menyalin isi semua tab, bukan hanya header", async () => {
    const snapshot = await createSpreadsheetBackupSnapshot(sheets, "uji");

    for (const tabName of SHEET_TAB_NAMES) {
      expect(snapshot.tabs[tabName], tabName).toEqual(sheets.rows(tabName));
    }
    expect(snapshot.rowCounts.Documents).toBe(250);
    expect(verifyBackupSnapshotIntegrity(snapshot).valid).toBe(true);
  });

  it("menyalin baris setelah baris 2000 (nomor 4)", async () => {
    await sheets.appendRows("AuditLog", auditRows(2_100));

    const snapshot = await createSpreadsheetBackupSnapshot(sheets, "uji");

    expect(snapshot.rowCounts.AuditLog).toBe(2_101);
  });

  it("gagal bila data sebuah tab tidak ada di hasil baca", async () => {
    const readAll = sheets.batchGetRanges.bind(sheets);
    vi.spyOn(sheets, "batchGetRanges").mockImplementation(async (ranges) => {
      const output = await readAll(ranges);
      return Object.fromEntries(
        Object.entries(output).filter(([range]) => !range.startsWith("Notes!")),
      );
    });

    await expect(createSpreadsheetBackupSnapshot(sheets, "uji")).rejects.toThrow(/Notes/);
  });

  it("transport Google tidak menyamarkan rentang yang hilang sebagai tab kosong", async () => {
    const batchGet = vi.fn(async () => ({
      data: { valueRanges: [{ range: "Users!A1:Z1000", values: [["user_id"]] }] },
    }));
    vi.spyOn(google, "sheets").mockReturnValue({
      spreadsheets: { values: { batchGet } },
    } as unknown as ReturnType<typeof google.sheets>);
    const transport = new GoogleApisSheetsTransport(
      getGoogleIntegrationConfig({
        NODE_ENV: "test",
        GOOGLE_DRIVE_AUTH_MODE: "oauth",
        SHEETS_SPREADSHEET_ID: "spreadsheet-palsu",
      }),
    );

    const output = await transport.batchGetRanges(["Users!A1:Z", "Notes!A1:Z"]);

    expect(output).toEqual({ "Users!A1:Z": [["user_id"]] });
  });
});

describe("6. Backup dari Pengaturan pada mode Google (createRepositoryBackupSnapshot)", () => {
  const backup = () =>
    createRepositoryBackupSnapshot(
      new GoogleDocumentRepository({
        sheetsTransport: sheets,
        driveTransport: new FakeDriveTransport(),
      }),
      "uji",
    );

  it("memuat semua akun pada tab Users", async () => {
    await sheets.appendRows("Users", [
      ["usr-baru", "baru@example.test", "Dosen Baru", "OPERATOR_PRODI", "PRODI-1", "TRUE"],
    ]);

    expect((await backup()).tabs.Users).toEqual(sheets.rows("Users"));
  });

  it("memuat notifikasi semua akun, termasuk akun di luar tab Users", async () => {
    await sheets.appendRows("Notifications", [
      ["N-1", "usr-dosen-ti-1", "DOC-TI-001", "Pesan 1", "FALSE", "2026-11-10T00:00:00.000Z"],
      ["N-2", "usr-wadek-2", "DOC-TI-001", "Pesan 2", "TRUE", "2026-11-11T00:00:00.000Z"],
    ]);

    expect((await backup()).tabs.Notifications).toEqual(sheets.rows("Notifications"));
  });

  it("memuat seluruh log dengan urutan yang sama seperti di spreadsheet", async () => {
    await sheets.appendRows("AuditLog", auditRows(2_100));

    expect((await backup()).tabs.AuditLog).toEqual(sheets.rows("AuditLog"));
  });

  it("memuat lebih dari 1000 dokumen per prodi serta versi dan catatan dokumen terhapus", async () => {
    const template = sheets.rows("Documents")[1]!;
    await sheets.appendRows(
      "Documents",
      Array.from({ length: 1_000 }, (_, i) => [`DOC-TI-${i + 251}`, ...template.slice(1)]),
    );
    await sheets.appendRows("Versions", [
      [
        "DOC-TI-9000-v1",
        "DOC-TI-9000",
        "1",
        "drive-lama",
        "lama.pdf",
        "application/pdf",
        "10",
        "Dosen",
        "2026-11-10T00:00:00.000Z",
        "Versi dokumen terhapus",
        "abc",
      ],
    ]);
    await sheets.appendRows("Notes", [
      [
        "NOTE-LAMA",
        "DOC-TI-9000",
        "DOC-TI-9000-v1",
        "Dekan",
        "DEKAN",
        "VERIFIKASI",
        "Catatan dokumen terhapus",
        "2026-11-10T00:00:00.000Z",
      ],
    ]);

    const { tabs } = await backup();

    expect(tabs.Documents).toHaveLength(1_251);
    expect(tabs.Versions).toEqual(sheets.rows("Versions"));
    expect(tabs.Notes).toEqual(sheets.rows("Notes"));
  });

  it("memuat ID folder Drive prodi", async () => {
    sheets.rows("Prodi")[1]![5] = "folder-prodi-1";

    expect((await backup()).tabs.Prodi[1]?.[5]).toBe("folder-prodi-1");
  });
});
