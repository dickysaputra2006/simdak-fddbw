"use client";

import {
  Activity,
  CloudCheck,
  Database,
  Download,
  HardDriveDownload,
  KeyRound,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import type { SystemHealthSnapshot } from "@/features/settings/system-health";
import { ApiClientError, apiFetchJson } from "@/lib/api-client";
import { formatDateTimeWib } from "@/lib/format";

export interface AdminSystemHealthCardProps {
  initialHealth: SystemHealthSnapshot;
}

export function AdminSystemHealthCard({ initialHealth }: AdminSystemHealthCardProps) {
  const [health, setHealth] = useState<SystemHealthSnapshot>(initialHealth);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const handleRefreshHealth = async () => {
    if (refreshing) {
      return;
    }
    setRefreshing(true);
    setRefreshError(null);
    try {
      const data = await apiFetchJson<{ health?: SystemHealthSnapshot }>(
        "/api/admin/health?refresh=1",
        {
          cache: "no-store",
          fallbackError: "Gagal memeriksa status kesehatan sistem.",
        },
      );
      if (data.health) {
        setHealth(data.health);
      }
    } catch (err) {
      setRefreshError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat memeriksa kesehatan sistem.",
      );
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Card data-testid="admin-system-health-card">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Activity aria-hidden="true" className="h-4 w-4 text-[var(--brand-fg)]" />
              <span>Kesehatan Sistem &amp; Pemeliharaan</span>
            </CardTitle>
            <CardDescription>
              Pemantauan status koneksi Google Drive/Sheets, Token OAuth pemilik, basis data MySQL,
              dan pengingat pencadangan berkala. Diperiksa terakhir:{" "}
              <strong className="font-semibold text-[var(--text)]">
                {formatDateTimeWib(health.checkedAt)}
              </strong>
              .
            </CardDescription>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefreshHealth()}
            data-testid="btn-refresh-system-health"
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--text)] transition-colors hover:border-[var(--brand-700)] disabled:opacity-60"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>{refreshing ? "Memeriksa..." : "Cek Ulang Sekarang"}</span>
          </button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {refreshError ? (
          <p
            role="alert"
            data-testid="system-health-error"
            className="rounded-xl bg-[var(--status-revision-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--status-revision-fg)]"
          >
            {refreshError}
          </p>
        ) : null}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {/* 1. Koneksi Google Drive & Sheets */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold text-[var(--text)]">
                <CloudCheck aria-hidden="true" className="h-4 w-4 text-[var(--brand-fg)]" />
                <span>Koneksi Google Drive &amp; Sheets</span>
              </span>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  !health.google.configured
                    ? "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                    : health.google.ok
                      ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                      : "bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
                }`}
              >
                {!health.google.configured
                  ? "Mode Simulasi"
                  : health.google.ok
                    ? "Terhubung"
                    : "Bermasalah"}
              </span>
            </div>
            <p className="leading-relaxed text-[var(--text-muted)]">{health.google.message}</p>
          </div>

          {/* 2. Token OAuth Pemilik */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold text-[var(--text)]">
                <KeyRound aria-hidden="true" className="h-4 w-4 text-[var(--accent-500)]" />
                <span>Token OAuth Pemilik</span>
              </span>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  health.google.tokenExpired
                    ? "bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
                    : "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                }`}
              >
                {health.google.tokenExpired ? "Kedaluwarsa / Dicabut" : "Aktif"}
              </span>
            </div>
            {health.google.tokenExpired ? (
              <p className="leading-relaxed font-semibold text-[var(--status-revision-fg)]">
                Token akses layanan Google perlu dibuat ulang. Perbarui token autentikasi di
                Pengaturan Integrasi Google atau hubungi administrator server.
              </p>
            ) : (
              <p className="leading-relaxed text-[var(--text-muted)]">
                Pastikan status publikasi aplikasi OAuth di Google Cloud Console sudah{" "}
                <strong className="font-semibold text-[var(--text)]">aktif penuh (produksi)</strong>{" "}
                agar token tidak kedaluwarsa tiap 7 hari.
              </p>
            )}
          </div>

          {/* 3. Basis Data MySQL */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold text-[var(--text)]">
                <Database aria-hidden="true" className="h-4 w-4 text-[var(--brand-fg)]" />
                <span>Basis Data MySQL</span>
              </span>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  !health.mysql.ok
                    ? "bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
                    : health.mysql.configured
                      ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                      : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                }`}
              >
                {health.mysql.configured
                  ? health.mysql.ok
                    ? "Terhubung"
                    : "Bermasalah"
                  : health.mysql.ok
                    ? "Nonaktif (Simulasi)"
                    : "Belum Diatur"}
              </span>
            </div>
            <p
              className={
                health.mysql.configured || health.mysql.ok
                  ? "leading-relaxed text-[var(--text-muted)]"
                  : "leading-relaxed font-semibold text-[var(--status-revision-fg)]"
              }
            >
              {health.mysql.message}
            </p>
          </div>

          {/* 4. Pengingat Cadangan Data Berkala */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold text-[var(--text)]">
                <HardDriveDownload aria-hidden="true" className="h-4 w-4 text-[var(--brand-fg)]" />
                <span>Cadangan Data Berkala</span>
              </span>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  health.backup.overdue
                    ? "bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]"
                    : "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                }`}
              >
                {health.backup.overdue ? "Perlu Cadangan" : "Terjaga"}
              </span>
            </div>
            <p className="leading-relaxed text-[var(--text-muted)]">
              {health.backup.lastBackupAt
                ? `Cadangan terakhir diunduh pada ${formatDateTimeWib(health.backup.lastBackupAt)}.`
                : `Belum ada pencatatan unduhan cadangan JSON dalam sesi server ini. Disarankan mengunduh cadangan minimal setiap ${health.backup.reminderDays} hari.`}
            </p>
            <div className="mt-2">
              <a
                href="/api/admin/backup?download=1"
                download
                className="inline-flex items-center gap-1.5 font-bold text-[var(--brand-fg)] hover:underline"
              >
                <Download aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Unduh Cadangan JSON Sekarang</span>
              </a>
            </div>
          </div>
        </div>

        {health.google.tokenExpired ? (
          <div
            role="alert"
            data-testid="system-health-token-warning"
            className="flex items-start gap-2 rounded-xl border border-[var(--status-revision-dot)]/40 bg-[var(--status-revision-bg)] p-3 text-xs font-semibold text-[var(--status-revision-fg)]"
          >
            <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{health.google.message}</span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
