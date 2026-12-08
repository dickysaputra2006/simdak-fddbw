"use client";

import { Bell, ChevronDown, ChevronUp, LogIn, Menu, Search } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { BrandMark } from "@/components/ui/BrandMark";
import { isAuthenticatedUser } from "@/lib/authz/authorize";
import { getUserInitials } from "@/lib/domain/demo-users";
import type { Prodi, UserProfile } from "@/lib/domain/types";
import { formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface TopbarProps {
  user: UserProfile;
  demoMode?: boolean;
  activeProdi?: Prodi;
  unreadNotificationsCount: number;
  onToggleDesktopSidebar: () => void;
  onOpenMobileDrawer: () => void;
  onOpenSearch: () => void;
  onOpenRoleSwitcher?: () => void;
}

/**
 * Header atas responsif untuk tata letak desktop dan seluler.
 */
export function Topbar({
  user,
  demoMode = true,
  activeProdi,
  unreadNotificationsCount,
  onToggleDesktopSidebar,
  onOpenMobileDrawer,
  onOpenSearch,
  onOpenRoleSwitcher,
}: TopbarProps) {
  const [mobileSubheaderOpen, setMobileSubheaderOpen] = useState(true);
  const mobileSubheaderId = useId();
  const authenticated = isAuthenticatedUser(user);
  const showBellNotification = demoMode || user.role !== "SUPER_ADMIN";
  const initials = getUserInitials(user.nama);
  const bellAriaLabel =
    unreadNotificationsCount > 0
      ? `${STRINGS_ID.a11y.notificationsButton}, ${formatInteger(unreadNotificationsCount)} ${STRINGS_ID.a11y.unreadNotificationsSuffix}`
      : `${STRINGS_ID.a11y.notificationsButton}, ${STRINGS_ID.a11y.noUnreadNotifications}`;

  const mobileGreetingBlock = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        {authenticated ? (
          <p className="text-base font-bold leading-snug text-[var(--text)]">
            {STRINGS_ID.topbar.greetingPrefix}
            <br />
            <span>{user.nama} 👋</span>
          </p>
        ) : (
          <p className="text-base font-bold leading-snug text-[var(--text)]">
            {STRINGS_ID.topbar.publicGreetingTitle}
          </p>
        )}
        {authenticated && activeProdi && user.role === "OPERATOR_PRODI" ? (
          <p className="mt-0.5 text-xs font-medium text-[var(--text-muted)]">
            {STRINGS_ID.topbar.mobileProdiPrefix} {activeProdi.nama}
          </p>
        ) : (
          <p className="mt-0.5 text-xs font-medium text-[var(--text-muted)]">
            {authenticated
              ? `${STRINGS_ID.roles[user.role]} · ${STRINGS_ID.app.facultyName}`
              : STRINGS_ID.topbar.publicGreetingSubtitle}
          </p>
        )}
      </div>
      <ThemeToggle />
    </div>
  );

  const mobileSearchButton = (
    <button
      type="button"
      onClick={onOpenSearch}
      className="inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--brand-700)]"
    >
      <span className="flex min-w-0 items-center gap-2 truncate">
        <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
        <span className="truncate">{STRINGS_ID.topbar.searchPlaceholder}</span>
      </span>
    </button>
  );

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)] print:hidden">
      {/* Baris navigasi seluler (< 768px) tanpa terpotong */}
      <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 md:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMobileDrawer}
            aria-label={STRINGS_ID.a11y.openMobileMenu}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
          >
            <Menu aria-hidden="true" className="h-5 w-5" />
          </button>
          <BrandMark size="sm" variant="onLight" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span
              title={STRINGS_ID.app.shortName}
              className="text-[11px] font-bold leading-tight text-[var(--text)]"
            >
              {STRINGS_ID.app.shortName}
            </span>
            <span
              title={STRINGS_ID.app.facultyName}
              className="text-[10px] leading-tight text-[var(--text-muted)]"
            >
              {STRINGS_ID.app.facultyName}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {authenticated ? (
            <>
              {showBellNotification ? (
                <button
                  type="button"
                  onClick={onOpenRoleSwitcher}
                  aria-label={bellAriaLabel}
                  data-testid="topbar-notifications-trigger-mobile"
                  className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <Bell aria-hidden="true" className="h-5 w-5" />
                  {unreadNotificationsCount > 0 ? (
                    <span
                      aria-hidden="true"
                      data-testid="unread-badge-mobile"
                      className="tabular-nums absolute top-1.5 right-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-[var(--status-revision-dot)] px-1 text-xs font-bold leading-4 text-white"
                    >
                      {formatInteger(unreadNotificationsCount)}
                    </span>
                  ) : null}
                </button>
              ) : null}

              <button
                type="button"
                onClick={onOpenRoleSwitcher}
                data-testid="mobile-role-switcher-trigger"
                aria-label={`${STRINGS_ID.roleSwitcher.switchButtonLabel}: ${user.nama}`}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand-900)] text-xs font-bold text-white"
                >
                  {initials}
                </span>
              </button>
            </>
          ) : (
            <Link
              href="/login"
              data-testid="header-login-btn-mobile"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-900)] px-3 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[var(--brand-800)]"
            >
              <LogIn aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{STRINGS_ID.topbar.loginButtonLabel}</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileSubheaderOpen((prev) => !prev)}
            aria-expanded={mobileSubheaderOpen}
            aria-controls={mobileSubheaderId}
            aria-label={
              mobileSubheaderOpen
                ? STRINGS_ID.a11y.collapseMobileHeader
                : STRINGS_ID.a11y.expandMobileHeader
            }
            title={
              mobileSubheaderOpen
                ? STRINGS_ID.a11y.collapseMobileHeader
                : STRINGS_ID.a11y.expandMobileHeader
            }
            data-testid="toggle-mobile-subheader"
            className={`inline-flex min-h-11 min-w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
              mobileSubheaderOpen
                ? "border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text)] hover:border-[var(--brand-700)]"
            }`}
          >
            {mobileSubheaderOpen ? (
              <ChevronUp aria-hidden="true" className="h-4 w-4" />
            ) : (
              <ChevronDown aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Blok sapaan, prodi/peran, toggle tema, dan pencarian cepat mobile (dapat dibuka-tutup) */}
      {mobileSubheaderOpen ? (
        <div
          id={mobileSubheaderId}
          data-testid="mobile-subheader-content"
          className="flex flex-col gap-2.5 border-t border-[var(--border)] bg-[var(--bg)] px-4 py-3 md:hidden"
        >
          {mobileGreetingBlock}
          {mobileSearchButton}
        </div>
      ) : null}

      {/* Baris header tablet & desktop (>= 768px) */}
      <div className="hidden items-center justify-between gap-4 px-5 py-3 md:flex lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {/* Pada tablet (768-1023px) membuka laci; pada desktop (>=1024px) menciutkan sidebar */}
          <button
            type="button"
            onClick={onOpenMobileDrawer}
            aria-label={STRINGS_ID.a11y.openMobileMenu}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)] lg:hidden"
          >
            <Menu aria-hidden="true" className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onToggleDesktopSidebar}
            aria-label={STRINGS_ID.a11y.toggleSidebarDesktop}
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)] lg:inline-flex"
          >
            <Menu aria-hidden="true" className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            {authenticated ? (
              <>
                <p className="truncate text-base font-bold text-[var(--text)]">
                  {STRINGS_ID.topbar.greetingPrefix} {user.nama} 👋
                </p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {STRINGS_ID.topbar.welcomeSubtitle}
                </p>
              </>
            ) : (
              <>
                <p className="truncate text-base font-bold text-[var(--text)]">
                  {STRINGS_ID.topbar.publicGreetingTitle}
                </p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {STRINGS_ID.topbar.publicGreetingSubtitle}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex h-10 w-64 items-center justify-between gap-3 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3.5 text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--brand-700)] xl:w-80"
          >
            <span className="flex min-w-0 items-center gap-2 truncate">
              <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="truncate">{STRINGS_ID.topbar.searchPlaceholder}</span>
            </span>
            <kbd className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-sans text-xs font-semibold text-[var(--text-muted)]">
              {STRINGS_ID.topbar.searchShortcutLabel}
            </kbd>
          </button>

          {authenticated ? (
            showBellNotification ? (
              <button
                type="button"
                onClick={onOpenRoleSwitcher}
                aria-label={bellAriaLabel}
                data-testid="topbar-notifications-trigger-desktop"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-transparent text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
              >
                <Bell aria-hidden="true" className="h-5 w-5" />
                {unreadNotificationsCount > 0 ? (
                  <span
                    aria-hidden="true"
                    data-testid="unread-badge-desktop"
                    className="tabular-nums absolute top-1 right-1 inline-flex min-w-4 items-center justify-center rounded-full bg-[var(--status-revision-dot)] px-1 text-xs font-bold leading-4 text-white"
                  >
                    {formatInteger(unreadNotificationsCount)}
                  </span>
                ) : null}
              </button>
            ) : null
          ) : (
            <Link
              href="/login"
              data-testid="header-login-btn"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--brand-900)] px-4 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[var(--brand-800)]"
            >
              <LogIn aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{STRINGS_ID.topbar.loginButtonLabel}</span>
            </Link>
          )}

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
