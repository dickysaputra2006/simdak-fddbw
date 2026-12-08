"use client";

import { Check, LogOut, Shield, UserCheck, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useRole } from "@/features/auth/components/RoleContext";
import { DEMO_USERS, getUserInitials } from "@/lib/domain/demo-users";
import { ROLES, type Role } from "@/lib/domain/types";
import { formatDateTimeWib } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface RoleSwitcherProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ROLE_DESCRIPTIONS: Record<Role, string> = {
  OPERATOR_PRODI: "Mengunggah dokumen dan versi baru serta membalas catatan revisi Program Studi.",
  WADEK: "Memantau progres lintas program studi dan memberikan catatan atau verifikasi pimpinan.",
  DEKAN: "Menyetujui dokumen, meminta revisi, mencabut persetujuan, dan mengunduh laporan.",
  LPM: "Memverifikasi dokumen dari sisi Lembaga Penjaminan Mutu (LPM).",
  SUPER_ADMIN:
    "Mengelola pengguna, program studi, pengaturan, serta melihat seluruh riwayat sistem.",
};

/**
 * Dialog pengalih peran prototipe (mode simulasi) & pusat notifikasi.
 * Hanya aktif saat DEMO_MODE=true.
 */
export function RoleSwitcher({ open, onOpenChange }: RoleSwitcherProps) {
  const {
    user,
    demoMode,
    notifications,
    unreadCount,
    switching,
    switchRole,
    markAllNotificationsRead,
  } = useRole();
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    const handleClose = () => {
      dialog.returnValue = "";
      onOpenChange(false);
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onOpenChange]);

  const handleSelectRole = async (role: Role) => {
    await switchRole(role);
    dialogRef.current?.close();
  };

  const handleSignOut = async () => {
    if (signingOut) {
      return;
    }
    setSigningOut(true);
    try {
      await fetch("/api/auth/signout", { method: "POST" });
      dialogRef.current?.close();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid="role-switcher-dialog"
      {...({ closedby: "any" } as Record<string, string>)}
      className="mx-auto mt-14 w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
    >
      <div className="flex flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-100)] text-[var(--brand-fg)]">
              <UserCheck aria-hidden="true" className="h-5 w-5" />
            </div>
            <div>
              <h2 id={titleId} className="text-sm font-bold text-[var(--text)]">
                {demoMode
                  ? STRINGS_ID.roleSwitcher.dialogTitle
                  : STRINGS_ID.roleSwitcher.profileDialogTitle}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                {demoMode
                  ? STRINGS_ID.roleSwitcher.dialogSubtitle
                  : STRINGS_ID.roleSwitcher.profileDialogSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={STRINGS_ID.a11y.closeDialog}
            className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        {/* Profil Pengguna Aktif (Produksi) atau Pilihan Role Demo */}
        {demoMode ? (
          <div className="flex flex-col gap-2.5 p-5">
            {ROLES.map((roleKey) => {
              const candidate = DEMO_USERS[roleKey];
              const isSelected = user.role === roleKey;
              const roleLabel = STRINGS_ID.roles[roleKey];
              const initials = getUserInitials(candidate.nama);

              return (
                <button
                  key={roleKey}
                  type="button"
                  disabled={switching}
                  data-role-option={roleKey}
                  data-testid={`role-option-${roleKey}`}
                  onClick={() => void handleSelectRole(roleKey)}
                  className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    isSelected
                      ? "border-[var(--brand-700)] bg-[var(--brand-100)]/45"
                      : "border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-900)] text-xs font-bold text-white"
                    >
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[var(--text)]">
                          {candidate.nama}
                        </span>
                        <span className="inline-flex items-center rounded-full bg-[var(--accent-500)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-on-gold)]">
                          {roleLabel}
                        </span>
                        {isSelected ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-approved-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--status-approved-fg)]">
                            <Check aria-hidden="true" className="h-3 w-3" />
                            <span>{STRINGS_ID.roleSwitcher.activeBadge}</span>
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs leading-snug text-[var(--text-muted)]">
                        {ROLE_DESCRIPTIONS[roleKey]}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="p-5">
            <div className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/40 p-3.5">
              <span
                aria-hidden="true"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--brand-900)] text-xs font-bold text-white"
              >
                {getUserInitials(user.nama)}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[var(--text)]">{user.nama}</span>
                  <span className="inline-flex items-center rounded-full bg-[var(--accent-500)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-on-gold)]">
                    {STRINGS_ID.roles[user.role]}
                  </span>
                </div>
                <p className="truncate text-xs text-[var(--text-muted)]">{user.email}</p>
                <p className="text-xs leading-snug text-[var(--text-muted)]">
                  {ROLE_DESCRIPTIONS[user.role]}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Daftar Notifikasi Pengguna Aktif (hanya peran yang menerima notifikasi dokumen) */}
        {demoMode || user.role !== "SUPER_ADMIN" ? (
          <div className="border-t border-[var(--border)] bg-[var(--surface-subtle)]/50 px-5 py-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-[var(--text)]">
                <Shield aria-hidden="true" className="h-3.5 w-3.5 text-[var(--brand-fg)]" />
                <span>
                  {STRINGS_ID.roleSwitcher.notificationsHeading} ({unreadCount})
                </span>
              </h3>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead()}
                  className="text-xs font-semibold text-[var(--brand-fg)] hover:underline"
                >
                  {STRINGS_ID.roleSwitcher.markAllReadButton}
                </button>
              ) : null}
            </div>

            {notifications.length > 0 ? (
              <ul className="max-h-36 divide-y divide-[var(--border)] overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3">
                {notifications.slice(0, 6).map((notif) => (
                  <li key={notif.notifId} className="py-2 text-xs">
                    <Link
                      href={`/dokumen/${notif.docId}`}
                      onClick={() => dialogRef.current?.close()}
                      className="block hover:underline"
                    >
                      <p
                        className={`${
                          notif.dibaca
                            ? "font-medium text-[var(--text-muted)]"
                            : "font-bold text-[var(--text)]"
                        }`}
                      >
                        {notif.pesan}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {formatDateTimeWib(notif.dibuatPada)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">
                {STRINGS_ID.a11y.noUnreadNotifications}
              </p>
            )}
          </div>
        ) : null}

        <div className="flex items-center justify-end border-t border-[var(--border)] px-5 py-3">
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            data-testid="role-switcher-signout-btn"
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--status-revision-dot)] hover:bg-[var(--status-revision-bg)] hover:text-[var(--status-revision-fg)] disabled:opacity-60"
          >
            <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{STRINGS_ID.roleSwitcher.signOutButton}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
