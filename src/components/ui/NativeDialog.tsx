"use client";

import { useEffect, useRef, type ReactNode } from "react";

export interface NativeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ariaLabelledBy?: string;
  ariaLabel?: string;
  testId?: string;
  maxWidthClassName?: string;
  classNameOverride?: string;
  onAfterClose?: () => void;
  children: ReactNode;
}

/**
 * Pembungkus terpusat elemen HTML `<dialog>` native dengan dukungan aksesibilitas,
 * scroll aman pada layar sempit, fallback klik di luar modal, dan sinkronisasi status `open`.
 */
export function NativeDialog({
  open,
  onOpenChange,
  ariaLabelledBy,
  ariaLabel,
  testId,
  maxWidthClassName = "max-w-lg",
  classNameOverride,
  onAfterClose,
  children,
}: NativeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  const onAfterCloseRef = useRef(onAfterClose);

  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  useEffect(() => {
    onAfterCloseRef.current = onAfterClose;
  }, [onAfterClose]);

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
      onAfterCloseRef.current?.();
      onOpenChangeRef.current(false);
    };
    dialog.addEventListener("close", handleClose);

    // Fallback klik luar untuk peramban tanpa dukungan HTMLDialogElement.prototype.closedBy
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
  }, []);

  const dialogClassName =
    classNameOverride ??
    `mx-auto my-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl ${maxWidthClassName}`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabel}
      data-testid={testId}
      {...({ closedby: "any" } as Record<string, string>)}
      className={dialogClassName}
    >
      {children}
    </dialog>
  );
}
