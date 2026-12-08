"use client";

import { CloudUpload, FileUp, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useEffect, useId, useRef, useState } from "react";
import { useRole } from "@/features/auth/components/RoleContext";
import { validateUploadedFileInput } from "@/features/documents/state-machine";
import { ApiClientError, apiFetchJson } from "@/lib/api-client";
import type { Doc, DocDetail } from "@/lib/domain/types";
import { formatFileSize } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface UploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: Doc | null;
  onUploaded?: (updatedDetail: DocDetail) => void;
}

export function UploadDialog({ open, onOpenChange, doc, onUploaded }: UploadDialogProps) {
  const router = useRouter();
  const { refreshNotifications } = useRole();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const fileInputId = useId();
  const fileNameId = useId();
  const descId = useId();
  const replyId = useId();
  const errorId = useId();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customFileName, setCustomFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState(0);
  const [mimeType, setMimeType] = useState("application/pdf");
  const [customDescription, setCustomDescription] = useState<string | null>(null);
  const [replyNote, setReplyNote] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const defaultFileName = doc
    ? (() => {
        const nextVerNum =
          doc.versiTerkini && doc.versiTerkini.startsWith("v")
            ? Number.parseInt(doc.versiTerkini.slice(1), 10) + 1
            : 1;
        const slug = doc.namaDokumen
          .replace(/[^a-zA-Z0-9\s]/g, "")
          .trim()
          .split(/\s+/)
          .slice(0, 4)
          .join("_");
        return `${doc.docId}_v${nextVerNum}_${slug}.pdf`;
      })()
    : "";

  const defaultDescription = doc ? doc.deskripsi || `Unggahan dokumen ${doc.namaDokumen}.` : "";

  const fileName = customFileName ?? defaultFileName;
  const description = customDescription ?? defaultDescription;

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
      setSelectedFile(null);
      setCustomFileName(null);
      setFileSize(0);
      setMimeType("application/pdf");
      setCustomDescription(null);
      setReplyNote("");
      setErrorMessage(null);
      setSubmitting(false);
      onOpenChange(false);
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onOpenChange]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    if (!chosen) {
      setSelectedFile(null);
      setFileSize(0);
      return;
    }
    if (chosen.size <= 0) {
      setSelectedFile(null);
      setFileSize(0);
      setErrorMessage(STRINGS_ID.uploadDialog.fileMissingNotice);
      return;
    }
    setSelectedFile(chosen);
    setCustomFileName(chosen.name);
    setFileSize(chosen.size);
    setMimeType(chosen.type || "");
    setErrorMessage(null);
  };

  const handleFileNameBlur = () => {
    if (!selectedFile || selectedFile.size <= 0) {
      return;
    }
    const check = validateUploadedFileInput({
      namaBerkas: fileName,
      mimeType,
      ukuranByte: fileSize,
    });
    if (!check.valid) {
      setErrorMessage(check.error ?? "Berkas tidak valid.");
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!doc || submitting) {
      return;
    }

    if (!selectedFile || selectedFile.size <= 0) {
      setErrorMessage(STRINGS_ID.uploadDialog.fileMissingNotice);
      return;
    }

    const check = validateUploadedFileInput({
      namaBerkas: fileName,
      mimeType,
      ukuranByte: fileSize,
    });

    if (!check.valid) {
      setErrorMessage(check.error ?? "Berkas tidak valid.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append("namaBerkas", fileName);
      formData.append("mimeType", mimeType);
      formData.append("ukuranByte", String(fileSize));
      formData.append("deskripsi", description);
      formData.append("expectedRowVersion", String(doc.rowVersion));
      if (replyNote.trim().length > 0) {
        formData.append("replyNote", replyNote.trim());
      }
      if (selectedFile) {
        formData.append("file", selectedFile);
      }

      const data = await apiFetchJson<{ detail?: DocDetail }>(
        `/api/documents/${doc.docId}/versions`,
        {
          method: "POST",
          body: formData,
          fallbackError: "Gagal mengunggah berkas.",
        },
      );

      if (!data.detail) {
        setErrorMessage("Gagal mengunggah berkas.");
        setSubmitting(false);
        return;
      }

      await refreshNotifications();
      router.refresh();
      onUploaded?.(data.detail);
      dialogRef.current?.close();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat mengunggah berkas.",
      );
      setSubmitting(false);
    }
  };

  const isInitial = doc?.status === "BELUM_DIUNGGAH";
  const isRevision = doc?.status === "PERLU_REVISI";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid="upload-dialog"
      {...({ closedby: "any" } as Record<string, string>)}
      className="mx-auto mt-12 w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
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
                <CloudUpload aria-hidden="true" className="h-5 w-5" />
              </div>
              <div>
                <h2 id={titleId} className="text-sm font-bold text-[var(--text)]">
                  {isInitial
                    ? STRINGS_ID.uploadDialog.titleInitial
                    : STRINGS_ID.uploadDialog.titleNewVersion}{" "}
                  — {doc.docId}
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {STRINGS_ID.uploadDialog.subtitle}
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
            {/* Pemilih berkas wajib dari perangkat */}
            <div>
              <label
                htmlFor={fileInputId}
                className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
              >
                {STRINGS_ID.uploadDialog.filePickerLabel}
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-dashed border-[var(--brand-700)]/50 bg-[var(--surface-subtle)]/60 p-3">
                <FileUp aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--brand-700)]" />
                <input
                  id={fileInputId}
                  name="filePicker"
                  type="file"
                  required
                  accept=".pdf,.docx,.xlsx"
                  onChange={handleFileChange}
                  data-testid="upload-file-input"
                  className="w-full text-xs text-[var(--text-muted)] file:mr-3 file:rounded-lg file:border-0 file:bg-[var(--brand-700)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                />
              </div>
              <p
                data-testid="upload-file-status"
                className={`mt-1 text-[11px] font-medium ${
                  selectedFile ? "text-[var(--status-approved-fg)]" : "text-[var(--text-muted)]"
                }`}
              >
                {selectedFile
                  ? `${STRINGS_ID.uploadDialog.selectedFilePrefix} ${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                  : STRINGS_ID.uploadDialog.noFileSelectedHint}
              </p>
            </div>

            {/* Nama berkas (mengizinkan suntingan langsung untuk pengujian & penamaan standar) */}
            <div>
              <label
                htmlFor={fileNameId}
                className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
              >
                {STRINGS_ID.uploadDialog.fileNameLabel}
              </label>
              <input
                id={fileNameId}
                name="namaBerkas"
                type="text"
                required
                value={fileName}
                onChange={(event) => {
                  setCustomFileName(event.target.value);
                  if (errorMessage) {
                    setErrorMessage(null);
                  }
                }}
                onBlur={handleFileNameBlur}
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-describedby={errorMessage ? errorId : undefined}
                placeholder={STRINGS_ID.uploadDialog.fileNamePlaceholder}
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--text)]"
              />
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                {STRINGS_ID.uploadDialog.fileSizeLabel}:{" "}
                <strong className="font-semibold text-[var(--text)]">
                  {formatFileSize(fileSize)}
                </strong>
              </p>
            </div>

            {/* Deskripsi versi */}
            <div>
              <label
                htmlFor={descId}
                className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
              >
                {STRINGS_ID.uploadDialog.descriptionLabel}
              </label>
              <textarea
                id={descId}
                name="deskripsi"
                rows={2}
                value={description}
                onChange={(event) => setCustomDescription(event.target.value)}
                placeholder={STRINGS_ID.uploadDialog.descriptionPlaceholder}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--text)]"
              />
            </div>

            {/* Catatan balasan revisi opsional saat status PERLU_REVISI */}
            {isRevision ? (
              <div>
                <label
                  htmlFor={replyId}
                  className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
                >
                  {STRINGS_ID.uploadDialog.replyNoteLabel}
                </label>
                <textarea
                  id={replyId}
                  name="replyNote"
                  rows={2}
                  value={replyNote}
                  onChange={(event) => setReplyNote(event.target.value)}
                  placeholder={STRINGS_ID.uploadDialog.replyNotePlaceholder}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--text)]"
                />
              </div>
            ) : null}

            {/* Pesan galat validasi */}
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
              {STRINGS_ID.uploadDialog.cancelButton}
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedFile || selectedFile.size <= 0}
              data-testid="upload-submit-button"
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--brand-700)] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[var(--brand-800)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? STRINGS_ID.uploadDialog.submittingButton
                : STRINGS_ID.uploadDialog.submitButton}
            </button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
