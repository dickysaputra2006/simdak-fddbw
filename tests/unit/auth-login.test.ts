import { beforeEach, describe, expect, it } from "vitest";
import {
  isDemoModeEnabled,
  resolvePublicBaseUrl,
  verifyGoogleUserAllowlist,
} from "@/features/auth/session";
import {
  authenticateWithPassword,
  createUserAccount,
  getDefaultHomePathForRole,
  getSafeRedirectTarget,
  listAllUserProfiles,
  resetMockUserStore,
} from "@/features/master-data/user-store";

describe("Autentikasi kata sandi, resolusi beranda peran, dan keamanan redirect (Fase 2)", () => {
  beforeEach(() => {
    resetMockUserStore();
  });

  it("berhasil masuk menggunakan email maupun username dengan kata sandi bcrypt yang cocok", async () => {
    const byUsername = await authenticateWithPassword("dosen1.ti", "Simdak2026!");
    expect(byUsername.ok).toBe(true);
    if (byUsername.ok) {
      expect(byUsername.user.role).toBe("OPERATOR_PRODI");
      expect(byUsername.user.prodiId).toBe("TI");
    }

    const byEmail = await authenticateWithPassword("lpm1@fddbw.ac.id", "Simdak2026!");
    expect(byEmail.ok).toBe(true);
    if (byEmail.ok) {
      expect(byEmail.user.role).toBe("LPM");
    }
  });

  it("menolak kata sandi yang salah atau akun tidak terdaftar", async () => {
    const wrongPass = await authenticateWithPassword("superadmin", "Salah123");
    expect(wrongPass.ok).toBe(false);
    if (!wrongPass.ok) {
      expect(wrongPass.reason).toBe("INVALID_CREDENTIALS");
    }

    const unknownUser = await authenticateWithPassword("tidak.ada@fddbw.ac.id", "Simdak2026!");
    expect(unknownUser.ok).toBe(false);
    if (!unknownUser.ok) {
      expect(unknownUser.reason).toBe("INVALID_CREDENTIALS");
    }
  });

  it("mengarahkan halaman awal setelah login sesuai masing-masing peran dan menolak open redirect", () => {
    expect(
      getDefaultHomePathForRole({
        userId: "1",
        email: "superadmin@fddbw.ac.id",
        nama: "Super Admin",
        role: "SUPER_ADMIN",
        aktif: true,
      }),
    ).toBe("/pengaturan");

    expect(
      getDefaultHomePathForRole({
        userId: "2",
        email: "dekan1@fddbw.ac.id",
        nama: "Dekan 1",
        role: "DEKAN",
        aktif: true,
      }),
    ).toBe("/verifikasi");

    expect(
      getDefaultHomePathForRole({
        userId: "3",
        email: "lpm1@fddbw.ac.id",
        nama: "LPM 1",
        role: "LPM",
        aktif: true,
      }),
    ).toBe("/verifikasi");

    expect(
      getDefaultHomePathForRole({
        userId: "4",
        email: "dosen1.filsafat@fddbw.ac.id",
        nama: "Dosen 1 Filsafat",
        role: "OPERATOR_PRODI",
        prodiId: "PRODI-1",
        aktif: true,
      }),
    ).toBe("/program-studi/PRODI-1");

    expect(getSafeRedirectTarget("/verifikasi", "/")).toBe("/verifikasi");
    expect(getSafeRedirectTarget("//evil.example", "/")).toBe("/");
    expect(getSafeRedirectTarget("https://evil.example", "/")).toBe("/");
    expect(getSafeRedirectTarget("/api/export", "/")).toBe("/");
  });

  it("mengembalikan seluruh 23 akun tanpa hash kata sandi pada listAllUserProfiles()", async () => {
    const accounts = await listAllUserProfiles();
    expect(accounts.length).toBeGreaterThanOrEqual(23);
    for (const acc of accounts) {
      expect("passwordHash" in acc).toBe(false);
    }
  });

  it("menonaktifkan DEMO_MODE secara default, mencocokkan Google allowlist ke user-store, dan mendeteksi URL proxy publik", async () => {
    const testEnv = (overrides: Record<string, string> = {}): NodeJS.ProcessEnv =>
      ({ NODE_ENV: "test", ...overrides }) as NodeJS.ProcessEnv;

    expect(isDemoModeEnabled(testEnv())).toBe(false);
    expect(isDemoModeEnabled(testEnv({ DEMO_MODE: "false" }))).toBe(false);
    expect(isDemoModeEnabled(testEnv({ DEMO_MODE: "true" }))).toBe(true);

    const created = await createUserAccount({
      username: "dosen.baru.oauth",
      email: "dosen.oauth@fddbw.ac.id",
      nama: "Dosen Baru OAuth",
      password: "PasswordKuat2026!",
      role: "OPERATOR_PRODI",
      prodiId: "TI",
      aktif: true,
    });

    const allowResult = await verifyGoogleUserAllowlist(
      "dosen.oauth@fddbw.ac.id",
      undefined,
      testEnv(),
    );
    expect(allowResult.allowed).toBe(true);
    expect(allowResult.user?.userId).toBe(created.userId);
    expect(allowResult.user?.role).toBe("OPERATOR_PRODI");

    const fromNextAuthUrl = resolvePublicBaseUrl(
      new Request("http://localhost:3000/api/auth/google"),
      testEnv({ NEXTAUTH_URL: "https://simdak.my.id/" }),
    );
    expect(fromNextAuthUrl).toBe("https://simdak.my.id");

    const fromProxyHeaders = resolvePublicBaseUrl(
      new Request("http://0.0.0.0:3000/api/auth/google", {
        headers: {
          "x-forwarded-proto": "https",
          "x-forwarded-host": "simdak.my.id",
        },
      }),
      testEnv(),
    );
    expect(fromProxyHeaders).toBe("https://simdak.my.id");
  });
});
