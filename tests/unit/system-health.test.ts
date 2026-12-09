import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import { resetMockRepositoryState } from "@/lib/repository/mock/mock-repository";
import { testGoogleConnection } from "@/lib/google/connection-test";
import type { GoogleIntegrationConfig } from "@/lib/google/config";
import {
  getSystemHealth,
  recordBackupDownloaded,
  resetSystemHealthCacheForTest,
} from "@/features/settings/system-health";

vi.mock("@/lib/authz/api-guard", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/authz/api-guard")>("@/lib/authz/api-guard");
  return {
    ...actual,
    requireAuthenticatedApiUser: vi.fn(async () => ({
      user: DEMO_USERS.OPERATOR_PRODI,
      response: null,
    })),
  };
});

import { GET as getChangesMarker } from "@/app/api/documents/changes/route";

describe("Fix #12 & #13 — Kesehatan sistem, klasifikasi token invalid_grant, dan endpoint marker perubahan", () => {
  beforeEach(() => {
    resetMockRepositoryState();
    resetSystemHealthCacheForTest();
  });

  it("testGoogleConnection menandai tokenExpired=true saat Google API mengembalikan invalid_grant", async () => {
    const fakeConfig: GoogleIntegrationConfig = {
      dataSource: "google",
      driveAuthMode: "oauth",
      spreadsheetId: "sheet-id-123",
      driveRootFolderId: "folder-id-456",
      oauthClientId: "client-id",
      oauthClientSecret: "client-secret",
      oauthRefreshToken: "expired-refresh-token",
      serviceAccountEmail: "",
      serviceAccountPrivateKey: "",
      uploadMaxMb: 25,
    };

    const res = await testGoogleConnection(fakeConfig, {
      inspectSpreadsheet: async () => {
        throw new Error("invalid_grant: Token has been expired or revoked.");
      },
      inspectDriveFolder: async () => ({
        name: "SIMDAK Root",
        mimeType: "application/vnd.google-apps.folder",
        canAddChildren: true,
      }),
    });

    expect(res.ok).toBe(false);
    expect(res.tokenExpired).toBe(true);
    expect(res.message).toContain("pnpm google:token");
  });

  it("getSystemHealth mengembalikan status simulasi aman tanpa memanggil jaringan dan recordBackupDownloaded mereset status backup", async () => {
    const health = await getSystemHealth(true);
    expect(health.dataSource).toBe("mock");
    expect(health.google.configured).toBe(false);
    expect(health.google.tokenExpired).toBe(false);
    expect(health.backup.lastBackupAt).toBeNull();

    recordBackupDownloaded("2026-12-08T10:00:00.000Z");
    const updatedHealth = await getSystemHealth(false);
    expect(updatedHealth.backup.lastBackupAt).toBe("2026-12-08T10:00:00.000Z");
    expect(updatedHealth.backup.overdue).toBe(false);
  });

  it("GET /api/documents/changes mengembalikan marker berbeda setelah ada perubahan dokumen", async () => {
    const res1 = await getChangesMarker();
    const json1 = (await res1.json()) as { marker: string };
    expect(res1.status).toBe(200);
    expect(json1.marker).toBeTruthy();

    const { getDocumentRepository } = await import("@/lib/repository");
    const repo = getDocumentRepository();
    await repo.createDocument(
      {
        prodiId: "TI",
        kriteriaId: "K1",
        subkriteriaId: "K1.1",
        namaDokumen: "Dokumen Uji Marker Perubahan",
      },
      DEMO_USERS.OPERATOR_PRODI,
    );

    const res2 = await getChangesMarker();
    const json2 = (await res2.json()) as { marker: string };
    expect(res2.status).toBe(200);
    expect(json2.marker).not.toBe(json1.marker);
  });
});
