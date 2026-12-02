import type { ReactNode } from "react";

export const STICKY_TH_CLASS =
  "sticky top-0 z-10 bg-[var(--surface-subtle)] shadow-[inset_0_-1px_0_var(--border)]";

export interface StickyTableContainerProps {
  children: ReactNode;
  className?: string;
  testId?: string;
}

/**
 * Pembungkus tabel agar judul kolom (thead) tetap menempel (sticky) saat daftar digulir ke bawah.
 */
export function StickyTableContainer({
  children,
  className = "",
  testId,
}: StickyTableContainerProps) {
  return (
    <div
      data-testid={testId}
      className={`max-h-[60vh] overflow-auto rounded-xl border border-[var(--border)] ${className}`.trim()}
    >
      {children}
    </div>
  );
}
