"use client";

import { FileText, History, LayoutGrid, NotebookText } from "lucide-react";
import { type ComponentType, type KeyboardEvent, useState } from "react";
import { useRole } from "@/features/auth/components/RoleContext";
import { CriteriaGrid } from "@/features/dashboard/components/CriteriaGrid";
import { DocumentTable } from "@/features/documents/components/DocumentTable";
import { LiveRefreshBadge } from "@/components/ui/LiveRefreshBadge";
import { isAuthenticatedUser } from "@/lib/authz/authorize";
import { useLiveRefresh } from "@/lib/hooks/useLiveRefresh";
import type {
  AuditLogEntry,
  CriterionStats,
  Doc,
  ProdiDashboardTabKey,
  Stats,
  Subkriteria,
  VerificationVote,
} from "@/lib/domain/types";
import { formatDateTimeWib, formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface ProdiDashboardClientProps {
  prodiId: string;
  prodiNama: string;
  stats: Stats;
  criteriaStats: CriterionStats[];
  subcriteria: Subkriteria[];
  documents: Doc[];
  recentActivity: AuditLogEntry[];
  votesByDocId?: Readonly<Record<string, readonly VerificationVote[]>>;
}

const TAB_ITEMS: ReadonlyArray<{
  key: ProdiDashboardTabKey;
  label: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}> = [
  { key: "kriteria", label: STRINGS_ID.prodiTabs.kriteria, icon: LayoutGrid },
  { key: "dokumen", label: STRINGS_ID.prodiTabs.dokumen, icon: FileText },
  { key: "ringkasan", label: STRINGS_ID.prodiTabs.ringkasan, icon: NotebookText },
  { key: "riwayat", label: STRINGS_ID.prodiTabs.riwayat, icon: History },
];

export function ProdiDashboardClient({
  prodiId,
  prodiNama,
  stats,
  criteriaStats,
  subcriteria,
  documents,
  recentActivity,
  votesByDocId,
}: ProdiDashboardClientProps) {
  const { user, refreshNotifications } = useRole();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const liveRefresh = useLiveRefresh(isAuthenticatedUser(user), () => {
    void refreshNotifications();
  });
  const [activeTab, setActiveTab] = useState<ProdiDashboardTabKey>("kriteria");
  const [selectedKriteriaId, setSelectedKriteriaId] = useState<string | null>(null);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % TAB_ITEMS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + TAB_ITEMS.length) % TAB_ITEMS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = TAB_ITEMS.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextTab = TAB_ITEMS[nextIndex];
      if (nextTab) {
        setActiveTab(nextTab.key);
        const btn = document.getElementById(`prodi-tab-${nextTab.key}`);
        btn?.focus();
      }
    }
  };

  return (
    <div id="kriteria-akreditasi" className="scroll-mt-24 space-y-4">
      {/* Navigasi tab halaman Program Studi: grid kartu 2x2 di HP, tab horizontal di desktop */}
      <div
        role="tablist"
        aria-label={STRINGS_ID.a11y.prodiTabsNav}
        className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-2xs md:flex md:flex-wrap md:items-center md:gap-1 md:rounded-b-none md:border-x-0 md:border-t-0 md:px-3 md:pt-1 md:pb-0"
      >
        {TAB_ITEMS.map((tab, idx) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`prodi-tab-${tab.key}`}
              type="button"
              role="tab"
              tabIndex={isSelected ? 0 : -1}
              aria-selected={isSelected}
              aria-controls={`prodi-tabpanel-${tab.key}`}
              onClick={() => setActiveTab(tab.key)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`relative flex h-full min-h-[76px] w-full flex-col items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2.5 text-center text-xs leading-tight transition-colors md:inline-flex md:h-auto md:min-h-11 md:w-auto md:flex-row md:gap-2 md:rounded-none md:border-0 md:bg-transparent md:px-3.5 md:py-2.5 md:text-left md:text-sm md:shadow-none ${
                isSelected
                  ? "border-[var(--brand-700)] bg-[var(--brand-900)] font-bold text-white shadow-xs md:text-[var(--brand-700)]"
                  : "border-[var(--border)] bg-[var(--surface-subtle)] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              <Icon
                aria-hidden={true}
                className={`h-4 w-4 shrink-0 ${
                  isSelected
                    ? "text-white md:text-[var(--brand-700)]"
                    : "text-[var(--text-muted)]"
                }`}
              />
              <span>{tab.label}</span>
              {isSelected ? (
                <span
                  aria-hidden="true"
                  className="hidden md:block md:absolute md:inset-x-2 md:bottom-0 md:h-[3px] md:rounded-t-full md:bg-[var(--brand-700)]"
                />
              ) : null}
            </button>
          );
        })}
        <div className="ml-auto hidden md:block">
          <LiveRefreshBadge state={liveRefresh} />
        </div>
      </div>

      {/* Panel 1: Kriteria Akreditasi (Grid 3x3 K1-K9) */}
      {activeTab === "kriteria" ? (
        <div id="prodi-tabpanel-kriteria" role="tabpanel" aria-labelledby="prodi-tab-kriteria">
          <CriteriaGrid
            prodiId={prodiId}
            criteriaStats={criteriaStats}
            subcriteria={subcriteria}
            documents={documents}
            selectedKriteriaId={selectedKriteriaId}
            onSelectKriteria={setSelectedKriteriaId}
          />
        </div>
      ) : null}

      {/* Panel 2: Daftar Dokumen (Cari, filter, paginasi 25 baris) */}
      {activeTab === "dokumen" ? (
        <div id="prodi-tabpanel-dokumen" role="tabpanel" aria-labelledby="prodi-tab-dokumen">
          <DocumentTable
            prodiId={prodiId}
            documents={documents}
            criteria={criteriaStats.map((item) => item.kriteria)}
            subcriteria={subcriteria}
            votesByDocId={votesByDocId}
            heading={`${STRINGS_ID.shellPages.dokumenTabTitle} — ${prodiNama}`}
          />
        </div>
      ) : null}

      {/* Panel 3: Ringkasan (Tabel Perbandingan K1-K9) */}
      {activeTab === "ringkasan" ? (
        <div
          id="prodi-tabpanel-ringkasan"
          role="tabpanel"
          aria-labelledby="prodi-tab-ringkasan"
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs"
        >
          <div className="mb-4">
            <h2 className="text-base font-bold text-[var(--text)]">
              {STRINGS_ID.shellPages.summaryTabTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {STRINGS_ID.shellPages.summaryTabDescription}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <caption className="visually-hidden">
                {STRINGS_ID.shellPages.summaryTabTitle} — {prodiNama}
              </caption>
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                  <th scope="col" className="px-3 py-2.5 font-bold">
                    {STRINGS_ID.shellPages.tableColCriterion}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">
                    {STRINGS_ID.shellPages.tableColRequired}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">
                    {STRINGS_ID.shellPages.tableColUploaded}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">
                    {STRINGS_ID.shellPages.tableColApproved}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">
                    {STRINGS_ID.shellPages.tableColPending}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">
                    {STRINGS_ID.shellPages.tableColRevision}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">
                    {STRINGS_ID.shellPages.tableColUnuploaded}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">
                    {STRINGS_ID.shellPages.tableColUploadPct}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">
                    {STRINGS_ID.shellPages.tableColApprovePct}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] tabular-nums">
                {criteriaStats.map((item) => (
                  <tr key={item.kriteria.kriteriaId} className="hover:bg-[var(--surface-subtle)]">
                    <th scope="row" className="px-3 py-2.5 font-semibold text-[var(--text)]">
                      {item.kriteria.kriteriaId} — {item.kriteria.nama}
                    </th>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      {formatInteger(item.stats.kebutuhan)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      {formatInteger(item.stats.terunggah)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[var(--status-approved-fg)]">
                      {formatInteger(item.stats.disetujui)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[var(--status-pending-fg)]">
                      {formatInteger(item.stats.menunggu)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[var(--status-revision-fg)]">
                      {formatInteger(item.stats.revisi)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[var(--status-unuploaded-fg)]">
                      {formatInteger(item.stats.belum)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-[var(--brand-700)]">
                      {item.stats.progresUnggah}%
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-[var(--accent-600)]">
                      {item.stats.progresPersetujuan}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--border)] bg-[var(--surface-subtle)] font-extrabold text-[var(--text)] tabular-nums">
                  <th scope="row" className="px-3 py-2.5">
                    Total {prodiNama}
                  </th>
                  <td className="px-3 py-2.5 text-right">{formatInteger(stats.kebutuhan)}</td>
                  <td className="px-3 py-2.5 text-right">{formatInteger(stats.terunggah)}</td>
                  <td className="px-3 py-2.5 text-right text-[var(--status-approved-fg)]">
                    {formatInteger(stats.disetujui)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--status-pending-fg)]">
                    {formatInteger(stats.menunggu)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--status-revision-fg)]">
                    {formatInteger(stats.revisi)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--status-unuploaded-fg)]">
                    {formatInteger(stats.belum)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--brand-700)]">
                    {stats.progresUnggah}%
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--accent-600)]">
                    {stats.progresPersetujuan}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : null}

      {/* Panel 4: Riwayat Perubahan */}
      {activeTab === "riwayat" ? (
        <div
          id="prodi-tabpanel-riwayat"
          role="tabpanel"
          aria-labelledby="prodi-tab-riwayat"
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs"
        >
          <div className="mb-4">
            <h2 className="text-base font-bold text-[var(--text)]">
              {STRINGS_ID.shellPages.historyTabTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {STRINGS_ID.shellPages.historyTabDescription}
            </p>
          </div>

          {recentActivity.length === 0 ? (
            <p className="py-4 text-xs text-[var(--text-muted)]">
              {STRINGS_ID.shellPages.historyTabEmpty}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {recentActivity.map((item) => (
                <li
                  key={item.logId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[var(--text)]">
                      <span className="font-extrabold text-[var(--brand-700)]">
                        {item.entitasId}
                      </span>{" "}
                      &bull; {item.aksi}
                    </p>
                    <p className="text-[var(--text-muted)]">
                      {isSuperAdmin ? `${item.userId} • ` : ""}
                      {formatDateTimeWib(item.waktu)}
                    </p>
                  </div>
                  <span className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 font-semibold text-[var(--text)]">
                    {item.sesudah}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
