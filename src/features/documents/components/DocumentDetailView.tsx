"use client";

import {
  ArrowLeft,
  BookOpen,
  Building2,
  Check,
  CircleCheck,
  Clock,
  Copy,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Upload,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type KeyboardEvent, useCallback, useId, useState } from "react";
import { NativeDialog } from "@/components/ui/NativeDialog";
import { NoteDialog } from "@/features/documents/components/NoteDialog";
import { PreviewDialog } from "@/features/documents/components/PreviewDialog";
import { UploadDialog } from "@/features/documents/components/UploadDialog";
import { VerifyDialog } from "@/features/verification/components/VerifyDialog";
import { VersionTimeline } from "@/features/documents/components/VersionTimeline";
import { NotesThread } from "@/features/documents/components/NotesThread";
import { useRole } from "@/features/auth/components/RoleContext";
import { LiveRefreshBadge } from "@/components/ui/LiveRefreshBadge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ApiClientError, apiFetchJson } from "@/lib/api-client";
import { canPerform, isAuthenticatedUser } from "@/lib/authz/authorize";
import { getVerificationSideForRole, hasSideAlreadyVoted } from "@/features/verification/rules";
import type { DocDetail, StatusAction, VerificationSide } from "@/lib/domain/types";
import { formatDateTimeWib, formatFileSize, getFileTypeLabel } from "@/lib/format";
import { useLiveRefresh } from "@/lib/hooks/useLiveRefresh";
import { useTransientStatus } from "@/lib/hooks/useTransientStatus";
import { STRINGS_ID } from "@/lib/strings.id";

export interface DocumentDetailViewProps {
  initialDetail: DocDetail;
}

type DetailTabKey = "informasi" | "riwayat" | "catatan";
type AdminActionKind = "reset-verification" | "delete-file" | "delete-document";

export function DocumentDetailView({ initialDetail }: DocumentDetailViewProps) {
  const router = useRouter();
  const { user, refreshNotifications } = useRole();
  const liveRefresh = useLiveRefresh(isAuthenticatedUser(user), () => {
    void refreshNotifications();
  });
  const [detail, setDetail] = useState<DocDetail>(initialDetail);
  const [appliedDetail, setAppliedDetail] = useState<DocDetail>(initialDetail);
  const [activeTab, setActiveTab] = useState<DetailTabKey>("informasi");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyAction, setVerifyAction] = useState<StatusAction>("APPROVE");
  const [noteOpen, setNoteOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewVersionNumber, setPreviewVersionNumber] = useState<number | null>(null);
  const [copiedDocId, setCopiedDocId] = useState(false);
  const { message: successBanner, showStatus: showSuccessBanner } = useTransientStatus();

  const adminTitleId = useId();
  const adminReasonId = useId();
  const [adminAction, setAdminAction] = useState<AdminActionKind | null>(null);
  const [adminReason, setAdminReason] = useState("");
  const [resetSide, setResetSide] = useState<VerificationSide | "SEMUA">("SEMUA");
  const [adminSubmitting, setAdminSubmitting] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  // Data baru dari server ditahan selama ada jendela terbuka, supaya tindakan yang sedang diisi
  // tetap mengenai versi yang dilihat pengguna.
  const dialogOpen = uploadOpen || verifyOpen || noteOpen || previewOpen || adminAction !== null;
  if (!dialogOpen && initialDetail !== appliedDetail) {
    setAppliedDetail(initialDetail);
    if (initialDetail.doc.rowVersion >= detail.doc.rowVersion) {
      setDetail(initialDetail);
    }
  }

  const closeAdminDialog = useCallback(() => {
    setAdminAction(null);
    setAdminReason("");
    setResetSide("SEMUA");
    setAdminError(null);
    setAdminSubmitting(false);
  }, []);

  const { doc, prodi, kriteria, subkriteria, versions, notes, verifications = [] } = detail;
  const latestVersion = versions[versions.length - 1] ?? null;
  const isSuperAdmin = user.role === "SUPER_ADMIN";

  const canPreview = canPerform(user, "PREVIEW_FILE", {
    prodiId: doc.prodiId,
    docStatus: doc.status,
  });

  const canUpload = canPerform(
    user,
    doc.status === "BELUM_DIUNGGAH" ? "UPLOAD_INITIAL_DOCUMENT" : "UPLOAD_NEW_VERSION",
    {
      prodiId: doc.prodiId,
      docStatus: doc.status,
    },
  );

  const canAddOrReplyNote =
    canPerform(user, "ADD_NOTE", { prodiId: doc.prodiId, docStatus: doc.status }) ||
    canPerform(user, "REPLY_REVISION_NOTE", { prodiId: doc.prodiId, docStatus: doc.status });

  const canVerify = canPerform(user, "VERIFY_DOCUMENT", {
    prodiId: doc.prodiId,
    docStatus: doc.status,
  });

  const mySide = getVerificationSideForRole(user.role);
  const hasMySideVoted =
    doc.status === "MENUNGGU_VERIFIKASI" && hasSideAlreadyVoted(verifications, user.role);

  const canDeleteOrReset = canPerform(user, "DELETE_DOCUMENT_OR_VERIFICATION", {
    prodiId: doc.prodiId,
    docStatus: doc.status,
  });

  const handleAdminConfirm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!adminAction || adminSubmitting) {
      return;
    }
    setAdminSubmitting(true);
    setAdminError(null);

    try {
      const reason = adminReason.trim() || undefined;
      if (adminAction === "reset-verification") {
        const data = await apiFetchJson<{ detail?: DocDetail }>(
          `/api/documents/${doc.docId}/verification`,
          {
            method: "DELETE",
            body: JSON.stringify({ reason, side: resetSide === "SEMUA" ? undefined : resetSide }),
            fallbackError: "Gagal mereset status verifikasi.",
          },
        );
        if (!data.detail) {
          setAdminError("Gagal mereset status verifikasi.");
          setAdminSubmitting(false);
          return;
        }
        setDetail(data.detail);
        router.refresh();
        closeAdminDialog();
        showSuccessBanner("Status verifikasi berhasil diatur ulang.");
        return;
      }

      const mode = adminAction === "delete-document" ? "document" : "file";
      const data = await apiFetchJson<{
        deleted?: boolean;
        detail?: DocDetail | null;
      }>(`/api/documents/${doc.docId}`, {
        method: "DELETE",
        body: JSON.stringify({ mode, reason, expectedRowVersion: doc.rowVersion }),
        fallbackError: "Gagal menghapus berkas atau dokumen.",
      });
      if (!data.deleted) {
        setAdminError("Gagal menghapus berkas atau dokumen.");
        setAdminSubmitting(false);
        return;
      }

      const listHref = `/dokumen?prodiId=${encodeURIComponent(doc.prodiId)}`;
      closeAdminDialog();
      if (mode === "document") {
        router.push(listHref);
        router.refresh();
        return;
      }
      if (data.detail) {
        setDetail(data.detail);
      }
      showSuccessBanner("Berkas versi terkini berhasil dihapus.");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        router.refresh();
      }
      setAdminError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat memproses tindakan admin.",
      );
      setAdminSubmitting(false);
    }
  };

  const versionDisplay = latestVersion
    ? `v${latestVersion.nomorVersi} (${formatDateTimeWib(latestVersion.diunggahPada)})`
    : STRINGS_ID.documentDetail.noVersionYet;

  const uploaderDisplay = latestVersion?.diunggahOleh ?? STRINGS_ID.documentDetail.noUploaderYet;

  const latestFileType = latestVersion
    ? getFileTypeLabel(latestVersion.mimeType, latestVersion.namaBerkas)
    : null;

  const fileSizeDisplay = latestVersion
    ? latestFileType
      ? `${formatFileSize(latestVersion.ukuranByte)} (${latestFileType})`
      : formatFileSize(latestVersion.ukuranByte)
    : STRINGS_ID.documentDetail.noSizeYet;

  const descriptionDisplay = doc.deskripsi || STRINGS_ID.documentDetail.noDescriptionYet;

  const metadataRows = [
    {
      key: "prodi",
      icon: Building2,
      label: STRINGS_ID.documentDetail.metaProdi,
      value: prodi.nama,
    },
    {
      key: "kriteria",
      icon: BookOpen,
      label: STRINGS_ID.documentDetail.metaCriterion,
      value: `${kriteria.kriteriaId} – ${kriteria.nama}`,
    },
    {
      key: "subkriteria",
      icon: Layers,
      label: STRINGS_ID.documentDetail.metaSubcriterion,
      value: `${subkriteria.subkriteriaId} ${subkriteria.nama}`,
    },
    {
      key: "versi",
      icon: FileText,
      label: STRINGS_ID.documentDetail.metaVersion,
      value: versionDisplay,
    },
    {
      key: "pengunggah",
      icon: User,
      label: STRINGS_ID.documentDetail.metaUploader,
      value: uploaderDisplay,
    },
    {
      key: "ukuran",
      icon: FileSpreadsheet,
      label: STRINGS_ID.documentDetail.metaFileSize,
      value: fileSizeDisplay,
    },
    {
      key: "deskripsi",
      icon: FileText,
      label: STRINGS_ID.documentDetail.metaDescription,
      value: descriptionDisplay,
    },
  ];

  const openVerify = (action: StatusAction) => {
    setVerifyAction(action);
    setVerifyOpen(true);
  };

  const detailTabKeys: readonly DetailTabKey[] = ["informasi", "riwayat", "catatan"];

  const handleDetailTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % detailTabKeys.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + detailTabKeys.length) % detailTabKeys.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = detailTabKeys.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextKey = detailTabKeys[nextIndex];
      if (nextKey) {
        setActiveTab(nextKey);
        const btn = document.getElementById(`detail-tab-${nextKey}`);
        btn?.focus();
      }
    }
  };

  return (
    <div data-testid="document-detail-view" className="mx-auto flex w-full flex-col gap-4">
      {/* Header rincian dokumen akreditasi */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <Link
            href={`/dokumen?prodiId=${encodeURIComponent(doc.prodiId)}`}
            aria-label={STRINGS_ID.documentDetail.backButtonLabel}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
          >
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </Link>
          <h1 className="text-base font-bold text-[var(--text)] sm:text-lg">
            {STRINGS_ID.documentDetail.headerTitle}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(doc.docId);
            setCopiedDocId(true);
            window.setTimeout(() => setCopiedDocId(false), 1800);
          }}
          aria-label={STRINGS_ID.documentDetail.moreOptionsLabel}
          data-testid="btn-copy-doc-id"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:border-[var(--brand-700)] hover:text-[var(--text)]"
        >
          {copiedDocId ? (
            <>
              <Check aria-hidden="true" className="h-4 w-4 text-[var(--status-approved-fg)]" />
              <span className="text-[var(--status-approved-fg)]">
                {STRINGS_ID.documentDetail.copiedCodeLabel}
              </span>
            </>
          ) : (
            <>
              <Copy aria-hidden="true" className="h-4 w-4" />
              <span className="hidden sm:inline">{doc.docId}</span>
            </>
          )}
        </button>
      </div>

      <div className="flex justify-end empty:hidden">
        <LiveRefreshBadge state={liveRefresh} />
      </div>

      {successBanner ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="detail-success-banner"
          className="flex items-center gap-2 rounded-xl border border-[var(--status-approved-dot)]/35 bg-[var(--status-approved-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--status-approved-fg)] shadow-2xs"
        >
          <CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>{successBanner}</span>
        </div>
      ) : null}

      {/* Kartu Utama Detail Dokumen */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
        {/* Bagian atas: Badge tipe berkas + Kode + Nama Dokumen + Pill Status */}
        <div className="flex items-start gap-4">
          <div
            aria-hidden="true"
            className={`flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-xl border-2 shadow-2xs ${
              latestFileType === "PDF"
                ? "border-[var(--status-revision-dot)] bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
                : latestFileType
                  ? "border-[var(--brand-700)] bg-[var(--brand-100)] text-[var(--brand-fg)]"
                  : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"
            }`}
          >
            <span className="text-xs font-extrabold tracking-tight">
              {latestFileType ?? STRINGS_ID.documentDetail.noSizeYet}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <p
              data-testid="detail-doc-id"
              className="text-sm font-extrabold tracking-tight text-[var(--text)] sm:text-base"
            >
              {doc.docId}
            </p>
            <h2
              data-testid="detail-doc-name"
              className="mt-0.5 text-base font-bold leading-snug text-[var(--text)] sm:text-lg"
            >
              {doc.namaDokumen}
            </h2>
            <div className="mt-2">
              <StatusBadge status={doc.status} />
            </div>
          </div>
        </div>

        {/* Status Verifikasi Dua Sisi (Pimpinan Fakultas & LPM) */}
        <div
          data-testid="two-sided-verification-panel"
          className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/40 p-3.5"
        >
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-[var(--text)]">
            <ShieldCheck aria-hidden="true" className="h-4 w-4 text-[var(--brand-fg)]" />
            <span>{STRINGS_ID.documentDetail.twoSidedHeading}</span>
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(
              [
                {
                  side: "PIMPINAN" as VerificationSide,
                  label: STRINGS_ID.documentDetail.sidePimpinanLabel,
                },
                { side: "LPM" as VerificationSide, label: STRINGS_ID.documentDetail.sideLpmLabel },
              ] as const
            ).map(({ side, label }) => {
              const vote = verifications.find((v) => v.sisi === side);
              const badgeClass =
                vote?.keputusan === "SETUJU"
                  ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                  : vote?.keputusan === "TOLAK"
                    ? "bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
                    : "bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]";
              const badgeLabel =
                vote?.keputusan === "SETUJU"
                  ? STRINGS_ID.documentDetail.voteApprovedBadge
                  : vote?.keputusan === "TOLAK"
                    ? STRINGS_ID.documentDetail.voteRejectedBadge
                    : STRINGS_ID.documentDetail.voteWaitingBadge;

              return (
                <div
                  key={side}
                  data-testid={`vote-card-${side}`}
                  className="flex flex-col justify-between gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs"
                >
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                    <span className="font-semibold text-[var(--text)]">{label}</span>
                    <span
                      className={`inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${badgeClass}`}
                    >
                      {vote ? (
                        vote.keputusan === "SETUJU" ? (
                          <CircleCheck aria-hidden="true" className="h-3 w-3" />
                        ) : (
                          <RotateCcw aria-hidden="true" className="h-3 w-3" />
                        )
                      ) : (
                        <Clock aria-hidden="true" className="h-3 w-3" />
                      )}
                      <span>{badgeLabel}</span>
                    </span>
                  </div>
                  {vote ? (
                    <div className="text-[11px] text-[var(--text-muted)]">
                      <p className="font-medium text-[var(--text)]">
                        {isSuperAdmin ? `${vote.userNama} • ` : ""}
                        {formatDateTimeWib(vote.diperbaruiPada)}
                      </p>
                      {vote.catatan ? (
                        <p className="mt-0.5 italic">&ldquo;{vote.catatan}&rdquo;</p>
                      ) : null}
                    </div>
                  ) : doc.status === "BELUM_DIUNGGAH" ? (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {STRINGS_ID.documentDetail.noVersionYet}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* 3 Tab: Informasi · Riwayat · Catatan LPM */}
        <div
          role="tablist"
          aria-label={STRINGS_ID.documentDetail.headerTitle}
          className="mt-5 flex border-b border-[var(--border)]"
        >
          {(
            [
              { key: "informasi", label: STRINGS_ID.documentDetail.tabInfo },
              {
                key: "riwayat",
                label: `${STRINGS_ID.documentDetail.tabHistory} (${versions.length})`,
              },
              {
                key: "catatan",
                label: `${STRINGS_ID.documentDetail.tabNotes} (${notes.length})`,
              },
            ] as const
          ).map((tab, idx) => {
            const isSelected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                id={`detail-tab-${tab.key}`}
                type="button"
                role="tab"
                tabIndex={isSelected ? 0 : -1}
                aria-selected={isSelected}
                aria-controls={`detail-tabpanel-${tab.key}`}
                onClick={() => setActiveTab(tab.key)}
                onKeyDown={(e) => handleDetailTabKeyDown(e, idx)}
                className={`relative min-h-11 flex-1 py-2.5 text-center text-xs transition-colors sm:text-sm ${
                  isSelected
                    ? "font-bold text-[var(--brand-fg)]"
                    : "font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                <span>{tab.label}</span>
                {isSelected ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-[var(--brand-700)]"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Isi tab informasi metadata dokumen */}
        {activeTab === "informasi" ? (
          <div
            id="detail-tabpanel-informasi"
            role="tabpanel"
            aria-labelledby="detail-tab-informasi"
            className="mt-4"
          >
            <dl className="divide-y divide-[var(--border)]/60 text-xs sm:text-sm">
              {metadataRows.map((row) => {
                const Icon = row.icon;
                return (
                  <div
                    key={row.key}
                    data-meta-row={row.key}
                    className="grid grid-cols-[132px_12px_1fr] items-start gap-1.5 py-2.5 sm:grid-cols-[160px_16px_1fr]"
                  >
                    <dt className="flex items-center gap-2 font-medium text-[var(--text-muted)]">
                      <Icon
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-[var(--brand-fg)]"
                      />
                      <span>{row.label}</span>
                    </dt>
                    <span aria-hidden="true" className="font-semibold text-[var(--text-muted)]">
                      :
                    </span>
                    <dd className="min-w-0 font-semibold leading-relaxed text-[var(--text)] break-words">
                      {row.value}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ) : null}

        {/* Isi Tab 2: Riwayat Versi */}
        {activeTab === "riwayat" ? (
          <div
            id="detail-tabpanel-riwayat"
            role="tabpanel"
            aria-labelledby="detail-tab-riwayat"
            className="mt-4"
          >
            <VersionTimeline
              versions={versions}
              currentVersionId={doc.currentVersionId}
              onPreviewVersion={(verNum) => {
                setPreviewVersionNumber(verNum);
                setPreviewOpen(true);
              }}
            />
          </div>
        ) : null}

        {/* Isi Tab 3: Catatan LPM */}
        {activeTab === "catatan" ? (
          <div
            id="detail-tabpanel-catatan"
            role="tabpanel"
            aria-labelledby="detail-tab-catatan"
            className="mt-4"
          >
            <NotesThread notes={notes} />
          </div>
        ) : null}

        {/* Deretan tombol aksi sesuai hak akses peran */}
        <div
          data-testid="detail-action-buttons"
          className="mt-6 flex flex-col gap-2.5 border-t border-[var(--border)] pt-5"
        >
          {/* Tombol 1: Pratinjau Dokumen (Hijau Solid, Ikon Eye — Semua Role) */}
          {canPreview ? (
            <button
              type="button"
              disabled={!latestVersion}
              data-testid="btn-preview-doc"
              onClick={() => {
                setPreviewVersionNumber(null);
                setPreviewOpen(true);
              }}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-900)] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[var(--brand-800)] disabled:opacity-50 sm:text-sm"
            >
              <Eye aria-hidden="true" className="h-4 w-4" />
              <span>{STRINGS_ID.documentDetail.btnPreview}</span>
            </button>
          ) : null}

          {/* Tombol 2: Unggah Versi Baru / Unggah Pertama (Outline Hijau — Hanya Operator) */}
          {canUpload ? (
            <button
              type="button"
              data-testid="btn-upload-version"
              onClick={() => setUploadOpen(true)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-[var(--brand-700)] bg-[var(--surface)] px-4 py-2.5 text-xs font-bold text-[var(--brand-fg)] transition-colors hover:bg-[var(--brand-100)]/40 sm:text-sm"
            >
              <Upload aria-hidden="true" className="h-4 w-4" />
              <span>
                {doc.status === "BELUM_DIUNGGAH"
                  ? STRINGS_ID.documentDetail.btnUploadInitial
                  : STRINGS_ID.documentDetail.btnUploadNewVersion}
              </span>
            </button>
          ) : null}

          {/* Tombol Keputusan Dekan: Setujui & Minta Revisi saat MENUNGGU_VERIFIKASI */}
          {canVerify && doc.status === "MENUNGGU_VERIFIKASI" ? (
            <div className="space-y-2.5">
              {hasMySideVoted ? (
                <div
                  data-testid="side-already-voted-badge"
                  className="flex items-start gap-2 rounded-xl border border-[var(--status-approved-dot)]/30 bg-[var(--status-approved-bg)]/50 px-3.5 py-2.5 text-xs text-[var(--status-approved-fg)]"
                >
                  <CircleCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-bold">
                      {mySide === "PIMPINAN"
                        ? STRINGS_ID.documentDetail.sideAlreadyVotedPimpinan
                        : STRINGS_ID.documentDetail.sideAlreadyVotedLpm}
                    </p>
                    <p className="mt-0.5 text-[11px] opacity-90">
                      {STRINGS_ID.documentDetail.sideAlreadyVotedHint}
                    </p>
                  </div>
                </div>
              ) : null}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={hasMySideVoted}
                  data-testid="btn-approve-doc"
                  onClick={() => openVerify("APPROVE")}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-700)] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[var(--brand-800)] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                >
                  <CircleCheck aria-hidden="true" className="h-4 w-4" />
                  <span>{STRINGS_ID.documentDetail.btnApprove}</span>
                </button>

                <button
                  type="button"
                  disabled={hasMySideVoted}
                  data-testid="btn-request-revision"
                  onClick={() => openVerify("REQUEST_REVISION")}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-[var(--status-revision-dot)] bg-[var(--status-revision-bg)] px-4 py-2.5 text-xs font-bold text-[var(--status-revision-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                >
                  <RotateCcw aria-hidden="true" className="h-4 w-4" />
                  <span>{STRINGS_ID.documentDetail.btnRequestRevision}</span>
                </button>
              </div>
            </div>
          ) : null}

          {/* Tombol 3: Tambah Catatan (Sejajar selebar kartu detail di PC/Laptop & HP) */}
          {canAddOrReplyNote ? (
            <button
              type="button"
              data-testid="btn-add-note"
              onClick={() => setNoteOpen(true)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-6 py-3 text-xs font-bold text-[var(--text)] transition-colors hover:bg-[var(--border)] sm:min-h-12 sm:text-sm"
            >
              <Pencil aria-hidden="true" className="h-4 w-4" />
              <span>{STRINGS_ID.documentDetail.btnAddNote}</span>
            </button>
          ) : null}

          {/* Panel Tindakan Super Admin: Reset Verifikasi, Hapus Berkas, Hapus Dokumen */}
          {canDeleteOrReset ? (
            <div
              data-testid="admin-detail-actions"
              className="mt-2 rounded-xl border border-[var(--status-revision-dot)]/30 bg-[var(--status-revision-bg)]/35 p-3.5"
            >
              <p className="mb-2.5 text-xs font-bold text-[var(--status-revision-fg)]">
                {STRINGS_ID.documentDetail.adminActionsHeading}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={doc.status === "BELUM_DIUNGGAH"}
                  data-testid="btn-admin-reset-verification"
                  onClick={() => setAdminAction("reset-verification")}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--status-revision-dot)] disabled:opacity-50"
                >
                  <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{STRINGS_ID.documentDetail.btnAdminResetVerification}</span>
                </button>
                <button
                  type="button"
                  disabled={versions.length === 0}
                  data-testid="btn-admin-delete-file"
                  onClick={() => setAdminAction("delete-file")}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--status-revision-dot)]/50 bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--status-revision-fg)] hover:bg-[var(--status-revision-bg)] disabled:opacity-50"
                >
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{STRINGS_ID.documentDetail.btnAdminDeleteFile}</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-admin-delete-doc"
                  onClick={() => setAdminAction("delete-document")}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--status-revision-dot)] px-3 py-2 text-xs font-bold text-white hover:opacity-90"
                >
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{STRINGS_ID.documentDetail.btnAdminDeleteDocument}</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <NativeDialog
        open={Boolean(adminAction)}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            closeAdminDialog();
          }
        }}
        ariaLabelledBy={adminTitleId}
        testId="admin-confirm-dialog"
        maxWidthClassName="max-w-md"
      >
        {adminAction ? (
          <form
            method="post"
            onSubmit={(e) => void handleAdminConfirm(e)}
            className="flex flex-col"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]">
                  <TriangleAlert aria-hidden="true" className="h-5 w-5" />
                </div>
                <div>
                  <h2 id={adminTitleId} className="text-sm font-bold text-[var(--text)]">
                    {adminAction === "reset-verification"
                      ? STRINGS_ID.documentDetail.confirmResetVerifTitle
                      : adminAction === "delete-file"
                        ? STRINGS_ID.documentDetail.confirmDeleteFileTitle
                        : STRINGS_ID.documentDetail.confirmDeleteDocTitle}{" "}
                    — {doc.docId}
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                    {adminAction === "reset-verification"
                      ? STRINGS_ID.documentDetail.confirmResetVerifDesc
                      : adminAction === "delete-file"
                        ? STRINGS_ID.documentDetail.confirmDeleteFileDesc
                        : STRINGS_ID.documentDetail.confirmDeleteDocDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeAdminDialog}
                aria-label={STRINGS_ID.a11y.closeDialog}
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] sm:min-h-9 sm:min-w-9"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5">
              {adminAction === "reset-verification" ? (
                <label className="block space-y-1.5 text-xs font-semibold text-[var(--text)]">
                  <span>Sisi Verifikasi</span>
                  <select
                    value={resetSide}
                    onChange={(event) => {
                      const side = event.target.value;
                      setResetSide(side === "PIMPINAN" || side === "LPM" ? side : "SEMUA");
                    }}
                    className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                  >
                    <option value="SEMUA">Kedua Sisi</option>
                    <option value="PIMPINAN">Pimpinan (Dekan / Wakil Dekan)</option>
                    <option value="LPM">Lembaga Penjaminan Mutu</option>
                  </select>
                </label>
              ) : null}
              <div>
                <label
                  htmlFor={adminReasonId}
                  className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
                >
                  {adminAction === "reset-verification"
                    ? "Alasan Pengaturan Ulang (Wajib)"
                    : STRINGS_ID.documentDetail.confirmReasonLabel}
                </label>
                <input
                  id={adminReasonId}
                  type="text"
                  required={adminAction === "reset-verification"}
                  value={adminReason}
                  onChange={(e) => setAdminReason(e.target.value)}
                  placeholder={STRINGS_ID.documentDetail.confirmReasonPlaceholder}
                  data-testid="admin-confirm-reason"
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text)]"
                />
              </div>
              {adminError ? (
                <p role="alert" className="text-xs font-semibold text-[var(--status-revision-fg)]">
                  {adminError}
                </p>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)]/50 px-5 py-3">
              <button
                type="button"
                onClick={closeAdminDialog}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--text)]"
              >
                {STRINGS_ID.documentDetail.confirmCancel}
              </button>
              <button
                type="submit"
                disabled={adminSubmitting}
                data-testid="admin-confirm-submit"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--status-revision-dot)] px-4 text-xs font-bold text-white hover:opacity-90 disabled:opacity-60"
              >
                {STRINGS_ID.documentDetail.confirmSubmitDelete}
              </button>
            </div>
          </form>
        ) : null}
      </NativeDialog>

      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        doc={doc}
        onUploaded={(updated) => {
          setDetail(updated);
          showSuccessBanner("Berkas dokumen berhasil diunggah.");
        }}
      />

      <VerifyDialog
        open={verifyOpen}
        onOpenChange={setVerifyOpen}
        doc={doc}
        action={verifyAction}
        onVerified={(updated) => {
          setDetail(updated);
          showSuccessBanner("Keputusan verifikasi berhasil disimpan.");
        }}
      />

      <NoteDialog
        open={noteOpen}
        onOpenChange={setNoteOpen}
        doc={doc}
        onNoteAdded={(updated) => {
          setDetail(updated);
          showSuccessBanner("Catatan dokumen berhasil ditambahkan.");
        }}
      />

      <PreviewDialog
        open={previewOpen}
        onOpenChange={(isOpen) => {
          setPreviewOpen(isOpen);
          if (!isOpen) {
            setPreviewVersionNumber(null);
          }
        }}
        docId={doc.docId}
        versionNumber={previewVersionNumber}
      />
    </div>
  );
}
