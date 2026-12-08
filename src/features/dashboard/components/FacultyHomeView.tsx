"use client";

import Link from "next/link";
import { ArrowRight, Bell, Building2, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { LiveRefreshBadge } from "@/components/ui/LiveRefreshBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useRole } from "@/features/auth/components/RoleContext";
import { hasSideAlreadyVoted } from "@/features/verification/rules";
import { isAuthenticatedUser } from "@/lib/authz/authorize";
import { useLiveRefresh } from "@/lib/hooks/useLiveRefresh";
import type { Doc, Prodi, Role, Stats, VerificationVote } from "@/lib/domain/types";
import { formatDateTimeWib, formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface FacultyHomeVerificationItem {
  doc: Doc;
  prodiNama: string;
  votes: readonly VerificationVote[];
}

export interface FacultyHomeViewProps {
  userRole: Role;
  prodiCards: ReadonlyArray<{ prodi: Prodi; stats: Stats }>;
  verificationItems: readonly FacultyHomeVerificationItem[];
}

export function FacultyHomeView({ userRole, prodiCards, verificationItems }: FacultyHomeViewProps) {
  const { user, refreshNotifications } = useRole();
  const liveRefresh = useLiveRefresh(isAuthenticatedUser(user), () => {
    void refreshNotifications();
  });
  const [filterMode, setFilterMode] = useState<"NEED_ACTION" | "ALL">("ALL");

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
  const visibleItems =
    filterMode === "NEED_ACTION" ? sortedItems.filter((item) => !item.isDone) : sortedItems;

  return (
    <div className="flex flex-col gap-5" data-testid="faculty-home-view">
      {/* Header Beranda Lintas Fakultas */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-100)] text-[var(--brand-900)]">
            <Building2 aria-hidden="true" className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[var(--text)] sm:text-xl">
              {STRINGS_ID.sidebarMenu.beranda} &amp; Antrean Verifikasi
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Pilih salah satu dari {formatInteger(prodiCards.length)} Program Studi di{" "}
              {STRINGS_ID.app.facultyName} atau periksa notifikasi dokumen yang memerlukan
              verifikasi.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LiveRefreshBadge state={liveRefresh} />
          <Link
            href="/verifikasi"
            data-testid="faculty-home-verifikasi-link"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--brand-900)] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[var(--brand-800)]"
          >
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
            <span>Buka Halaman {STRINGS_ID.verifikasiPage.heading}</span>
          </Link>
        </div>
      </section>

      {/* Grid Pilih 5 Program Studi */}
      <section aria-labelledby="faculty-prodi-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="faculty-prodi-heading" className="text-base font-bold text-[var(--text)]">
            {STRINGS_ID.shellPages.prodiIndexHeading}
          </h2>
          <Link
            href="/program-studi"
            className="text-xs font-semibold text-[var(--brand-700)] hover:underline"
          >
            Lihat Ringkasan Semua Prodi
          </Link>
        </div>

        <div
          data-testid="faculty-home-prodi-grid"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
        >
          {prodiCards.map(({ prodi, stats }) => {
            const uploadFraction = `${formatInteger(stats.terunggah)} / ${formatInteger(stats.kebutuhan)}`;
            const approveFraction = `${formatInteger(stats.disetujui)} / ${formatInteger(stats.kebutuhan)}`;

            return (
              <Card
                key={prodi.prodiId}
                data-testid={`faculty-prodi-card-${prodi.prodiId}`}
                className="flex flex-col justify-between"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-md bg-[var(--brand-900)] px-2 py-0.5 font-mono text-xs font-bold text-white">
                      {STRINGS_ID.shellPages.prodiCodePrefix} {prodi.kodeProdi}
                    </span>
                    {stats.menunggu > 0 ? (
                      <span className="inline-flex items-center rounded-full bg-[var(--status-pending-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--status-pending-fg)] tabular-nums">
                        {formatInteger(stats.menunggu)} Menunggu
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-[var(--status-approved-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--status-approved-fg)]">
                        Antrean Kosong
                      </span>
                    )}
                  </div>
                  <CardTitle className="mt-2.5 text-base">{prodi.nama}</CardTitle>
                  <CardDescription className="font-mono text-[11px]">
                    {prodi.instrumenId}
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex flex-col gap-3">
                  <div className="space-y-2">
                    <ProgressBar
                      variant="upload"
                      labelMode="full"
                      value={stats.progresUnggah}
                      fractionText={uploadFraction}
                      size="sm"
                    />
                    <ProgressBar
                      variant="approve"
                      labelMode="full"
                      value={stats.progresPersetujuan}
                      fractionText={approveFraction}
                      size="sm"
                    />
                  </div>

                  <Link
                    href={`/program-studi/${prodi.prodiId}`}
                    className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-900)] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[var(--brand-800)]"
                  >
                    <span>{STRINGS_ID.shellPages.prodiIndexOpenButton}</span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Panel Notifikasi Dokumen Perlu Diverifikasi */}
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
                Notifikasi Verifikasi Dokumen ({formatInteger(pendingCount)} Perlu Tindakan)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Dokumen yang perlu diverifikasi tampil terang; dokumen yang sudah selesai otomatis
                memudar.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setFilterMode("ALL")}
              aria-pressed={filterMode === "ALL"}
              className={`rounded-lg border px-3 py-1.5 font-semibold transition-colors ${
                filterMode === "ALL"
                  ? "border-[var(--brand-900)] bg-[var(--brand-900)] text-white"
                  : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"
              }`}
            >
              Semua ({formatInteger(sortedItems.length)})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("NEED_ACTION")}
              aria-pressed={filterMode === "NEED_ACTION"}
              className={`rounded-lg border px-3 py-1.5 font-semibold transition-colors ${
                filterMode === "NEED_ACTION"
                  ? "border-[var(--brand-900)] bg-[var(--brand-900)] text-white"
                  : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"
              }`}
            >
              Perlu Tindakan ({formatInteger(pendingCount)})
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
                      ? "border-[var(--border)]/60 bg-[var(--surface-subtle)]/40 opacity-55"
                      : "border-[var(--brand-700)]/30 bg-[var(--surface)] shadow-2xs"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[var(--brand-800)] dark:text-[#6ee7b7]">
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
                    className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-bold text-[var(--text)] transition-colors hover:border-[var(--brand-700)] hover:text-[var(--brand-800)]"
                  >
                    <span>{isDone ? "Lihat Detail" : "Periksa"}</span>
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
