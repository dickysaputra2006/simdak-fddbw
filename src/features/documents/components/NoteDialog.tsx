"use client";

import { Pencil, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { useRole } from "@/features/auth/components/RoleContext";
import { ApiClientError, apiFetchJson } from "@/lib/api-client";
import type { Doc, DocDetail } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

export interface NoteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: Doc | null;
  onNoteAdded?: (updatedDetail: DocDetail) => void;
}

export function NoteDialog({ open, onOpenChange, doc, onNoteAdded }: NoteDialogProps) {
  const router = useRouter();
  const { user, refreshNotifications } = useRole();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const noteInputId = useId();
  const errorId = useId();

  const [isi, setIsi] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    const handleClose = () => {
      dialog.returnValue = "";
      setIsi("");
      setErrorMessage(null);
      setSubmitting(false);
      onOpenChange(false);
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onOpenChange]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!doc || submitting) {
      return;
    }

    if (isi.trim().length === 0) {
      setErrorMessage("Isi catatan tidak boleh kosong.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const data = await apiFetchJson<{ detail?: DocDetail }>(`/api/documents/${doc.docId}/notes`, {
        method: "POST",
        body: JSON.stringify({
          isi: isi.trim(),
          versionId: doc.currentVersionId,
        }),
        fallbackError: "Gagal menyimpan catatan.",
      });

      if (!data.detail) {
        setErrorMessage("Gagal menyimpan catatan.");
        setSubmitting(false);
        return;
      }

      await refreshNotifications();
      router.refresh();
      onNoteAdded?.(data.detail);
      dialogRef.current?.close();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat menyimpan catatan.",
      );
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid="note-dialog"
      {...({ closedby: "any" } as Record<string, string>)}
      className="mx-auto mt-16 w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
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
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-100)] text-[var(--brand-700)]">
                <Pencil aria-hidden="true" className="h-4 w-4" />
              </div>
              <div>
                <h2 id={titleId} className="text-sm font-bold text-[var(--text)]">
                  {STRINGS_ID.noteDialog.title} — {doc.docId}
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {user.role === "OPERATOR_PRODI"
                    ? STRINGS_ID.noteDialog.subtitleOperator
                    : STRINGS_ID.noteDialog.subtitleReviewer}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label={STRINGS_ID.a11y.closeDialog}
              className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col gap-4 p-5">
            <div>
              <label
                htmlFor={noteInputId}
                className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
              >
                {STRINGS_ID.noteDialog.inputLabel}
              </label>
              <textarea
                id={noteInputId}
                name="isi"
                rows={3}
                required
                value={isi}
                onChange={(event) => {
                  setIsi(event.target.value);
                  if (errorMessage) {
                    setErrorMessage(null);
                  }
                }}
                onBlur={() => {
                  if (isi.trim().length === 0) {
                    setErrorMessage("Isi catatan tidak boleh kosong.");
                  }
                }}
                aria-describedby={errorMessage ? errorId : undefined}
                placeholder={STRINGS_ID.noteDialog.inputPlaceholder}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)]"
              />
            </div>

            <div aria-live="polite">
              {errorMessage ? (
                <div
                  id={errorId}
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[var(--status-revision-dot)]/40 bg-[var(--status-revision-bg)] p-3 text-xs font-semibold text-[var(--status-revision-fg)]"
                >
                  <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border)] bg-[var(--surface-subtle)]/50 px-5 py-3.5">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              {STRINGS_ID.noteDialog.cancelButton}
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="note-submit-button"
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--brand-700)] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[var(--brand-800)] disabled:opacity-60"
            >
              {submitting
                ? STRINGS_ID.noteDialog.submittingButton
                : STRINGS_ID.noteDialog.submitButton}
            </button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
