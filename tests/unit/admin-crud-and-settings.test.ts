import { beforeEach, describe, expect, it } from "vitest";
import { testGoogleConnection } from "@/lib/google/connection-test";
import { resetMockRepositoryState } from "@/lib/repository/mock/mock-repository";
import { getDocumentRepository, resetActiveDocumentRepository } from "@/lib/repository";
import {
  createMasterCriterion,
  createMasterProdi,
  createProdiSection,
  deleteMasterCriterion,
  deleteMasterProdi,
  deleteProdiSection,
  listMasterCriteria,
  listMasterProdi,
  updateProdiSection,
} from "@/features/master-data/master-store";
import {
  getEffectiveGoogleConfigSync,
  getMaskedSettingsSummary,
  saveManagedSettings,
} from "@/features/settings/settings-store";
import {
  authenticateWithPassword,
  createUserAccount,
  deleteUserAccount,
  listAllUserProfiles,
  updateUserAccount,
} from "@/features/master-data/user-store";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import {
  decryptSecretValue,
  encryptSecretValue,
  isMaskedPlaceholder,
  maskSecretValue,
} from "@/lib/security/crypto";

describe("Fase 4 — CRUD Super Admin, Master Dinamis per Prodi, & Pengaturan Terenkripsi", () => {
  beforeEach(() => {
    resetMockRepositoryState();
    resetActiveDocumentRepository();
  });

  it("mengenkripsi/mendekripsi nilai rahasia AES-256-GCM dan menyembunyikan rahasia pada ringkasan pengaturan", async () => {
    const rawSecret = "1//0gSuperSecretRefreshToken9876";
    const encrypted = encryptSecretValue(rawSecret);
    expect(encrypted.startsWith("enc:v1:")).toBe(true);
    expect(encrypted).not.toContain(rawSecret);
    expect(decryptSecretValue(encrypted)).toBe(rawSecret);
    expect(maskSecretValue(rawSecret)).toBe("••••9876");
    expect(isMaskedPlaceholder("••••9876")).toBe(true);
    expect(isMaskedPlaceholder("nilai-baru")).toBe(false);

    // Simpan rahasia awal dan ID Drive/Sheets
    const save1 = await saveManagedSettings(
      {
        DRIVE_ROOT_FOLDER_ID: "folder-lama-001",
        SHEETS_SPREADSHEET_ID: "sheet-lama-001",
        GOOGLE_OAUTH_REFRESH_TOKEN: rawSecret,
      },
      DEMO_USERS.SUPER_ADMIN,
    );
    expect(save1.changedKeys).toEqual([
      "DRIVE_ROOT_FOLDER_ID",
      "SHEETS_SPREADSHEET_ID",
      "GOOGLE_OAUTH_REFRESH_TOKEN",
    ]);

    const tokenView1 = save1.summary.find((s) => s.key === "GOOGLE_OAUTH_REFRESH_TOKEN");
    expect(tokenView1?.hasValue).toBe(true);
    expect(tokenView1?.displayValue).toBe("••••9876");
    expect(JSON.stringify(save1.summary)).not.toContain(rawSecret);

    // Mengubah DRIVE_ROOT_FOLDER_ID & SHEETS_SPREADSHEET_ID sambil mengirim masker tidak boleh menimpa rahasia
    const save2 = await saveManagedSettings(
      {
        DRIVE_ROOT_FOLDER_ID: "folder-baru-002",
        SHEETS_SPREADSHEET_ID: "sheet-baru-002",
        GOOGLE_OAUTH_REFRESH_TOKEN: "••••9876",
      },
      DEMO_USERS.SUPER_ADMIN,
    );
    expect(save2.changedKeys).toEqual(["DRIVE_ROOT_FOLDER_ID", "SHEETS_SPREADSHEET_ID"]);

    const effective = getEffectiveGoogleConfigSync();
    expect(effective.driveRootFolderId).toBe("folder-baru-002");
    expect(effective.spreadsheetId).toBe("sheet-baru-002");
    expect(effective.oauthRefreshToken).toBe(rawSecret);

    const summaryAfter = await getMaskedSettingsSummary();
    expect(summaryAfter.find((s) => s.key === "DRIVE_ROOT_FOLDER_ID")?.displayValue).toBe(
      "folder-baru-002",
    );
    expect(JSON.stringify(summaryAfter)).not.toContain(rawSecret);
  });

  it("menguji validasi dan transport uji koneksi Google Drive & Sheets", async () => {
    const incomplete = await testGoogleConnection({
      dataSource: "mock",
      driveAuthMode: "oauth",
      serviceAccountEmail: "",
      serviceAccountPrivateKey: "",
      oauthClientId: "cid",
      oauthClientSecret: "",
      oauthRefreshToken: "",
      driveRootFolderId: "",
      spreadsheetId: "",
      uploadMaxMb: 25,
    });
    expect(incomplete.ok).toBe(false);
    expect(incomplete.missingKeys).toContain("DRIVE_ROOT_FOLDER_ID");
    expect(incomplete.missingKeys).toContain("SHEETS_SPREADSHEET_ID");

    const okResult = await testGoogleConnection(
      {
        dataSource: "google",
        driveAuthMode: "oauth",
        serviceAccountEmail: "",
        serviceAccountPrivateKey: "",
        oauthClientId: "cid",
        oauthClientSecret: "csecret",
        oauthRefreshToken: "rtoken",
        driveRootFolderId: "folder-123",
        spreadsheetId: "sheet-123",
        uploadMaxMb: 25,
      },
      {
        inspectSpreadsheet: async () => ({
          title: "SIMDAK Uji",
          tabs: ["Documents", "Versions"],
        }),
        inspectDriveFolder: async () => ({
          name: "Folder Akreditasi",
          mimeType: "application/vnd.google-apps.folder",
          canAddChildren: true,
        }),
      },
    );
    expect(okResult.ok).toBe(true);
    expect(okResult.spreadsheetTitle).toBe("SIMDAK Uji");
    expect(okResult.driveFolderName).toBe("Folder Akreditasi");
  });

  it("mendukung CRUD akun pengguna lintas peran, validasi duplikat, proteksi self-delete, dan autentikasi akun baru", async () => {
    const newLpm = await createUserAccount({
      username: "lpm.baru",
      email: "lpm.baru@fddbw.ac.id",
      nama: "Auditor LPM Baru",
      password: "PasswordLpm2026!",
      role: "LPM",
    });
    expect(newLpm.role).toBe("LPM");

    // Akun baru langsung bisa masuk menggunakan password
    const loginCheck = await authenticateWithPassword("lpm.baru", "PasswordLpm2026!");
    expect(loginCheck.ok).toBe(true);

    // Duplikat email/username ditolak
    await expect(
      createUserAccount({
        username: "lpm.baru",
        email: "lain@fddbw.ac.id",
        nama: "Duplikat",
        password: "Password123!",
        role: "LPM",
      }),
    ).rejects.toThrow();

    // Ubah nama & reset password
    const { after } = await updateUserAccount(
      newLpm.userId,
      { nama: "Auditor LPM Diperbarui", password: "NewPassword99!" },
      DEMO_USERS.SUPER_ADMIN,
    );
    expect(after.nama).toBe("Auditor LPM Diperbarui");
    const loginNewPass = await authenticateWithPassword("lpm.baru", "NewPassword99!");
    expect(loginNewPass.ok).toBe(true);

    // Proteksi self-delete
    const allUsers = await listAllUserProfiles();
    const superAdmin = allUsers.find((u) => u.role === "SUPER_ADMIN")!;
    await expect(deleteUserAccount(superAdmin.userId, superAdmin)).rejects.toThrow();

    // Hapus akun yang dibuat
    await deleteUserAccount(newLpm.userId, DEMO_USERS.SUPER_ADMIN);
    const loginAfterDelete = await authenticateWithPassword("lpm.baru", "NewPassword99!");
    expect(loginAfterDelete.ok).toBe(false);
  });

  it("mengelola CRUD Prodi, Kriteria, dan bagian dinamis per Prodi (hapus K1.1 di TI tanpa memengaruhi Prodi lain lalu aktifkan kembali)", async () => {
    const repo = getDocumentRepository();

    // 1. Hapus bagian K1.1 (Visi) khusus untuk Prodi TI
    const tiBefore = await repo.listSubcriteria(undefined, "TI");
    expect(tiBefore.some((s) => s.subkriteriaId === "K1.1")).toBe(true);

    await deleteProdiSection("TI::K1.1");

    const tiAfterDelete = await repo.listSubcriteria(undefined, "TI");
    expect(tiAfterDelete.some((s) => s.subkriteriaId === "K1.1")).toBe(false);

    // Prodi lain (PRODI-1 Filsafat) tetap memiliki K1.1
    const filSections = await repo.listSubcriteria(undefined, "PRODI-1");
    expect(filSections.some((s) => s.subkriteriaId === "K1.1")).toBe(true);

    // Tidak bisa membuat dokumen baru pada subkriteria yang sudah dihapus di TI
    await expect(
      repo.createDocument(
        {
          prodiId: "TI",
          kriteriaId: "K1",
          subkriteriaId: "K1.1",
          namaDokumen: "Dokumen Visi TI Tidak Aktif",
        },
        DEMO_USERS.OPERATOR_PRODI,
      ),
    ).rejects.toThrow();

    // Aktifkan kembali K1.1 di TI (melalui updateProdiSection atau createProdiSection)
    await updateProdiSection("TI::K1.1", { aktif: true });
    const tiRestored = await repo.listSubcriteria(undefined, "TI");
    expect(tiRestored.some((s) => s.subkriteriaId === "K1.1")).toBe(true);

    // 2. Tambah Kriteria baru K10 + Bagian K10.1 khusus TI -> buat dokumen baru
    await createMasterCriterion({
      kriteriaId: "K10",
      nama: "Transformasi Digital Fakultas",
      urutan: 10,
    });
    const criteriaAfterAdd = await listMasterCriteria();
    expect(criteriaAfterAdd.some((k) => k.kriteriaId === "K10")).toBe(true);

    await createProdiSection({
      prodiId: "TI",
      kriteriaId: "K10",
      subkriteriaId: "K10.1",
      nama: "Arsitektur Layanan Digital",
    });

    const createdDoc = await repo.createDocument(
      {
        prodiId: "TI",
        kriteriaId: "K10",
        subkriteriaId: "K10.1",
        namaDokumen: "Rencana Arsitektur Sistem Informasi 2026",
      },
      DEMO_USERS.OPERATOR_PRODI,
    );
    expect(createdDoc.kriteriaId).toBe("K10");

    // Hapus kriteria yang memiliki dokumen -> melakukan soft delete (tidak memutus riwayat)
    const delCritRes = await deleteMasterCriterion("K10", true);
    expect(delCritRes.softDeleted).toBe(true);
    expect((await listMasterCriteria(false)).some((k) => k.kriteriaId === "K10")).toBe(false);

    // 3. Tambah & hapus Prodi baru
    const newProdi = await createMasterProdi({
      prodiId: "PRODI-6",
      kodeProdi: "06",
      nama: "Hukum Hindu",
    });
    expect(newProdi.prodiId).toBe("PRODI-6");
    expect((await listMasterProdi()).some((p) => p.prodiId === "PRODI-6")).toBe(true);

    const delProdiRes = await deleteMasterProdi("PRODI-6", false);
    expect(delProdiRes.softDeleted).toBe(false);
    expect((await listMasterProdi()).some((p) => p.prodiId === "PRODI-6")).toBe(false);
  });
});
