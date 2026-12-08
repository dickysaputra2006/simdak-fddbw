import { describe, expect, it } from "vitest";
import {
  createRepositoryBackupSnapshot,
  restoreSpreadsheetFromBackupSnapshot,
  verifyBackupSnapshotIntegrity,
} from "@/features/settings/backup";
import type { SheetTabName } from "@/lib/google/sheets-schema";
import type { SheetRangeValues, SheetsTransport } from "@/lib/google/sheets-client";
import { computeSha256Hex } from "@/lib/google/drive-client";
import {
  MockDocumentRepository,
  resetMockRepositoryState,
} from "@/lib/repository/mock/mock-repository";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import { resolvePublicBaseUrl } from "@/features/auth/session";
import { POST as signoutPost } from "@/app/api/auth/signout/route";
import { decryptSecretValue, encryptSecretValue } from "@/lib/security/crypto";
import { scrubPiiForLog, SECURITY_HEADERS, validateFetchMetadata } from "@/lib/security/headers";
import {
  buildRateLimitHeaders,
  extractClientRateLimitKey,
  SlidingWindowRateLimiter,
} from "@/lib/security/rate-limit";

class TestSheetsTransport implements SheetsTransport {
  readonly tabs = new Map<string, string[][]>();

  async listTabNames(): Promise<string[]> {
    return Array.from(this.tabs.keys());
  }

  async createTabs(tabNames: readonly string[]): Promise<void> {
    for (const name of tabNames) {
      if (!this.tabs.has(name)) {
        this.tabs.set(name, []);
      }
    }
  }

  async batchGetRanges(ranges: readonly string[]): Promise<Record<string, string[][]>> {
    const out: Record<string, string[][]> = {};
    for (const r of ranges) {
      const tabName = r.split("!")[0] ?? r;
      out[tabName] = (this.tabs.get(tabName) ?? []).map((row) => [...row]);
    }
    return out;
  }

  async batchUpdateRanges(updates: readonly SheetRangeValues[]): Promise<void> {
    for (const u of updates) {
      const tabName = u.range.split("!")[0] ?? u.range;
      this.tabs.set(
        tabName,
        u.values.map((row) => [...row]),
      );
    }
  }

  async appendRows(tabName: SheetTabName, rows: readonly string[][]): Promise<void> {
    const current = this.tabs.get(tabName) ?? [];
    for (const row of rows) {
      current.push([...row]);
    }
    this.tabs.set(tabName, current);
  }
}

describe("Tahap 5 — Penguatan Keamanan, Cadangan Spreadsheet, dan Kesiapan 5 Prodi", () => {
  it("membatasi laju permintaan (rate limit) dengan jendela geser dan mengembalikan Retry-After", () => {
    const limiter = new SlidingWindowRateLimiter();
    const policy = { windowMs: 60_000, maxRequests: 3 };

    const d1 = limiter.check("upload", "usr-dosen-ti", 1_000, policy);
    const d2 = limiter.check("upload", "usr-dosen-ti", 2_000, policy);
    const d3 = limiter.check("upload", "usr-dosen-ti", 3_000, policy);
    expect(d1.allowed).toBe(true);
    expect(d2.allowed).toBe(true);
    expect(d3.allowed).toBe(true);
    expect(d3.remaining).toBe(0);

    // Permintaan ke-4 dalam jendela 60 detik ditolak
    const d4 = limiter.check("upload", "usr-dosen-ti", 4_000, policy);
    expect(d4.allowed).toBe(false);
    expect(d4.retryAfterSeconds).toBeGreaterThan(0);

    const headers = buildRateLimitHeaders(d4);
    expect(headers["X-RateLimit-Limit"]).toBe("3");
    expect(headers["X-RateLimit-Remaining"]).toBe("0");
    expect(headers["Retry-After"]).toBeDefined();

    // Setelah jendela 60 detik berlalu dari ketiga permintaan awal, kuota penuh kembali
    const d5 = limiter.check("upload", "usr-dosen-ti", 64_000, policy);
    expect(d5.allowed).toBe(true);
    expect(d5.remaining).toBe(2);

    // Pembersihan entri kedaluwarsa menghapus bucket yang tidak aktif
    limiter.check("auth", "ip:203.0.113.10", 1_000, policy);
    const sweptCount = limiter.sweepExpired(200_000);
    expect(sweptCount).toBeGreaterThanOrEqual(1);
    expect(limiter.size).toBe(0);
  });

  it("memvalidasi IP klien untuk rate limiter dan menolak token header tidak sah", () => {
    const realIpReq = new Request("http://localhost:3000/api/auth/login", {
      headers: {
        "x-real-ip": "198.51.100.42",
        "x-forwarded-for": "spoofed-value, 10.0.0.1",
      },
    });
    expect(extractClientRateLimitKey(realIpReq)).toBe("ip:198.51.100.42");

    const invalidForwardedReq = new Request("http://localhost:3000/api/auth/login", {
      headers: {
        "x-forwarded-for": "bukan-ip-valid; inject:key",
      },
    });
    expect(extractClientRateLimitKey(invalidForwardedReq)).toBe("ip:unknown");
  });

  it("menolak permintaan lintas situs (Sec-Fetch-Site: cross-site) pada Fetch Metadata", () => {
    const sameOriginReq = new Request("http://localhost:3000/api/documents/DOC-TI-003/transition", {
      method: "POST",
      headers: {
        "Sec-Fetch-Site": "same-origin",
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Dest": "empty",
      },
    });
    expect(validateFetchMetadata(sameOriginReq).allowed).toBe(true);

    const crossSitePostReq = new Request(
      "http://localhost:3000/api/documents/DOC-TI-003/transition",
      {
        method: "POST",
        headers: {
          "Sec-Fetch-Site": "cross-site",
          "Sec-Fetch-Mode": "cors",
          "Sec-Fetch-Dest": "empty",
        },
      },
    );
    const crossCheck = validateFetchMetadata(crossSitePostReq);
    expect(crossCheck.allowed).toBe(false);
    expect(crossCheck.reason).toContain("lintas situs");

    // Navigasi GET standar tetap diizinkan
    const crossSiteNavigateGet = new Request("http://localhost:3000/rekap", {
      method: "GET",
      headers: {
        "Sec-Fetch-Site": "cross-site",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Dest": "document",
      },
    });
    expect(validateFetchMetadata(crossSiteNavigateGet).allowed).toBe(true);
  });

  it("menyertakan seluruh header keamanan standar dan menyensor PII pada log", () => {
    const headerKeys = new Set(SECURITY_HEADERS.map((h) => h.key));
    expect(headerKeys.has("Content-Security-Policy")).toBe(true);
    expect(headerKeys.has("X-Frame-Options")).toBe(true);
    expect(headerKeys.has("X-Content-Type-Options")).toBe(true);
    expect(headerKeys.has("Referrer-Policy")).toBe(true);
    expect(headerKeys.has("Permissions-Policy")).toBe(true);
    expect(headerKeys.has("Cross-Origin-Opener-Policy")).toBe(true);
    expect(headerKeys.has("Cross-Origin-Resource-Policy")).toBe(true);
    expect(headerKeys.has("Strict-Transport-Security")).toBe(true);

    const rawLog =
      "Gagal memproses permintaan untuk dosen.ti@fddbw.ac.id dengan Bearer eyJhbGciOiJIUzI1NiJ9.xyz";
    const scrubbed = scrubPiiForLog(rawLog);
    expect(scrubbed).not.toContain("dosen.ti@fddbw.ac.id");
    expect(scrubbed).toContain("d***@fddbw.ac.id");
    expect(scrubbed).toContain("Bearer [REDACTED_TOKEN]");
  });

  it("membuat cadangan spreadsheet 10 tab, memverifikasi checksum SHA-256, mendeteksi manipulasi, dan memulihkan data", async () => {
    resetMockRepositoryState();
    const repo = new MockDocumentRepository();

    const snapshot = await createRepositoryBackupSnapshot(repo, "admin@fddbw.ac.id");
    expect(snapshot.rowCounts.Documents).toBe(250);
    expect(snapshot.rowCounts.Versions).toBe(195);
    expect(snapshot.rowCounts.Prodi).toBe(5);

    const validCheck = verifyBackupSnapshotIntegrity(snapshot);
    expect(validCheck.valid).toBe(true);
    expect(validCheck.computedChecksum).toBe(snapshot.sha256Checksum);

    // Manipulasi satu sel pada tab Documents -> verifikasi integritas harus gagal
    const tampered = structuredClone(snapshot);
    tampered.tabs.Documents[1]![5] = "DISETUJUI_PALSU";
    const tamperedCheck = verifyBackupSnapshotIntegrity(tampered);
    expect(tamperedCheck.valid).toBe(false);
    expect(tamperedCheck.error).toContain("Checksum SHA-256");

    // Pulihkan snapshot sah ke SheetsTransport kosong
    const targetTransport = new TestSheetsTransport();
    const restoreResult = await restoreSpreadsheetFromBackupSnapshot(targetTransport, snapshot);
    expect(restoreResult.restoredTabs).toHaveLength(10);
    expect(targetTransport.tabs.get("Documents")).toHaveLength(251); // 1 header + 250 dokumen
  });

  it("mendukung pengelolaan 5 Program Studi FDDBW (Kode Prodi 1 s.d. 5) dan mencatat perubahan di AuditLog", async () => {
    resetMockRepositoryState();
    const repo = new MockDocumentRepository();

    const initialProdi = await repo.listProdi();
    expect(initialProdi).toHaveLength(5);
    expect(initialProdi.map((p) => p.kodeProdi)).toEqual(["01", "02", "03", "04", "05"]);

    const updated = await repo.updateProdi(
      "PRODI-5",
      {
        nama: "Ilmu Komunikasi Hindu",
        aktif: true,
      },
      DEMO_USERS.SUPER_ADMIN,
    );
    expect(updated.aktif).toBe(true);
    expect(updated.nama).toBe("Ilmu Komunikasi Hindu");

    const logs = await repo.listAuditLogs(10);
    expect(logs[0]?.aksi).toBe("UBAH_PRODI");
    expect(logs[0]?.entitasId).toBe("PRODI-5");

    resetMockRepositoryState();
  });

  it("mendukung mode data kosong (Opsi B: 0 dokumen, tanpa NaN) dan penambahan kebutuhan dokumen baru", async () => {
    resetMockRepositoryState("empty");
    const repo = new MockDocumentRepository();

    const zeroStats = await repo.stats({ prodiId: "TI" });
    expect(zeroStats.kebutuhan).toBe(0);
    expect(zeroStats.terunggah).toBe(0);
    expect(zeroStats.progresUnggah).toBe(0);
    expect(zeroStats.progresPersetujuan).toBe(0);
    expect(Number.isNaN(zeroStats.progresUnggah)).toBe(false);

    const createdDoc = await repo.createDocument(
      {
        prodiId: "TI",
        kriteriaId: "K1",
        subkriteriaId: "K1.1",
        namaDokumen: "SK Penetapan Tim Akreditasi Prodi TI 2026",
        deskripsi: "Dokumen uji input manual dari kondisi kosong.",
      },
      DEMO_USERS.OPERATOR_PRODI,
    );
    expect(createdDoc.docId).toBe("DOC-TI-001");
    expect(createdDoc.status).toBe("BELUM_DIUNGGAH");

    const afterStats = await repo.stats({ prodiId: "TI" });
    expect(afterStats.kebutuhan).toBe(1);
    expect(afterStats.belum).toBe(1);

    const logs = await repo.listAuditLogs(5);
    expect(logs[0]?.aksi).toBe("TAMBAH_DOKUMEN");
    expect(logs[0]?.entitasId).toBe("DOC-TI-001");

    resetMockRepositoryState();
  });

  it("menyimpan dan mengembalikan isi byte berkas asli beserta checksum SHA-256 secara identik pada MockDocumentRepository", async () => {
    resetMockRepositoryState();
    const repo = new MockDocumentRepository();
    const before = await repo.getDocument("DOC-TI-007");
    expect(before).not.toBeNull();

    const originalBytes = new Uint8Array(
      Buffer.from("%PDF-1.4\n% Konten Uji Asli DOC-TI-007\n%%EOF\n", "utf8"),
    );
    const expectedSha = computeSha256Hex(originalBytes);

    await repo.createVersion(
      "DOC-TI-007",
      {
        namaBerkas: "dokumen_uji_asli.pdf",
        mimeType: "application/pdf",
        ukuranByte: originalBytes.byteLength,
        deskripsi: "Berkas biner asli untuk pengujian pratinjau.",
        sha256: expectedSha,
        contentBytes: originalBytes,
      },
      DEMO_USERS.OPERATOR_PRODI,
      before!.doc.rowVersion,
    );

    const downloaded = await repo.downloadVersionFile("DOC-TI-007", 1);
    expect(downloaded).not.toBeNull();
    expect(downloaded?.version.sha256).toBe(expectedSha);
    expect(Buffer.from(downloaded!.content).equals(Buffer.from(originalBytes))).toBe(true);

    resetMockRepositoryState();
  });

  it("memulai repositori mock dalam kondisi bersih (0 data) ketika MOCK_SEED_MODE tidak disetel", async () => {
    const prevMode = process.env.MOCK_SEED_MODE;
    try {
      delete process.env.MOCK_SEED_MODE;
      resetMockRepositoryState("env");
      const repo = new MockDocumentRepository();

      const stats = await repo.stats({ prodiId: "TI" });
      const docs = await repo.listDocuments({ prodiId: "TI" });
      const logs = await repo.listAuditLogs(10);

      expect(stats.kebutuhan).toBe(0);
      expect(stats.terunggah).toBe(0);
      expect(stats.disetujui).toBe(0);
      expect(docs.total).toBe(0);
      expect(logs).toHaveLength(0);
    } finally {
      if (prevMode === undefined) {
        delete process.env.MOCK_SEED_MODE;
      } else {
        process.env.MOCK_SEED_MODE = prevMode;
      }
      resetMockRepositoryState("env");
    }
  });

  it("mewajibkan SETTINGS_ENCRYPTION_KEY atau SESSION_SECRET serta NEXTAUTH_URL di produksi tanpa mematahkan data lama", () => {
    const prodMissingEnv = { NODE_ENV: "production" } as NodeJS.ProcessEnv;
    expect(() => encryptSecretValue("rahasia", prodMissingEnv)).toThrow(
      "SETTINGS_ENCRYPTION_KEY wajib diisi",
    );

    const legacySessionEnv = {
      NODE_ENV: "production",
      SESSION_SECRET: "kunci-lama-minimal-16-karakter",
    } as NodeJS.ProcessEnv;
    const encryptedWithLegacy = encryptSecretValue("token-rahasia", legacySessionEnv);
    expect(decryptSecretValue(encryptedWithLegacy, legacySessionEnv)).toBe("token-rahasia");

    const prodPrimaryEnv = {
      NODE_ENV: "production",
      SETTINGS_ENCRYPTION_KEY: "kunci-baru-minimal-32-karakter-acak",
    } as NodeJS.ProcessEnv;
    const encryptedWithPrimary = encryptSecretValue("token-baru", prodPrimaryEnv);
    expect(decryptSecretValue(encryptedWithPrimary, prodPrimaryEnv)).toBe("token-baru");

    const req = new Request("http://internal/api/auth/google", {
      headers: { host: "evil.example" },
    });
    expect(() => resolvePublicBaseUrl(req, prodMissingEnv)).toThrow("NEXTAUTH_URL wajib diisi");
    expect(
      resolvePublicBaseUrl(req, {
        NODE_ENV: "production",
        NEXTAUTH_URL: "https://simdak.my.id/",
      } as NodeJS.ProcessEnv),
    ).toBe("https://simdak.my.id");
  });

  it("menolak permintaan logout lintas situs (cross-site) pada POST /api/auth/signout", async () => {
    const crossSiteReq = new Request("http://localhost:3000/api/auth/signout", {
      method: "POST",
      headers: {
        "Sec-Fetch-Site": "cross-site",
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Dest": "empty",
      },
    });
    const res = await signoutPost(crossSiteReq);
    expect(res.status).toBe(403);
  });
});
