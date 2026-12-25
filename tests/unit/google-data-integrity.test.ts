import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getChanges } from "@/app/api/documents/changes/route";
import * as sessionModule from "@/features/auth/session";
import {
  createUserAccount,
  listAllUserProfiles,
  updateUserAccount,
} from "@/features/master-data/user-store";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import type { Role, UploadedFile, UserProfile } from "@/lib/domain/types";
import { GoogleNetworkError } from "@/lib/google/backoff";
import { seedSpreadsheetFromParsedSeed } from "@/lib/google/sheets-client";
import * as repositoryModule from "@/lib/repository";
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
const { OPERATOR_PRODI, DEKAN, WADEK, LPM, SUPER_ADMIN } = DEMO_USERS;

const PDF: UploadedFile = {
  namaBerkas: "bukti.pdf",
  mimeType: "application/pdf",
  ukuranByte: 24,
  deskripsi: "Berkas uji.",
  contentBytes: new Uint8Array(24),
};
const NEW_DOC = {
  prodiId: "TI",
  kriteriaId: "K1",
  subkriteriaId: "K1.1",
  namaDokumen: "Dokumen Uji Penomoran",
};

let sheets: FakeSheetsTransport;

function createRepo(
  options: { cacheTtlMs?: number; staleFallbackMaxAgeMs?: number } = {},
): GoogleDocumentRepository {
  return new GoogleDocumentRepository({
    sheetsTransport: sheets,
    driveTransport: new FakeDriveTransport(),
    cacheTtlMs: 60_000,
    backoffOptions: { maxRetries: 0, sleepFn: async () => {} },
    ...options,
  });
}

function auditRow(logId: string, waktu: string, entitasId = "DOC-TI-001"): string[] {
  return [logId, waktu, "usr-uji", "UJI", "Documents", entitasId, "-", "-"];
}

beforeEach(async () => {
  vi.stubEnv("DATABASE_URL", "");
  // Jam uji dibuat maju teratur supaya urutan waktu tidak bergantung pada kecepatan mesin.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-01T00:00:00.000Z") });
  resetMockRepositoryState("demo");
  sheets = new FakeSheetsTransport();
  await seedSpreadsheetFromParsedSeed(sheets, parsedSeed);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  resetMockRepositoryState("env");
});

describe("1. Log dan dokumen terbaru pada mode Google", () => {
  it("listAuditLogs mengembalikan log terbaru lebih dulu", async () => {
    await sheets.appendRows("AuditLog", [
      auditRow("LOG-A", "2026-11-10T00:00:00.000Z"),
      auditRow("LOG-B", "2026-11-11T00:00:00.000Z"),
      auditRow("LOG-C", "2026-11-12T00:00:00.000Z"),
    ]);

    const logs = await createRepo().listAuditLogs(2);

    expect(logs.map((log) => log.logId)).toEqual(["LOG-C", "LOG-B"]);
  });

  it("log dengan waktu yang sama diurutkan dari baris paling bawah", async () => {
    const waktu = "2026-11-12T00:00:00.000Z";
    await sheets.appendRows("AuditLog", [auditRow("LOG-A", waktu), auditRow("LOG-B", waktu)]);

    const logs = await createRepo().listAuditLogs(2);

    expect(logs.map((log) => log.logId)).toEqual(["LOG-B", "LOG-A"]);
  });

  it("listRecentActivity mengembalikan aktivitas terbaru prodi lebih dulu", async () => {
    await sheets.appendRows("AuditLog", [
      auditRow("LOG-A", "2026-11-10T00:00:00.000Z"),
      auditRow("LOG-B", "2026-11-11T00:00:00.000Z"),
      auditRow("LOG-LAIN", "2026-11-12T00:00:00.000Z", "DOC-PRODI-1-001"),
    ]);

    const logs = await createRepo().listRecentActivity("TI", 2);

    expect(logs.map((log) => log.logId)).toEqual(["LOG-B", "LOG-A"]);
  });

  it("listRecentDocuments mengurutkan seperti versi mock", async () => {
    const googleRepo = createRepo();
    const mockRepo = new MockDocumentRepository();
    await googleRepo.createVersion("DOC-TI-007", PDF, OPERATOR_PRODI, 1);
    await mockRepo.createVersion("DOC-TI-007", PDF, OPERATOR_PRODI, 1);

    const google = await googleRepo.listRecentDocuments("TI", 20);
    const mock = await mockRepo.listRecentDocuments("TI", 20);

    expect(google[0]?.docId).toBe("DOC-TI-007");
    expect(google.map((doc) => doc.docId)).toEqual(mock.map((doc) => doc.docId));
  });

  it("penanda perubahan berganti setelah unggah, catatan, verifikasi, dan hapus", async () => {
    const repo = createRepo();
    vi.spyOn(sessionModule, "getServerCurrentUser").mockResolvedValue(DEKAN);
    vi.spyOn(repositoryModule, "getDocumentRepository").mockReturnValue(repo);
    const readMarker = async () => {
      vi.advanceTimersByTime(1_000);
      return ((await (await getChanges()).json()) as { marker: string }).marker;
    };

    const markers = [await readMarker()];
    const uploaded = await repo.createVersion("DOC-TI-007", PDF, OPERATOR_PRODI, 1);
    markers.push(await readMarker());
    await repo.addNote("DOC-TI-007", { jenis: "VERIFIKASI", isi: "Mohon dicek." }, DEKAN);
    markers.push(await readMarker());
    await repo.transition("DOC-TI-007", "APPROVE", DEKAN, undefined, uploaded.rowVersion);
    markers.push(await readMarker());
    await repo.deleteDocumentOrFile("DOC-TI-007", "file", SUPER_ADMIN);
    markers.push(await readMarker());
    await repo.deleteDocumentOrFile("DOC-TI-007", "document", SUPER_ADMIN);
    markers.push(await readMarker());

    expect(new Set(markers).size).toBe(6);
  });

  it("penanda tetap berganti bila log baru bertanda waktu lebih lama daripada log terakhir", async () => {
    // Waktu unggahan dicatat sebelum berkas dikirim ke Drive, jadi log lain bisa mendahuluinya.
    await sheets.appendRows("AuditLog", [auditRow("LOG-DEPAN", "2026-12-31T00:00:00.000Z")]);
    const repo = createRepo();
    vi.spyOn(sessionModule, "getServerCurrentUser").mockResolvedValue(DEKAN);
    vi.spyOn(repositoryModule, "getDocumentRepository").mockReturnValue(repo);

    const before = (await (await getChanges()).json()) as { marker: string };
    await repo.createVersion("DOC-TI-007", PDF, OPERATOR_PRODI, 1);
    const after = (await (await getChanges()).json()) as { marker: string };

    expect(after.marker).not.toBe(before.marker);
  });
});

describe.each(["google", "mock"] as const)("2. Penerima notifikasi (%s)", (source) => {
  let repo: DocumentRepository;
  let accounts: UserProfile[];

  const idsOf = (roles: readonly Role[], prodiId?: string) =>
    accounts
      .filter((account) => account.aktif && roles.includes(account.role))
      .filter((account) => !prodiId || account.prodiId === prodiId)
      .map((account) => account.userId)
      .sort();

  /** Akun yang menerima notifikasi berisi `text` untuk DOC-TI-007. */
  const recipientsOf = async (text: string) => {
    const recipients: string[] = [];
    for (const { userId } of accounts) {
      const items = await repo.listNotifications(userId);
      const matches = items.filter(
        (item) => item.docId === "DOC-TI-007" && item.pesan.includes(text),
      );
      recipients.push(...matches.map(() => userId));
    }
    return recipients.sort();
  };

  beforeEach(async () => {
    // Hanya akun terkelola: tab Users dikosongkan supaya akun contoh tidak menutupi kesalahan.
    sheets.tabs.set("Users", sheets.rows("Users").slice(0, 1));
    const lpmBaru = await createUserAccount({
      username: "lpm2",
      email: "lpm2@example.test",
      nama: "LPM Dua",
      password: "Simdak2026!",
      role: "LPM",
    });
    expect(lpmBaru.aktif).toBe(true);
    const superAdmin = (await listAllUserProfiles()).find((user) => user.role === "SUPER_ADMIN")!;
    for (const userId of ["usr-dosen-ti-3", "usr-wadek-3"]) {
      await updateUserAccount(userId, { aktif: false }, superAdmin);
    }
    accounts = await listAllUserProfiles();
    repo = source === "google" ? createRepo() : new MockDocumentRepository();
    await repo.createVersion("DOC-TI-007", PDF, OPERATOR_PRODI, 1);
  });

  it("perlu revisi: semua Dosen aktif di prodi dokumen", async () => {
    await repo.transition("DOC-TI-007", "REQUEST_REVISION", DEKAN, "Lengkapi lampiran.", 2);

    expect(await recipientsOf("memerlukan revisi")).toEqual(["usr-dosen-ti-1", "usr-dosen-ti-2"]);
  });

  it("satu sisi setuju lalu disetujui: sisi lain, kemudian Dosen prodi", async () => {
    await repo.transition("DOC-TI-007", "APPROVE", WADEK, undefined, 2);
    expect(await recipientsOf("menunggu pihak LPM")).toEqual(idsOf(["LPM"]));
    expect(idsOf(["LPM"])).toHaveLength(2);

    await repo.transition("DOC-TI-007", "APPROVE", LPM, undefined, 3);
    expect(await recipientsOf("telah disetujui")).toEqual(["usr-dosen-ti-1", "usr-dosen-ti-2"]);
  });

  it("LPM setuju lebih dulu: semua Dekan dan Wadek aktif", async () => {
    await repo.transition("DOC-TI-007", "APPROVE", LPM, undefined, 2);

    expect(await recipientsOf("menunggu pihak Pimpinan")).toEqual(idsOf(["DEKAN", "WADEK"]));
    expect(idsOf(["DEKAN", "WADEK"])).toHaveLength(5);
  });

  it("catatan dari Dosen: semua Dekan, Wadek, dan LPM aktif", async () => {
    await repo.addNote(
      "DOC-TI-007",
      { jenis: "BALASAN_REVISI", isi: "Sudah dilengkapi." },
      OPERATOR_PRODI,
    );

    expect(await recipientsOf("Sudah dilengkapi.")).toEqual(idsOf(["DEKAN", "WADEK", "LPM"]));
  });

  it("catatan dari pemeriksa: Dosen aktif di prodi dokumen", async () => {
    await repo.addNote("DOC-TI-007", { jenis: "VERIFIKASI", isi: "Mohon diperjelas." }, LPM);

    expect(await recipientsOf("Mohon diperjelas.")).toEqual(["usr-dosen-ti-1", "usr-dosen-ti-2"]);
  });

  it("pengirim tidak menerima notifikasinya sendiri", async () => {
    // Akun Dekan 1 bertindak sebagai LPM, sehingga ia termasuk sisi yang akan diberi tahu.
    const sender: UserProfile = { ...LPM, userId: "usr-dekan-1", email: "dekan1@fddbw.ac.id" };
    await repo.transition("DOC-TI-007", "APPROVE", sender, undefined, 2);

    expect(await recipientsOf("menunggu pihak Pimpinan")).toEqual(
      idsOf(["DEKAN", "WADEK"]).filter((userId) => userId !== "usr-dekan-1"),
    );
  });
});

describe("3. Cache tidak menyimpan hasil baca yang sudah usang", () => {
  const newLog = {
    userId: "usr-uji",
    aksi: "LOG_BARU",
    entitas: "Documents",
    entitasId: "DOC-TI-001",
    sebelum: "-",
    sesudah: "-",
  };

  it("baca biasa yang dimulai sebelum penulisan tidak masuk cache", async () => {
    const repo = createRepo();
    const held = sheets.holdNextRead();
    const oldRead = repo.listAuditLogs(1);
    await held.started;
    await repo.recordAuditLog(newLog);
    held.release();
    await oldRead;

    expect((await repo.listAuditLogs())[0]?.aksi).toBe("LOG_BARU");
  });

  it("baca forceRefresh yang dimulai sebelum penulisan tidak masuk cache", async () => {
    const repo = createRepo();
    const held = sheets.holdNextRead();
    // Tidak ada notifikasi milik akun ini, jadi jalur forceRefresh selesai tanpa invalidateCache.
    const oldRead = repo.markNotificationsRead("usr-tanpa-notifikasi");
    await held.started;
    await repo.recordAuditLog(newLog);
    held.release();
    await oldRead;

    expect((await repo.listAuditLogs())[0]?.aksi).toBe("LOG_BARU");
  });

  it("baca lama tidak menjadi lastGoodSnapshot saat jaringan putus setelah penulisan", async () => {
    const repo = createRepo({ cacheTtlMs: 0, staleFallbackMaxAgeMs: 60_000 });
    const held = sheets.holdNextRead();
    const oldRead = repo.listAuditLogs(1);
    await held.started;
    await repo.recordAuditLog(newLog);
    held.release();
    await oldRead;
    sheets.networkDown = true;

    await expect(repo.listAuditLogs(1)).rejects.toBeInstanceOf(GoogleNetworkError);
  });
});

describe("4. Data di atas 2000 baris tetap terbaca", () => {
  it("log terbaru di baris paling bawah tetap muncul pertama", async () => {
    const start = Date.parse("2026-11-10T00:00:00.000Z");
    await sheets.appendRows(
      "AuditLog",
      Array.from({ length: 2_100 }, (_, i) =>
        auditRow(`LOG-${i}`, new Date(start + i * 1_000).toISOString()),
      ),
    );

    const logs = await createRepo().listAuditLogs(5_000);

    expect(logs[0]?.logId).toBe("LOG-2099");
    expect(logs).toHaveLength(2_101);
  });

  it("dokumen setelah baris 2000 terbaca dan dapat diperbarui", async () => {
    const template = sheets.rows("Documents")[1]!;
    await sheets.appendRows(
      "Documents",
      Array.from({ length: 2_000 }, (_, i) => [
        `DOC-TI-${i + 251}`,
        ...template.slice(1, 5),
        "BELUM_DIUNGGAH",
        "-",
        "",
        "Dokumen uji",
        "-",
        "1",
      ]),
    );
    const repo = createRepo();

    expect((await repo.stats({ prodiId: "TI" })).kebutuhan).toBe(2_250);
    await repo.createVersion("DOC-TI-2250", PDF, OPERATOR_PRODI, 1);
    expect(sheets.rows("Documents")[2_250]?.[5]).toBe("MENUNGGU_VERIFIKASI");
  });
});

describe.each(["google", "mock"] as const)("7. ID dokumen tidak dipakai ulang (%s)", (source) => {
  it("dokumen baru setelah dokumen terakhir dihapus mendapat ID baru tanpa versi dan catatan lama", async () => {
    const repo = source === "google" ? createRepo() : new MockDocumentRepository();
    const first = await repo.createDocument(NEW_DOC, OPERATOR_PRODI);
    await repo.createVersion(first.docId, PDF, OPERATOR_PRODI, 1, "Catatan dokumen lama.");
    await repo.deleteDocumentOrFile(first.docId, "document", SUPER_ADMIN);

    const second = await repo.createDocument(NEW_DOC, OPERATOR_PRODI);
    const detail = await repo.getDocument(second.docId);

    expect(first.docId).toBe("DOC-TI-251");
    expect(second.docId).toBe("DOC-TI-252");
    expect(detail?.versions).toEqual([]);
    expect(detail?.notes).toEqual([]);
  });
});

describe("7. ID dokumen pada mode Google", () => {
  it.each([
    ["Versions", ["DOC-TI-300-v1", "DOC-TI-300", "1"]],
    ["Notes", ["NOTE-1", "DOC-TI-300", "DOC-TI-300-v1"]],
    ["AuditLog", auditRow("LOG-1", "2026-11-10T00:00:00.000Z", "DOC-TI-300")],
  ] as const)("menghitung ID yang hanya tersisa di tab %s", async (tabName, row) => {
    await sheets.appendRows(tabName, [[...row]]);

    const created = await createRepo().createDocument(NEW_DOC, OPERATOR_PRODI);

    expect(created.docId).toBe("DOC-TI-301");
  });

  it("ID prodi lain tidak memengaruhi penomoran", async () => {
    await sheets.appendRows("AuditLog", [
      auditRow("LOG-1", "2026-11-10T00:00:00.000Z", "DOC-PRODI-1-900"),
    ]);

    expect((await createRepo().createDocument(NEW_DOC, OPERATOR_PRODI)).docId).toBe("DOC-TI-251");
  });

  it("dua permintaan bersamaan pada prodi yang sama mendapat ID berbeda", async () => {
    const repo = createRepo();

    const created = await Promise.all([
      repo.createDocument(NEW_DOC, OPERATOR_PRODI),
      repo.createDocument({ ...NEW_DOC, prodiId: " ti " }, OPERATOR_PRODI),
    ]);

    expect(created.map((doc) => doc.docId).sort()).toEqual(["DOC-TI-251", "DOC-TI-252"]);
  });
});
