import { CircleCheck, Clock, FileX, TriangleAlert, type LucideIcon } from "lucide-react";
import type { DocStatus } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

export interface StatusBadgeProps {
  status: DocStatus;
  className?: string;
}

const STATUS_STYLE_MAP: Record<
  DocStatus,
  {
    icon: LucideIcon;
    colorClass: string;
  }
> = {
  DISETUJUI: {
    icon: CircleCheck,
    colorClass: "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]",
  },
  MENUNGGU_VERIFIKASI: {
    icon: Clock,
    colorClass: "bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]",
  },
  PERLU_REVISI: {
    icon: TriangleAlert,
    colorClass: "bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]",
  },
  BELUM_DIUNGGAH: {
    icon: FileX,
    colorClass: "bg-[var(--status-unuploaded-bg)] text-[var(--status-unuploaded-fg)]",
  },
};

/**
 * Label status dokumen akreditasi beserta indikator aksesibilitas.
 * Selalu menampilkan ikon dan label teks secara bersamaan dengan rasio kontras WCAG AA.
 */
export function StatusBadge({ status, className = "" }: StatusBadgeProps) {
  const config = STATUS_STYLE_MAP[status];
  const Icon = config.icon;
  const label = STRINGS_ID.status[status];

  return (
    <span
      data-status={status}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-none ${config.colorClass} ${className}`.trim()}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}
