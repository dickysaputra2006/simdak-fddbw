"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  FileCheck2,
  Layers,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { LiveRefreshBadge } from "@/components/ui/LiveRefreshBadge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { STICKY_TH_CLASS, StickyTableContainer } from "@/components/ui/StickyTableContainer";
import { useRole } from "@/features/auth/components/RoleContext";
import type { SystemHealthSnapshot } from "@/features/settings/system-health";
import { hasSideAlreadyVoted } from "@/features/verification/rules";
import { isAuthenticatedUser } from "@/lib/authz/authorize";
import { useLiveRefresh } from "@/lib/hooks/useLiveRefresh";
import type { Doc, Prodi, Role, Stats, VerificationVote } from "@/lib/domain/types";
import { formatDateTimeWib, formatInteger, formatPercent } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface FacultyHomeVerificationItem {
  doc: Doc;
  prodiNama: string;
  votes: readonly VerificationVote[];
}

export interface FacultyHomeViewProps {
  userRole: Role;
  facultyStats: Stats;
  prodiCards: ReadonlyArray<{ prodi: Prodi; stats: Stats }>;
  verificationItems: readonly FacultyHomeVerificationItem[];
  systemHealth?: SystemHealthSnapshot | null;
}

const QUICK_LIST_LIMIT = 5;

export function FacultyHomeView({
  userRole,
  facultyStats,
  prodiCards,
  verificationItems,
  systemHealth = null,
}: FacultyHomeViewProps) {
  const { user, refreshNotifications } = useRole();
  const liveRefresh = useLiveRefresh(isAuthenticatedUser(user), () => {
    void refreshNotifications();
  });
  const [filterMode, setFilterMode] = useState<"NEED_ACTION" | "ALL">(
    userRole === "SUPER_ADMIN" ? "ALL" : "NEED_ACTION",
  );

  const annotatedItems = verificationItems.map((item) => {
    const isApproved = item.doc.status === "DISETUJUI";
    const isSideDone =
      (userRole === "DEKAN" || userRole === "WADEK" || userRole === "LPM") &&
      hasSideAlreadyVoted(item.votes, userRole);
    const isDone = isApproved || isSideDone;
    return { ...item, isDone };
  });

  const sortedItems = [...annotatedItems].sort((a, b) => {
    if (a.isDone !== b.isDone) {
      return a.isDone ? 1 : -1;
    }
    return b.doc.diperbaruiPada.localeCompare(a.doc.diperbaruiPada);
  });

  const pendingCount = sortedItems.filter((item) => !item.isDone).length;
  const filteredItems =
    filterMode === "NEED_ACTION" ? sortedItems.filter((item) => !item.isDone) : sortedItems;
  const visibleItems = filteredItems.slice(0, QUICK_LIST_LIMIT);

  const isHealthNormal = systemHealth
    ? systemHealth.mysql.ok &&
      (!systemHealth.google.configured || (systemHealth.google.ok && !systemHealth.google.tokenExpired))
    : true;

  return (
    <div className="flex flex-col gap-5" data-testid="faculty-home-view">
      {/* Header Ringkas Beranda Lintas Fakultas */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-100)] text-[var(--brand-fg)]">
            <Building2 aria-hidden="true" className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[var(--text)] sm:text-xl">
              {STRINGS_ID.shellPages.berandaHeading}
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Ringkasan kesiapan akreditasi untuk {formatInteger(prodiCards.length)} Program Studi
              aktif di {STRINGS_ID.app.facultyName}.
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <LiveRefreshBadge state={liveRefresh} />
          <Link
            href="/verifikasi"
            data-testid="faculty-home-verifikasi-link"
            className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-900)] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[var(--brand-800)] sm:w-auto"
          >
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
            <span>Buka Halaman {STRINGS_ID.verifikasiPage.heading}</span>
          </Link>
        </div>
      </section>

      {/* Blok 1: Strip KPI Fakultas (1 baris, 4 metrik dari calculateStats) */}
      <section
        aria-label="Indikator Utama Kesiapan Fakultas"
        data-testid="faculty-kpi-strip"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-semibold">Total Kebutuhan</span>
            <Layers aria-hidden="true" className="h-4 w-4 text-[var(--brand-fg)]" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-[var(--text)] tabular-nums">
            {formatInteger(facultyStats.kebutuhan)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">butir bukti akreditasi</p>
        </article>

        <article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-semibold">Terunggah</span>
            <Upload aria-hidden="true" className="h-4 w-4 text-[var(--brand-fg)]" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-[var(--brand-fg)] tabular-nums">
            {formatPercent(facultyStats.progresUnggah)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
            {formatInteger(facultyStats.terunggah)} dari {formatInteger(facultyStats.kebutuhan)}{" "}
            dokumen
          </p>
        </article>

        <article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-semibold">Disetujui</span>
            <FileCheck2 aria-hidden="true" className="h-4 w-4 text-[var(--status-approved-fg)]" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-[var(--status-approved-fg)] tabular-nums">
            {formatPercent(facultyStats.progresPersetujuan)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
            {formatInteger(facultyStats.disetujui)} dokumen disetujui
          </p>
        </article>

        <Link
          href="/verifikasi"
          data-testid="faculty-kpi-pending-link"
          className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xs transition-colors hover:border-[var(--brand-700)]"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-semibold">Menunggu Verifikasi</span>
            <Clock aria-hidden="true" className="h-4 w-4 text-[var(--status-pending-fg)]" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-[var(--status-pending-fg)] tabular-nums">
            {formatInteger(facultyStats.menunggu)}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-fg)] group-hover:underline">
            <span>Buka antrean verifikasi</span>
            <ArrowRight aria-hidden="true" className="h-3 w-3" />
          </p>
        </Link>
      </section>

      {/* Blok 2: Tabel Ringkas Kesiapan per Prodi (1 kartu berisi seluruh Prodi aktif) */}
      <Card data-testid="faculty-prodi-summary-table">
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 aria-hidden="true" className="h-4 w-4 text-[var(--brand-fg)]" />
              <span>Kesiapan Dokumen per Program Studi</span>
            </CardTitle>
            <CardDescription>
              Perbandingan progres unggahan, persetujuan, dan antrean verifikasi di{" "}
              {formatInteger(prodiCards.length)} Program Studi.
            </CardDescription>
          </div>
          <Link
            href="/program-studi"
            className="text-xs font-semibold text-[var(--brand-fg)] hover:underline"
          >
            Buka Galeri Program Studi →
          </Link>
        </CardHeader>
        <CardContent>
          <StickyTableContainer>
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                    Program Studi
                  </th>
                  <th
                    scope="col"
                    className={`${STICKY_TH_CLASS} px-3 py-2.5 text-right font-semibold`}
                  >
                    Unggah
                  </th>
                  <th
                    scope="col"
                    className={`${STICKY_TH_CLASS} px-3 py-2.5 text-right font-semibold`}
                  >
                    Disetujui
                  </th>
                  <th
                    scope="col"
                    className={`${STICKY_TH_CLASS} px-3 py-2.5 text-right font-semibold`}
                  >
                    Menunggu
                  </th>
                  <th
                    scope="col"
                    className={`${STICKY_TH_CLASS} px-3 py-2.5 text-right font-semibold`}
                  >
                    Revisi
                  </th>
                  <th
                    scope="col"
                    className={`${STICKY_TH_CLASS} px-3 py-2.5 text-right font-semibold`}
                  >
                    Tindakan
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {prodiCards.map(({ prodi, stats }) => (
                  <tr
                    key={prodi.prodiId}
                    data-testid={`faculty-prodi-row-${prodi.prodiId}`}
                    className="hover:bg-[var(--surface-subtle)]/50"
                  >
                    <th scope="row" className="px-3 py-2.5 font-semibold text-[var(--text)]">
                      <span className="mr-2 inline-flex rounded bg-[var(--brand-900)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        {prodi.kodeProdi}
                      </span>
                      <span>{prodi.nama}</span>
                    </th>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[var(--text)]">
                      <span className="font-bold">{formatPercent(stats.progresUnggah)}</span>{" "}
                      <span className="text-[var(--text-muted)]">
                        ({formatInteger(stats.terunggah)}/{formatInteger(stats.kebutuhan)})
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[var(--status-approved-fg)]">
                      <span className="font-bold">{formatPercent(stats.progresPersetujuan)}</span>{" "}
                      <span className="text-[var(--text-muted)]">
                        ({formatInteger(stats.disetujui)})
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-[var(--status-pending-fg)]">
                      {formatInteger(stats.menunggu)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-[var(--status-revision-fg)]">
                      {formatInteger(stats.revisi)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Link
                        href={`/program-studi/${prodi.prodiId}`}
                        data-testid={`faculty-open-prodi-${prodi.prodiId}`}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-bold text-[var(--brand-fg)] transition-colors hover:border-[var(--brand-700)] hover:bg-[var(--brand-100)]/40"
                      >
                        <span>Buka</span>
                        <ArrowRight aria-hidden="true" className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </StickyTableContainer>
        </CardContent>
      </Card>

      {/* Blok 3: Aksi Cepat sesuai Peran (Super Admin: Kesehatan Sistem + Aktivitas; Pimpinan/LPM: Antrean Verifikasi) */}
      {userRole === "SUPER_ADMIN" && systemHealth ? (
        <section
          aria-label="Ringkasan Kesehatan Sistem"
          data-testid="faculty-system-health-strip"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 text-xs shadow-2xs"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5 font-bold text-[var(--text)]">
              <Activity aria-hidden="true" className="h-4 w-4 text-[var(--brand-fg)]" />
              <span>Status Kesehatan Sistem:</span>
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isHealthNormal
                  ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                  : "bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
              }`}
            >
              {isHealthNormal ? "Normal" : "Perlu Perhatian"}
            </span>
            <span className="text-[var(--text-muted)]">
              MySQL:{" "}
              <strong className="font-semibold text-[var(--text)]">
                {systemHealth.mysql.configured
                  ? systemHealth.mysql.ok
                    ? "Terhubung"
                    : "Bermasalah"
                  : systemHealth.mysql.ok
                    ? "Simulasi"
                    : "Belum Diatur"}
              </strong>{" "}
              · Google:{" "}
              <strong className="font-semibold text-[var(--text)]">
                {!systemHealth.google.configured
                  ? "Simulasi"
                  : systemHealth.google.ok && !systemHealth.google.tokenExpired
                    ? "Terhubung"
                    : "Perlu Perhatian"}
              </strong>
            </span>
          </div>
          <Link
            href="/pengaturan"
            className="inline-flex min-h-9 items-center gap-1 font-bold text-[var(--brand-fg)] hover:underline"
          >
            <span>Buka Pengaturan Sistem</span>
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </section>
      ) : null}

      <section
        aria-labelledby="faculty-notif-heading"
        data-testid="faculty-verification-notifications"
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xs"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]">
              <Bell aria-hidden="true" className="h-4 w-4" />
            </div>
            <div>
              <h2 id="faculty-notif-heading" className="text-sm font-bold text-[var(--text)]">
                {userRole === "SUPER_ADMIN"
                  ? `Aktivitas & Notifikasi Terbaru (${formatInteger(pendingCount)} Perlu Verifikasi)`
                  : `Antrean Verifikasi Terbaru (${formatInteger(pendingCount)} Perlu Tindakan Anda)`}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Menampilkan maksimal {formatInteger(QUICK_LIST_LIMIT)} dokumen terbaru. Lihat daftar
                lengkap pada halaman Verifikasi Dokumen.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setFilterMode("NEED_ACTION")}
              aria-pressed={filterMode === "NEED_ACTION"}
              className={`min-h-9 rounded-lg border px-3 py-1.5 font-semibold transition-colors ${
                filterMode === "NEED_ACTION"
                  ? "border-[var(--brand-900)] bg-[var(--brand-900)] text-white"
                  : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"
              }`}
            >
              Perlu Tindakan ({formatInteger(pendingCount)})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("ALL")}
              aria-pressed={filterMode === "ALL"}
              className={`min-h-9 rounded-lg border px-3 py-1.5 font-semibold transition-colors ${
                filterMode === "ALL"
                  ? "border-[var(--brand-900)] bg-[var(--brand-900)] text-white"
                  : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"
              }`}
            >
              Semua ({formatInteger(sortedItems.length)})
            </button>
          </div>
        </div>

        {visibleItems.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-muted)]">
            Tidak ada dokumen yang menunggu verifikasi saat ini.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {visibleItems.map(({ doc, prodiNama, votes, isDone }) => {
              const pimpinanVote = votes.find((v) => v.sisi === "PIMPINAN");
              const lpmVote = votes.find((v) => v.sisi === "LPM");

              return (
                <li
                  key={doc.docId}
                  data-testid={`faculty-notif-item-${doc.docId}`}
                  data-done={isDone ? "true" : "false"}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs transition-opacity ${
                    isDone
                      ? "border-[var(--border)]/60 bg-[var(--surface-subtle)]/40 opacity-65"
                      : "border-[var(--brand-700)]/30 bg-[var(--surface)] shadow-2xs"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[var(--brand-fg)]">
                        {doc.docId}
                      </span>
                      <span className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text)]">
                        {prodiNama}
                      </span>
                      <StatusBadge status={doc.status} />
                      {isDone ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-approved-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--status-approved-fg)]">
                          <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
                          <span>Selesai Diverifikasi</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-pending-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--status-pending-fg)]">
                          <Clock aria-hidden="true" className="h-3 w-3" />
                          <span>Perlu Verifikasi</span>
                        </span>
                      )}
                    </div>

                    <p className="font-semibold text-[var(--text)]">{doc.namaDokumen}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Diperbarui: {formatDateTimeWib(doc.diperbaruiPada)}
                    </p>

                    {userRole === "SUPER_ADMIN" && doc.status === "MENUNGGU_VERIFIKASI" ? (
                      <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Pimpinan:{" "}
                        {pimpinanVote
                          ? `ACC (${pimpinanVote.userNama})`
                          : STRINGS_ID.documentTable.superAdminVotePending}{" "}
                        &bull; LPM:{" "}
                        {lpmVote
                          ? `ACC (${lpmVote.userNama})`
                          : STRINGS_ID.documentTable.superAdminVotePending}
                      </p>
                    ) : null}
                  </div>

                  <Link
                    href={`/dokumen/${doc.docId}`}
                    className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-bold text-[var(--text)] transition-colors hover:border-[var(--brand-700)] hover:text-[var(--brand-fg)]"
                  >
                    <span>{isDone ? "Detail" : "Periksa"}</span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
