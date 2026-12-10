import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import * as mysqlModule from "@/lib/db/mysql";
import * as masterStoreModule from "@/features/master-data/master-store";
import { INITIAL_PRODI_LIST } from "@/features/master-data/prodi-catalog";
import { MOCK_KRITERIA_LIST } from "@/lib/repository/mock/criteria-catalog";
import { authorize } from "@/lib/authz/authorize";
import {
  assertSafeAuthConfiguration,
  createSignedSessionToken,
  isDemoModeEnabled,
  verifyGoogleUserAllowlist,
  verifySignedSessionToken,
} from "@/features/auth/session";
import {
  GOOGLE_FILE_TRANSFER_TIMEOUT_MS,
  GOOGLE_WRITE_TIMEOUT_MS,
  GoogleAuthTokenError,
  GoogleNetworkError,
  GoogleQuotaError,
  GoogleTimeoutError,
  withExponentialBackoff,
} from "@/lib/google/backoff";
import {
  DRIVE_RESUMABLE_QUANTUM_BYTES,
  DriveService,
  splitIntoResumableChunks,
  type DriveFileDownloaded,
  type DriveTransport,
  type ResumableChunkDescriptor,
} from "@/lib/google/drive-client";
import {
  DEFAULT_GOOGLE_CACHE_TTL_MS,
  GoogleDocumentRepository,
} from "@/lib/repository/google-repository";
import { type SheetTabName } from "@/lib/google/sheets-schema";
import {
  seedSpreadsheetFromParsedSeed,
  setupSpreadsheetTabsAndHeaders,
  type SheetRangeValues,
  type SheetsTransport,
} from "@/lib/google/sheets-client";
import { parseSeedCsv } from "@/lib/repository/mock/csv-parser";
import { RepositoryConflictError } from "@/lib/repository";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import type { AllowedMimeType } from "@/lib/domain/types";

class InMemorySheetsTransport implements SheetsTransport {
  readonly tabs = new Map<string, string[][]>();
  batchGetCallCount = 0;
  failNextWrite = false;
  quotaFailuresRemaining = 0;
  networkFailuresRemaining = 0;

  private checkTransientErrors() {
    if (this.quotaFailuresRemaining > 0) {
      this.quotaFailuresRemaining -= 1;
      const err = new Error("Quota exceeded for quota metric 'Read requests'") as Error & {
        status?: number;
      };
      err.status = 429;
      throw err;
    }
    if (this.networkFailuresRemaining > 0) {
      this.networkFailuresRemaining -= 1;
      const err = new Error(
        "request to https://oauth2.googleapis.com/token failed, reason: getaddrinfo ENOTFOUND oauth2.googleapis.com",
      ) as Error & { code?: string };
      err.code = "ENOTFOUND";
      throw err;
    }
  }

  async listTabNames(): Promise<string[]> {
    this.checkTransientErrors();
    return [...this.tabs.keys()];
  }

  async createTabs(tabNames: readonly string[]): Promise<void> {
    this.checkTransientErrors();
    for (const name of tabNames) {
      if (!this.tabs.has(name)) {
        this.tabs.set(name, []);
      }
    }
  }

  async batchGetRanges(ranges: readonly string[]): Promise<Record<string, string[][]>> {
    this.checkTransientErrors();
    this.batchGetCallCount += 1;
    const result: Record<string, string[][]> = {};

    for (const r of ranges) {
      const [tabName, cellRange] = r.split("!");
      const rows = this.tabs.get(tabName ?? "") ?? [];
      if (cellRange?.startsWith("A2:")) {
        result[r] = rows.slice(1).map((row) => [...row]);
      } else {
        result[r] = rows.map((row) => [...row]);
      }
    }
    return result;
  }

  async batchUpdateRanges(updates: readonly SheetRangeValues[]): Promise<void> {
    this.checkTransientErrors();
    if (this.failNextWrite) {
      this.failNextWrite = false;
      throw new Error("Simulasi kegagalan jaringan saat menulis ke Google Sheets.");
    }

    for (const u of updates) {
      const [tabName, cellSpec] = u.range.split("!");
      if (!tabName) {
        continue;
      }
      const existing = this.tabs.get(tabName) ?? [];
      if (!cellSpec || cellSpec === "A1") {
        if (u.values.length === 1 && existing.length > 0) {
          existing[0] = [...u.values[0]!];
          this.tabs.set(tabName, existing);
        } else {
          this.tabs.set(
            tabName,
            u.values.map((r) => [...r]),
          );
        }
      } else {
        const match = /^A(\d+):/.exec(cellSpec);
        const rowNumber = match ? Number.parseInt(match[1]!, 10) : 1;
        const rowIndex = rowNumber - 1;
        while (existing.length <= rowIndex) {
          existing.push([]);
        }
        existing[rowIndex] = [...(u.values[0] ?? [])];
        this.tabs.set(tabName, existing);
      }
    }
  }

  async appendRows(tabName: SheetTabName, rows: readonly string[][]): Promise<void> {
    this.checkTransientErrors();
    if (this.failNextWrite) {
      this.failNextWrite = false;
      throw new Error("Simulasi kegagalan jaringan saat append ke Google Sheets.");
    }

    const existing = this.tabs.get(tabName) ?? [];
    for (const r of rows) {
      existing.push([...r]);
    }
    this.tabs.set(tabName, existing);
  }
}

class InMemoryDriveTransport implements DriveTransport {
  readonly folders = new Map<string, { parentId: string; name: string }>();
  readonly files = new Map<
    string,
    {
      parentId: string;
      name: string;
      mimeType: AllowedMimeType;
      content: Uint8Array;
    }
  >();
  readonly sessions = new Map<
    string,
    {
      parentId: string;
      fileName: string;
      mimeType: AllowedMimeType;
      totalBytes: number;
      chunks: Uint8Array[];
      receivedBytes: number;
    }
  >();
  createFolderCallCount = 0;
  uploadedChunkHeaders: string[] = [];

  async findFolder(parentId: string, folderName: string): Promise<string | null> {
    for (const [id, folder] of this.folders.entries()) {
      if (folder.parentId === parentId && folder.name === folderName) {
        return id;
      }
    }
    return null;
  }

  async createFolder(parentId: string, folderName: string): Promise<string> {
    this.createFolderCallCount += 1;
    const id = `FOLDER-${this.createFolderCallCount}-${folderName.slice(0, 12).replace(/\s+/g, "_")}`;
    this.folders.set(id, { parentId, name: folderName });
    return id;
  }

  async initiateResumableUpload(params: {
    parentId: string;
    fileName: string;
    mimeType: AllowedMimeType;
    totalBytes: number;
    description: string;
  }): Promise<{ sessionUri: string }> {
    const sessionId = `SESSION-${this.sessions.size + 1}`;
    const sessionUri = `https://upload.example.test/resumable/${sessionId}`;
    this.sessions.set(sessionUri, {
      parentId: params.parentId,
      fileName: params.fileName,
      mimeType: params.mimeType,
      totalBytes: params.totalBytes,
      chunks: [],
      receivedBytes: 0,
    });
    return { sessionUri };
  }

  async uploadResumableChunk(
    sessionUri: string,
    chunk: ResumableChunkDescriptor,
  ): Promise<{ completed: boolean; driveFileId?: string }> {
    const session = this.sessions.get(sessionUri);
    if (!session) {
      throw new Error(`Sesi resumable tidak ditemukan: ${sessionUri}`);
    }

    this.uploadedChunkHeaders.push(chunk.contentRangeHeader);
    session.chunks.push(new Uint8Array(chunk.data));
    session.receivedBytes += chunk.data.byteLength;

    if (session.receivedBytes < session.totalBytes) {
      return { completed: false };
    }

    const combined = new Uint8Array(session.totalBytes);
    let offset = 0;
    for (const part of session.chunks) {
      combined.set(part, offset);
      offset += part.byteLength;
    }

    const fileId = `DRIVE-FILE-${this.files.size + 1}`;
    this.files.set(fileId, {
      parentId: session.parentId,
      name: session.fileName,
      mimeType: session.mimeType,
      content: combined,
    });

    return { completed: true, driveFileId: fileId };
  }

  async downloadFile(driveFileId: string): Promise<DriveFileDownloaded> {
    const stored = this.files.get(driveFileId);
    if (!stored) {
      return {
        fileId: driveFileId,
        name: `${driveFileId}.pdf`,
        mimeType: "application/pdf",
        content: new Uint8Array(Buffer.from(`%PDF-1.4 Seed ${driveFileId}`, "utf8")),
      };
    }
    return {
      fileId: driveFileId,
      name: stored.name,
      mimeType: stored.mimeType,
      content: stored.content,
    };
  }
}

describe("Tahap 4 — Integrasi Google Drive v3, Google Sheets v4, dan Allowlist Auth", () => {
  const csvPath = path.resolve(process.cwd(), "data/documents.seed.csv");
  const csvContent = fs.readFileSync(csvPath, "utf8");
  const parsedSeed = parseSeedCsv(csvContent);

  it("menyiapkan 10 tab & header (setup-sheets) lalu mengisi 250 dokumen seed (seed)", async () => {
    const sheetsTransport = new InMemorySheetsTransport();
    const driveTransport = new InMemoryDriveTransport();

    const setupResult = await setupSpreadsheetTabsAndHeaders(sheetsTransport);
    expect(setupResult.createdTabs).toHaveLength(10);

    const seedResult = await seedSpreadsheetFromParsedSeed(sheetsTransport, parsedSeed);
    expect(seedResult.documentsCount).toBe(250);
    expect(seedResult.versionsCount).toBe(195);
    expect(seedResult.usersCount).toBe(5);

    const repo = new GoogleDocumentRepository({
      sheetsTransport,
      driveTransport,
      cacheTtlMs: 10_000,
    });

    const stats = await repo.stats({ prodiId: "TI" });
    expect(stats.kebutuhan).toBe(250);
    expect(stats.terunggah).toBe(195);
    expect(stats.disetujui).toBe(155);
    expect(stats.menunggu).toBe(30);
    expect(stats.revisi).toBe(10);
    expect(stats.belum).toBe(55);
    expect(stats.progresUnggah).toBe(78);
    expect(stats.progresPersetujuan).toBe(62);

    // Pembacaan kedua memakai cache server tanpa memanggil batchGetRanges ulang
    const callsAfterFirstRead = sheetsTransport.batchGetCallCount;
    await repo.stats({ prodiId: "TI" });
    expect(sheetsTransport.batchGetCallCount).toBe(callsAfterFirstRead);
  });

  it("mengunggah v1 (resumable multi-chunk 256 KiB aligned) & v2, pratinjau server, serta menolak konflik row_version (409)", async () => {
    const sheetsTransport = new InMemorySheetsTransport();
    const driveTransport = new InMemoryDriveTransport();
    await seedSpreadsheetFromParsedSeed(sheetsTransport, parsedSeed);
    await sheetsTransport.appendRows("Users", [
      ["lpm-uji-aktif", "lpm.aktif@example.test", "LPM Uji", "LPM", "", "TRUE"],
      ["lpm-uji-nonaktif", "lpm.nonaktif@example.test", "LPM Uji", "LPM", "", "FALSE"],
    ]);

    const repo = new GoogleDocumentRepository({
      sheetsTransport,
      driveTransport,
      // Gunakan 256 KiB per chunk untuk menguji protokol resumable multi-chunk
      chunkSizeBytes: DRIVE_RESUMABLE_QUANTUM_BYTES,
    });

    // Buat berkas uji berukuran 600 KiB (256 KiB + 256 KiB + 88 KiB = 3 chunk)
    const v1Bytes = new Uint8Array(600 * 1024);
    v1Bytes.fill(65);

    const chunks = splitIntoResumableChunks(v1Bytes, DRIVE_RESUMABLE_QUANTUM_BYTES);
    expect(chunks).toHaveLength(3);
    expect(chunks[0]?.contentRangeHeader).toBe("bytes 0-262143/614400");
    expect(chunks[1]?.contentRangeHeader).toBe("bytes 262144-524287/614400");
    expect(chunks[2]?.contentRangeHeader).toBe("bytes 524288-614399/614400");

    // Unggah v1 pada DOC-TI-007 (BELUM_DIUNGGAH, rowVersion = 1)
    const afterV1 = await repo.createVersion(
      "DOC-TI-007",
      {
        namaBerkas: "Visi_Misi_Fakultas_FDDBW.pdf",
        mimeType: "application/pdf",
        ukuranByte: v1Bytes.byteLength,
        deskripsi: "Unggahan awal v1 dokumen visi misi fakultas.",
        contentBytes: v1Bytes,
      },
      DEMO_USERS.OPERATOR_PRODI,
      1,
    );

    expect(afterV1.status).toBe("MENUNGGU_VERIFIKASI");
    expect(afterV1.versiTerkini).toBe("v1");
    expect(afterV1.rowVersion).toBe(2);
    expect(driveTransport.createFolderCallCount).toBe(3); // Prodi TI -> K1 -> K1.1

    // Konflik row_version (mengirim expectedRowVersion = 1 padahal sekarang 2) harus ditolak 409
    await expect(
      repo.transition("DOC-TI-007", "APPROVE", DEMO_USERS.DEKAN, undefined, 1),
    ).rejects.toBeInstanceOf(RepositoryConflictError);

    // Dekan meminta revisi dengan rowVersion = 2 -> menjadi PERLU_REVISI (rowVersion = 3)
    const afterRevision = await repo.transition(
      "DOC-TI-007",
      "REQUEST_REVISION",
      DEMO_USERS.DEKAN,
      "Lengkapi lampiran pengesahan senat fakultas.",
      2,
    );
    expect(afterRevision.status).toBe("PERLU_REVISI");
    expect(afterRevision.rowVersion).toBe(3);

    // Operator mengunggah v2 pada DOC-TI-007 (rowVersion = 3)
    const v2Bytes = new Uint8Array(Buffer.from("%PDF-1.4 Versi 2 Diperbaiki", "utf8"));
    const afterV2 = await repo.createVersion(
      "DOC-TI-007",
      {
        namaBerkas: "Visi_Misi_Fakultas_FDDBW_Revisi.pdf",
        mimeType: "application/pdf",
        ukuranByte: v2Bytes.byteLength,
        deskripsi: "Perbaikan v2 dengan lampiran senat.",
        contentBytes: v2Bytes,
      },
      DEMO_USERS.OPERATOR_PRODI,
      3,
      "Lampiran senat telah ditambahkan pada halaman akhir.",
    );

    expect(afterV2.status).toBe("MENUNGGU_VERIFIKASI");
    expect(afterV2.versiTerkini).toBe("v2");
    expect(afterV2.rowVersion).toBe(4);
    for (const userId of ["usr-dekan-1", "usr-wadek-1", "lpm-uji-aktif"]) {
      const notifications = await repo.listNotifications(userId);
      expect(notifications.map((item) => item.pesan)).toEqual([
        expect.stringMatching(/\(v2\).*Teknologi Informasi/),
        expect.stringMatching(/\(v1\).*Teknologi Informasi/),
      ]);
      expect(new Set(notifications.map((item) => item.notifId)).size).toBe(2);
    }
    expect(await repo.listNotifications("lpm-uji-nonaktif")).toEqual([]);
    await repo.markNotificationsRead("usr-wadek-1");
    expect((await repo.listNotifications("usr-wadek-1")).every((item) => item.dibaca)).toBe(true);
    expect((await repo.listNotifications("usr-dekan-1")).every((item) => !item.dibaca)).toBe(true);
    // Folder tidak dibuat ulang karena memakai cache ID folder idempoten
    expect(driveTransport.createFolderCallCount).toBe(3);

    // Pastikan v1 dan v2 sama-sama tersimpan dan dapat diunduh lewat pratinjau server
    const detail = await repo.getDocument("DOC-TI-007");
    expect(detail?.versions).toHaveLength(2);
    expect(detail?.versions[0]?.namaBerkas).toBe("DOC-TI-007_v1_visi-misi-fakultas-fddbw.pdf");
    expect(detail?.versions[1]?.namaBerkas).toBe(
      "DOC-TI-007_v2_visi-misi-fakultas-fddbw-revisi.pdf",
    );

    const previewV1 = await repo.downloadVersionFile("DOC-TI-007", 1);
    const previewV2 = await repo.downloadVersionFile("DOC-TI-007", 2);
    expect(previewV1?.content.byteLength).toBe(600 * 1024);
    expect(Buffer.from(previewV2?.content ?? []).toString("utf8")).toContain("Versi 2 Diperbaiki");

    // Sesuai LAPORAN_PERUBAHAN.MD §4, Dosen Prodi lain boleh pratinjau baca-saja, namun ditolak saat unggah dan akun nonaktif ditolak pratinjau
    const otherProdiOperator = {
      ...DEMO_USERS.OPERATOR_PRODI,
      userId: "USR-OP-PRODI2",
      prodiId: "PRODI-2",
    };
    const previewDecision = authorize(otherProdiOperator, "PREVIEW_FILE", {
      prodiId: "TI",
      docStatus: afterV2.status,
    });
    expect(previewDecision.allowed).toBe(true);

    const uploadOtherProdiDecision = authorize(otherProdiOperator, "UPLOAD_NEW_VERSION", {
      prodiId: "TI",
      docStatus: "PERLU_REVISI",
    });
    expect(uploadOtherProdiDecision.allowed).toBe(false);

    const inactivePreviewDecision = authorize(
      { ...otherProdiOperator, aktif: false },
      "PREVIEW_FILE",
      {
        prodiId: "TI",
        docStatus: afterV2.status,
      },
    );
    expect(inactivePreviewDecision.allowed).toBe(false);
  });

  it("mencatat berkas yatim (orphan file) bila penulisan Sheets gagal setelah unggah Drive berhasil", async () => {
    const sheetsTransport = new InMemorySheetsTransport();
    const driveTransport = new InMemoryDriveTransport();
    await seedSpreadsheetFromParsedSeed(sheetsTransport, parsedSeed);

    const repo = new GoogleDocumentRepository({
      sheetsTransport,
      driveTransport,
    });

    sheetsTransport.failNextWrite = true;

    await expect(
      repo.createVersion(
        "DOC-TI-008",
        {
          namaBerkas: "Visi_Misi_Institusi.pdf",
          mimeType: "application/pdf",
          ukuranByte: 2048,
          deskripsi: "Uji kegagalan tulis Sheets.",
        },
        DEMO_USERS.OPERATOR_PRODI,
        1,
      ),
    ).rejects.toThrow("Simulasi kegagalan jaringan");

    // Berkas yatim tercatat dan status dokumen tidak melompat tanpa versi
    expect(repo.getOrphanDriveFiles()).toHaveLength(1);
    expect(repo.getOrphanDriveFiles()[0]?.docId).toBe("DOC-TI-008");

    const docAfterFailure = await repo.getDocument("DOC-TI-008");
    expect(docAfterFailure?.doc.status).toBe("BELUM_DIUNGGAH");
    expect(docAfterFailure?.versions).toHaveLength(0);
    expect(await repo.listNotifications("usr-dekan-1")).toEqual([]);
  });

  it("menangani galat kuota habis (429) dengan exponential backoff dan melempar GoogleQuotaError bila batas terlampaui", async () => {
    const noWaitSleep = async () => {};

    // 1. Berhasil setelah 2 kali 429 sementara
    let attempts = 0;
    const recovered = await withExponentialBackoff(
      async () => {
        attempts += 1;
        if (attempts <= 2) {
          const err = new Error("User rate limit exceeded") as Error & { status?: number };
          err.status = 429;
          throw err;
        }
        return "BERHASIL";
      },
      { maxRetries: 3, sleepFn: noWaitSleep },
    );
    expect(recovered).toBe("BERHASIL");
    expect(attempts).toBe(3);

    // 2. Melempar GoogleQuotaError ramah pengguna jika 429 terus berlanjut
    await expect(
      withExponentialBackoff(
        async () => {
          const err = new Error("Quota exceeded") as Error & { status?: number };
          err.status = 429;
          throw err;
        },
        { maxRetries: 2, sleepFn: noWaitSleep },
      ),
    ).rejects.toBeInstanceOf(GoogleQuotaError);
  });

  it("memverifikasi allowlist login Google dari tab Users dan menolak DEMO_MODE=true pada produksi", async () => {
    const sheetsTransport = new InMemorySheetsTransport();
    const driveTransport = new InMemoryDriveTransport();
    await seedSpreadsheetFromParsedSeed(sheetsTransport, parsedSeed);

    const repo = new GoogleDocumentRepository({
      sheetsTransport,
      driveTransport,
    });

    // Email terdaftar & aktif di tab Users -> diizinkan beserta role dari Sheets
    const allowedCheck = await verifyGoogleUserAllowlist("dekan@fddbw.ac.id", repo, {
      NODE_ENV: "test",
      ALLOWED_EMAIL_DOMAIN: "fddbw.ac.id",
    });
    expect(allowedCheck.allowed).toBe(true);
    expect(allowedCheck.user?.role).toBe("DEKAN");

    // Email tidak terdaftar di tab Users -> ditolak "Akun belum terdaftar"
    const unregisteredCheck = await verifyGoogleUserAllowlist("dosen.luar@fddbw.ac.id", repo, {
      NODE_ENV: "test",
      ALLOWED_EMAIL_DOMAIN: "fddbw.ac.id",
    });
    expect(unregisteredCheck.allowed).toBe(false);
    expect(unregisteredCheck.errorCode).toBe("UNREGISTERED_ACCOUNT");

    // Domain luar -> ditolak DOMAIN_NOT_ALLOWED
    const domainCheck = await verifyGoogleUserAllowlist("someone@gmail.com", repo, {
      NODE_ENV: "test",
      ALLOWED_EMAIL_DOMAIN: "fddbw.ac.id",
    });
    expect(domainCheck.allowed).toBe(false);
    expect(domainCheck.errorCode).toBe("DOMAIN_NOT_ALLOWED");

    // Token sesi bertanda tangan HMAC
    const token = createSignedSessionToken("dekan@fddbw.ac.id", 1_000_000, 3600);
    expect(verifySignedSessionToken(token, 1_500_000)?.email).toBe("dekan@fddbw.ac.id");
    expect(verifySignedSessionToken(token, 5_000_000)).toBeNull(); // Kedaluwarsa

    // Penolakan DEMO_MODE=true + DATA_SOURCE=google pada NODE_ENV=production
    expect(() =>
      assertSafeAuthConfiguration({
        NODE_ENV: "production",
        DEMO_MODE: "true",
        DATA_SOURCE: "google",
      }),
    ).toThrow("Konfigurasi tidak aman");

    expect(
      isDemoModeEnabled({
        NODE_ENV: "production",
        DEMO_MODE: "false",
        DATA_SOURCE: "google",
      }),
    ).toBe(false);
  });

  it("mengisi spreadsheet mode kosong (0 dokumen Opsi B) beserta email pemilik pada tab Users", async () => {
    const sheetsTransport = new InMemorySheetsTransport();
    const summary = await seedSpreadsheetFromParsedSeed(
      sheetsTransport,
      {
        docs: [],
        versionsByDocId: new Map(),
        notesByDocId: new Map(),
      },
      undefined,
      {
        extraUsers: [
          {
            userId: "USR-OWNER",
            email: "dikyk@gmail.com",
            nama: "Admin Pengelola SIMDAK",
            role: "SUPER_ADMIN",
            aktif: true,
          },
        ],
      },
    );

    expect(summary.documentsCount).toBe(0);
    expect(summary.versionsCount).toBe(0);
    expect(summary.notesCount).toBe(0);
    expect(sheetsTransport.tabs.get("Documents")).toHaveLength(1);
    expect(sheetsTransport.tabs.get("Versions")).toHaveLength(1);
    expect(sheetsTransport.tabs.get("Notes")).toHaveLength(1);
    expect(sheetsTransport.tabs.get("AuditLog")).toHaveLength(1);
    expect(sheetsTransport.tabs.get("Notifications")).toHaveLength(1);
    expect(sheetsTransport.tabs.get("Prodi")).toHaveLength(6); // 1 header + 5 Prodi
    expect(sheetsTransport.tabs.get("Kriteria")).toHaveLength(10); // 1 header + 9 kriteria

    const userRows = sheetsTransport.tabs.get("Users") ?? [];
    expect(userRows.some((row) => row[1] === "dikyk@gmail.com" && row[3] === "SUPER_ADMIN")).toBe(
      true,
    );
  });

  it("melakukan deduplikasi panggilan loadSnapshot paralel (Promise.all) menjadi 1 batchGetRanges", async () => {
    const sheetsTransport = new InMemorySheetsTransport();
    const driveTransport = new InMemoryDriveTransport();
    await seedSpreadsheetFromParsedSeed(sheetsTransport, parsedSeed);

    const repo = new GoogleDocumentRepository({
      sheetsTransport,
      driveTransport,
      cacheTtlMs: 5_000,
    });

    const [docsPage, criteria, subcriteria, stats] = await Promise.all([
      repo.listDocuments({ prodiId: "TI" }),
      repo.listCriteria("TI"),
      repo.listSubcriteria(),
      repo.stats({ prodiId: "TI" }),
    ]);

    expect(sheetsTransport.batchGetCallCount).toBe(1);
    expect(docsPage.total).toBe(250);
    expect(criteria).toHaveLength(9);
    expect(subcriteria.length).toBeGreaterThan(0);
    expect(stats.kebutuhan).toBe(250);
  });

  it("mengulang error DNS/jaringan sementara (ENOTFOUND) dan melempar GoogleNetworkError saat percobaan habis", async () => {
    let attempts = 0;
    const sleepCalls: number[] = [];
    const noWaitSleep = async (ms: number) => {
      sleepCalls.push(ms);
    };

    const recovered = await withExponentialBackoff(
      async () => {
        attempts += 1;
        if (attempts < 3) {
          const err = new Error(
            "request to https://oauth2.googleapis.com/token failed, reason: getaddrinfo ENOTFOUND oauth2.googleapis.com",
          ) as Error & { code?: string };
          err.code = "ENOTFOUND";
          throw err;
        }
        return "terhubung";
      },
      { maxRetries: 3, initialDelayMs: 100, maxDelayMs: 500, sleepFn: noWaitSleep },
    );

    expect(recovered).toBe("terhubung");
    expect(attempts).toBe(3);
    expect(sleepCalls).toEqual([100, 200]);

    await expect(
      withExponentialBackoff(
        async () => {
          const err = new Error(
            "request to https://oauth2.googleapis.com/token failed, reason: getaddrinfo ENOTFOUND oauth2.googleapis.com",
          ) as Error & { code?: string };
          err.code = "ENOTFOUND";
          throw err;
        },
        { maxRetries: 2, sleepFn: noWaitSleep },
      ),
    ).rejects.toBeInstanceOf(GoogleNetworkError);
  });

  it("memakai snapshot terakhir sebagai fallback baca saat ENOTFOUND sementara namun tetap menolak tulis", async () => {
    const sheetsTransport = new InMemorySheetsTransport();
    const driveTransport = new InMemoryDriveTransport();
    await seedSpreadsheetFromParsedSeed(sheetsTransport, parsedSeed);

    const repo = new GoogleDocumentRepository({
      sheetsTransport,
      driveTransport,
      cacheTtlMs: 0, // Paksa cache segar selalu kedaluwarsa agar hit fallback stale
      staleFallbackMaxAgeMs: 60_000,
      backoffOptions: { maxRetries: 1, sleepFn: async () => {} },
    });

    // Muat snapshot pertama saat koneksi normal
    const initialDocs = await repo.listDocuments({ prodiId: "TI" });
    expect(initialDocs.total).toBe(250);
    expect(sheetsTransport.batchGetCallCount).toBe(1);

    // Simulasikan koneksi Google terputus terus-menerus
    sheetsTransport.networkFailuresRemaining = 10;

    // Operasi baca tetap berhasil menggunakan fallback snapshot terakhir
    const fallbackDocs = await repo.listDocuments({ prodiId: "TI", status: "DISETUJUI" });
    expect(fallbackDocs.total).toBe(155);

    // Operasi tulis (forceRefresh = true) tetap melempar GoogleNetworkError agar tidak menulis ke data usang
    await expect(
      repo.createVersion(
        "DOC-TI-007",
        {
          namaBerkas: "uji-offline.pdf",
          mimeType: "application/pdf",
          ukuranByte: 1024,
          deskripsi: "Uji offline",
        },
        DEMO_USERS.OPERATOR_PRODI,
        1,
      ),
    ).rejects.toBeInstanceOf(GoogleNetworkError);
  });

  it("menormalisasi nama Prodi placeholder lama seperti 'Program Studi Uji 1 (Sementara)' ke nama resmi", async () => {
    const sheetsTransport = new InMemorySheetsTransport();
    const driveTransport = new InMemoryDriveTransport();
    await seedSpreadsheetFromParsedSeed(sheetsTransport, parsedSeed);

    const existingRows = sheetsTransport.tabs.get("Prodi") ?? [];
    sheetsTransport.tabs.set(
      "Prodi",
      existingRows.map((row) =>
        row[0] === "PRODI-1"
          ? ["PRODI-1", "1", "Program Studi Uji 1 (Sementara)", "TRUE", row[4] ?? "LAM-TI-2026"]
          : row,
      ),
    );

    const repo = new GoogleDocumentRepository({ sheetsTransport, driveTransport });
    const prodiList = await repo.listProdi();
    const prodi1 = prodiList.find((p) => p.prodiId === "PRODI-1");
    expect(prodi1?.nama).toBe("Filsafat");
  });

  it("memuat kriteria K1-K9 untuk Ilmu Komunikasi (PRODI-5) ketika MySQL aktif meski sheet Prodi menandai nonaktif", async () => {
    const sheetsTransport = new InMemorySheetsTransport();
    const driveTransport = new InMemoryDriveTransport();
    await seedSpreadsheetFromParsedSeed(sheetsTransport, parsedSeed);

    // Simulasikan tab Prodi di Sheets menandai PRODI-5 nonaktif (FALSE)
    const existingRows = sheetsTransport.tabs.get("Prodi") ?? [];
    sheetsTransport.tabs.set(
      "Prodi",
      existingRows.map((row) =>
        row[0] === "PRODI-5"
          ? ["PRODI-5", "05", "Ilmu Komunikasi", "FALSE", row[4] ?? "IAPS-LAM-2024-SIM"]
          : row,
      ),
    );

    const mysqlSpy = vi.spyOn(mysqlModule, "isMysqlConfigured").mockReturnValue(true);
    const prodiSpy = vi
      .spyOn(masterStoreModule, "listMasterProdi")
      .mockResolvedValue(INITIAL_PRODI_LIST.map((p, idx) => ({ ...p, urutan: idx + 1 })));
    const critSpy = vi
      .spyOn(masterStoreModule, "listMasterCriteria")
      .mockResolvedValue(MOCK_KRITERIA_LIST.map((k) => ({ ...k, aktif: true })));

    try {
      const repo = new GoogleDocumentRepository({ sheetsTransport, driveTransport });
      const criteriaStats = await repo.listCriteriaStats("PRODI-5");
      expect(criteriaStats).toHaveLength(9);
      expect(criteriaStats[0]?.kriteria.kriteriaId).toBe("K1");
      expect(DEFAULT_GOOGLE_CACHE_TTL_MS).toBe(45_000);
    } finally {
      mysqlSpy.mockRestore();
      prodiSpy.mockRestore();
      critSpy.mockRestore();
    }
  });

  it("langsung melempar GoogleAuthTokenError tanpa retry dan tanpa membocorkan token saat invalid_grant", async () => {
    let calls = 0;
    const secretToken = "1//0gSecretRefreshTokenDoNotLeak";

    let caught: unknown;
    try {
      await withExponentialBackoff(
        async () => {
          calls += 1;
          const err = new Error(`invalid_grant: ${secretToken}`) as Error & {
            response?: { data?: { error?: string } };
          };
          err.response = { data: { error: "invalid_grant" } };
          throw err;
        },
        { maxRetries: 3, sleepFn: async () => {} },
      );
    } catch (err) {
      caught = err;
    }

    expect(calls).toBe(1);
    expect(caught).toBeInstanceOf(GoogleAuthTokenError);
    expect((caught as Error).message).not.toContain(secretToken);
    expect((caught as Error).cause).toBeUndefined();
  });

  it("melempar GoogleTimeoutError saat operasi melebihi batas timeoutMs tanpa menggantung", async () => {
    let calls = 0;
    await expect(
      withExponentialBackoff(
        async () => {
          calls += 1;
          return await new Promise<string>(() => {
            // Simulasi request menggantung
          });
        },
        { maxRetries: 2, timeoutMs: 25, sleepFn: async () => {} },
      ),
    ).rejects.toBeInstanceOf(GoogleTimeoutError);
    expect(calls).toBe(1);
  });

  it("tidak mengulang operasi tulis non-idempoten saat error jaringan agar tidak membuat baris/file dobel, tetapi tetap retry saat 429 quota", async () => {
    let networkAttempts = 0;
    await expect(
      withExponentialBackoff(
        async () => {
          networkAttempts += 1;
          const err = new Error("socket hang up") as Error & { code?: string };
          err.code = "ECONNRESET";
          throw err;
        },
        { maxRetries: 3, idempotent: false, sleepFn: async () => {} },
      ),
    ).rejects.toBeInstanceOf(GoogleNetworkError);
    expect(networkAttempts).toBe(1);

    let quotaAttempts = 0;
    const result = await withExponentialBackoff(
      async () => {
        quotaAttempts += 1;
        if (quotaAttempts === 1) {
          const err = new Error("Rate limit") as Error & { status?: number };
          err.status = 429;
          throw err;
        }
        return "ok";
      },
      { maxRetries: 2, idempotent: false, sleepFn: async () => {} },
    );
    expect(result).toBe("ok");
    expect(quotaAttempts).toBe(2);
  });

  it("DriveService tidak mengulang createFolder saat jaringan gagal dan memakai timeout panjang untuk transfer file", async () => {
    let createFolderCalls = 0;
    const failingDrive: DriveTransport = {
      async findFolder() {
        return null;
      },
      async createFolder() {
        createFolderCalls += 1;
        const err = new Error("ECONNRESET") as Error & { code?: string };
        err.code = "ECONNRESET";
        throw err;
      },
      async initiateResumableUpload() {
        return { sessionUri: "https://upload.example.test/s1" };
      },
      async uploadResumableChunk() {
        return { completed: true, driveFileId: "file-1" };
      },
      async downloadFile(id) {
        return {
          fileId: id,
          name: "a.pdf",
          mimeType: "application/pdf",
          content: new Uint8Array(1),
        };
      },
    };

    const driveService = new DriveService({
      rootFolderId: "root",
      transport: failingDrive,
      backoffOptions: { maxRetries: 3, sleepFn: async () => {} },
    });

    await expect(
      driveService.ensureSubcriterionFolder({
        prodiFolderLabel: "Prodi TI",
        kriteriaFolderLabel: "K1",
        subkriteriaFolderLabel: "K1.1",
      }),
    ).rejects.toBeInstanceOf(GoogleNetworkError);
    expect(createFolderCalls).toBe(1);
    expect(GOOGLE_WRITE_TIMEOUT_MS).toBeGreaterThan(12_000);
    expect(GOOGLE_FILE_TRANSFER_TIMEOUT_MS).toBeGreaterThanOrEqual(60_000);
  });
});
