"use client";

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { DocumentTable } from "@/features/documents/components/DocumentTable";
import { LiveRefreshBadge } from "@/components/ui/LiveRefreshBadge";
import { useRole } from "@/features/auth/components/RoleContext";
import { isAuthenticatedUser } from "@/lib/authz/authorize";
import { useLiveRefresh } from "@/lib/hooks/useLiveRefresh";
import type {
  Doc,
  DocStatus,
  Kriteria,
  Prodi,
  Stats,
  Subkriteria,
  VerificationVote,
} from "@/lib/domain/types";
import { formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface VerifikasiQueueClientProps {
  documents: readonly Doc[];
  criteria: readonly Kriteria[];
  subcriteria: readonly Subkriteria[];
  prodiList: readonly Prodi[];
  stats: Stats;
  subtitle: string;
  votesByDocId?: Readonly<Record<string, readonly VerificationVote[]>>;
}

export function VerifikasiQueueClient({
  documents,
  criteria,
  subcriteria,
  prodiList,
  stats,
  subtitle,
  votesByDocId,
}: VerifikasiQueueClientProps) {
  const { user, refreshNotifications } = useRole();
  const liveRefresh = useLiveRefresh(isAuthenticatedUser(user), () => {
    void refreshNotifications();
  });
  const [activeStatus, setActiveStatus] = useState<DocStatus | "ALL">("MENUNGGU_VERIFIKASI");

  const queueChips: Array<{
    status: DocStatus;
    label: string;
    count: number;
    activeClass: string;
    idleClass: string;
  }> = [
    {
      status: "MENUNGGU_VERIFIKASI",
      label: STRINGS_ID.verifikasiPage.queueTabPending,
      count: stats.menunggu,
      activeClass:
        "border-[var(--status-pending-dot)] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)] ring-2 ring-[var(--status-pending-dot)]/30",
      idleClass:
        "border-transparent bg-[var(--status-pending-bg)]/60 text-[var(--status-pending-fg)] hover:opacity-90",
    },
    {
      status: "PERLU_REVISI",
      label: STRINGS_ID.verifikasiPage.queueTabRevision,
      count: stats.revisi,
      activeClass:
        "border-[var(--status-revision-dot)] bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)] ring-2 ring-[var(--status-revision-dot)]/30",
      idleClass:
        "border-transparent bg-[var(--status-revision-bg)]/60 text-[var(--status-revision-fg)] hover:opacity-90",
    },
    {
      status: "DISETUJUI",
      label: STRINGS_ID.verifikasiPage.queueTabApproved,
      count: stats.disetujui,
      activeClass:
        "border-[var(--status-approved-dot)] bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)] ring-2 ring-[var(--status-approved-dot)]/30",
      idleClass:
        "border-transparent bg-[var(--status-approved-bg)]/60 text-[var(--status-approved-fg)] hover:opacity-90",
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xs sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-100)] text-[var(--brand-900)]">
            <ShieldCheck aria-hidden="true" className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[var(--text)]">
              {STRINGS_ID.verifikasiPage.heading}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <LiveRefreshBadge state={liveRefresh} />
          {queueChips.map((chip) => {
            const isActive = activeStatus === chip.status;
            return (
              <button
                key={chip.status}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveStatus(isActive ? "ALL" : chip.status)}
                data-testid={`queue-filter-${chip.status}`}
                className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-3 py-1.5 font-bold transition-all ${
                  isActive ? chip.activeClass : chip.idleClass
                }`}
              >
                <span>
                  {chip.label}: {formatInteger(chip.count)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <DocumentTable
        documents={documents}
        criteria={criteria}
        subcriteria={subcriteria}
        prodiList={prodiList}
        pageSize={10}
        stickyToolbar
        initialStatus="MENUNGGU_VERIFIKASI"
        controlledStatus={activeStatus}
        onStatusChange={setActiveStatus}
        votesByDocId={votesByDocId}
        heading={STRINGS_ID.verifikasiPage.heading}
        hideHeader
      />
    </div>
  );
}
