"use client";

import { History, RotateCcw, Search, ShieldCheck, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { STICKY_TH_CLASS, StickyTableContainer } from "@/components/ui/StickyTableContainer";
import type { Prodi, UploadHistoryEntry, VerificationHistoryEntry } from "@/lib/domain/types";
import { formatDateTimeWib, formatFileSize } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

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

  const [prodiFilter, setProdiFilter] = useState("ALL");
  const [userQuery, setUserQuery] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(false);

  const prodiNameMap = useMemo(() => {
    return new Map(prodiList.map((p) => [p.prodiId.toUpperCase(), p.nama]));
  }, [prodiList]);

  const labels = STRINGS_ID.pengaturanPage.historyPanel;

  const fetchFiltered = async (overrides?: {
    prodiId?: string;
    user?: string;
    from?: string;
    to?: string;
  }) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      const nextProdi = overrides?.prodiId ?? prodiFilter;
      const nextUser = overrides?.user ?? userQuery;
      const nextFrom = overrides?.from ?? fromDate;
      const nextTo = overrides?.to ?? toDate;

      if (nextProdi && nextProdi !== "ALL") params.set("prodiId", nextProdi);
      if (nextUser.trim()) params.set("user", nextUser.trim());
      if (nextFrom.trim()) params.set("from", nextFrom.trim());
      if (nextTo.trim()) params.set("to", nextTo.trim());

      const qs = params.toString();
      const suffix = qs ? `?${qs}` : "";

      const [uploadsRes, verifsRes] = await Promise.all([
        fetch(`/api/admin/history/uploads${suffix}`, { cache: "no-store" }),
        fetch(`/api/admin/history/verifications${suffix}`, { cache: "no-store" }),
      ]);

      if (uploadsRes.ok) {
        const uData = (await uploadsRes.json()) as { items?: UploadHistoryEntry[] };
        if (Array.isArray(uData.items)) {
          setUploads(uData.items);
        }
      }
      if (verifsRes.ok) {
        const vData = (await verifsRes.json()) as { items?: VerificationHistoryEntry[] };
        if (Array.isArray(vData.items)) {
          setVerifications(vData.items);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetFilters = () => {
    setProdiFilter("ALL");
    setUserQuery("");
    setFromDate("");
    setToDate("");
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
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <select
            aria-label={labels.filterProdi}
            data-testid="history-filter-prodi"
            value={prodiFilter}
            onChange={(e) => setProdiFilter(e.target.value)}
            className="min-h-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text)]"
          >
            <option value="ALL">{labels.filterProdi}</option>
            {prodiList.map((p) => (
              <option key={p.prodiId} value={p.prodiId}>
                {p.nama}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="search"
              aria-label={labels.filterUserPlaceholder}
              placeholder={labels.filterUserPlaceholder}
              data-testid="history-filter-user"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pr-3 pl-8 text-xs text-[var(--text)]"
            />
          </div>

          <input
            type="date"
            aria-label={labels.filterFrom}
            data-testid="history-filter-from"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="min-h-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text)]"
          />

          <input
            type="date"
            aria-label={labels.filterTo}
            data-testid="history-filter-to"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="min-h-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text)]"
          />

          <div className="flex items-center gap-2">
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

        {/* Konten Tab: Riwayat Upload */}
        {activeTab === "uploads" ? (
          uploads.length === 0 ? (
            <p
              className="py-4 text-center text-xs text-[var(--text-muted)]"
              data-testid="history-uploads-empty"
            >
              {labels.emptyUploads}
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
            {labels.emptyVerifications}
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
