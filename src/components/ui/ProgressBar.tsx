import { useId, type CSSProperties } from "react";
import type { ProgressVariant } from "@/lib/domain/types";
import { formatPercent } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface ProgressBarProps {
  variant: ProgressVariant;
  value: number;
  labelMode?: "short" | "full";
  fractionText?: string;
  showPercent?: boolean;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Bilah progres native <progress> untuk varian Unggah (hijau) dan Setuju (emas).
 * Setiap bilah progres wajib memiliki label teks yang terlihat jelas.
 */
export function ProgressBar({
  variant,
  value,
  labelMode = "full",
  fractionText,
  showPercent = true,
  size = "md",
  className = "",
}: ProgressBarProps) {
  const labelId = useId();
  const clamped = Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0;

  const labelText =
    labelMode === "full"
      ? variant === "upload"
        ? STRINGS_ID.progress.uploadFull
        : STRINGS_ID.progress.approveFull
      : STRINGS_ID.progress[variant];

  const fillStyle: CSSProperties = {
    "--progress-bar-fill":
      variant === "upload" ? "var(--progress-upload-fill)" : "var(--progress-approve-fill)",
  } as CSSProperties;

  const heightClass = size === "sm" ? "h-2" : "h-2.5";
  const percentColorClass =
    variant === "approve" ? "text-[var(--accent-600)]" : "text-[var(--text)]";

  return (
    <div className={`flex flex-col gap-1.5 ${className}`.trim()}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span id={labelId} className="font-semibold text-[var(--text)]">
          {labelText}
        </span>
        <div className="flex items-center gap-2.5 tabular-nums">
          {fractionText ? (
            <span className="font-medium text-[var(--text-muted)]">{fractionText}</span>
          ) : null}
          {showPercent ? (
            <span className={`font-bold ${percentColorClass}`}>{formatPercent(clamped)}</span>
          ) : null}
        </div>
      </div>
      <progress
        aria-labelledby={labelId}
        max={100}
        value={clamped}
        style={fillStyle}
        className={`simdak-progress w-full ${heightClass}`}
      />
    </div>
  );
}
