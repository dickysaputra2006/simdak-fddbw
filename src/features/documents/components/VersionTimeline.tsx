"use client";

import { Clock, Download, Eye, FileText, User } from "lucide-react";
import { EmptyState } from "@/components/ui/StateViews";
import type { DocVersion } from "@/lib/domain/types";
import { formatDateTimeWib, formatFileSize } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface VersionTimelineProps {
  versions: DocVersion[];
  currentVersionId: string;
  onPreviewVersion?: (versionNumber: number) => void;
}

export function VersionTimeline({
  versions,
  currentVersionId,
  onPreviewVersion,
}: VersionTimelineProps) {
  if (versions.length === 0) {
    return (
      <EmptyState
        title={STRINGS_ID.documentDetail.historyEmptyTitle}
        description={STRINGS_ID.documentDetail.historyEmptyDescription}
      />
    );
  }

  const ordered = [...versions].sort((a, b) => b.nomorVersi - a.nomorVersi);

  return (
    <ol data-testid="version-timeline" className="space-y-3">
      {ordered.map((version) => {
        const isCurrent = version.versionId === currentVersionId;
        return (
          <li
            key={version.versionId}
            data-version-id={version.versionId}
            className={`rounded-xl border p-4 text-xs ${
              isCurrent
                ? "border-[var(--brand-700)] bg-[var(--brand-100)]/30"
                : "border-[var(--border)] bg-[var(--surface-subtle)]/40"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center rounded-md bg-[var(--brand-900)] px-2 py-0.5 text-xs font-bold text-white">
                  v{version.nomorVersi}
                </span>
                <span className="font-bold text-[var(--text)]">{version.namaBerkas}</span>
              </div>

              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  isCurrent
                    ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                    : "bg-[var(--status-unuploaded-bg)] text-[var(--status-unuploaded-fg)]"
                }`}
              >
                {isCurrent
                  ? STRINGS_ID.documentDetail.historyCurrentBadge
                  : STRINGS_ID.documentDetail.historyArchivedBadge}
              </span>
            </div>

            <p className="mt-2 leading-relaxed text-[var(--text)]">{version.deskripsi}</p>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  <User aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{version.diunggahOleh}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{formatDateTimeWib(version.diunggahPada)}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <FileText aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{formatFileSize(version.ukuranByte)}</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {onPreviewVersion ? (
                  <button
                    type="button"
                    onClick={() => onPreviewVersion(version.nomorVersi)}
                    data-testid={`version-preview-btn-${version.nomorVersi}`}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--brand-700)] hover:text-[var(--brand-fg)] sm:min-h-8"
                  >
                    <Eye aria-hidden="true" className="h-3 w-3" />
                    <span>{STRINGS_ID.documentDetail.historyPreviewVersionBtn}</span>
                  </button>
                ) : null}
                <a
                  href={`/api/documents/${encodeURIComponent(version.docId)}/preview?v=${version.nomorVersi}&raw=1`}
                  download={version.namaBerkas}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`version-download-link-${version.nomorVersi}`}
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--brand-700)] hover:text-[var(--brand-fg)] sm:min-h-8"
                >
                  <Download aria-hidden="true" className="h-3 w-3" />
                  <span>{STRINGS_ID.documentDetail.historyDownloadVersionBtn}</span>
                </a>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
