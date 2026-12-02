"use client";

import { useState, type ReactNode } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { MobileDrawer } from "@/components/layout/MobileDrawer";
import { RoleProvider, useRole } from "@/features/auth/components/RoleContext";
import { RoleSwitcher } from "@/features/auth/components/RoleSwitcher";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { findProdiById } from "@/features/master-data/prodi-catalog";
import type { NotificationItem, UserProfile } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

export interface AppShellProps {
  user: UserProfile;
  demoMode?: boolean;
  initialNotifications?: NotificationItem[];
  activeProdiId: string;
  children: ReactNode;
}

function AppShellInner({
  activeProdiId,
  roleSwitcherOpen,
  setRoleSwitcherOpen,
  children,
}: {
  activeProdiId: string;
  roleSwitcherOpen: boolean;
  setRoleSwitcherOpen: (open: boolean) => void;
  children: ReactNode;
}) {
  const { user, unreadCount, openRoleSwitcher } = useRole();
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const activeProdi = findProdiById(activeProdiId);

  return (
    <div className="flex min-h-dvh w-full bg-[var(--bg)] text-[var(--text)]">
      <a
        href="#main-content"
        className="visually-hidden fixed top-3 left-3 z-50 rounded-lg bg-[var(--brand-900)] px-4 py-2 text-xs font-semibold text-white shadow-md"
      >
        {STRINGS_ID.a11y.skipToContent}
      </a>

      <Sidebar
        user={user}
        activeProdiId={activeProdiId}
        collapsed={desktopSidebarCollapsed}
        onOpenRoleSwitcher={openRoleSwitcher}
      />

      <MobileDrawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        user={user}
        activeProdiId={activeProdiId}
        onOpenRoleSwitcher={() => {
          setMobileDrawerOpen(false);
          openRoleSwitcher();
        }}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={user}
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
          className="flex-1 px-4 py-4 pb-24 focus:outline-none md:px-6 md:py-5 md:pb-8"
        >
          {children}
        </main>
      </div>

      <BottomNav />

      <CommandPalette
        open={searchOpen}
        onOpenChange={setSearchOpen}
        user={user}
        activeProdiId={activeProdiId}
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
      >
        {children}
      </AppShellInner>
    </RoleProvider>
  );
}
