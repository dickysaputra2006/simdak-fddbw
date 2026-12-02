import { afterEach, describe, expect, it } from "vitest";
import {
  demoRoleSwitchSchema,
  googleAllowlistSchema,
  loginPayloadSchema,
} from "@/features/auth/schemas";
import {
  createDocumentSchema,
  createNoteSchema,
  deleteDocumentBodySchema,
  searchDocumentsQuerySchema,
} from "@/features/documents/schemas";
import {
  createCriterionSchema,
  createOrUpdateProdiSchema,
  createProdiSectionSchema,
  createUserSchema,
  updateCriterionSchema,
  updateProdiSchema,
  updateProdiSectionSchema,
  updateUserSchema,
} from "@/features/master-data/schemas";
import { exportReportQuerySchema } from "@/features/reporting/schemas";
import { updateManagedSettingsSchema } from "@/features/settings/schemas";
import { resetVerificationSchema, transitionDocumentSchema } from "@/features/verification/schemas";
import { assertAuthorized, AuthorizationError } from "@/lib/authz/authorize";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import {
  isCapacitorNativeShell,
  readBrowserThreeEnvironment,
  shouldEnableHero3D,
} from "@/lib/three-support";

describe("Validasi skema Zod lintas fitur", () => {
  it("memvalidasi skema auth login, Google allowlist, dan demo-role", () => {
    expect(
      loginPayloadSchema.safeParse({
        identifier: "superadmin",
        password: "secret",
      }).success,
    ).toBe(true);

    const invalidLogin = loginPayloadSchema.safeParse({
      identifier: "   ",
      password: "",
    });
    expect(invalidLogin.success).toBe(false);
    if (!invalidLogin.success) {
      expect(invalidLogin.error.issues[0]?.message).toContain("wajib diisi");
    }

    expect(googleAllowlistSchema.safeParse({ email: "dekan@fddbw.ac.id" }).success).toBe(true);
    expect(
      demoRoleSwitchSchema.safeParse({ role: "DEKAN", resetSeed: true, seedMode: "demo" }).success,
    ).toBe(true);
    expect(demoRoleSwitchSchema.safeParse({ role: "DEKAN", seedMode: "invalid" }).success).toBe(
      false,
    );
  });

  it("memvalidasi skema dokumen dan verifikasi dua sisi", () => {
    expect(
      createDocumentSchema.safeParse({
        prodiId: "TI",
        kriteriaId: "K1",
        subkriteriaId: "K1.1",
        namaDokumen: "SK Tim Akreditasi",
      }).success,
    ).toBe(true);
    expect(createNoteSchema.safeParse({ isi: "Mohon lengkapi tanda tangan." }).success).toBe(true);
    expect(
      deleteDocumentBodySchema.safeParse({ mode: "file", reason: "Salah unggah" }).success,
    ).toBe(true);
    expect(deleteDocumentBodySchema.safeParse({ mode: "wrong" }).success).toBe(false);
    expect(searchDocumentsQuerySchema.safeParse({ q: "kurikulum", prodiId: "TI" }).success).toBe(
      true,
    );

    expect(
      transitionDocumentSchema.safeParse({
        action: "APPROVE",
        note: "Lengkap",
        expectedRowVersion: 2,
      }).success,
    ).toBe(true);
    const badAction = transitionDocumentSchema.safeParse({ action: "PUBLISH" });
    expect(badAction.success).toBe(false);
    expect(resetVerificationSchema.safeParse({ side: "PIMPINAN", reason: "Reset" }).success).toBe(
      true,
    );
    expect(resetVerificationSchema.safeParse({ side: "INVALID" }).success).toBe(false);
  });

  it("memvalidasi skema master-data, pengaturan parsial, dan laporan", () => {
    expect(createUserSchema.safeParse({ username: "dosen1", role: "OPERATOR_PRODI" }).success).toBe(
      true,
    );
    expect(createUserSchema.safeParse({ username: "x", role: "NONEXISTENT" }).success).toBe(false);
    expect(updateUserSchema.safeParse({ prodiId: null, aktif: true }).success).toBe(true);

    const missingProdi = createOrUpdateProdiSchema.safeParse({ mode: "create", prodiId: "  " });
    expect(missingProdi.success).toBe(false);
    expect(
      createOrUpdateProdiSchema.safeParse({ mode: "create", prodiId: "ARS", nama: "Arsitektur" })
        .success,
    ).toBe(true);
    expect(updateProdiSchema.safeParse({ aktif: false }).success).toBe(true);
    expect(createCriterionSchema.safeParse({ kriteriaId: "K10", nama: "Baru" }).success).toBe(true);
    expect(updateCriterionSchema.safeParse({ aktif: true, urutan: 10 }).success).toBe(true);
    expect(
      createProdiSectionSchema.safeParse({
        prodiId: "TI",
        kriteriaId: "K1",
        subkriteriaId: "K1.9",
        nama: "Bagian Baru",
      }).success,
    ).toBe(true);
    expect(updateProdiSectionSchema.safeParse({ aktif: false }).success).toBe(true);

    // Pengaturan parsial (hanya sebagian kunci diisi) harus lolos di Zod v4
    expect(
      updateManagedSettingsSchema.safeParse({
        settings: {
          DRIVE_ROOT_FOLDER_ID: "folder-123",
          SHEETS_SPREADSHEET_ID: "sheet-456",
        },
      }).success,
    ).toBe(true);
    expect(updateManagedSettingsSchema.safeParse({}).success).toBe(false);
    expect(exportReportQuerySchema.safeParse({ prodiId: "ALL" }).success).toBe(true);
  });

  it("assertAuthorized memicu AuthorizationError dengan status 403 untuk peran non-berwenang", () => {
    expect(() =>
      assertAuthorized(DEMO_USERS.SUPER_ADMIN, "DELETE_DOCUMENT_OR_VERIFICATION"),
    ).not.toThrow();
    expect(() =>
      assertAuthorized(DEMO_USERS.DEKAN, "DELETE_DOCUMENT_OR_VERIFICATION"),
    ).toThrowError(AuthorizationError);
    try {
      assertAuthorized(DEMO_USERS.OPERATOR_PRODI, "DELETE_DOCUMENT_OR_VERIFICATION");
    } catch (err) {
      expect(err).toBeInstanceOf(AuthorizationError);
      expect((err as AuthorizationError).statusCode).toBe(403);
    }
  });
});

describe("Kompatibilitas shell Capacitor Android untuk Hero 3D", () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      // @ts-expect-error bersihkan global window simulasi pengujian
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  });

  it("menonaktifkan WebGL otomatis ketika berjalan inside Capacitor native shell", () => {
    // Simulasi window di dalam Capacitor Android WebView
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        innerWidth: 1280,
        matchMedia: () => ({ matches: false }),
        Capacitor: {
          isNativePlatform: () => true,
        },
      },
    });

    expect(isCapacitorNativeShell()).toBe(true);
    const env = readBrowserThreeEnvironment();
    expect(env.webglAvailable).toBe(false);
    expect(shouldEnableHero3D(env)).toBe(false);
  });
});
