"use client";

import { History, RotateCcw, Search, ShieldCheck, TriangleAlert, Upload } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { STICKY_TH_CLASS, StickyTableContainer } from "@/components/ui/StickyTableContainer";
import { ApiClientError, apiFetchJson } from "@/lib/api-client";
import type { Prodi, UploadHistoryEntry, VerificationHistoryEntry } from "@/lib/domain/types";
import {
  formatDateOnlyWib,
  formatDateTimeWib,
  formatFileSize,
  getTodayIsoDateWib,
} from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

const MIN_HISTORY_DATE = "2026-01-01";

export interface AdminHistoryPanelProps {
  initialUploads: readonly UploadHistoryEntry[];
  initialVerifications: readonly VerificationHistoryEntry[];
  prodiList: readonly Prodi[];
}

type HistoryTabKey = "uploads" | "verifications";

export function AdminHistoryPanel({
  initialUploads,
  initialVerifications,
  prodiList,
}: AdminHistoryPanelProps) {
  const [activeTab, setActiveTab] = useState<HistoryTabKey>("uploads");
  const [uploads, setUploads] = useState<readonly UploadHistoryEntry[]>(initialUploads);
  const [verifications, setVerifications] =
    useState<readonly VerificationHistoryEntry[]>(initialVerifications);

  const prodiFilterId = useId();
  const userQueryId = useId();
  const fromDateId = useId();
  const toDateId = useId();
  const todayWib = useMemo(() => getTodayIsoDateWib(), []);

  const [prodiFilter, setProdiFilter] = useState("ALL");
  const [userQuery, setUserQuery] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [appliedRange, setAppliedRange] = useState<{ from: string; to: string }>({
    from: "",
    to: "",
  });
  const [dateError, setDateError] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const prodiNameMap = useMemo(() => {
    return new Map(prodiList.map((p) => [p.prodiId.toUpperCase(), p.nama]));
  }, [prodiList]);

  const labels = STRINGS_ID.pengaturanPage.historyPanel;

  const formatEmptyText = (kind: "uploads" | "verifications") => {
    const noun = kind === "uploads" ? "riwayat unggahan" : "riwayat verifikasi";
    const { from, to } = appliedRange;
    if (from && to) {
      return `Tidak ada ${noun} pada rentang ${formatDateOnlyWib(from)} – ${formatDateOnlyWib(to)}.`;
    }
    if (from) {
      return `Tidak ada ${noun} sejak ${formatDateOnlyWib(from)}.`;
    }
    if (to) {
      return `Tidak ada ${noun} sampai ${formatDateOnlyWib(to)}.`;
    }
    return kind === "uploads" ? labels.emptyUploads : labels.emptyVerifications;
  };

  const fetchFiltered = async (overrides?: {
    prodiId?: string;
    user?: string;
    from?: string;
    to?: string;
  }) => {
    const nextProdi = overrides?.prodiId ?? prodiFilter;
    const nextUser = overrides?.user ?? userQuery;
    const nextFrom = (overrides?.from ?? fromDate).trim();
    const nextTo = (overrides?.to ?? toDate).trim();

    if (nextFrom && nextTo && nextTo < nextFrom) {
      setDateError(labels.dateRangeInvalid);
      return;
    }

    setDateError(null);
    setFetchError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams();

      if (nextProdi && nextProdi !== "ALL") params.set("prodiId", nextProdi);
      if (nextUser.trim()) params.set("user", nextUser.trim());
      if (nextFrom) params.set("from", nextFrom);
      if (nextTo) params.set("to", nextTo);

      const qs = params.toString();
      const suffix = qs ? `?${qs}` : "";

      const [uData, vData] = await Promise.all([
        apiFetchJson<{ items?: UploadHistoryEntry[] }>(`/api/admin/history/uploads${suffix}`, {
          cache: "no-store",
          fallbackError: "Gagal memuat riwayat unggahan.",
        }),
        apiFetchJson<{ items?: VerificationHistoryEntry[] }>(
          `/api/admin/history/verifications${suffix}`,
          {
            cache: "no-store",
            fallbackError: "Gagal memuat riwayat verifikasi.",
          },
        ),
      ]);

      if (Array.isArray(uData.items)) {
        setUploads(uData.items);
      }
      if (Array.isArray(vData.items)) {
        setVerifications(vData.items);
      }
      setAppliedRange({ from: nextFrom, to: nextTo });
    } catch (err) {
      setFetchError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat memuat riwayat aktivitas.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetFilters = () => {
    setProdiFilter("ALL");
    setUserQuery("");
    setFromDate("");
    setToDate("");
    setDateError(null);
    setAppliedRange({ from: "", to: "" });
    void fetchFiltered({ prodiId: "ALL", user: "", from: "", to: "" });
  };

  return (
    <Card data-testid="admin-history-panel">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History aria-hidden="true" className="h-4 w-4 text-[var(--brand-700)]" />
          <span>{labels.heading}</span>
        </CardTitle>
        <CardDescription>{labels.subtitle}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {/* Tab Riwayat Upload & Riwayat Verifikasi */}
        <div
          role="tablist"
          aria-label={labels.heading}
          className="flex gap-2 border-b border-[var(--border)] pb-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "uploads"}
            data-testid="history-tab-uploads"
            onClick={() => setActiveTab("uploads")}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
              activeTab === "uploads"
                ? "bg-[var(--brand-900)] text-white"
                : "bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <Upload aria-hidden="true" className="h-3.5 w-3.5" />
            <span>
              {labels.tabUploads} ({uploads.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "verifications"}
            data-testid="history-tab-verifications"
            onClick={() => setActiveTab("verifications")}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
              activeTab === "verifications"
                ? "bg-[var(--brand-900)] text-white"
                : "bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
            <span>
              {labels.tabVerifications} ({verifications.length})
            </span>
          </button>
        </div>

        {/* Bar Filter Prodi, Pengguna, dan Rentang Tanggal */}
        <div className="space-y-2">
          <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <label
                htmlFor={prodiFilterId}
                className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]"
              >
                {labels.colProdi}
              </label>
              <select
                id={prodiFilterId}
                data-testid="history-filter-prodi"
                value={prodiFilter}
                onChange={(e) => setProdiFilter(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text)]"
              >
                <option value="ALL">{labels.filterProdi}</option>
                {prodiList.map((p) => (
                  <option key={p.prodiId} value={p.prodiId}>
                    {p.nama}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor={userQueryId}
                className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]"
              >
                {labels.colActor} / {labels.colDocument}
              </label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                />
                <input
                  id={userQueryId}
                  type="search"
                  placeholder={labels.filterUserPlaceholder}
                  data-testid="history-filter-user"
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pr-3 pl-8 text-xs text-[var(--text)]"
                />
              </div>
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor={fromDateId}
                className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]"
              >
                {labels.filterFrom}
              </label>
              <input
                id={fromDateId}
                type="date"
                min={MIN_HISTORY_DATE}
                max={todayWib}
                data-testid="history-filter-from"
                value={fromDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setFromDate(next);
                  setDateError(null);
                }}
                className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text)]"
              />
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor={toDateId}
                className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]"
              >
                {labels.filterTo}
              </label>
              <input
                id={toDateId}
                type="date"
                min={fromDate && fromDate >= MIN_HISTORY_DATE ? fromDate : MIN_HISTORY_DATE}
                max={todayWib}
                data-testid="history-filter-to"
                value={toDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setToDate(next);
                  setDateError(null);
                }}
                className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text)]"
              />
            </div>

            <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-2">
              <button
                type="button"
                disabled={loading}
                data-testid="history-apply-filter-btn"
                onClick={() => void fetchFiltered()}
                className="inline-flex min-h-10 flex-1 items-center justify-center rounded-xl bg-[var(--brand-700)] px-3 text-xs font-bold text-white hover:bg-[var(--brand-800)] disabled:opacity-60"
              >
                {labels.applyFilterButton}
              </button>
              <button
                type="button"
                disabled={loading}
                data-testid="history-reset-filter-btn"
                onClick={handleResetFilters}
                aria-label={labels.resetFiltersButton}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-xs font-semibold text-[var(--text)] hover:bg-[var(--border)]"
              >
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {dateError ? (
            <p
              role="alert"
              data-testid="history-date-error"
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--status-revision-fg)]"
            >
              <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span>{dateError}</span>
            </p>
          ) : null}
          {fetchError ? (
            <p
              role="alert"
              data-testid="history-fetch-error"
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--status-revision-fg)]"
            >
              <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span>{fetchError}</span>
            </p>
          ) : null}
        </div>

        {/* Konten Tab: Riwayat Upload */}
        {activeTab === "uploads" ? (
          uploads.length === 0 ? (
            <p
              className="py-4 text-center text-xs text-[var(--text-muted)]"
              data-testid="history-uploads-empty"
            >
              {formatEmptyText("uploads")}
            </p>
          ) : (
            <StickyTableContainer>
              <table
                className="w-full border-collapse text-left text-xs"
                data-testid="history-uploads-table"
              >
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                      {labels.colTime}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                      {labels.colActor}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                      {labels.colProdi}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                      {labels.colDocument}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                      {labels.colFile}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {uploads.map((item) => (
                    <tr key={item.historyId}>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums text-[var(--text-muted)]">
                        {formatDateTimeWib(item.waktu)}
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-[var(--text)]">{item.userNama}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {STRINGS_ID.roles[item.userRole]}
                        </p>
                      </td>
                      <td className="px-3 py-2 text-[var(--text)]">
                        {prodiNameMap.get(item.prodiId.toUpperCase()) ?? item.prodiId}
                      </td>
                      <td className="px-3 py-2 font-mono font-bold text-[var(--text)]">
                        {item.docId} ({item.kriteriaId})
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-[var(--text)]">
                          v{item.nomorVersi} — {item.namaBerkas}
                        </p>
                        <p className="font-mono text-[11px] text-[var(--text-muted)]">
                          {formatFileSize(item.ukuranByte)} &bull; {item.driveFileId}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </StickyTableContainer>
          )
        ) : verifications.length === 0 ? (
          <p
            className="py-4 text-center text-xs text-[var(--text-muted)]"
            data-testid="history-verifications-empty"
          >
            {formatEmptyText("verifications")}
          </p>
        ) : (
          <StickyTableContainer>
            <table
              className="w-full border-collapse text-left text-xs"
              data-testid="history-verifications-table"
            >
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                    {labels.colTime}
                  </th>
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                    {labels.colActor}
                  </th>
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                    {labels.colDocument}
                  </th>
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                    {labels.colSide}
                  </th>
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                    {labels.colDecision}
                  </th>
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                    {labels.colNote}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {verifications.map((item) => (
                  <tr key={item.historyId}>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums text-[var(--text-muted)]">
                      {formatDateTimeWib(item.waktu)}
                    </td>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-[var(--text)]">{item.userNama}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {STRINGS_ID.roles[item.userRole]}
                      </p>
                    </td>
                    <td className="px-3 py-2 font-mono font-bold text-[var(--text)]">
                      {item.docId} ({item.versionId})
                    </td>
                    <td className="px-3 py-2 font-semibold text-[var(--brand-700)]">
                      {item.sisi === "PIMPINAN"
                        ? "Pimpinan"
                        : item.sisi === "LPM"
                          ? "LPM"
                          : "Semua (Admin)"}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          item.keputusan === "SETUJU"
                            ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                            : item.keputusan === "TOLAK"
                              ? "bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
                              : "bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]"
                        }`}
                      >
                        {item.keputusan === "SETUJU"
                          ? "Setuju"
                          : item.keputusan === "TOLAK"
                            ? "Tolak (Revisi)"
                            : "Reset Admin"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{item.catatan || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </StickyTableContainer>
        )}
      </CardContent>
    </Card>
  );
}
