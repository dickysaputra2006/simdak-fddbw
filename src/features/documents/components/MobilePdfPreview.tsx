"use client";

import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
  type RenderTask,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import { useEffect, useRef, useState } from "react";
import { STRINGS_ID } from "@/lib/strings.id";

const ZOOM_LEVELS = [1, 1.25, 1.5, 2, 2.5] as const;
const MAX_CANVAS_PIXELS = 4_000_000;
const MAX_PIXEL_RATIO = 2;
const MAX_CANVAS_SIDE = 4096;
const CONTROL_CLASS =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] disabled:opacity-40";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

const SCANNED_IMAGE_DECODERS = new Map([
  ["jbig2.wasm", new URL("pdfjs-dist/wasm/jbig2.wasm", import.meta.url)],
  ["openjpeg.wasm", new URL("pdfjs-dist/wasm/openjpeg.wasm", import.meta.url)],
]);

class PdfImageDecoderFactory {
  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const asset = kind === "wasmUrl" ? SCANNED_IMAGE_DECODERS.get(filename) : undefined;
    if (!asset) throw new Error("Aset penampil PDF tidak tersedia.");
    const response = await fetch(asset);
    if (!response.ok) throw new Error("Dekoder gambar PDF gagal dimuat.");
    return new Uint8Array(await response.arrayBuffer());
  }
}

export function MobilePdfPreview({ src }: { src: string }) {
  const labels = STRINGS_ID.previewDialog;
  const containerRef = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [width, setWidth] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [rendered, setRendered] = useState<{ key: string; failed: boolean } | null>(null);
  const zoom = ZOOM_LEVELS[zoomIndex] ?? 1;
  const renderKey = `${pageNumber}:${width}:${zoom}`;
  const pageReady = rendered?.key === renderKey && !rendered.failed;
  const hasError = loadFailed || (rendered?.key === renderKey && rendered.failed);

  useEffect(() => {
    const viewport = containerRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    let task: ReturnType<typeof getDocument> | undefined;
    void Promise.resolve().then(async () => {
      if (!active) return;
      try {
        task = getDocument({
          url: src,
          disableRange: true,
          useSystemFonts: true,
          useWorkerFetch: false,
          BinaryDataFactory: PdfImageDecoderFactory,
          stopAtErrors: true,
        });
        const pdfDocument = await task.promise;
        if (active) setPdf(pdfDocument);
      } catch {
        if (active) setLoadFailed(true);
      }
    });
    return () => {
      active = false;
      void task?.destroy().catch(() => {});
    };
  }, [src]);

  useEffect(() => {
    const container = containerRef.current;
    if (!pdf || !width || !container) return;

    let active = true;
    let task: RenderTask | undefined;
    void (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (!active) return;
        const original = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (width / original.width) * zoom });
        const pixelRatio = Math.min(
          window.devicePixelRatio || 1,
          MAX_PIXEL_RATIO,
          Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height)),
          MAX_CANVAS_SIDE / Math.max(viewport.width, viewport.height),
        );
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width * pixelRatio));
        canvas.height = Math.max(1, Math.floor(viewport.height * pixelRatio));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", labels.pdfPageLabel(pageNumber, pdf.numPages));
        task = page.render({
          canvas,
          viewport,
          transform: [pixelRatio, 0, 0, pixelRatio, 0, 0],
        });
        await task.promise;
        if (active) {
          container.replaceChildren(canvas);
          container.scrollTo(0, 0);
          setRendered({ key: renderKey, failed: false });
        }
      } catch {
        if (active) {
          container.replaceChildren();
          setRendered({ key: renderKey, failed: true });
        }
      }
    })();

    return () => {
      active = false;
      task?.cancel();
    };
  }, [labels, pageNumber, pdf, renderKey, width, zoom]);

  const pageCount = pdf?.numPages ?? 0;
  return (
    <section aria-label={labels.pdfViewerLabel} className="min-w-0 space-y-2">
      {pdf ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className={CONTROL_CLASS}
              aria-label={labels.previousPage}
              disabled={pageNumber <= 1}
              onClick={() => setPageNumber((page) => page - 1)}
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
            <span className="text-center text-xs tabular-nums" aria-live="polite">
              {labels.pdfPageLabel(pageNumber, pageCount)}
            </span>
            <button
              type="button"
              className={CONTROL_CLASS}
              aria-label={labels.nextPage}
              disabled={pageNumber >= pageCount}
              onClick={() => setPageNumber((page) => page + 1)}
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className={CONTROL_CLASS}
              aria-label={labels.zoomOut}
              disabled={zoomIndex === 0}
              onClick={() => setZoomIndex((index) => index - 1)}
            >
              <Minus aria-hidden="true" className="size-4" />
            </button>
            <span className="min-w-9 text-center text-xs tabular-nums" aria-live="polite">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              className={CONTROL_CLASS}
              aria-label={labels.zoomIn}
              disabled={zoomIndex === ZOOM_LEVELS.length - 1}
              onClick={() => setZoomIndex((index) => index + 1)}
            >
              <Plus aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
      {hasError ? (
        <p
          role="alert"
          className="rounded-lg bg-[var(--status-revision-bg)] p-3 text-xs text-[var(--status-revision-fg)]"
        >
          {labels.pdfLoadError}
        </p>
      ) : null}
      {!hasError && !pageReady ? (
        <p role="status" className="text-xs text-[var(--text-muted)]">
          {labels.pdfLoading}
        </p>
      ) : null}
      <div
        className={
          pageReady ? "min-w-0 overflow-hidden rounded-lg ring-1 ring-[var(--border)]" : "min-w-0"
        }
      >
        <div
          ref={containerRef}
          data-testid="mobile-pdf-canvas-container"
          aria-busy={!pageReady && !hasError}
          className={`max-h-[52svh] w-full overflow-auto [scrollbar-gutter:stable] ${pageReady ? "bg-white" : "invisible h-0"}`}
        />
      </div>
    </section>
  );
}
