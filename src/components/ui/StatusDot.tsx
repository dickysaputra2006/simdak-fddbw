import type { DocStatus } from "@/lib/domain/types";
import { formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface StatusDotProps {
  status: DocStatus;
  count?: number;
  showLabel?: boolean;
  className?: string;
}

const DOT_COLOR_MAP: Record<DocStatus, string> = {
  DISETUJUI: "bg-[var(--status-approved-dot)]",
  MENUNGGU_VERIFIKASI: "bg-[var(--status-pending-dot)]",
  PERLU_REVISI: "bg-[var(--status-revision-dot)]",
  BELUM_DIUNGGAH: "bg-[var(--status-unuploaded-dot)]",
};

/**
 * Titik indikator status dokumen (●) dengan tooltip nama status dan teks pembaca layar.
 */
export function StatusDot({ status, count, showLabel = false, className = "" }: StatusDotProps) {
  const statusName = STRINGS_ID.status[status];
  const formattedCount = count !== undefined ? formatInteger(count) : undefined;
  const tooltipText =
    formattedCount !== undefined ? `${statusName}: ${formattedCount}` : statusName;

  return (
    <span
      title={tooltipText}
      className={`inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text)] ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT_COLOR_MAP[status]}`}
      />
      {showLabel ? (
        <span>{statusName}</span>
      ) : (
        <span className="visually-hidden">{statusName}: </span>
      )}
      {formattedCount !== undefined ? (
        <span className="tabular-nums font-semibold">{formattedCount}</span>
      ) : null}
    </span>
  );
}
