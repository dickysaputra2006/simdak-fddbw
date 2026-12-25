import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postTransition } from "@/app/api/documents/[docId]/transition/route";
import * as sessionModule from "@/features/auth/session";
import * as governanceStore from "@/features/governance/store";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import type { DocStatus, StatusAction, UploadedFile, UserProfile } from "@/lib/domain/types";
import { seedSpreadsheetFromParsedSeed } from "@/lib/google/sheets-client";
import type { SheetTabName } from "@/lib/google/sheets-schema";
import * as repositoryModule from "@/lib/repository";
import { GoogleDocumentRepository } from "@/lib/repository/google-repository";
import { parseSeedCsv } from "@/lib/repository/mock/csv-parser";
import { resetMockRepositoryState } from "@/lib/repository/mock/mock-repository";
import { FakeDriveTransport, FakeSheetsTransport } from "./fake-google-transports";

const { getVotesForVersion, listVerificationHistory, listVotesForDocuments } = governanceStore;

const parsedSeed = parseSeedCsv(
  fs.readFileSync(path.resolve(process.cwd(), "data/documents.seed.csv"), "utf8"),
);
const { OPERATOR_PRODI, DEKAN, LPM, SUPER_ADMIN } = DEMO_USERS;

const DOC_ID = "DOC-TI-001";
const V1 = `${DOC_ID}-v1`;
const V2 = `${DOC_ID}-v2`;
const NOTE = "Lampirkan notulen rapat senat.";
const PDF: UploadedFile = {
  namaBerkas: "bukti.pdf",
  mimeType: "application/pdf",
  ukuranByte: 24,
  deskripsi: "Berkas uji.",
  contentBytes: new Uint8Array(Buffer.from("%PDF-1.4 berkas uji.....")),
};

let sheets: FakeSheetsTransport;
let repo: GoogleDocumentRepository;

/** Waktu berjalan di antara tindakan pengguna, seperti pada pemakaian nyata. */
function passTime(): void {
  vi.advanceTimersByTime(1_000);
}

function documentRow(docId = DOC_ID): string[] | undefined {
  return sheets.rows("Documents").find((row) => row[0] === docId);
}

function sheetState(): { status: DocStatus; rowVersion: number } {
  const row = documentRow()!;
  return { status: row[5] as DocStatus, rowVersion: Number(row[10]) };
}

async function readVotes(versionId = V1): Promise<string[]> {
  const votes = await getVotesForVersion(DOC_ID, versionId);
  return votes.map((vote) => `${vote.sisi}:${vote.keputusan}`).sort();
}

async function readHistory(): Promise<string[]> {
  const history = await listVerificationHistory({ userQuery: DOC_ID });
  return history.map((entry) => `${entry.sisi}:${entry.keputusan}`).sort();
}

function countRows(tabName: SheetTabName, column: number, value: string): number {
  return sheets.rows(tabName).filter((row) => row[column] === value).length;
}

function countSideEffects(): { log: number; catatan: number; notifikasi: number } {
  return {
    log: countRows("AuditLog", 5, DOC_ID),
    catatan: countRows("Notes", 1, DOC_ID),
    notifikasi: countRows("Notifications", 2, DOC_ID),
  };
}

async function approve(by: UserProfile): Promise<void> {
  await repo.transition(DOC_ID, "APPROVE", by, undefined, sheetState().rowVersion);
  passTime();
}

interface DecisionCase {
  nama: string;
  action: StatusAction;
  by: UserProfile;
  prepare: () => Promise<void>;
  votesBefore: string[];
  votesAfter: string[];
  statusAfter: DocStatus;
}

const DECISIONS: DecisionCase[] = [
  {
    nama: "suara pertama",
    action: "APPROVE",
    by: DEKAN,
    prepare: async () => {},
    votesBefore: [],
    votesAfter: ["PIMPINAN:SETUJU"],
    statusAfter: "MENUNGGU_VERIFIKASI",
  },
  {
    nama: "suara kedua",
    action: "APPROVE",
    by: LPM,
    prepare: () => approve(DEKAN),
    votesBefore: ["PIMPINAN:SETUJU"],
    votesAfter: ["LPM:SETUJU", "PIMPINAN:SETUJU"],
    statusAfter: "DISETUJUI",
  },
  {
    nama: "penolakan",
    action: "REQUEST_REVISION",
    by: DEKAN,
    prepare: async () => {},
    votesBefore: [],
    votesAfter: ["PIMPINAN:TOLAK"],
    statusAfter: "PERLU_REVISI",
  },
];

beforeEach(async () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-01T00:00:00.000Z") });
  resetMockRepositoryState("demo");
  governanceStore.resetMockGovernanceStore();
  sheets = new FakeSheetsTransport();
  await seedSpreadsheetFromParsedSeed(sheets, parsedSeed);
  repo = new GoogleDocumentRepository({
    sheetsTransport: sheets,
    driveTransport: new FakeDriveTransport(),
    cacheTtlMs: 60_000,
    backoffOptions: { maxRetries: 0, timeoutMs: 25, sleepFn: async () => {} },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  resetMockRepositoryState("env");
});

describe.each(DECISIONS)("1. Verifikasi gagal di tengah jalan: $nama", (decision) => {
  const { action, by, votesBefore, votesAfter, statusAfter } = decision;
  let rowVersion: number;
  let before: ReturnType<typeof countSideEffects>;
  const decide = () => repo.transition(DOC_ID, action, by, NOTE, rowVersion);

  beforeEach(async () => {
    await decision.prepare();
    rowVersion = sheetState().rowVersion;
    before = countSideEffects();
  });

  async function expectRecordedOnce(): Promise<void> {
    expect(sheetState()).toEqual({ status: statusAfter, rowVersion: rowVersion + 1 });
    expect(await readVotes()).toEqual(votesAfter);
    expect(await readHistory()).toEqual(votesAfter);
    const after = countSideEffects();
    expect(after.log - before.log).toBe(1);
    expect(after.catatan - before.catatan).toBe(1);
    expect(after.notifikasi).toBeGreaterThan(before.notifikasi);
  }

  it("gagal sebelum status tertulis: suara dibatalkan dan pemeriksa bisa mengulang", async () => {
    sheets.failNextWrite("Documents", "rejected");

    await expect(decide()).rejects.toThrow();
    expect(sheetState()).toEqual({ status: "MENUNGGU_VERIFIKASI", rowVersion });
    expect(await readVotes()).toEqual(votesBefore);
    expect(await readHistory()).toEqual(votesBefore);
    expect(countSideEffects()).toEqual(before);

    passTime();
    await decide();
    await expectRecordedOnce();
  });

  it("timeout tetapi sebenarnya tertulis: dianggap berhasil dan dicatat satu kali", async () => {
    sheets.failNextWrite("Documents", "timeout-landed");

    const saved = await decide();

    expect(saved).toMatchObject({ status: statusAfter, rowVersion: rowVersion + 1 });
    expect(saved.failedFollowUps).toBeUndefined();
    await expectRecordedOnce();
  });

  it.each([
    { tab: "Notes", part: "catatan" },
    { tab: "AuditLog", part: "log" },
    { tab: "Notifications", part: "notifikasi" },
  ] as const)(
    "gagal setelah status tertulis ($part): verifikasi tetap sah dan bagian yang gagal dilaporkan",
    async ({ tab, part }) => {
      sheets.failNextWrite(tab, "rejected");

      const saved = await decide();

      expect(saved.failedFollowUps).toEqual([part]);
      expect(sheetState()).toEqual({ status: statusAfter, rowVersion: rowVersion + 1 });
      expect(await readVotes()).toEqual(votesAfter);
      expect(await readHistory()).toEqual(votesAfter);
      const after = countSideEffects();
      for (const key of ["catatan", "log", "notifikasi"] as const) {
        expect(after[key] > before[key], key).toBe(key !== part);
      }
    },
  );

  it("timeout dan data belum tertulis: belum dihitung, lalu bisa diulang", async () => {
    sheets.failNextWrite("Documents", "timeout-lost");

    await expect(decide()).rejects.toThrow(/belum memastikan/);
    const detail = await repo.getDocument(DOC_ID);
    expect(detail?.verifications?.map((vote) => `${vote.sisi}:${vote.keputusan}`)).toEqual(
      votesBefore,
    );
    expect((await listVotesForDocuments([detail!.doc]))[DOC_ID] ?? []).toHaveLength(
      votesBefore.length,
    );

    passTime();
    await decide();
    await expectRecordedOnce();
  });

  it("timeout, tertulis, dan baca ulang juga gagal: kirim ulang melengkapi tanpa ganda", async () => {
    sheets.failNextWrite("Documents", "timeout-landed", { thenOffline: true });
    await expect(decide()).rejects.toThrow(/belum memastikan/);

    sheets.networkDown = false;
    passTime();
    const saved = await decide();

    expect(saved).toMatchObject({ status: statusAfter, rowVersion: rowVersion + 1 });
    await expectRecordedOnce();
    await expect(decide()).rejects.toThrow(repositoryModule.RepositoryConflictError);
    await expectRecordedOnce();
  });

  it("timeout lalu data baru tertulis belakangan: suara tidak hilang", async () => {
    const write = sheets.failNextWrite("Documents", "timeout-lost");
    await expect(decide()).rejects.toThrow(/belum memastikan/);

    write.land();
    repo.invalidateCache();
    const detail = await repo.getDocument(DOC_ID);

    expect(detail?.doc.status).toBe(statusAfter);
    expect(detail?.verifications?.map((vote) => `${vote.sisi}:${vote.keputusan}`).sort()).toEqual(
      votesAfter,
    );
  });
});

describe("1. Verifikasi gagal di tengah jalan: kasus lintas sisi dan jawaban API", () => {
  it("suara Pimpinan yang belum tersimpan tidak ikut dihitung saat LPM menyetujui", async () => {
    const { rowVersion } = sheetState();
    sheets.failNextWrite("Documents", "timeout-lost");
    await expect(
      repo.transition(DOC_ID, "APPROVE", DEKAN, undefined, rowVersion),
    ).rejects.toThrow();
    passTime();

    await approve(LPM);

    expect(sheetState().status).toBe("MENUNGGU_VERIFIKASI");
    expect(await readVotes()).toEqual(["LPM:SETUJU"]);
    await approve(DEKAN);
    expect(sheetState().status).toBe("DISETUJUI");
  });

  it("log yang timeout tetapi tertulis tidak dilaporkan gagal", async () => {
    sheets.failNextWrite("AuditLog", "timeout-landed");

    const saved = await repo.transition(DOC_ID, "APPROVE", DEKAN, NOTE, sheetState().rowVersion);

    expect(saved.failedFollowUps).toBeUndefined();
  });

  it("riwayat yang gagal disimpan dilaporkan tanpa membatalkan verifikasi", async () => {
    vi.spyOn(governanceStore, "recordVoteHistory").mockRejectedValue(new Error("MySQL"));

    const saved = await repo.transition(DOC_ID, "APPROVE", DEKAN, NOTE, sheetState().rowVersion);

    expect(saved.failedFollowUps).toEqual(["riwayat"]);
    expect(await readVotes()).toEqual(["PIMPINAN:SETUJU"]);
  });

  async function requestTransition(expectedRowVersion: number) {
    vi.spyOn(sessionModule, "getServerCurrentUser").mockResolvedValue(DEKAN);
    vi.spyOn(repositoryModule, "getDocumentRepository").mockReturnValue(repo);
    const response = await postTransition(
      new Request(`http://localhost/api/documents/${DOC_ID}/transition`, {
        method: "POST",
        body: JSON.stringify({ action: "REQUEST_REVISION", note: NOTE, expectedRowVersion }),
      }),
      { params: Promise.resolve({ docId: DOC_ID }) },
    );
    const body = (await response.json()) as {
      detail?: { doc: { status: DocStatus } };
      warning?: string;
      error?: string;
    };
    return { status: response.status, body };
  }

  it("API menjawab berhasil disertai peringatan yang menyebut bagian yang gagal", async () => {
    sheets.failNextWrite("Notes", "rejected");
    sheets.failNextWrite("Notifications", "rejected");

    const { status, body } = await requestTransition(sheetState().rowVersion);

    expect(status).toBe(200);
    expect(body.detail?.doc.status).toBe("PERLU_REVISI");
    expect(body.warning).toMatch(/sudah tersimpan/);
    expect(body.warning).toMatch(/catatan/);
    expect(body.warning).toMatch(/notifikasi/);
    expect(body.warning).not.toMatch(/riwayat|log/);
  });

  it("API tidak memberi peringatan bila semuanya tersimpan", async () => {
    const { status, body } = await requestTransition(sheetState().rowVersion);

    expect(status).toBe(200);
    expect(body.warning).toBeUndefined();
  });

  it("API tetap menjawab berhasil bila rincian gagal dibaca setelah status tersimpan", async () => {
    sheets.failNextWrite("Notifications", "timeout-landed", { thenOffline: true });

    const { status, body } = await requestTransition(sheetState().rowVersion);

    expect(status).toBe(200);
    expect(body.detail?.doc.status).toBe("PERLU_REVISI");
    expect(body.warning).toMatch(/muat ulang/i);
  });

  it("API meminta kirim ulang bila hasil penyimpanan belum pasti", async () => {
    sheets.failNextWrite("Documents", "timeout-lost");

    const { status, body } = await requestTransition(sheetState().rowVersion);

    expect(status).toBe(503);
    expect(body.error).toMatch(/kirim ulang/i);
  });
});

describe("2. Cache dibuang walaupun penulisan gagal di tengah", () => {
  const readDetail = () => repo.getDocument(DOC_ID);

  it("verifikasi", async () => {
    sheets.failNextWrite("Documents", "timeout-landed", { thenOffline: true });
    await expect(
      repo.transition(DOC_ID, "REQUEST_REVISION", DEKAN, NOTE, sheetState().rowVersion),
    ).rejects.toThrow();
    sheets.networkDown = false;

    expect((await readDetail())?.doc.status).toBe("PERLU_REVISI");
  });

  it("reset verifikasi", async () => {
    await approve(DEKAN);
    await approve(LPM);
    sheets.failNextWrite("AuditLog", "rejected");
    await expect(
      repo.resetDocumentVerification(DOC_ID, SUPER_ADMIN, undefined, "Salah unggah."),
    ).rejects.toThrow();

    expect((await readDetail())?.doc.status).toBe("MENUNGGU_VERIFIKASI");
  });

  it("hapus berkas", async () => {
    sheets.failNextWrite("AuditLog", "rejected");
    await expect(repo.deleteDocumentOrFile(DOC_ID, "file", SUPER_ADMIN)).rejects.toThrow();

    expect((await readDetail())?.doc.status).toBe("BELUM_DIUNGGAH");
  });

  it("hapus dokumen", async () => {
    sheets.failNextWrite("AuditLog", "rejected");
    await expect(repo.deleteDocumentOrFile(DOC_ID, "document", SUPER_ADMIN)).rejects.toThrow();

    expect(await readDetail()).toBeNull();
  });

  it("catatan", async () => {
    sheets.failNextWrite("AuditLog", "rejected");
    await expect(
      repo.addNote(DOC_ID, { jenis: "VERIFIKASI", isi: "Catatan uji cache" }, DEKAN),
    ).rejects.toThrow();

    expect((await readDetail())?.notes.map((note) => note.isi)).toContain("Catatan uji cache");
  });

  it("buat dokumen", async () => {
    sheets.failNextWrite("AuditLog", "rejected");
    await expect(
      repo.createDocument(
        {
          prodiId: "TI",
          kriteriaId: "K1",
          subkriteriaId: "K1.1",
          namaDokumen: "Dokumen Uji Cache",
        },
        OPERATOR_PRODI,
      ),
    ).rejects.toThrow();

    const page = await repo.listDocuments({ prodiId: "TI", search: "Dokumen Uji Cache" });
    expect(page.total).toBe(1);
  });

  it("log", async () => {
    await repo.listAuditLogs();
    sheets.failNextWrite("AuditLog", "timeout-landed");
    await expect(
      repo.recordAuditLog({
        userId: SUPER_ADMIN.userId,
        aksi: "UJI_CACHE",
        entitas: "Users",
        entitasId: "usr-uji",
        sebelum: "-",
        sesudah: "-",
      }),
    ).rejects.toThrow();

    expect((await repo.listAuditLogs(1))[0]?.aksi).toBe("UJI_CACHE");
  });

  it("tandai notifikasi dibaca", async () => {
    await approve(DEKAN);
    const unread = async () =>
      (await repo.listNotifications(LPM.userId)).filter((item) => !item.dibaca).length;
    expect(await unread()).toBeGreaterThan(0);
    sheets.failNextWrite("Notifications", "timeout-landed");
    await expect(repo.markNotificationsRead(LPM.userId)).rejects.toThrow();

    expect(await unread()).toBe(0);
  });

  it("ubah Program Studi", async () => {
    sheets.failNextWrite("AuditLog", "rejected");
    await expect(
      repo.updateProdi("TI", { nama: "Teknologi Informasi Uji" }, SUPER_ADMIN),
    ).rejects.toThrow();

    const prodi = (await repo.listProdi()).find((item) => item.prodiId === "TI");
    expect(prodi?.nama).toBe("Teknologi Informasi Uji");
  });
});

describe("2. Urutan suara dan Sheets pada reset dan hapus", () => {
  const reset = () =>
    repo.resetDocumentVerification(DOC_ID, SUPER_ADMIN, undefined, "Salah unggah.");

  it("reset yang gagal ditulis tidak menghapus suara, dan bisa diulang", async () => {
    await approve(DEKAN);
    await approve(LPM);
    sheets.failNextWrite("Documents", "rejected");

    await expect(reset()).rejects.toThrow();
    expect(sheetState().status).toBe("DISETUJUI");
    expect(await readVotes()).toEqual(["LPM:SETUJU", "PIMPINAN:SETUJU"]);

    await reset();
    expect(sheetState().status).toBe("MENUNGGU_VERIFIKASI");
    expect(await readVotes()).toEqual([]);
  });

  it("reset yang timeout tetapi tertulis dianggap berhasil", async () => {
    await approve(DEKAN);
    sheets.failNextWrite("Documents", "timeout-landed");

    await reset();

    expect(await readVotes()).toEqual([]);
    expect(await readHistory()).toEqual(["PIMPINAN:SETUJU", "SEMUA:RESET_ADMIN"]);
  });

  it("reset satu sisi tidak menghidupkan suara sisi lain yang belum tersimpan", async () => {
    await approve(LPM);
    sheets.failNextWrite("Documents", "timeout-lost");
    await expect(
      repo.transition(DOC_ID, "APPROVE", DEKAN, undefined, sheetState().rowVersion),
    ).rejects.toThrow();
    passTime();

    await repo.resetDocumentVerification(DOC_ID, SUPER_ADMIN, "LPM", "Salah unggah.");

    expect(await readVotes()).toEqual([]);
    expect(sheetState().status).toBe("MENUNGGU_VERIFIKASI");
  });

  it("reset memberi tahu Super Admin bila status tersimpan tetapi suara gagal dihapus", async () => {
    await approve(DEKAN);
    vi.spyOn(governanceStore, "clearVotesForVersion").mockRejectedValueOnce(new Error("MySQL"));

    await expect(reset()).rejects.toThrow(/sudah diatur ulang/);
    await reset();
    expect(await readVotes()).toEqual([]);
  });

  async function uploadSecondVersion(): Promise<void> {
    await repo.transition(DOC_ID, "REQUEST_REVISION", DEKAN, NOTE, sheetState().rowVersion);
    passTime();
    await repo.createVersion(DOC_ID, PDF, OPERATOR_PRODI, sheetState().rowVersion);
    passTime();
  }

  it("hapus berkas yang gagal ditulis tidak menghapus suara", async () => {
    await uploadSecondVersion();
    await approve(DEKAN);
    sheets.failNextWrite("Documents", "rejected");

    await expect(repo.deleteDocumentOrFile(DOC_ID, "file", SUPER_ADMIN)).rejects.toThrow();

    expect(await readVotes(V2)).toEqual(["PIMPINAN:SETUJU"]);
  });

  it("hapus berkas yang timeout tetapi tertulis dianggap berhasil dan hanya menghapus satu versi", async () => {
    await uploadSecondVersion();
    await approve(DEKAN);
    sheets.failNextWrite("Documents", "timeout-landed");

    const result = await repo.deleteDocumentOrFile(DOC_ID, "file", SUPER_ADMIN);

    expect(result.doc?.currentVersionId).toBe(V1);
    expect(await readVotes(V2)).toEqual([]);
    expect((await repo.getDocument(DOC_ID))?.versions.map((v) => v.versionId)).toEqual([V1]);
  });

  it("hapus berkas memperingatkan agar tidak diulang bila berkas sudah terhapus tetapi suara gagal dihapus", async () => {
    await uploadSecondVersion();
    await approve(DEKAN);
    vi.spyOn(governanceStore, "clearVotesForVersion").mockRejectedValueOnce(new Error("MySQL"));

    await expect(repo.deleteDocumentOrFile(DOC_ID, "file", SUPER_ADMIN)).rejects.toThrow(
      /sudah dihapus.*jangan/i,
    );
  });

  it("versi baru dengan nomor yang sama tidak mewarisi suara versi yang sudah dihapus", async () => {
    await uploadSecondVersion();
    await approve(DEKAN);
    vi.spyOn(governanceStore, "clearVotesForVersion").mockRejectedValueOnce(new Error("MySQL"));
    await expect(repo.deleteDocumentOrFile(DOC_ID, "file", SUPER_ADMIN)).rejects.toThrow();
    passTime();

    const uploaded = await repo.createVersion(DOC_ID, PDF, OPERATOR_PRODI, sheetState().rowVersion);

    expect(uploaded.currentVersionId).toBe(V2);
    expect(await readVotes(V2)).toEqual([]);
  });

  it("hapus dokumen yang timeout tetapi tertulis tetap membersihkan suara dan mencatat log", async () => {
    await approve(DEKAN);
    sheets.failNextWrite("Documents", "timeout-landed");

    await expect(repo.deleteDocumentOrFile(DOC_ID, "document", SUPER_ADMIN)).resolves.toEqual({
      deleted: true,
      doc: null,
    });

    expect(documentRow()).toBeUndefined();
    expect(await readVotes()).toEqual([]);
    expect(countRows("AuditLog", 3, "HAPUS_DOKUMEN")).toBe(1);
  });
});
