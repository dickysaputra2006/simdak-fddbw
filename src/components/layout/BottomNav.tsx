"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  FolderOpen,
  GraduationCap,
  House,
  LogIn,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { useRole } from "@/features/auth/components/RoleContext";
import { isAuthenticatedUser } from "@/lib/authz/authorize";
import { getBottomNavItemsForUser, isRouteActive } from "@/lib/domain/navigation";
import type { BottomNavKey } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

const BOTTOM_NAV_ICON_MAP: Record<BottomNavKey, LucideIcon> = {
  beranda: House,
  programStudi: GraduationCap,
  dokumen: FolderOpen,
  verifikasi: ShieldCheck,
  rekap: BarChart3,
};

/**
 * Navigasi bawah untuk layar mobile (< 768px):
 * - Pengunjung Publik: Beranda, Dokumen (hanya lihat), dan Masuk
 * - Dosen Prodi: Beranda, Dokumen, Rekap
 * - Dekan / Wadek / LPM: Beranda, Prodi, Verifikasi, Rekap
 * - Super Admin: Beranda, Dokumen, Verifikasi, Rekap
 */
export function BottomNav() {
  const pathname = usePathname();
  const { user } = useRole();
  const authenticated = isAuthenticatedUser(user);
  const items = getBottomNavItemsForUser(user);
  const totalCols = authenticated ? items.length : items.length + 1;
  const gridColsClass = totalCols === 3 ? "grid-cols-3" : "grid-cols-4";

  return (
    <nav
      aria-label={STRINGS_ID.a11y.bottomNav}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border)] bg-[var(--surface)]/95 px-3 py-1.5 backdrop-blur-xs md:hidden print:hidden"
    >
      <ul className={`mx-auto grid max-w-md gap-1.5 ${gridColsClass}`}>
        {items.map((item) => {
          const Icon = BOTTOM_NAV_ICON_MAP[item.key];
          const label = STRINGS_ID.bottomNav[item.key];
          const active = isRouteActive(pathname, item.href);

          return (
            <li key={item.key} className="flex justify-center">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-xs transition-colors ${
                  active
                    ? "bg-[var(--brand-900)] font-semibold text-white shadow-xs"
                    : "font-medium text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                }`}
              >
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="truncate leading-tight">{label}</span>
              </Link>
            </li>
          );
        })}
        {!authenticated ? (
          <li className="flex justify-center">
            <Link
              href="/login"
              data-testid="bottom-nav-login-btn"
              className="flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-xs font-semibold text-[var(--brand-700)] transition-colors hover:bg-[var(--surface-subtle)]"
            >
              <LogIn aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="truncate leading-tight">{STRINGS_ID.topbar.loginButtonLabel}</span>
            </Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
