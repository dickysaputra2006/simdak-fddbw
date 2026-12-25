import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FacultyHomeView } from "@/features/dashboard/components/FacultyHomeView";
import { AdminSystemHealthCard } from "@/features/settings/components/AdminSystemHealthCard";
import { resetMockSettingsStore } from "@/features/settings/settings-store";
import {
  getSystemHealth,
  resetSystemHealthCacheForTest,
  type SystemHealthSnapshot,
} from "@/features/settings/system-health";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import type { GoogleConnectionTestResult } from "@/lib/google/connection-test";
import { calculateStats } from "@/lib/stats";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/features/auth/components/RoleContext", () => ({
  useRole: () => ({ user: DEMO_USERS.SUPER_ADMIN, refreshNotifications: async () => {} }),
}));

function renderHealthCard(health: SystemHealthSnapshot): string {
  return renderToStaticMarkup(createElement(AdminSystemHealthCard, { initialHealth: health }));
}

/** Isi strip kesehatan di beranda Super Admin. */
function renderHomeHealthStrip(health: SystemHealthSnapshot): string {
  const html = renderToStaticMarkup(
    createElement(FacultyHomeView, {
      facultyStats: calculateStats([]),
      prodiCards: [],
      verificationItems: [],
      userRole: "SUPER_ADMIN",
      systemHealth: health,
    }),
  );
  const strip = /data-testid="faculty-system-health-strip"[\s\S]*?<\/section>/.exec(html);
  return strip?.[0] ?? "";
}

const checkGoogle = async (): Promise<GoogleConnectionTestResult> => ({
  ok: true,
  checkedAt: "2026-12-01T00:00:00.000Z",
  dataSource: "google",
  driveAuthMode: "oauth",
  missingKeys: [],
  message: "Terhubung.",
});

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  resetMockSettingsStore();
  resetSystemHealthCacheForTest();
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetMockSettingsStore();
  resetSystemHealthCacheForTest();
});

describe("Kesehatan sistem saat DATABASE_URL kosong", () => {
  it("sumber data Google memperingatkan data yang hilang saat server dimulai ulang", async () => {
    vi.stubEnv("DATA_SOURCE", "google");

    const health = await getSystemHealth(true, { checkGoogle });

    expect(health.dataSource).toBe("google");
    expect(health.mysql).toMatchObject({ configured: false, ok: false });
    expect(health.mysql.message).not.toMatch(/simulasi/i);
    for (const term of [
      /akun/i,
      /suara verifikasi/i,
      /riwayat/i,
      /pengaturan/i,
      /dimulai ulang/i,
    ]) {
      expect(health.mysql.message).toMatch(term);
    }

    const html = renderHealthCard(health);
    expect(html).toContain("Belum Diatur");
    expect(html).not.toContain("Nonaktif (Simulasi)");

    const strip = renderHomeHealthStrip(health);
    expect(strip).toContain("Perlu Perhatian");
    expect(strip).toContain("Belum Diatur");
  });

  it("mode mock tetap seperti semula", async () => {
    vi.stubEnv("DATA_SOURCE", "mock");

    const health = await getSystemHealth(true);

    expect(health.mysql).toEqual({
      configured: false,
      ok: true,
      message: "Mode simulasi lokal (tanpa basis data MySQL).",
    });
    const html = renderHealthCard(health);
    expect(html).toContain("Nonaktif (Simulasi)");

    const strip = renderHomeHealthStrip(health);
    expect(strip).toContain("Normal");
    expect(strip).toContain("Simulasi");
  });
});
