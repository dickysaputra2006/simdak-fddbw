import { describe, expect, it } from "vitest";
import { UNAUTHENTICATED_USER } from "@/features/auth/session";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import { getSidebarMenuItems, getSidebarMenuLabel, isRouteActive } from "@/lib/domain/navigation";

describe("Aturan menu navigasi per peran & mode publik (LAPORAN_PERUBAHAN.MD §4–5)", () => {
  it("hanya menampilkan Beranda & Program Studi untuk pengunjung publik tanpa login", () => {
    const sidebarItems = getSidebarMenuItems(UNAUTHENTICATED_USER);
    expect(sidebarItems.map((item) => item.key)).toEqual(["beranda", "programStudi"]);
  });

  it("menampilkan menu Beranda, Program Studi, Dokumen Saya, dan Rekap untuk OPERATOR_PRODI", () => {
    const items = getSidebarMenuItems(DEMO_USERS.OPERATOR_PRODI);
    expect(items.map((item) => item.key)).toEqual([
      "beranda",
      "programStudi",
      "dokumenSaya",
      "rekap",
    ]);
    expect(items[1]?.href).toBe("/program-studi");
  });

  it("menampilkan menu Verifikasi tanpa Dokumen Saya & Pengaturan untuk WADEK, DEKAN, dan LPM", () => {
    for (const role of ["WADEK", "DEKAN", "LPM"] as const) {
      const items = getSidebarMenuItems(DEMO_USERS[role]);
      expect(items.map((item) => item.key)).toEqual([
        "beranda",
        "programStudi",
        "verifikasi",
        "rekap",
      ]);
    }
  });

  it("menampilkan seluruh 6 menu termasuk Pengaturan untuk SUPER_ADMIN", () => {
    const items = getSidebarMenuItems(DEMO_USERS.SUPER_ADMIN);
    expect(items.map((item) => item.key)).toEqual([
      "beranda",
      "programStudi",
      "dokumenSaya",
      "verifikasi",
      "rekap",
      "pengaturan",
    ]);
  });

  it("mendeteksi rute aktif secara akurat termasuk sub-rute", () => {
    expect(isRouteActive("/", "/")).toBe(true);
    expect(isRouteActive("/program-studi/TI", "/")).toBe(false);
    expect(isRouteActive("/program-studi/TI", "/program-studi/TI")).toBe(true);
    expect(isRouteActive("/dokumen/DOC-TI-003", "/dokumen")).toBe(true);
  });

  it('menampilkan label "Dokumen Saya" untuk Dosen Prodi dan "Daftar Dokumen" untuk peran lainnya', () => {
    expect(getSidebarMenuLabel("dokumenSaya", "OPERATOR_PRODI")).toBe("Dokumen Saya");
    expect(getSidebarMenuLabel("dokumenSaya", "SUPER_ADMIN")).toBe("Daftar Dokumen");
    expect(getSidebarMenuLabel("dokumenSaya", "DEKAN")).toBe("Daftar Dokumen");
    expect(getSidebarMenuLabel("dokumenSaya", "WADEK")).toBe("Daftar Dokumen");
    expect(getSidebarMenuLabel("dokumenSaya", "LPM")).toBe("Daftar Dokumen");
  });
});
