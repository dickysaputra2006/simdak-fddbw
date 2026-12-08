"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, Download, Filter, Printer } from "lucide-react";
import type { CriterionStats, DocStatus, Prodi, Stats } from "@/lib/domain/types";
import { formatDateTimeWib, formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LiveRefreshBadge } from "@/components/ui/LiveRefreshBadge";
import { useRole } from "@/features/auth/components/RoleContext";
import { isAuthenticatedUser } from "@/lib/authz/authorize";
import { useLiveRefresh } from "@/lib/hooks/useLiveRefresh";
import { DonutChart } from "./DonutChart";
import { RekapPrintSheet } from "./RekapPrintSheet";

export interface RekapClientProps {
  prodiList: readonly Prodi[];
  activeProdi: Prodi;
  stats: Stats;
  criteriaStats: readonly CriterionStats[];
  canSelectProdi: boolean;
  canExportAll: boolean;
  printedAtWib?: string;
}

export function RekapClient({
  prodiList,
  activeProdi,
  stats,
  criteriaStats,
  canSelectProdi,
  canExportAll,
  printedAtWib = "",
}: RekapClientProps) {
  const router = useRouter();
  const { user, refreshNotifications } = useRole();
  const liveRefresh = useLiveRefresh(isAuthenticatedUser(user), () => {
    void refreshNotifications();
  });
  const prodiSelectId = useId();
  const progressLabelId = useId();
  const [selectedStatus, setSelectedStatus] = useState<DocStatus | null>(null);
  const [showCriteriaBreakdown, setShowCriteriaBreakdown] = useState(true);
  const [printedAtOverride, setPrintedAtOverride] = useState<{
    base: string;
    value: string;
  } | null>(null);
  const printedAtLabel =
    printedAtOverride && printedAtOverride.base === printedAtWib
      ? printedAtOverride.value
      : printedAtWib;

  useEffect(() => {
    const handleBeforePrint = () => {
      setPrintedAtOverride({ base: printedAtWib, value: formatDateTimeWib(new Date()) });
    };
    window.addEventListener("beforeprint", handleBeforePrint);
    return () => {
      window.removeEventListener("beforeprint", handleBeforePrint);
    };
  }, [printedAtWib]);

  const handlePrintPdf = () => {
    flushSync(() => {
      setPrintedAtOverride({ base: printedAtWib, value: formatDateTimeWib(new Date()) });
    });
    window.print();
  };

  const exportReportHref = `/api/export?prodiId=${encodeURIComponent(activeProdi.prodiId)}&format=xlsx`;
  const exportAllHref = "/api/export?prodiId=ALL&format=xlsx";

  return (
    <>
      <div className="w-full max-w-full overflow-x-hidden space-y-6 print:hidden" data-testid="rekap-view">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Kartu utama grafik komposisi status dokumen */}
          <div className="min-w-0 lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xs">
              {/* Header Bar */}
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5">
                <Link
                  href="/"
                  aria-label={STRINGS_ID.documentDetail.backButtonLabel}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Link>
                <h1 className="text-base font-bold text-[var(--text)]">
                  {STRINGS_ID.rekapPage.headerTitle}
                </h1>
                <button
                  type="button"
                  onClick={() => setShowCriteriaBreakdown((v) => !v)}
                  aria-label={STRINGS_ID.documentTable.filterStatusLabel}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                >
                  <Filter className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-5 p-5">
                {/* Program Studi Selector / Read-only Badge */}
                <div className="space-y-1.5">
                  <LiveRefreshBadge state={liveRefresh} />
                  <label
                    htmlFor={canSelectProdi ? prodiSelectId : undefined}
                    className="mb-1.5 block text-xs font-semibold text-[var(--text-muted)]"
                  >
                    {STRINGS_ID.rekapPage.prodiSelectLabel}
                  </label>
                  {canSelectProdi ? (
                    <select
                      id={prodiSelectId}
                      value={activeProdi.prodiId}
                      onChange={(e) => {
                        router.push(`/rekap?prodiId=${encodeURIComponent(e.target.value)}`);
                      }}
                      data-testid="rekap-prodi-select"
                      className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text)]"
                    >
                      {prodiList.map((p) => (
                        <option key={p.prodiId} value={p.prodiId} disabled={!p.aktif}>
                          {p.nama}
                          {!p.aktif ? ` ${STRINGS_ID.rekapPage.inactiveProdiSuffix}` : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div
                      data-testid="rekap-prodi-locked"
                      className="flex min-h-11 w-full items-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text)]"
                    >
                      {activeProdi.nama}
                    </div>
                  )}
                </div>

                {/* Donut Chart + Legend */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <DonutChart
                    stats={stats}
                    selectedStatus={selectedStatus}
                    onSelectStatus={setSelectedStatus}
                  />
                </div>

                {/* Selected Status Interactive Breakdown Pill */}
                {selectedStatus && (
                  <div
                    className="flex items-center justify-between rounded-xl border border-[var(--brand-700)]/30 bg-[var(--brand-100)]/40 px-3.5 py-2.5 text-xs"
                    data-testid="rekap-selected-status-banner"
                  >
                    <span className="font-semibold text-[var(--text)]">
                      {STRINGS_ID.rekapPage.selectedSegmentPrefix}
                    </span>
                    <StatusBadge status={selectedStatus} />
                  </div>
                )}

                {/* Kartu ringkasan progres persetujuan akreditasi */}
                <div
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-4"
                  data-testid="rekap-progress-card"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span id={progressLabelId} className="text-xs font-bold text-[var(--text)]">
                      {STRINGS_ID.rekapPage.accreditationProgressTitle}
                    </span>
                    <span
                      className="text-sm font-bold tabular-nums text-[var(--brand-800)] dark:text-[#6ee7b7]"
                      data-testid="rekap-progress-pct"
                    >
                      {stats.progresPersetujuan}%
                    </span>
                  </div>
                  <progress
                    aria-labelledby={progressLabelId}
                    max={100}
                    value={stats.progresPersetujuan}
                    className="simdak-progress h-2.5 w-full"
                  />

                  <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>{STRINGS_ID.rekapPage.uploadProgressTitle}</span>
                    <span className="font-semibold tabular-nums text-[var(--text)]">
                      {formatInteger(stats.terunggah)} / {formatInteger(stats.kebutuhan)} (
                      {stats.progresUnggah}%)
                    </span>
                  </div>
                </div>

                {/* Tombol unduh laporan rekapitulasi Excel (.xlsx) & Cetak PDF */}
                <div className="space-y-2 pt-1">
                  <a
                    href={exportReportHref}
                    download
                    data-testid="export-report-btn"
                    className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--brand-800)] bg-[var(--surface)] px-4 py-2.5 text-xs font-bold text-[var(--brand-800)] transition-colors hover:bg-[var(--brand-100)] dark:border-[#6ee7b7] dark:text-[#6ee7b7]"
                  >
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {canExportAll
                        ? STRINGS_ID.rekapPage.exportSelectedProdiButton
                        : STRINGS_ID.rekapPage.exportOwnProdiButton}
                    </span>
                  </a>
                  {canExportAll ? (
                    <a
                      href={exportAllHref}
                      download
                      data-testid="export-all-report-btn"
                      className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-800)] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[var(--brand-700)]"
                    >
                      <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{STRINGS_ID.rekapPage.exportAllProdiButton}</span>
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    data-testid="export-pdf-btn"
                    className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
                  >
                    <Printer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{STRINGS_ID.rekapPage.exportPdfButton}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Criterion Breakdown Table (K1 - K9) */}
          {showCriteriaBreakdown && (
            <div className="min-w-0 lg:col-span-7">
              <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs sm:p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[var(--text)]">
                      {STRINGS_ID.shellPages.summaryTabTitle}
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      {STRINGS_ID.shellPages.summaryTabDescription}
                    </p>
                  </div>
                </div>

                <div className="w-full overflow-x-auto">
                  <table
                    className="w-full min-w-[540px] border-collapse text-left text-xs"
                    data-testid="rekap-criteria-table"
                  >
                    <caption className="visually-hidden">
                      {STRINGS_ID.shellPages.summaryTabTitle} — {activeProdi.nama}
                    </caption>
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                        <th scope="col" className="px-3 py-2.5 font-semibold">
                          {STRINGS_ID.shellPages.tableColCriterion}
                        </th>
                        <th scope="col" className="px-2.5 py-2.5 text-right font-semibold">
                          {STRINGS_ID.shellPages.tableColRequired}
                        </th>
                        <th scope="col" className="px-2.5 py-2.5 text-right font-semibold">
                          {STRINGS_ID.shellPages.tableColApproved}
                        </th>
                        <th scope="col" className="px-2.5 py-2.5 text-right font-semibold">
                          {STRINGS_ID.rekapPage.legendPending}
                        </th>
                        <th scope="col" className="px-2.5 py-2.5 text-right font-semibold">
                          {STRINGS_ID.rekapPage.legendRevision}
                        </th>
                        <th scope="col" className="px-2.5 py-2.5 text-right font-semibold">
                          {STRINGS_ID.rekapPage.legendUnuploaded}
                        </th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                          {STRINGS_ID.shellPages.tableColApprovePct}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {criteriaStats.map((item) => (
                        <tr
                          key={item.kriteria.kriteriaId}
                          className="hover:bg-[var(--surface-subtle)]/50"
                        >
                          <th scope="row" className="px-3 py-2.5 font-semibold text-[var(--text)]">
                            <span className="font-bold text-[var(--brand-800)] dark:text-[#6ee7b7]">
                              {item.kriteria.kriteriaId}
                            </span>{" "}
                            — {item.kriteria.nama}
                          </th>
                          <td className="px-2.5 py-2.5 text-right tabular-nums">
                            {formatInteger(item.stats.kebutuhan)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-semibold text-[#065f46] tabular-nums dark:text-[#6ee7b7]">
                            {formatInteger(item.stats.disetujui)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums">
                            {formatInteger(item.stats.menunggu)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums">
                            {formatInteger(item.stats.revisi)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums">
                            {formatInteger(item.stats.belum)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                            {item.stats.progresPersetujuan}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-[var(--border)] bg-[var(--surface-subtle)] font-bold text-[var(--text)]">
                        <th scope="row" className="px-3 py-2.5">
                          Total ({activeProdi.nama})
                        </th>
                        <td className="px-2.5 py-2.5 text-right tabular-nums">
                          {formatInteger(stats.kebutuhan)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums">
                          {formatInteger(stats.disetujui)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums">
                          {formatInteger(stats.menunggu)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums">
                          {formatInteger(stats.revisi)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums">
                          {formatInteger(stats.belum)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {stats.progresPersetujuan}%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
      <RekapPrintSheet
        activeProdi={activeProdi}
        stats={stats}
        criteriaStats={criteriaStats}
        printedAtLabel={printedAtLabel}
      />
    </>
  );
}
