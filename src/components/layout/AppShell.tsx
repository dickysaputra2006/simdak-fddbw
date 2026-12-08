"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { MobileDrawer } from "@/components/layout/MobileDrawer";
import { RoleProvider, useRole } from "@/features/auth/components/RoleContext";
import { RoleSwitcher } from "@/features/auth/components/RoleSwitcher";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { DEFAULT_ACTIVE_PRODI_ID, findProdiById } from "@/features/master-data/prodi-catalog";
import type { NotificationItem, UserProfile } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

export interface SystemAlertBanner {
  message: string;
  href: string;
}

export interface AppShellProps {
  user: UserProfile;
  demoMode?: boolean;
  initialNotifications?: NotificationItem[];
  activeProdiId?: string;
  systemAlert?: SystemAlertBanner | null;
  children: ReactNode;
}

function AppShellInner({
  activeProdiId,
  roleSwitcherOpen,
  setRoleSwitcherOpen,
  systemAlert,
  children,
}: {
  activeProdiId?: string;
  roleSwitcherOpen: boolean;
  setRoleSwitcherOpen: (open: boolean) => void;
  systemAlert?: SystemAlertBanner | null;
  children: ReactNode;
}) {
  const { user, demoMode, unreadCount, openRoleSwitcher } = useRole();
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const effectiveProdiId =
    user.role === "OPERATOR_PRODI" ? (user.prodiId ?? activeProdiId) : activeProdiId;
  const activeProdi = effectiveProdiId ? findProdiById(effectiveProdiId) : undefined;
  const sidebarProdiId = effectiveProdiId ?? DEFAULT_ACTIVE_PRODI_ID;

  return (
    <div className="flex min-h-dvh w-full bg-[var(--bg)] text-[var(--text)] print:block print:min-h-0 print:bg-white print:text-[#0f172a]">
      <a
        href="#main-content"
        className="visually-hidden fixed top-3 left-3 z-50 rounded-lg bg-[var(--brand-900)] px-4 py-2 text-xs font-semibold text-white shadow-md print:hidden"
      >
        {STRINGS_ID.a11y.skipToContent}
      </a>

      <Sidebar
        user={user}
        activeProdiId={sidebarProdiId}
        collapsed={desktopSidebarCollapsed}
        onOpenRoleSwitcher={openRoleSwitcher}
      />

      <MobileDrawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        user={user}
        activeProdiId={sidebarProdiId}
        onOpenRoleSwitcher={() => {
          setMobileDrawerOpen(false);
          openRoleSwitcher();
        }}
      />

      <div className="flex min-w-0 flex-1 flex-col print:block">
        <Topbar
          user={user}
          demoMode={demoMode}
          activeProdi={activeProdi}
          unreadNotificationsCount={unreadCount}
          onToggleDesktopSidebar={() => setDesktopSidebarCollapsed((prev) => !prev)}
          onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenRoleSwitcher={openRoleSwitcher}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-4 pb-24 focus:outline-none md:px-6 md:py-5 md:pb-8 print:block print:p-0"
        >
          {systemAlert && user.role === "SUPER_ADMIN" ? (
            <div
              role="alert"
              data-testid="system-health-alert-banner"
              className="mx-auto mb-4 flex max-w-7xl 2xl:max-w-[1600px] flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--status-revision-dot)]/50 bg-[var(--status-revision-bg)] px-4 py-3 text-xs font-semibold text-[var(--status-revision-fg)] print:hidden"
            >
              <span className="flex items-center gap-2">
                <ShieldAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{systemAlert.message}</span>
              </span>
              <Link
                href={systemAlert.href}
                className="inline-flex min-h-8 shrink-0 items-center rounded-lg border border-[var(--status-revision-dot)]/40 bg-[var(--surface)] px-3 py-1 text-xs font-bold text-[var(--status-revision-fg)] hover:opacity-90"
              >
                Periksa di Pengaturan
              </Link>
            </div>
          ) : null}
          {children}
        </main>
      </div>

      <BottomNav />

      <CommandPalette
        open={searchOpen}
        onOpenChange={setSearchOpen}
        user={user}
        activeProdiId={effectiveProdiId}
      />

      <RoleSwitcher open={roleSwitcherOpen} onOpenChange={setRoleSwitcherOpen} />
    </div>
  );
}

/**
 * Kerangka tata letak utama aplikasi (Sidebar, Topbar responsif, dan area konten).
 */
export function AppShell({
  user,
  demoMode = true,
  initialNotifications = [],
  activeProdiId,
  systemAlert = null,
  children,
}: AppShellProps) {
  const [roleSwitcherOpen, setRoleSwitcherOpen] = useState(false);

  return (
    <RoleProvider
      initialUser={user}
      demoMode={demoMode}
      initialNotifications={initialNotifications}
      onOpenRoleSwitcher={() => setRoleSwitcherOpen(true)}
    >
      <AppShellInner
        activeProdiId={activeProdiId}
        roleSwitcherOpen={roleSwitcherOpen}
        setRoleSwitcherOpen={setRoleSwitcherOpen}
        systemAlert={systemAlert}
      >
        {children}
      </AppShellInner>
    </RoleProvider>
  );
}
