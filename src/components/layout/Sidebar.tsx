"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  ChevronDown,
  FolderOpen,
  GraduationCap,
  House,
  LogIn,
  Settings,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { SidebarOrnament } from "@/components/layout/SidebarOrnament";
import { BrandMark } from "@/components/ui/BrandMark";
import { isAuthenticatedUser } from "@/lib/authz/authorize";
import { getUserInitials } from "@/lib/domain/demo-users";
import { getSidebarMenuItems, getSidebarMenuLabel, isRouteActive } from "@/lib/domain/navigation";
import type { SidebarMenuKey, UserProfile } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

export const SIDEBAR_ICON_MAP: Record<SidebarMenuKey, LucideIcon> = {
  beranda: House,
  programStudi: GraduationCap,
  dokumenSaya: FolderOpen,
  verifikasi: ShieldCheck,
  rekap: BarChart3,
  pengaturan: Settings,
};

export interface SidebarPanelProps {
  user: UserProfile;
  activeProdiId: string;
  collapsed?: boolean;
  navLabel?: string;
  onNavigate?: () => void;
  onOpenRoleSwitcher?: () => void;
}

export function SidebarPanel({
  user,
  collapsed = false,
  navLabel = STRINGS_ID.a11y.primaryNav,
  onNavigate,
  onOpenRoleSwitcher,
}: SidebarPanelProps) {
  const pathname = usePathname();
  const authenticated = isAuthenticatedUser(user);
  const menuItems = getSidebarMenuItems(user);
  const initials = getUserInitials(user.nama);
  const roleLabel = STRINGS_ID.roles[user.role];

  return (
    <div
      style={{ backgroundImage: "var(--sidebar-bg)" }}
      className="relative flex h-full flex-col justify-between overflow-hidden border-r border-[#1f3a32]/50 text-white"
    >
      <div className="relative z-10 flex flex-col">
        {/* Blok identitas fakultas di bagian atas sidebar */}
        <div
          className={`flex flex-col items-center border-b border-white/15 text-center ${
            collapsed ? "px-2 py-4" : "px-4 pt-6 pb-4"
          }`}
        >
          <BrandMark size={collapsed ? "sm" : "md"} variant="onDark" />
          {!collapsed ? (
            <>
              <span className="mt-3 text-sm font-bold leading-snug tracking-tight text-white">
                {STRINGS_ID.app.shortName}
              </span>
              <p className="mt-2 border-t border-white/15 pt-2 text-[11px] leading-snug text-white/85">
                {STRINGS_ID.app.facultyName}
              </p>
            </>
          ) : null}
        </div>

        {/* Menu navigasi utama */}
        <nav aria-label={navLabel} className="mt-3 px-2.5">
          <ul className="flex flex-col gap-1">
            {menuItems.map((item) => {
              const Icon = SIDEBAR_ICON_MAP[item.key];
              const label = getSidebarMenuLabel(item.key, user.role);
              const active = isRouteActive(pathname, item.href);

              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    aria-label={collapsed ? label : undefined}
                    title={collapsed ? label : undefined}
                    className={`group relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] transition-colors ${
                      collapsed ? "justify-center px-2" : ""
                    } ${
                      active
                        ? "bg-white/16 font-semibold text-white shadow-xs"
                        : "font-medium text-white/85 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-[var(--accent-500)]"
                      />
                    ) : null}
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    {!collapsed ? <span className="truncate">{label}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {/* Ornamen sulur geometris opasitas ~10% */}
      {!collapsed ? <SidebarOrnament /> : null}

      {/* Kartu profil bagian bawah atau tombol Masuk untuk pengunjung publik */}
      <div className="relative z-10 p-3">
        {authenticated ? (
          <button
            type="button"
            data-testid="role-switcher-trigger"
            onClick={() => {
              onNavigate?.();
              onOpenRoleSwitcher?.();
            }}
            aria-label={`${STRINGS_ID.roleSwitcher.switchButtonLabel}: ${user.nama} (${roleLabel})`}
            className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-white/15 bg-black/20 p-2.5 text-left transition-colors hover:bg-black/30 ${
              collapsed ? "justify-center p-2" : ""
            }`}
          >
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/30 bg-[var(--brand-700)] text-xs font-bold text-white"
            >
              {initials}
            </span>
            {!collapsed ? (
              <>
                <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                  <span className="w-full truncate text-xs font-semibold text-white">
                    {user.nama}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-[var(--accent-500)] px-2 py-0.5 text-xs font-bold leading-none text-[var(--accent-on-gold)]">
                    {roleLabel}
                  </span>
                </span>
                <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-white/75" />
              </>
            ) : null}
          </button>
        ) : (
          <Link
            href="/login"
            data-testid="sidebar-login-btn"
            onClick={onNavigate}
            aria-label={STRINGS_ID.topbar.loginButtonLabel}
            className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-[var(--accent-500)] px-3 py-2.5 text-xs font-bold text-[var(--accent-on-gold)] shadow-xs transition-opacity hover:opacity-90 ${
              collapsed ? "px-2" : ""
            }`}
          >
            <LogIn aria-hidden="true" className="h-4 w-4 shrink-0" />
            {!collapsed ? <span>{STRINGS_ID.topbar.loginButtonLabel}</span> : null}
          </Link>
        )}
      </div>
    </div>
  );
}

export interface SidebarProps {
  user: UserProfile;
  activeProdiId: string;
  collapsed: boolean;
  onOpenRoleSwitcher?: () => void;
}

export function Sidebar({ user, activeProdiId, collapsed, onOpenRoleSwitcher }: SidebarProps) {
  return (
    <aside
      className={`hidden shrink-0 transition-[width] duration-200 lg:sticky lg:top-0 lg:block lg:h-dvh print:hidden ${
        collapsed ? "lg:w-[76px]" : "lg:w-[200px] xl:w-[240px]"
      }`}
    >
      <SidebarPanel
        user={user}
        activeProdiId={activeProdiId}
        collapsed={collapsed}
        onOpenRoleSwitcher={onOpenRoleSwitcher}
      />
    </aside>
  );
}
