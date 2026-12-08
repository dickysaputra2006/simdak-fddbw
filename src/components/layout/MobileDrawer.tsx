"use client";

import { useId } from "react";
import { X } from "lucide-react";
import { SidebarPanel } from "@/components/layout/Sidebar";
import { NativeDialog } from "@/components/ui/NativeDialog";
import type { UserProfile } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

export interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
  activeProdiId: string;
  onOpenRoleSwitcher?: () => void;
}

/**
 * Laci navigasi (drawer) untuk layar mobile dan tablet (< 1024 px) berbasis native <dialog>.
 * Mendukung penutupan Esc, tombol silang 44x44px, dan klik luar (closedby="any" + fallback koordinat).
 */
export function MobileDrawer({
  open,
  onClose,
  user,
  activeProdiId,
  onOpenRoleSwitcher,
}: MobileDrawerProps) {
  const titleId = useId();

  return (
    <NativeDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onClose();
        }
      }}
      ariaLabelledBy={titleId}
      classNameOverride="m-0 h-dvh max-h-dvh w-[272px] max-w-[85vw] border-0 bg-transparent p-0 text-white open:flex open:flex-col print:hidden"
    >
      <h2 id={titleId} className="visually-hidden">
        {STRINGS_ID.a11y.mobileDrawerTitle}
      </h2>
      <div className="relative flex h-full w-full flex-col">
        <button
          type="button"
          onClick={onClose}
          aria-label={STRINGS_ID.a11y.closeMobileMenu}
          className="absolute top-3 right-3 z-20 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/15 hover:text-white"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
        <SidebarPanel
          user={user}
          activeProdiId={activeProdiId}
          navLabel={STRINGS_ID.a11y.mobileDrawerTitle}
          onNavigate={onClose}
          onOpenRoleSwitcher={onOpenRoleSwitcher}
        />
      </div>
    </NativeDialog>
  );
}
