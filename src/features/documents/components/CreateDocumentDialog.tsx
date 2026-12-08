"use client";

import { FilePlus2, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { ApiClientError, apiFetchJson } from "@/lib/api-client";
import type { Doc, Kriteria, Subkriteria } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

export interface CreateDocumentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prodiId: string;
  criteria: readonly Kriteria[];
  subcriteria: readonly Subkriteria[];
  initialCriterionId?: string;
  onCreated?: (doc: Doc) => void;
}

export function CreateDocumentDialog({
  open,
  onOpenChange,
  prodiId,
  criteria,
  subcriteria,
  initialCriterionId,
  onCreated,
}: CreateDocumentDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const critId = useId();
  const subId = useId();
  const nameId = useId();
  const descId = useId();
  const errorId = useId();

  const defaultCriterion =
    initialCriterionId && initialCriterionId !== "ALL"
      ? initialCriterionId
      : (criteria[0]?.kriteriaId ?? "K1");

  const [kriteriaId, setKriteriaId] = useState(defaultCriterion);
  const matchingSubcriteria = useMemo(
    () =>
      subcriteria
        .filter((s) => s.kriteriaId.toUpperCase() === kriteriaId.toUpperCase())
        .sort((a, b) => a.urutan - b.urutan),
    [subcriteria, kriteriaId],
  );
  const [selectedSubId, setSelectedSubId] = useState<string>("");
  const effectiveSubId = matchingSubcriteria.some((s) => s.subkriteriaId === selectedSubId)
    ? selectedSubId
    : (matchingSubcriteria[0]?.subkriteriaId ?? "");

  const [namaDokumen, setNamaDokumen] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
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
      setNamaDokumen("");
      setDeskripsi("");
      setErrorMessage(null);
      setSubmitting(false);
      onOpenChange(false);
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onOpenChange]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }

    if (namaDokumen.trim().length < 3) {
      setErrorMessage("Nama dokumen minimal 3 karakter.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const data = await apiFetchJson<{ doc?: Doc }>("/api/documents", {
        method: "POST",
        body: JSON.stringify({
          prodiId,
          kriteriaId,
          subkriteriaId: effectiveSubId,
          namaDokumen: namaDokumen.trim(),
          deskripsi: deskripsi.trim(),
        }),
        fallbackError: "Gagal menambah kebutuhan dokumen.",
      });

      if (!data.doc) {
        setErrorMessage("Gagal menambah kebutuhan dokumen.");
        setSubmitting(false);
        return;
      }

      onCreated?.(data.doc);
      router.refresh();
      dialogRef.current?.close();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat menambah dokumen.",
      );
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid="create-document-dialog"
      {...({ closedby: "any" } as Record<string, string>)}
      className="mx-auto mt-12 w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
    >
      {open ? (
        <form
          method="post"
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex flex-col"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-100)] text-[var(--brand-700)]">
                <FilePlus2 aria-hidden="true" className="h-5 w-5" />
              </div>
              <div>
                <h2 id={titleId} className="text-sm font-bold text-[var(--text)]">
                  {STRINGS_ID.createDocumentDialog.title}
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {STRINGS_ID.createDocumentDialog.subtitle}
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={critId}
                  className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
                >
                  {STRINGS_ID.createDocumentDialog.criterionLabel}
                </label>
                <select
                  id={critId}
                  value={kriteriaId}
                  onChange={(e) => {
                    setKriteriaId(e.target.value);
                    setSelectedSubId("");
                  }}
                  data-testid="create-doc-criterion"
                  className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
                >
                  {criteria.map((c) => (
                    <option key={c.kriteriaId} value={c.kriteriaId}>
                      {c.kriteriaId} — {c.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={subId}
                  className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
                >
                  {STRINGS_ID.createDocumentDialog.subcriterionLabel}
                </label>
                <select
                  id={subId}
                  value={effectiveSubId}
                  onChange={(e) => setSelectedSubId(e.target.value)}
                  data-testid="create-doc-subcriterion"
                  className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
                >
                  {matchingSubcriteria.map((s) => (
                    <option key={s.subkriteriaId} value={s.subkriteriaId}>
                      {s.subkriteriaId} — {s.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor={nameId}
                className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
              >
                {STRINGS_ID.createDocumentDialog.nameLabel}
              </label>
              <input
                id={nameId}
                name="namaDokumen"
                type="text"
                required
                value={namaDokumen}
                onChange={(e) => {
                  setNamaDokumen(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                aria-describedby={errorMessage ? errorId : undefined}
                placeholder={STRINGS_ID.createDocumentDialog.namePlaceholder}
                data-testid="create-doc-name-input"
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--text)]"
              />
            </div>

            <div>
              <label
                htmlFor={descId}
                className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
              >
                {STRINGS_ID.createDocumentDialog.descriptionLabel}
              </label>
              <textarea
                id={descId}
                name="deskripsi"
                rows={2}
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
                placeholder={STRINGS_ID.createDocumentDialog.descriptionPlaceholder}
                data-testid="create-doc-desc-input"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--text)]"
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
              {STRINGS_ID.createDocumentDialog.cancelButton}
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="create-doc-submit-button"
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--brand-700)] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[var(--brand-800)] disabled:opacity-60"
            >
              {submitting
                ? STRINGS_ID.createDocumentDialog.submittingButton
                : STRINGS_ID.createDocumentDialog.submitButton}
            </button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
