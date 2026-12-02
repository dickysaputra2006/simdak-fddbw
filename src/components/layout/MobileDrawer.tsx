"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { SidebarPanel } from "@/components/layout/Sidebar";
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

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
      onClose();
    };

    dialog.addEventListener("close", handleClose);

    // Fallback klik luar bila peramban belum mendukung HTMLDialogElement.prototype.closedBy
    let cleanupPointer: (() => void) | undefined;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (event: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };
      const onPointerDown = (event: PointerEvent) => {
        pressedOutside = isOutside(event);
      };
      const onPointerUp = (event: PointerEvent) => {
        if (pressedOutside && isOutside(event)) {
          dialog.close();
        }
      };
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
      cleanupPointer = () => {
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanupPointer?.();
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      className="m-0 h-dvh max-h-dvh w-[272px] max-w-[85vw] border-0 bg-transparent p-0 text-white open:flex open:flex-col"
    >
      <h2 id={titleId} className="visually-hidden">
        {STRINGS_ID.a11y.mobileDrawerTitle}
      </h2>
      <div className="relative flex h-full w-full flex-col">
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label={STRINGS_ID.a11y.closeMobileMenu}
          className="absolute top-3 right-3 z-20 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/15 hover:text-white"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
        <SidebarPanel
          user={user}
          activeProdiId={activeProdiId}
          navLabel={STRINGS_ID.a11y.mobileDrawerTitle}
          onNavigate={() => dialogRef.current?.close()}
          onOpenRoleSwitcher={onOpenRoleSwitcher}
        />
      </div>
    </dialog>
  );
}
