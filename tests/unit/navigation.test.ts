import { describe, expect, it } from "vitest";
import { UNAUTHENTICATED_USER } from "@/features/auth/session";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import {
  getBottomNavItems,
  getBottomNavItemsForUser,
  getSidebarMenuItems,
  isRouteActive,
} from "@/lib/domain/navigation";

describe("Aturan menu navigasi per peran & mode publik (LAPORAN_PERUBAHAN.MD §4–5)", () => {
  it("hanya menampilkan Beranda & Program Studi untuk pengunjung publik tanpa login", () => {
    const sidebarItems = getSidebarMenuItems(UNAUTHENTICATED_USER);
    expect(sidebarItems.map((item) => item.key)).toEqual(["beranda", "programStudi"]);

    const bottomItems = getBottomNavItemsForUser(UNAUTHENTICATED_USER);
    expect(bottomItems.map((item) => item.key)).toEqual(["beranda", "dokumen"]);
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
      const items = getSidebarMenuItems(DEMO_USERS[role], "TI");
      expect(items.map((item) => item.key)).toEqual([
        "beranda",
        "programStudi",
        "verifikasi",
        "rekap",
      ]);
    }
  });

  it("menampilkan seluruh 6 menu termasuk Pengaturan untuk SUPER_ADMIN", () => {
    const items = getSidebarMenuItems(DEMO_USERS.SUPER_ADMIN, "TI");
    expect(items.map((item) => item.key)).toEqual([
      "beranda",
      "programStudi",
      "dokumenSaya",
      "verifikasi",
      "rekap",
      "pengaturan",
    ]);
  });

  it("menyediakan 4 menu bawaan pada BottomNav mobile", () => {
    expect(getBottomNavItems().map((item) => item.key)).toEqual([
      "beranda",
      "dokumen",
      "verifikasi",
      "rekap",
    ]);
  });

  it("menyaring menu BottomNav per peran pengguna tanpa memunculkan Verifikasi ke Dosen Prodi", () => {
    expect(getBottomNavItemsForUser(DEMO_USERS.OPERATOR_PRODI).map((item) => item.key)).toEqual([
      "beranda",
      "dokumen",
      "rekap",
    ]);

    for (const role of ["DEKAN", "WADEK", "LPM"] as const) {
      expect(getBottomNavItemsForUser(DEMO_USERS[role]).map((item) => item.key)).toEqual([
        "beranda",
        "programStudi",
        "verifikasi",
        "rekap",
      ]);
    }

    expect(getBottomNavItemsForUser(DEMO_USERS.SUPER_ADMIN).map((item) => item.key)).toEqual([
      "beranda",
      "dokumen",
      "verifikasi",
      "rekap",
    ]);
  });

  it("mendeteksi rute aktif secara akurat termasuk sub-rute", () => {
    expect(isRouteActive("/", "/")).toBe(true);
    expect(isRouteActive("/program-studi/TI", "/")).toBe(false);
    expect(isRouteActive("/program-studi/TI", "/program-studi/TI")).toBe(true);
    expect(isRouteActive("/dokumen/DOC-TI-003", "/dokumen")).toBe(true);
  });
});
