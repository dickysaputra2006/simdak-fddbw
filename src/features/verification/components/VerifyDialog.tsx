"use client";

import { CircleCheck, RotateCcw, ShieldCheck, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useId, useState } from "react";
import { NativeDialog } from "@/components/ui/NativeDialog";
import { useRole } from "@/features/auth/components/RoleContext";
import { ApiClientError, apiFetchJson } from "@/lib/api-client";
import type { Doc, DocDetail, StatusAction } from "@/lib/domain/types";
import { getVerificationSideForRole } from "@/features/verification/rules";
import { STRINGS_ID } from "@/lib/strings.id";

export interface VerifyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: Doc | null;
  action: StatusAction;
  allowActionSwitch?: boolean;
  onVerified?: (updatedDetail: DocDetail) => void;
}

export function VerifyDialog({
  open,
  onOpenChange,
  doc,
  action,
  allowActionSwitch = false,
  onVerified,
}: VerifyDialogProps) {
  const router = useRouter();
  const { user, refreshNotifications } = useRole();
  const verificationSide = getVerificationSideForRole(user.role);
  const sideLabel =
    verificationSide === "LPM"
      ? STRINGS_ID.documentDetail.sideLpmLabel
      : STRINGS_ID.documentDetail.sidePimpinanLabel;
  const titleId = useId();
  const noteInputId = useId();
  const errorId = useId();

  const [actionOverride, setActionOverride] = useState<StatusAction | null>(null);
  const [note, setNote] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savedWithWarning, setSavedWithWarning] = useState<{
    detail: DocDetail;
    message: string;
  } | null>(null);

  const activeAction = actionOverride ?? action;
  const isNoteRequired = activeAction === "REQUEST_REVISION" || activeAction === "REVOKE_APPROVAL";

  const resetForm = useCallback(() => {
    setActionOverride(null);
    setNote("");
    setErrorMessage(null);
    setSubmitting(false);
    setSavedWithWarning(null);
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && savedWithWarning) {
      setSavedWithWarning(null);
      onVerified?.(savedWithWarning.detail);
    }
    onOpenChange(nextOpen);
  };

  const handleNoteBlur = () => {
    if (isNoteRequired && note.trim().length === 0) {
      setErrorMessage("Catatan alasan revisi wajib diisi sebelum dikirim.");
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!doc || submitting || savedWithWarning) {
      return;
    }

    if (isNoteRequired && note.trim().length === 0) {
      setErrorMessage("Catatan alasan revisi wajib diisi sebelum dikirim.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const data = await apiFetchJson<{ detail?: DocDetail; warning?: string }>(
        `/api/documents/${doc.docId}/transition`,
        {
          method: "POST",
          body: JSON.stringify({
            action: activeAction,
            note: note.trim() || undefined,
            expectedRowVersion: doc.rowVersion,
          }),
          fallbackError: "Gagal memproses keputusan verifikasi.",
        },
      );

      if (!data.detail) {
        setErrorMessage("Gagal memproses keputusan verifikasi.");
        setSubmitting(false);
        return;
      }

      await refreshNotifications();
      router.refresh();
      if (data.warning) {
        setSavedWithWarning({ detail: data.detail, message: data.warning });
        setSubmitting(false);
        return;
      }
      onVerified?.(data.detail);
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat memproses verifikasi.",
      );
      setSubmitting(false);
    }
  };

  const title =
    activeAction === "APPROVE"
      ? STRINGS_ID.verifyDialog.titleApprove
      : activeAction === "REQUEST_REVISION"
        ? STRINGS_ID.verifyDialog.titleRequestRevision
        : STRINGS_ID.verifyDialog.titleRevokeApproval;

  const subtitle =
    activeAction === "APPROVE"
      ? STRINGS_ID.verifyDialog.subtitleApprove
      : activeAction === "REQUEST_REVISION"
        ? STRINGS_ID.verifyDialog.subtitleRevision
        : STRINGS_ID.verifyDialog.subtitleRevoke;

  const confirmLabel =
    activeAction === "APPROVE"
      ? STRINGS_ID.verifyDialog.confirmApproveButton
      : activeAction === "REQUEST_REVISION"
        ? STRINGS_ID.verifyDialog.confirmRevisionButton
        : STRINGS_ID.verifyDialog.confirmRevokeButton;

  return (
    <NativeDialog
      open={open}
      onOpenChange={handleOpenChange}
      onAfterClose={resetForm}
      ariaLabelledBy={titleId}
      testId="verify-dialog"
    >
      {open && doc ? (
        <form
          method="post"
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex flex-col"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
            <div className="flex items-start gap-2.5">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  activeAction === "APPROVE"
                    ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                    : "bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
                }`}
              >
                {activeAction === "APPROVE" ? (
                  <CircleCheck aria-hidden="true" className="h-5 w-5" />
                ) : (
                  <RotateCcw aria-hidden="true" className="h-5 w-5" />
                )}
              </div>
              <div>
                <h2 id={titleId} className="text-sm font-bold text-[var(--text)]">
                  {title} — {doc.docId}
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {subtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleOpenChange(false)}
              aria-label={STRINGS_ID.a11y.closeDialog}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] sm:min-h-9 sm:min-w-9"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col gap-4 p-5">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3 text-xs">
              <p className="font-bold text-[var(--text)]">
                {doc.docId} — {doc.namaDokumen}
              </p>
              <p className="mt-0.5 text-[var(--text-muted)]">
                {doc.kriteriaId} &bull; {doc.subkriteriaId} &bull;{" "}
                {STRINGS_ID.shellPages.versionPrefix} {doc.versiTerkini || "—"}
              </p>
            </div>

            {verificationSide ? (
              <div
                data-testid="verify-side-banner"
                className="flex items-center gap-2 rounded-xl border border-[var(--brand-700)]/30 bg-[var(--brand-100)]/40 px-3 py-2 text-xs font-semibold text-[var(--brand-fg)]"
              >
                <ShieldCheck
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-[var(--brand-fg)]"
                />
                <span>
                  {STRINGS_ID.verifyDialog.sideIndicatorPrefix} <strong>{sideLabel}</strong>
                </span>
              </div>
            ) : null}

            {allowActionSwitch && doc.status === "MENUNGGU_VERIFIKASI" && !savedWithWarning ? (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[var(--text)]">
                  {STRINGS_ID.verifyDialog.actionChoiceLabel}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={activeAction === "APPROVE"}
                    onClick={() => {
                      setActionOverride("APPROVE");
                      setErrorMessage(null);
                    }}
                    className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                      activeAction === "APPROVE"
                        ? "border-[var(--brand-700)] bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    <CircleCheck aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{STRINGS_ID.verifyDialog.actionApproveChoice}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={activeAction === "REQUEST_REVISION"}
                    onClick={() => {
                      setActionOverride("REQUEST_REVISION");
                      setErrorMessage(null);
                    }}
                    className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                      activeAction === "REQUEST_REVISION"
                        ? "border-[var(--status-revision-dot)] bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{STRINGS_ID.verifyDialog.actionRevisionChoice}</span>
                  </button>
                </div>
              </div>
            ) : null}

            <div>
              <label
                htmlFor={noteInputId}
                className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
              >
                {isNoteRequired
                  ? STRINGS_ID.verifyDialog.noteLabelRequired
                  : STRINGS_ID.verifyDialog.noteLabelOptional}
              </label>
              <textarea
                id={noteInputId}
                name="note"
                rows={3}
                required={isNoteRequired}
                readOnly={savedWithWarning !== null}
                value={note}
                onChange={(event) => {
                  setNote(event.target.value);
                  if (errorMessage) {
                    setErrorMessage(null);
                  }
                }}
                onBlur={handleNoteBlur}
                aria-describedby={errorMessage ? errorId : undefined}
                placeholder={STRINGS_ID.verifyDialog.notePlaceholder}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)]"
              />
            </div>

            <div aria-live="polite">
              {errorMessage ? (
                <div
                  id={errorId}
                  role="alert"
                  data-testid="verify-dialog-error"
                  className="flex items-start gap-2 rounded-xl border border-[var(--status-revision-dot)]/40 bg-[var(--status-revision-bg)] p-3 text-xs font-semibold text-[var(--status-revision-fg)]"
                >
                  <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              ) : null}
              {savedWithWarning ? (
                <div
                  role="alert"
                  data-testid="verify-dialog-warning"
                  className="flex items-start gap-2 rounded-xl border border-[var(--status-pending-dot)]/40 bg-[var(--status-pending-bg)] p-3 text-xs font-semibold text-[var(--status-pending-fg)]"
                >
                  <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{savedWithWarning.message}</span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border)] bg-[var(--surface-subtle)]/50 px-5 py-3.5">
            <button
              type="button"
              onClick={() => handleOpenChange(false)}
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              {savedWithWarning
                ? STRINGS_ID.verifyDialog.closeButton
                : STRINGS_ID.verifyDialog.cancelButton}
            </button>
            {savedWithWarning ? null : (
              <button
                type="submit"
                disabled={submitting}
                data-testid="verify-submit-button"
                className={`inline-flex min-h-10 items-center justify-center rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors disabled:opacity-60 ${
                  activeAction === "APPROVE"
                    ? "bg-[var(--brand-700)] hover:bg-[var(--brand-800)]"
                    : "bg-[var(--status-revision-dot)] hover:opacity-90"
                }`}
              >
                {submitting ? STRINGS_ID.verifyDialog.submittingButton : confirmLabel}
              </button>
            )}
          </div>
        </form>
      ) : null}
    </NativeDialog>
  );
}
