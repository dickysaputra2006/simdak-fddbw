"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, type CSSProperties } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FilePlus2,
  RotateCcw,
  Search,
  Upload,
} from "lucide-react";
import { canPerform, isAuthenticatedUser } from "@/lib/authz/authorize";
import { hasSideAlreadyVoted } from "@/features/verification/rules";
import {
  DOC_STATUSES,
  type Doc,
  type DocStatus,
  type Kriteria,
  type Prodi,
  type Subkriteria,
  type VerificationVote,
} from "@/lib/domain/types";
import { formatDateTimeWib } from "@/lib/format";
import { useLiveRefresh } from "@/lib/hooks/useLiveRefresh";
import { useTransientStatus } from "@/lib/hooks/useTransientStatus";
import { STRINGS_ID } from "@/lib/strings.id";
import { useRole } from "@/features/auth/components/RoleContext";
import { EmptyState } from "@/components/ui/StateViews";
import { LiveRefreshBadge } from "@/components/ui/LiveRefreshBadge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CreateDocumentDialog } from "./CreateDocumentDialog";
import { UploadDialog } from "./UploadDialog";
import { VerifyDialog } from "@/features/verification/components/VerifyDialog";

export interface DocumentTableProps {
  prodiId?: string;
  initialProdiId?: string;
  documents: readonly Doc[];
  criteria: readonly Kriteria[];
  subcriteria?: readonly Subkriteria[];
  initialCriterion?: string;
  initialStatus?: DocStatus | "ALL";
  initialQuery?: string;
  controlledStatus?: DocStatus | "ALL";
  onStatusChange?: (status: DocStatus | "ALL") => void;
  votesByDocId?: Readonly<Record<string, readonly VerificationVote[]>>;
  prodiList?: readonly Prodi[];
  pageSize?: number;
  stickyToolbar?: boolean;
  heading?: string;
  description?: string;
  hideHeader?: boolean;
  /** Aktifkan bila halaman induknya belum memakai `useLiveRefresh` sendiri. */
  liveRefresh?: boolean;
}

function renderSuperAdminSideVoteLine(
  sideLabel: string,
  vote: VerificationVote | undefined,
): { text: string; className: string } {
  if (vote?.keputusan === "SETUJU") {
    return {
      text: `${sideLabel}: ${STRINGS_ID.documentTable.superAdminVoteApproved} (${vote.userNama})`,
      className: "text-[var(--status-approved-fg)]",
    };
  }
  if (vote?.keputusan === "TOLAK") {
    return {
      text: `${sideLabel}: ${STRINGS_ID.documentTable.superAdminVoteRejected} (${vote.userNama})`,
      className: "text-[var(--status-revision-fg)]",
    };
  }
  return {
    text: `${sideLabel}: ${STRINGS_ID.documentTable.superAdminVotePending}`,
    className: "text-[var(--text-muted)]",
  };
}

const DEFAULT_PAGE_SIZE = 25;

export function DocumentTable({
  prodiId = "TI",
  initialProdiId = "ALL",
  documents: initialDocuments,
  criteria,
  subcriteria = [],
  initialCriterion = "ALL",
  initialStatus = "ALL",
  initialQuery = "",
  controlledStatus,
  onStatusChange,
  votesByDocId,
  prodiList,
  pageSize = DEFAULT_PAGE_SIZE,
  stickyToolbar = false,
  heading,
  description,
  hideHeader = false,
  liveRefresh = false,
}: DocumentTableProps) {
  const router = useRouter();
  const captionId = useId();
  const searchInputId = useId();
  const prodiSelectId = useId();
  const criterionSelectId = useId();
  const statusSelectId = useId();
  const { user, refreshNotifications } = useRole();
  const liveRefreshState = useLiveRefresh(liveRefresh && isAuthenticatedUser(user), () => {
    void refreshNotifications();
  });

  const [createdDocs, setCreatedDocs] = useState<Doc[]>([]);
  const [overriddenDocs, setOverriddenDocs] = useState<Record<string, Doc>>({});
  const [overriddenVotes, setOverriddenVotes] = useState<
    Record<string, readonly VerificationVote[]>
  >({});
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedProdiId, setSelectedProdiId] = useState<string>(initialProdiId);
  const [selectedCriterion, setSelectedCriterion] = useState<string>(initialCriterion);
  const [selectedStatus, setSelectedStatus] = useState<DocStatus | "ALL">(initialStatus);
  const [currentPage, setCurrentPage] = useState(1);

  const effectiveStatus = controlledStatus ?? selectedStatus;

  const [createOpen, setCreateOpen] = useState(false);
  const [uploadTargetDoc, setUploadTargetDoc] = useState<Doc | null>(null);
  const [verifyTargetDoc, setVerifyTargetDoc] = useState<Doc | null>(null);
  const { message: successBanner, showStatus: showSuccessBanner } = useTransientStatus();

  const targetCreateProdiId = selectedProdiId !== "ALL" ? selectedProdiId : prodiId;
  const hasProdiFilter = Boolean(prodiList && prodiList.length > 0);

  const canCreateDoc =
    canPerform(user, "UPLOAD_INITIAL_DOCUMENT", {
      prodiId: targetCreateProdiId,
      docStatus: "BELUM_DIUNGGAH",
    }) || canPerform(user, "MANAGE_USERS_AND_PRODI");

  // Data baru dari server sudah memuat dokumen yang tadi dibuat, atau dokumennya sudah dihapus.
  const [appliedDocuments, setAppliedDocuments] = useState(initialDocuments);
  if (initialDocuments !== appliedDocuments) {
    setAppliedDocuments(initialDocuments);
    setCreatedDocs([]);
  }

  const documents = useMemo(() => {
    // Hasil tindakan sendiri hanya dipakai selama belum tersusul data server.
    const newest = (doc: Doc): Doc => {
      const own = overriddenDocs[doc.docId];
      return own && own.rowVersion > doc.rowVersion ? own : doc;
    };
    const mergedMap = new Map<string, Doc>();
    for (const d of initialDocuments) {
      mergedMap.set(d.docId, newest(d));
    }
    for (const d of createdDocs) {
      mergedMap.set(d.docId, newest(d));
    }
    return Array.from(mergedMap.values());
  }, [initialDocuments, createdDocs, overriddenDocs]);

  const subcriteriaNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of subcriteria) {
      map.set(item.subkriteriaId, item.nama);
    }
    return map;
  }, [subcriteria]);

  const prodiNameMap = useMemo(() => {
    const map = new Map<string, string>();
    if (prodiList) {
      for (const item of prodiList) {
        map.set(item.prodiId, item.nama);
      }
    }
    return map;
  }, [prodiList]);

  const filteredDocuments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...documents]
      .filter((doc) => {
        if (selectedProdiId !== "ALL" && doc.prodiId !== selectedProdiId) {
          return false;
        }
        if (selectedCriterion !== "ALL" && doc.kriteriaId !== selectedCriterion) {
          return false;
        }
        if (effectiveStatus !== "ALL" && doc.status !== effectiveStatus) {
          return false;
        }
        if (query.length > 0) {
          const matchesId = doc.docId.toLowerCase().includes(query);
          const matchesName = doc.namaDokumen.toLowerCase().includes(query);
          const matchesSub = doc.subkriteriaId.toLowerCase().includes(query);
          return matchesId || matchesName || matchesSub;
        }
        return true;
      })
      .sort((a, b) => a.docId.localeCompare(b.docId));
  }, [documents, searchQuery, selectedProdiId, selectedCriterion, effectiveStatus]);

  const totalItems = filteredDocuments.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedDocuments = filteredDocuments.slice(startIndex, startIndex + pageSize);

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    selectedProdiId !== "ALL" ||
    selectedCriterion !== "ALL" ||
    effectiveStatus !== "ALL";

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedProdiId("ALL");
    setSelectedCriterion("ALL");
    setSelectedStatus("ALL");
    onStatusChange?.("ALL");
    setCurrentPage(1);
  };

  const resolvedHeading =
    heading ??
    (isAuthenticatedUser(user) && user.role === "OPERATOR_PRODI"
      ? STRINGS_ID.documentTable.headingOperator
      : STRINGS_ID.documentTable.headingGeneral);

  const resolvedDescription = description ?? STRINGS_ID.documentTable.description;

  const tableLabelVariables = {
    "--label-code": `"${STRINGS_ID.documentTable.colCode}"`,
    "--label-name": `"${STRINGS_ID.documentTable.colName}"`,
    "--label-criterion": `"${STRINGS_ID.documentTable.colCriterion}"`,
    "--label-subcriterion": `"${STRINGS_ID.documentTable.colSubcriterion}"`,
    "--label-status": `"${STRINGS_ID.documentTable.colStatus}"`,
    "--label-version": `"${STRINGS_ID.documentTable.colVersion}"`,
    "--label-updated": `"${STRINGS_ID.documentTable.colUpdated}"`,
    "--label-action": `"${STRINGS_ID.documentTable.colAction}"`,
  } as CSSProperties;

  return (
    <section
      aria-labelledby={captionId}
      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xs"
      data-testid="document-table-section"
    >
      {/* Header & Search Controls */}
      <div
        className={`border-b border-[var(--border)] p-4 sm:p-5 ${
          stickyToolbar
            ? "md:sticky md:top-[64px] md:z-10 md:rounded-t-xl md:bg-[var(--surface)]/95 md:backdrop-blur-xs"
            : ""
        }`}
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {hideHeader ? (
            <h2 id={captionId} className="sr-only">
              {resolvedHeading}
            </h2>
          ) : (
            <div>
              <h2 id={captionId} className="text-base font-bold text-[var(--text)]">
                {resolvedHeading}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">{resolvedDescription}</p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <LiveRefreshBadge state={liveRefreshState} />
            <div className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
              {STRINGS_ID.documentTable.showingPrefix}{" "}
              <strong className="font-semibold text-[var(--text)]">
                {totalItems === 0 ? 0 : startIndex + 1}–
                {Math.min(startIndex + pageSize, totalItems)}
              </strong>{" "}
              {STRINGS_ID.documentTable.showingOf}{" "}
              <strong className="font-semibold text-[var(--text)]">{totalItems}</strong>{" "}
              {STRINGS_ID.documentTable.showingSuffix}
            </div>
            {canCreateDoc ? (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                data-testid="btn-open-create-doc"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--brand-900)] px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[var(--brand-800)]"
              >
                <FilePlus2 aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{STRINGS_ID.documentTable.addDocumentButton}</span>
              </button>
            ) : null}
          </div>
        </div>

        {successBanner ? (
          <div
            role="status"
            aria-live="polite"
            data-testid="table-success-banner"
            className="mb-3 flex items-center gap-2 rounded-xl border border-[var(--status-approved-dot)]/35 bg-[var(--status-approved-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--status-approved-fg)]"
          >
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>{successBanner}</span>
          </div>
        ) : null}

        <search aria-label={STRINGS_ID.documentTable.searchLabel}>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            {/* Search Input */}
            <div className={hasProdiFilter ? "md:col-span-4" : "md:col-span-5"}>
              <label htmlFor={searchInputId} className="visually-hidden">
                {STRINGS_ID.documentTable.searchLabel}
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id={searchInputId}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder={STRINGS_ID.documentTable.searchPlaceholder}
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-testid="document-search-input"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] py-2 pr-3 pl-9 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>

            {/* Prodi Select (lintas prodi) */}
            {hasProdiFilter ? (
              <div className="md:col-span-3">
                <label htmlFor={prodiSelectId} className="visually-hidden">
                  {STRINGS_ID.rekapPage.prodiSelectLabel}
                </label>
                <select
                  id={prodiSelectId}
                  value={selectedProdiId}
                  onChange={(e) => {
                    setSelectedProdiId(e.target.value);
                    setCurrentPage(1);
                  }}
                  data-testid="document-filter-prodi"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text)]"
                >
                  <option value="ALL">Semua Program Studi</option>
                  {prodiList?.map((p) => (
                    <option key={p.prodiId} value={p.prodiId}>
                      {p.nama}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {/* Criterion Select */}
            <div className={hasProdiFilter ? "md:col-span-2" : "md:col-span-3"}>
              <label htmlFor={criterionSelectId} className="visually-hidden">
                {STRINGS_ID.documentTable.filterCriterionLabel}
              </label>
              <select
                id={criterionSelectId}
                value={selectedCriterion}
                onChange={(e) => {
                  setSelectedCriterion(e.target.value);
                  setCurrentPage(1);
                }}
                data-testid="document-filter-criterion"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text)]"
              >
                <option value="ALL">{STRINGS_ID.documentTable.allCriteriaOption}</option>
                {criteria.map((c) => (
                  <option key={c.kriteriaId} value={c.kriteriaId}>
                    {c.kriteriaId} — {c.nama}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Select */}
            <div className={hasProdiFilter ? "md:col-span-2" : "md:col-span-3"}>
              <label htmlFor={statusSelectId} className="visually-hidden">
                {STRINGS_ID.documentTable.filterStatusLabel}
              </label>
              <select
                id={statusSelectId}
                value={effectiveStatus}
                onChange={(e) => {
                  const nextStatus = e.target.value as DocStatus | "ALL";
                  setSelectedStatus(nextStatus);
                  onStatusChange?.(nextStatus);
                  setCurrentPage(1);
                }}
                data-testid="document-filter-status"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text)]"
              >
                <option value="ALL">{STRINGS_ID.documentTable.allStatusesOption}</option>
                {DOC_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STRINGS_ID.status[status]}
                  </option>
                ))}
              </select>
            </div>

            {/* Reset Button */}
            <div className="flex items-center md:col-span-1">
              <button
                type="button"
                onClick={handleResetFilters}
                disabled={!hasActiveFilter}
                aria-label={STRINGS_ID.documentTable.resetFilterButton}
                data-testid="document-filter-reset"
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="md:hidden">{STRINGS_ID.documentTable.resetFilterButton}</span>
              </button>
            </div>
          </div>
        </search>
      </div>

      {/* Table or Empty State */}
      {paginatedDocuments.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title={STRINGS_ID.documentTable.emptyFilteredTitle}
            description={STRINGS_ID.documentTable.emptyFilteredDescription}
          />
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby={captionId}
          className={`simdak-table-wrapper${stickyToolbar ? " max-md:[max-block-size:none]!" : ""}`}
        >
          <table
            className="simdak-doc-table text-left text-sm"
            style={tableLabelVariables}
            data-testid="document-table"
          >
            <caption className="visually-hidden">{resolvedHeading}</caption>
            <thead className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--text-muted)]">
              <tr>
                <th scope="col" className="px-4 py-3">
                  {STRINGS_ID.documentTable.colCode}
                </th>
                <th scope="col" className="px-4 py-3">
                  {STRINGS_ID.documentTable.colName}
                </th>
                <th scope="col" className="px-4 py-3">
                  {STRINGS_ID.documentTable.colCriterion}
                </th>
                <th scope="col" className="px-4 py-3">
                  {STRINGS_ID.documentTable.colSubcriterion}
                </th>
                <th scope="col" className="px-4 py-3">
                  {STRINGS_ID.documentTable.colStatus}
                </th>
                <th scope="col" className="px-4 py-3 text-center">
                  {STRINGS_ID.documentTable.colVersion}
                </th>
                <th scope="col" className="px-4 py-3">
                  {STRINGS_ID.documentTable.colUpdated}
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  {STRINGS_ID.documentTable.colAction}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {paginatedDocuments.map((doc) => {
                const canUploadInitial =
                  doc.status === "BELUM_DIUNGGAH" &&
                  canPerform(user, "UPLOAD_INITIAL_DOCUMENT", {
                    prodiId: doc.prodiId,
                    docStatus: doc.status,
                  });
                const canUploadRevision =
                  (doc.status === "PERLU_REVISI" || doc.status === "DISETUJUI") &&
                  canPerform(user, "UPLOAD_NEW_VERSION", {
                    prodiId: doc.prodiId,
                    docStatus: doc.status,
                  });
                const canVerifyApprove =
                  doc.status === "MENUNGGU_VERIFIKASI" &&
                  canPerform(user, "VERIFY_DOCUMENT", {
                    prodiId: doc.prodiId,
                    docStatus: doc.status,
                  });

                const subName = subcriteriaNameMap.get(doc.subkriteriaId);
                const subDisplay = subName ? `${doc.subkriteriaId} ${subName}` : doc.subkriteriaId;
                const ownVotes =
                  doc === overriddenDocs[doc.docId] ? overriddenVotes[doc.docId] : undefined;
                const rowVotes = ownVotes ?? votesByDocId?.[doc.docId] ?? [];
                const hasSideVotedOnRow =
                  doc.status === "MENUNGGU_VERIFIKASI" && hasSideAlreadyVoted(rowVotes, user.role);
                const rowProdiName =
                  prodiList && prodiList.length > 0 ? prodiNameMap.get(doc.prodiId) : undefined;

                return (
                  <tr
                    key={doc.docId}
                    data-testid={`doc-row-${doc.docId}`}
                    className="transition-colors hover:bg-[var(--surface-subtle)]/50"
                  >
                    <th
                      scope="row"
                      className="px-4 py-3 font-mono text-xs font-bold whitespace-nowrap text-[var(--brand-fg)]"
                    >
                      <Link
                        href={`/dokumen/${doc.docId}`}
                        className="underline-offset-2 hover:underline"
                      >
                        {doc.docId}
                      </Link>
                    </th>
                    <td className="px-4 py-3 font-medium text-[var(--text)]">
                      <Link href={`/dokumen/${doc.docId}`} className="hover:text-[var(--brand-fg)]">
                        {doc.namaDokumen}
                      </Link>
                      {rowProdiName ? (
                        <p className="mt-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          {rowProdiName}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap text-[var(--text)]">
                      {doc.kriteriaId}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{subDisplay}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={doc.status} />
                        {user.role === "SUPER_ADMIN" &&
                        doc.status === "MENUNGGU_VERIFIKASI" &&
                        votesByDocId
                          ? (() => {
                              const votes = rowVotes;
                              const pimpinanLine = renderSuperAdminSideVoteLine(
                                STRINGS_ID.documentTable.superAdminSidePimpinan,
                                votes.find((v) => v.sisi === "PIMPINAN"),
                              );
                              const lpmLine = renderSuperAdminSideVoteLine(
                                STRINGS_ID.documentTable.superAdminSideLpm,
                                votes.find((v) => v.sisi === "LPM"),
                              );
                              return (
                                <div
                                  data-testid={`superadmin-votes-${doc.docId}`}
                                  className="flex flex-col gap-0.5 text-[11px] leading-tight font-semibold"
                                >
                                  <span className={pimpinanLine.className}>
                                    {pimpinanLine.text}
                                  </span>
                                  <span className={lpmLine.className}>{lpmLine.text}</span>
                                </div>
                              );
                            })()
                          : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center text-xs font-semibold tabular-nums text-[var(--text)]">
                      {doc.versiTerkini && doc.versiTerkini !== "-"
                        ? doc.versiTerkini
                        : STRINGS_ID.documentTable.unUploadedVersionDash}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap tabular-nums text-[var(--text-muted)]">
                      {doc.diperbaruiPada !== "-"
                        ? formatDateTimeWib(doc.diperbaruiPada)
                        : STRINGS_ID.documentTable.unUploadedVersionDash}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {canUploadInitial && (
                          <button
                            type="button"
                            onClick={() => setUploadTargetDoc(doc)}
                            data-testid={`quick-upload-${doc.docId}`}
                            className="inline-flex min-h-10 items-center gap-1 rounded-md bg-[var(--brand-800)] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-700)] sm:min-h-8"
                          >
                            <Upload className="h-3 w-3" aria-hidden="true" />
                            <span>{STRINGS_ID.documentTable.actionUploadInitial}</span>
                          </button>
                        )}
                        {canUploadRevision && (
                          <button
                            type="button"
                            onClick={() => setUploadTargetDoc(doc)}
                            data-testid={`quick-upload-${doc.docId}`}
                            className="inline-flex min-h-10 items-center gap-1 rounded-md border border-[var(--brand-fg)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-fg)] transition-colors hover:bg-[var(--brand-100)] sm:min-h-8"
                          >
                            <Upload className="h-3 w-3" aria-hidden="true" />
                            <span>{STRINGS_ID.documentTable.actionUploadRevision}</span>
                          </button>
                        )}
                        {canVerifyApprove && (
                          <button
                            type="button"
                            disabled={hasSideVotedOnRow}
                            onClick={() => setVerifyTargetDoc(doc)}
                            data-testid={`quick-verify-${doc.docId}`}
                            className="inline-flex min-h-10 items-center gap-1 rounded-md bg-[var(--brand-800)] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-700)] disabled:cursor-not-allowed disabled:border disabled:border-[var(--border)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)] sm:min-h-8"
                          >
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {hasSideVotedOnRow
                                ? STRINGS_ID.documentTable.actionAlreadyVerified
                                : STRINGS_ID.documentTable.actionVerify}
                            </span>
                          </button>
                        )}
                        <Link
                          href={`/dokumen/${doc.docId}`}
                          data-testid={`detail-link-${doc.docId}`}
                          className="inline-flex min-h-10 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)] sm:min-h-8"
                        >
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          <span>{STRINGS_ID.documentTable.actionDetail}</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Bar (25 rows per page) */}
      {totalItems > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3 sm:px-5"
          data-testid="document-pagination"
        >
          <p className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
            {STRINGS_ID.documentTable.pageLabel}{" "}
            <strong className="font-semibold text-[var(--text)]">{safePage}</strong>{" "}
            {STRINGS_ID.documentTable.showingOf}{" "}
            <strong className="font-semibold text-[var(--text)]">{totalPages}</strong>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              data-testid="pagination-prev"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{STRINGS_ID.documentTable.prevPage}</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              data-testid="pagination-next"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)] disabled:opacity-40"
            >
              <span>{STRINGS_ID.documentTable.nextPage}</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {uploadTargetDoc && (
        <UploadDialog
          open={Boolean(uploadTargetDoc)}
          onOpenChange={(open) => {
            if (!open) setUploadTargetDoc(null);
          }}
          doc={uploadTargetDoc}
          onUploaded={(updatedDetail) => {
            setOverriddenDocs((prev) => ({
              ...prev,
              [updatedDetail.doc.docId]: updatedDetail.doc,
            }));
            setUploadTargetDoc(null);
            showSuccessBanner(`Berkas untuk ${updatedDetail.doc.docId} berhasil diunggah.`);
            router.refresh();
          }}
        />
      )}

      {/* Verify Modal */}
      {verifyTargetDoc && (
        <VerifyDialog
          open={Boolean(verifyTargetDoc)}
          onOpenChange={(open) => {
            if (!open) setVerifyTargetDoc(null);
          }}
          doc={verifyTargetDoc}
          action="APPROVE"
          allowActionSwitch
          onVerified={(updatedDetail) => {
            setOverriddenDocs((prev) => ({
              ...prev,
              [updatedDetail.doc.docId]: updatedDetail.doc,
            }));
            setOverriddenVotes((prev) => ({
              ...prev,
              [updatedDetail.doc.docId]: updatedDetail.verifications ?? [],
            }));
            setVerifyTargetDoc(null);
            showSuccessBanner(`Verifikasi untuk ${updatedDetail.doc.docId} berhasil disimpan.`);
            router.refresh();
          }}
        />
      )}

      {/* Create Document Modal */}
      {createOpen && (
        <CreateDocumentDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          prodiId={targetCreateProdiId}
          criteria={criteria}
          subcriteria={subcriteria}
          initialCriterionId={selectedCriterion}
          onCreated={(newDoc) => {
            setCreatedDocs((prev) => [...prev, newDoc]);
            showSuccessBanner(`Dokumen ${newDoc.docId} berhasil ditambahkan.`);
          }}
        />
      )}
    </section>
  );
}
