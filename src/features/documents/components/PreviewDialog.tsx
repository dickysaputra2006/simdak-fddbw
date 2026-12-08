"use client";

import { Download, ExternalLink, Eye, FileText, ShieldCheck, TriangleAlert, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { SkeletonBlock } from "@/components/ui/StateViews";
import { STRINGS_ID } from "@/lib/strings.id";

export interface PreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  docId: string | null;
  versionNumber?: number | null;
}

interface PreviewPayload {
  docId: string;
  namaDokumen: string;
  prodiNama: string;
  kriteriaLabel: string;
  subkriteriaLabel: string;
  versionId: string;
  nomorVersi: number;
  namaBerkas: string;
  mimeType: string;
  ukuranLabel: string;
  diunggahOleh: string;
  diunggahPadaLabel: string;
  deskripsi: string;
  streamUrl?: string;
  downloadUrl?: string;
}

function subscribeAndroidDetection(): () => void {
  return () => {};
}

function getAndroidOrNativeSnapshot(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const win = window as Window & {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  return /Android/i.test(navigator.userAgent) || Boolean(win.Capacitor?.isNativePlatform?.());
}

export function PreviewDialog({ open, onOpenChange, docId, versionNumber }: PreviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const requestKey = docId ? `${docId}::${versionNumber ?? "latest"}` : null;

  const isAndroidOrNative = useSyncExternalStore(
    subscribeAndroidDetection,
    getAndroidOrNativeSnapshot,
    () => false,
  );

  const [result, setResult] = useState<{
    requestKey: string;
    payload: PreviewPayload | null;
    errorMessage: string | null;
  } | null>(null);

  const loading = Boolean(open && requestKey && result?.requestKey !== requestKey);
  const payload = result?.requestKey === requestKey ? result.payload : null;
  const errorMessage = result?.requestKey === requestKey ? result.errorMessage : null;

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
      setResult(null);
      onOpenChange(false);
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onOpenChange]);

  useEffect(() => {
    if (!open || !docId || !requestKey) {
      return;
    }

    let cancelled = false;
    const url =
      versionNumber != null
        ? `/api/documents/${encodeURIComponent(docId)}/preview?v=${versionNumber}`
        : `/api/documents/${encodeURIComponent(docId)}/preview`;

    fetch(url, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as PreviewPayload & { error?: string };
        if (cancelled) {
          return;
        }
        if (!res.ok) {
          setResult({
            requestKey,
            payload: null,
            errorMessage: data.error ?? "Gagal memuat pratinjau dokumen.",
          });
        } else {
          setResult({
            requestKey,
            payload: data,
            errorMessage: null,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResult({
            requestKey,
            payload: null,
            errorMessage: "Terjadi kendala saat mengambil pratinjau dokumen.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, docId, versionNumber, requestKey]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid="preview-dialog"
      {...({ closedby: "any" } as Record<string, string>)}
      className="mx-auto mt-8 w-[calc(100%-2rem)] max-w-3xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
    >
      {open ? (
        <div className="flex flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-100)] text-[var(--brand-700)]">
                <Eye aria-hidden="true" className="h-5 w-5" />
              </div>
              <div>
                <h2 id={titleId} className="text-sm font-bold text-[var(--text)]">
                  {STRINGS_ID.previewDialog.title} {docId ? `— ${docId}` : ""}
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {STRINGS_ID.previewDialog.subtitle}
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

          <div className="p-5">
            {loading ? (
              <div className="space-y-3">
                <SkeletonBlock className="h-6 w-2/3" />
                <SkeletonBlock className="h-32 w-full" />
              </div>
            ) : errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[var(--status-revision-dot)]/40 bg-[var(--status-revision-bg)] p-4 text-xs font-semibold text-[var(--status-revision-fg)]"
              >
                <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            ) : payload ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    <FileText aria-hidden="true" className="h-5 w-5 text-[var(--brand-700)]" />
                    <div>
                      <p className="font-bold text-[var(--text)]">{payload.namaBerkas}</p>
                      <p className="text-[var(--text-muted)]">
                        v{payload.nomorVersi} &bull; {payload.ukuranLabel} &bull;{" "}
                        {payload.diunggahOleh} ({payload.diunggahPadaLabel})
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-approved-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--status-approved-fg)]">
                    <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{STRINGS_ID.previewDialog.verifiedAccessBadge}</span>
                  </span>
                </div>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 text-xs leading-relaxed">
                  <p className="font-bold text-[var(--brand-700)]">
                    {payload.prodiNama} &bull; {payload.kriteriaLabel}
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-[var(--text)]">
                    {payload.docId} — {payload.namaDokumen}
                  </h3>
                  <p className="mt-0.5 text-[var(--text-muted)]">{payload.subkriteriaLabel}</p>
                  <p className="mt-2 text-[var(--text)]">{payload.deskripsi}</p>
                </div>

                {payload.streamUrl ? (
                  payload.mimeType === "application/pdf" ? (
                    isAndroidOrNative ? (
                      <div
                        data-testid="preview-android-card"
                        className="space-y-3 rounded-xl border border-[var(--brand-700)]/30 bg-[var(--surface-subtle)] p-4 text-xs"
                      >
                        <p className="font-bold text-[var(--text)]">
                          {payload.namaBerkas} (v{payload.nomorVersi} &bull; {payload.ukuranLabel})
                        </p>
                        <p className="leading-relaxed text-[var(--text-muted)]">
                          {STRINGS_ID.previewDialog.androidPdfFallbackHint}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <a
                            href={payload.streamUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-900)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--brand-800)]"
                          >
                            <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>{STRINGS_ID.previewDialog.openExternalButton}</span>
                          </a>
                          <a
                            href={payload.downloadUrl ?? `${payload.streamUrl}&download=1`}
                            download={payload.namaBerkas}
                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--brand-700)] bg-[var(--surface)] px-4 py-2 text-xs font-bold text-[var(--brand-700)] hover:bg-[var(--brand-100)]/40"
                          >
                            <Download aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>{STRINGS_ID.previewDialog.downloadButton}</span>
                          </a>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <iframe
                          src={payload.streamUrl}
                          title={`${STRINGS_ID.previewDialog.title} ${payload.namaBerkas}`}
                          data-testid="preview-pdf-iframe"
                          className="h-[46vh] w-full rounded-xl border border-[var(--border)] bg-white"
                        />
                        <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                          {STRINGS_ID.previewDialog.androidPdfFallbackHint}
                        </p>
                      </div>
                    )
                  ) : (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-xs text-[var(--text-muted)]">
                      {STRINGS_ID.previewDialog.nonPdfNotice}
                    </div>
                  )
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border)] bg-[var(--surface-subtle)]/50 px-5 py-3.5">
            {payload?.streamUrl ? (
              <>
                <a
                  href={payload.streamUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="preview-open-tab-link"
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                >
                  <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{STRINGS_ID.previewDialog.openExternalButton}</span>
                </a>
                <a
                  href={payload.downloadUrl ?? `${payload.streamUrl}&download=1`}
                  download={payload.namaBerkas}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="preview-download-link"
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--brand-700)] bg-[var(--surface)] px-4 py-2 text-xs font-bold text-[var(--brand-700)] hover:bg-[var(--brand-100)]/40"
                >
                  <Download aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{STRINGS_ID.previewDialog.downloadButton}</span>
                </a>
              </>
            ) : null}
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--brand-700)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--brand-800)]"
            >
              {STRINGS_ID.previewDialog.closeButton}
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
