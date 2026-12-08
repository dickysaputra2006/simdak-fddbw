"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type KeyboardEvent as ReactKeyboardEvent,
  type SetStateAction,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, FileText, FolderKanban, Search, X } from "lucide-react";
import { SIDEBAR_ICON_MAP } from "@/components/layout/Sidebar";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getSidebarMenuItems, getSidebarMenuLabel } from "@/lib/domain/navigation";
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
  activeProdiId?: string;
}

/**
 * Jendela pencarian cepat (Ctrl + K) berbasis native <dialog>.
 * Isi input hanya dirender saat dialog terbuka agar ekstensi/peramban tidak menyuntikkan
 * atribut gaya pada elemen tersembunyi sebelum hidrasi React.
 */
export function CommandPalette({ open, onOpenChange, user, activeProdiId }: CommandPaletteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searchResult, setSearchResult] = useState<{
    query: string;
    documents: SearchDocHit[];
    criteria: SearchCriterionHit[];
    error?: string;
  } | null>(null);
  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  const prodiPathMatch = /^\/program-studi\/([^/]+)/.exec(pathname);
  const routeProdiId = prodiPathMatch?.[1] ? decodeURIComponent(prodiPathMatch[1]) : undefined;
  const scopedProdiId =
    user.role === "OPERATOR_PRODI"
      ? (user.prodiId ?? activeProdiId)
      : (routeProdiId ?? activeProdiId);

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
      setActiveIndex(-1);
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
    const prodiQuery = scopedProdiId ? `&prodiId=${encodeURIComponent(scopedProdiId)}` : "";
    const timer = window.setTimeout(() => {
      fetch(`/api/documents/search?q=${encodeURIComponent(trimmed)}${prodiQuery}`, {
        signal: controller.signal,
        cache: "no-store",
      })
        .then(async (res) => {
          if (!res.ok) {
            setSearchResult({
              query: trimmed,
              documents: [],
              criteria: [],
              error: STRINGS_ID.commandPalette.searchErrorLabel,
            });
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
          if (controller.signal.aborted) {
            return;
          }
          setSearchResult({
            query: trimmed,
            documents: [],
            criteria: [],
            error: STRINGS_ID.commandPalette.searchErrorLabel,
          });
        });
    }, 180);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, query, scopedProdiId]);

  const allItems = getSidebarMenuItems(user);
  const normalizedQuery = query.trim().toLowerCase();
  const trimmedQuery = query.trim();
  const filteredItems = allItems.filter((item) =>
    getSidebarMenuLabel(item.key, user.role).toLowerCase().includes(normalizedQuery),
  );
  const activeSearch =
    trimmedQuery.length >= 2 && searchResult?.query === trimmedQuery ? searchResult : null;
  const isSearching = trimmedQuery.length >= 2 && searchResult?.query !== trimmedQuery;
  const searchError = activeSearch?.error ?? null;
  const docHits = activeSearch?.documents ?? [];
  const criteriaHits = activeSearch?.criteria ?? [];
  const hasAnyResults =
    filteredItems.length > 0 ||
    docHits.length > 0 ||
    criteriaHits.length > 0 ||
    isSearching ||
    Boolean(searchError);

  const selectableItems = useMemo(() => {
    const entries: Array<{ id: string; href: string }> = [];
    for (const doc of docHits) {
      entries.push({ id: `doc:${doc.docId}`, href: `/dokumen/${doc.docId}` });
    }
    const prodiQueryParam = scopedProdiId ? `&prodiId=${encodeURIComponent(scopedProdiId)}` : "";
    for (const k of criteriaHits) {
      entries.push({
        id: `crit:${k.kriteriaId}`,
        href: `/dokumen?kriteria=${encodeURIComponent(k.kriteriaId)}${prodiQueryParam}`,
      });
    }
    for (const item of filteredItems) {
      entries.push({ id: `nav:${item.key}`, href: item.href });
    }
    return entries;
  }, [docHits, criteriaHits, filteredItems, scopedProdiId]);

  const boundedActiveIndex =
    activeIndex >= 0 && activeIndex < selectableItems.length ? activeIndex : -1;

  const handleSelect = (href: string) => {
    dialogRef.current?.close();
    router.push(href);
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (selectableItems.length === 0) {
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % selectableItems.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? selectableItems.length - 1 : prev - 1));
    } else if (event.key === "Enter" && boundedActiveIndex >= 0) {
      const target = selectableItems[boundedActiveIndex];
      if (target) {
        event.preventDefault();
        handleSelect(target.href);
      }
    }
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
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(-1);
                }}
                onKeyDown={handleInputKeyDown}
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

            {searchError ? (
              <p role="alert" className="px-2 py-2 text-xs font-medium text-[var(--status-revision-fg)]">
                {searchError}
              </p>
            ) : null}

            {docHits.length > 0 ? (
              <div>
                <p className="px-2 pb-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  {STRINGS_ID.commandPalette.documentsHeading}
                </p>
                <ul role="list" className="flex flex-col gap-1">
                  {docHits.map((doc, idx) => {
                    const isSelected = boundedActiveIndex === idx;
                    return (
                      <li key={doc.docId}>
                        <button
                          type="button"
                          onClick={() => handleSelect(`/dokumen/${doc.docId}`)}
                          data-testid={`cmd-doc-${doc.docId}`}
                          className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--brand-100)] ${
                            isSelected ? "bg-[var(--brand-100)] ring-1 ring-[var(--brand-700)]/40" : ""
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <FileText
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0 text-[var(--brand-fg)]"
                            />
                            <span className="min-w-0">
                              <span className="font-mono font-bold text-[var(--brand-fg)]">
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
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {criteriaHits.length > 0 ? (
              <div>
                <p className="px-2 pb-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  {STRINGS_ID.commandPalette.criteriaHeading}
                </p>
                <ul role="list" className="flex flex-col gap-1">
                  {criteriaHits.map((k, idx) => {
                    const globalIdx = docHits.length + idx;
                    const isSelected = boundedActiveIndex === globalIdx;
                    const prodiQueryParam = scopedProdiId
                      ? `&prodiId=${encodeURIComponent(scopedProdiId)}`
                      : "";
                    return (
                      <li key={k.kriteriaId}>
                        <button
                          type="button"
                          onClick={() =>
                            handleSelect(
                              `/dokumen?kriteria=${encodeURIComponent(k.kriteriaId)}${prodiQueryParam}`,
                            )
                          }
                          className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--brand-100)] ${
                            isSelected ? "bg-[var(--brand-100)] ring-1 ring-[var(--brand-700)]/40" : ""
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <FolderKanban
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0 text-[var(--brand-fg)]"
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
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {filteredItems.length > 0 ? (
              <div>
                <p className="px-2 pb-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  {STRINGS_ID.commandPalette.quickLinksHeading}
                </p>
                <ul role="list" className="flex flex-col gap-1">
                  {filteredItems.map((item, idx) => {
                    const Icon = SIDEBAR_ICON_MAP[item.key];
                    const label = getSidebarMenuLabel(item.key, user.role);
                    const globalIdx = docHits.length + criteriaHits.length + idx;
                    const isSelected = boundedActiveIndex === globalIdx;
                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          onClick={() => handleSelect(item.href)}
                          className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-[var(--text)] transition-colors hover:bg-[var(--brand-100)] ${
                            isSelected ? "bg-[var(--brand-100)] ring-1 ring-[var(--brand-700)]/40" : ""
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0 text-[var(--brand-fg)]"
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
