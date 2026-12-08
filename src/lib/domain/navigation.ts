import { DEFAULT_ACTIVE_PRODI_ID } from "@/features/master-data/prodi-catalog";
import type { BottomNavKey, Role, SidebarMenuKey, UserProfile } from "@/lib/domain/types";

export interface NavItem<K extends string> {
  key: K;
  href: string;
}

/**
 * Menentukan daftar menu navigasi samping berdasarkan status masuk dan peran pengguna.
 * - Pengunjung Publik (belum masuk): Beranda & Program Studi (hanya lihat).
 * - OPERATOR_PRODI (Dosen): Beranda, Program Studi, Dokumen Saya, Rekap.
 * - DEKAN / WADEK / LPM: Beranda, Program Studi, Verifikasi LPM, Rekap.
 * - SUPER_ADMIN: Seluruh menu termasuk Pengaturan.
 */
export function getSidebarMenuItems(
  user: Pick<UserProfile, "role" | "prodiId"> & Partial<Pick<UserProfile, "userId" | "aktif">>,
  fallbackProdiId: string = DEFAULT_ACTIVE_PRODI_ID,
): NavItem<SidebarMenuKey>[] {
  void fallbackProdiId;

  const isGuest = user.userId === "UNAUTHENTICATED" || user.aktif === false;
  if (isGuest) {
    return [
      { key: "beranda", href: "/" },
      { key: "programStudi", href: "/program-studi" },
    ];
  }

  const items: NavItem<SidebarMenuKey>[] = [
    { key: "beranda", href: "/" },
    { key: "programStudi", href: "/program-studi" },
  ];

  if (user.role === "OPERATOR_PRODI" || user.role === "SUPER_ADMIN") {
    items.push({ key: "dokumenSaya", href: "/dokumen" });
  }

  if (
    user.role === "DEKAN" ||
    user.role === "WADEK" ||
    user.role === "LPM" ||
    user.role === "SUPER_ADMIN"
  ) {
    items.push({ key: "verifikasi", href: "/verifikasi" });
  }

  items.push({ key: "rekap", href: "/rekap" });

  if (user.role === "SUPER_ADMIN") {
    items.push({ key: "pengaturan", href: "/pengaturan" });
  }

  return items;
}

/**
 * Menentukan menu Bottom Navigation pada layar mobile (< 768px).
 */
export function getBottomNavItems(): NavItem<BottomNavKey>[] {
  return [
    { key: "beranda", href: "/" },
    { key: "dokumen", href: "/dokumen" },
    { key: "verifikasi", href: "/verifikasi" },
    { key: "rekap", href: "/rekap" },
  ];
}

export function getBottomNavItemsForUser(
  user: Pick<UserProfile, "role"> & Partial<Pick<UserProfile, "userId" | "aktif">>,
): NavItem<BottomNavKey>[] {
  const isGuest = user.userId === "UNAUTHENTICATED" || user.aktif === false;
  if (isGuest) {
    return [
      { key: "beranda", href: "/" },
      { key: "dokumen", href: "/dokumen" },
    ];
  }

  switch (user.role) {
    case "OPERATOR_PRODI":
      return [
        { key: "beranda", href: "/" },
        { key: "dokumen", href: "/dokumen" },
        { key: "rekap", href: "/rekap" },
      ];
    case "DEKAN":
    case "WADEK":
    case "LPM":
      return [
        { key: "beranda", href: "/" },
        { key: "programStudi", href: "/program-studi" },
        { key: "verifikasi", href: "/verifikasi" },
        { key: "rekap", href: "/rekap" },
      ];
    case "SUPER_ADMIN":
      return getBottomNavItems();
  }
}

export function isRouteActive(pathname: string, itemHref: string): boolean {
  if (itemHref === "/") {
    return pathname === "/";
  }
  const baseSegment = itemHref.split("/").slice(0, 2).join("/");
  return (
    pathname === itemHref || pathname.startsWith(`${baseSegment}/`) || pathname === baseSegment
  );
}

export function canAccessMyDocumentsMenu(role: Role): boolean {
  return role === "OPERATOR_PRODI";
}
