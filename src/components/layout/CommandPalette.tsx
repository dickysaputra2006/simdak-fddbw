"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, FileText, FolderKanban, Search, X } from "lucide-react";
import { SIDEBAR_ICON_MAP } from "@/components/layout/Sidebar";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getSidebarMenuItems } from "@/lib/domain/navigation";
import type { DocStatus, UserProfile } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

const subscribeNoop = () => () => {};

interface SearchDocHit {
  docId: string;
  namaDokumen: string;
  kriteriaId: string;
  subkriteriaId: string;
  status: DocStatus;
}

interface SearchCriterionHit {
  kriteriaId: string;
  nama: string;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: Dispatch<SetStateAction<boolean>>;
  user: UserProfile;
  activeProdiId: string;
}

/**
 * Jendela pencarian cepat (Ctrl + K) berbasis native <dialog>.
 * Isi input hanya dirender saat dialog terbuka agar ekstensi/peramban tidak menyuntikkan
 * atribut gaya pada elemen tersembunyi sebelum hidrasi React.
 */
export function CommandPalette({ open, onOpenChange, user, activeProdiId }: CommandPaletteProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [searchResult, setSearchResult] = useState<{
    query: string;
    documents: SearchDocHit[];
    criteria: SearchCriterionHit[];
  } | null>(null);
  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onOpenChange]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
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
      setQuery("");
      onOpenChange(false);
    };

    dialog.addEventListener("close", handleClose);

    let cleanupPointer: (() => void) | undefined;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (event: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };
      const onPointerDown = (event: PointerEvent) => {
        pressedOutside = isOutside(event);
      };
      const onPointerUp = (event: PointerEvent) => {
        if (pressedOutside && isOutside(event)) {
          dialog.close();
        }
      };
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
      cleanupPointer = () => {
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanupPointer?.();
    };
  }, [onOpenChange]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(
        `/api/documents/search?q=${encodeURIComponent(trimmed)}&prodiId=${encodeURIComponent(activeProdiId)}`,
        { signal: controller.signal, cache: "no-store" },
      )
        .then(async (res) => {
          if (!res.ok) {
            return;
          }
          const data = (await res.json()) as {
            documents?: SearchDocHit[];
            criteria?: SearchCriterionHit[];
          };
          setSearchResult({
            query: trimmed,
            documents: Array.isArray(data.documents) ? data.documents : [],
            criteria: Array.isArray(data.criteria) ? data.criteria : [],
          });
        })
        .catch(() => {
          // Abaikan AbortError saat mengetik cepat
        });
    }, 180);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, query, activeProdiId]);

  const allItems = getSidebarMenuItems(user, activeProdiId);
  const normalizedQuery = query.trim().toLowerCase();
  const trimmedQuery = query.trim();
  const filteredItems = allItems.filter((item) =>
    STRINGS_ID.sidebarMenu[item.key].toLowerCase().includes(normalizedQuery),
  );
  const activeSearch =
    trimmedQuery.length >= 2 && searchResult?.query === trimmedQuery ? searchResult : null;
  const isSearching = trimmedQuery.length >= 2 && searchResult?.query !== trimmedQuery;
  const docHits = activeSearch?.documents ?? [];
  const criteriaHits = activeSearch?.criteria ?? [];
  const hasAnyResults =
    filteredItems.length > 0 || docHits.length > 0 || criteriaHits.length > 0 || isSearching;

  const handleSelect = (href: string) => {
    dialogRef.current?.close();
    router.push(href);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-ready={hydrated ? "true" : undefined}
      {...({ closedby: "any" } as Record<string, string>)}
      className="mx-auto mt-16 w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl open:flex open:flex-col sm:mt-24"
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <h2 id={titleId} className="text-sm font-semibold text-[var(--text)]">
          {STRINGS_ID.commandPalette.title}
        </h2>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label={STRINGS_ID.a11y.closeDialog}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] sm:min-h-8 sm:min-w-8"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>

      {open ? (
        <>
          <div className="border-b border-[var(--border)] px-4 py-2.5">
            <label htmlFor={inputId} className="visually-hidden">
              {STRINGS_ID.commandPalette.inputLabel}
            </label>
            <div className="flex items-center gap-2.5">
              <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <input
                ref={inputRef}
                id={inputId}
                type="search"
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={STRINGS_ID.commandPalette.inputPlaceholder}
                className="w-full bg-transparent py-1.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-80 space-y-3 overflow-y-auto p-3">
            {isSearching ? (
              <p className="px-2 py-2 text-xs text-[var(--text-muted)]">
                {STRINGS_ID.commandPalette.searchingLabel}
              </p>
            ) : null}

            {docHits.length > 0 ? (
              <div>
                <p className="px-2 pb-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  {STRINGS_ID.commandPalette.documentsHeading}
                </p>
                <ul role="list" className="flex flex-col gap-1">
                  {docHits.map((doc) => (
                    <li key={doc.docId}>
                      <button
                        type="button"
                        onClick={() => handleSelect(`/dokumen/${doc.docId}`)}
                        data-testid={`cmd-doc-${doc.docId}`}
                        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--brand-100)]"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <FileText
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-[var(--brand-700)]"
                          />
                          <span className="min-w-0">
                            <span className="font-mono font-bold text-[var(--brand-700)]">
                              {doc.docId}
                            </span>{" "}
                            <span className="font-medium text-[var(--text)]">
                              {doc.namaDokumen}
                            </span>
                          </span>
                        </span>
                        <StatusBadge status={doc.status} className="shrink-0" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {criteriaHits.length > 0 ? (
              <div>
                <p className="px-2 pb-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  {STRINGS_ID.commandPalette.criteriaHeading}
                </p>
                <ul role="list" className="flex flex-col gap-1">
                  {criteriaHits.map((k) => (
                    <li key={k.kriteriaId}>
                      <button
                        type="button"
                        onClick={() =>
                          handleSelect(`/dokumen?kriteria=${encodeURIComponent(k.kriteriaId)}`)
                        }
                        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--brand-100)]"
                      >
                        <span className="flex items-center gap-2.5">
                          <FolderKanban
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-[var(--brand-700)]"
                          />
                          <span>
                            {k.kriteriaId} — {k.nama}
                          </span>
                        </span>
                        <ArrowRight
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {filteredItems.length > 0 ? (
              <div>
                <p className="px-2 pb-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  {STRINGS_ID.commandPalette.quickLinksHeading}
                </p>
                <ul role="list" className="flex flex-col gap-1">
                  {filteredItems.map((item) => {
                    const Icon = SIDEBAR_ICON_MAP[item.key];
                    const label = STRINGS_ID.sidebarMenu[item.key];
                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          onClick={() => handleSelect(item.href)}
                          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-[var(--text)] transition-colors hover:bg-[var(--brand-100)]"
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0 text-[var(--brand-700)]"
                            />
                            <span>{label}</span>
                          </span>
                          <ArrowRight
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {!hasAnyResults ? (
              <p className="px-2 py-6 text-center text-xs text-[var(--text-muted)]">
                {STRINGS_ID.commandPalette.emptySearch}
              </p>
            ) : null}
          </div>

          <div className="border-t border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2 text-xs text-[var(--text-muted)]">
            {STRINGS_ID.commandPalette.hintFooter}
          </div>
        </>
      ) : null}
    </dialog>
  );
}
