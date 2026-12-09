import { RefreshCw } from "lucide-react";
import type { LiveRefreshState } from "@/lib/hooks/useLiveRefresh";

export interface LiveRefreshBadgeProps {
  state: LiveRefreshState;
}

/**
 * Penanda singkat saat tampilan baru saja diperbarui otomatis ketika tab dibuka kembali.
 */
export function LiveRefreshBadge({ state }: LiveRefreshBadgeProps) {
  if (!state.lastUpdatedLabel && !state.justRefreshed) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="live-refresh-badge"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
        state.justRefreshed
          ? "border-[var(--status-approved-dot)]/40 bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
          : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"
      }`}
    >
      <RefreshCw
        aria-hidden="true"
        className={`h-3 w-3 shrink-0 ${state.justRefreshed ? "animate-spin" : ""}`}
      />
      <span>
        {state.justRefreshed
          ? "Ada perubahan dokumen — tampilan diperbarui."
          : `Diperbarui • ${state.lastUpdatedLabel}`}
      </span>
    </div>
  );
}
