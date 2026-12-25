import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as deleteDocument } from "@/app/api/documents/[docId]/route";
import * as sessionModule from "@/features/auth/session";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import type { UploadedFile } from "@/lib/domain/types";
import { seedSpreadsheetFromParsedSeed } from "@/lib/google/sheets-client";
import * as repositoryModule from "@/lib/repository";
import { GoogleDocumentRepository } from "@/lib/repository/google-repository";
import { parseSeedCsv } from "@/lib/repository/mock/csv-parser";
import {
  MockDocumentRepository,
  resetMockRepositoryState,
} from "@/lib/repository/mock/mock-repository";
import { resetAllRateLimiters } from "@/lib/security/rate-limit";
import { FakeDriveTransport, FakeSheetsTransport } from "./fake-google-transports";

const { RepositoryConflictError } = repositoryModule;
const { OPERATOR_PRODI, SUPER_ADMIN } = DEMO_USERS;

const parsedSeed = parseSeedCsv(
  fs.readFileSync(path.resolve(process.cwd(), "data/documents.seed.csv"), "utf8"),
);
/** Dokumen contoh berstatus Perlu Revisi dengan satu berkas (v1). */
const DOC_ID = "DOC-TI-003";
const PDF: UploadedFile = {
  namaBerkas: "bukti-v2.pdf",
  mimeType: "application/pdf",
  ukuranByte: 24,
  deskripsi: "Berkas uji.",
  contentBytes: new Uint8Array(Buffer.from("%PDF-1.4 berkas uji.....")),
};

async function createGoogleRepo(): Promise<repositoryModule.DocumentRepository> {
  const sheets = new FakeSheetsTransport();
  await seedSpreadsheetFromParsedSeed(sheets, parsedSeed);
  return new GoogleDocumentRepository({
    sheetsTransport: sheets,
    driveTransport: new FakeDriveTransport(),
    cacheTtlMs: 0,
  });
}

const REPOSITORIES = [
  { nama: "Google", create: createGoogleRepo },
  { nama: "mock", create: async () => new MockDocumentRepository() },
];

for (const { nama, create } of REPOSITORIES) {
  describe(`hapus berkas dari halaman yang sudah usang (${nama})`, () => {
    let repo: repositoryModule.DocumentRepository;
    let seenRowVersion: number;

    beforeEach(async () => {
      resetMockRepositoryState("demo");
      resetAllRateLimiters();
      repo = await create();
      seenRowVersion = (await repo.getDocument(DOC_ID))!.doc.rowVersion;
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    async function versionNumbers(): Promise<number[]> {
      return (await repo.getDocument(DOC_ID))!.versions.map((version) => version.nomorVersi);
    }

    async function requestDelete(body: Record<string, unknown>): Promise<Response> {
      vi.spyOn(sessionModule, "getServerCurrentUser").mockResolvedValue(SUPER_ADMIN);
      vi.spyOn(repositoryModule, "getDocumentRepository").mockReturnValue(repo);
      return deleteDocument(
        new Request(`http://localhost/api/documents/${DOC_ID}`, {
          method: "DELETE",
          body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ docId: DOC_ID }) },
      );
    }

    it("v2 yang baru diunggah tidak ikut terhapus", async () => {
      await repo.createVersion(DOC_ID, PDF, OPERATOR_PRODI, seenRowVersion);

      await expect(
        repo.deleteDocumentOrFile(DOC_ID, "file", SUPER_ADMIN, undefined, seenRowVersion),
      ).rejects.toBeInstanceOf(RepositoryConflictError);
      expect(await versionNumbers()).toEqual([1, 2]);
    });

    it("v2 yang sedang diunggah saat penghapusan dikirim tidak ikut terhapus", async () => {
      const upload = repo.createVersion(DOC_ID, PDF, OPERATOR_PRODI, seenRowVersion);
      const removal = repo.deleteDocumentOrFile(
        DOC_ID,
        "file",
        SUPER_ADMIN,
        undefined,
        seenRowVersion,
      );

      const [uploaded, removed] = await Promise.allSettled([upload, removal]);
      expect(uploaded.status).toBe("fulfilled");
      expect(removed).toMatchObject({ reason: expect.any(RepositoryConflictError) });
      expect(await versionNumbers()).toEqual([1, 2]);
    });

    it("API menjawab 409 dengan pesan yang jelas", async () => {
      await repo.createVersion(DOC_ID, PDF, OPERATOR_PRODI, seenRowVersion);

      const response = await requestDelete({ mode: "file", expectedRowVersion: seenRowVersion });

      expect(response.status).toBe(409);
      expect((await response.json()).error).toMatch(/sudah berubah.*Berkas tidak dihapus/);
      expect(await versionNumbers()).toEqual([1, 2]);
    });

    it("API menolak hapus berkas yang tidak menyebut keadaan dokumen yang dilihat", async () => {
      const response = await requestDelete({ mode: "file" });

      expect(response.status).toBe(400);
      expect(await versionNumbers()).toEqual([1]);
    });

    it("API tetap menghapus berkas bila dokumennya belum berubah", async () => {
      const response = await requestDelete({ mode: "file", expectedRowVersion: seenRowVersion });

      expect(response.status).toBe(200);
      expect(await versionNumbers()).toEqual([]);
    });
  });
}
