"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { STRINGS_ID } from "@/lib/strings.id";

type ResolvedScheme = "light" | "dark";

const STORAGE_KEY = "color-scheme";
const THEME_CHANGE_EVENT = "simdak-theme-change";

function getSystemScheme(): ResolvedScheme {
  if (typeof window === "undefined") {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function getEffectiveScheme(): ResolvedScheme {
  if (typeof document === "undefined") {
    return "light";
  }
  const datasetTheme = document.documentElement.dataset.theme;
  if (datasetTheme === "dark" || datasetTheme === "light") {
    return datasetTheme;
  }

  const metaContent = document
    .querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
    ?.getAttribute("content");

  if (metaContent === "dark" || metaContent === "light") {
    return metaContent;
  }
  return getSystemScheme();
}

function subscribeScheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const handleChange = () => {
    onStoreChange();
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) {
      const nextValue =
        event.newValue === "dark" || event.newValue === "light" ? event.newValue : "light dark";
      applyMetaAndDataTheme(nextValue);
      onStoreChange();
    }
  };

  mediaQuery.addEventListener("change", handleChange);
  window.addEventListener(THEME_CHANGE_EVENT, handleChange);
  window.addEventListener("storage", handleStorage);

  return () => {
    mediaQuery.removeEventListener("change", handleChange);
    window.removeEventListener(THEME_CHANGE_EVENT, handleChange);
    window.removeEventListener("storage", handleStorage);
  };
}

function applyMetaAndDataTheme(metaValue: "light dark" | "light" | "dark"): void {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta && document.head) {
    meta = document.createElement("meta");
    meta.name = "color-scheme";
    document.head.prepend(meta);
  }
  if (meta) {
    meta.setAttribute("content", metaValue);
  }
  if (metaValue === "light" || metaValue === "dark") {
    document.documentElement.dataset.theme = metaValue;
  } else {
    delete document.documentElement.dataset.theme;
  }
}

export function setThemePreference(target: ResolvedScheme): void {
  if (typeof window === "undefined") {
    return;
  }

  const systemScheme = getSystemScheme();
  if (target === systemScheme) {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Abaikan bila penyimpanan lokal diblokir peramban
    }
    applyMetaAndDataTheme("light dark");
  } else {
    try {
      window.localStorage.setItem(STORAGE_KEY, target);
    } catch {
      // Abaikan bila penyimpanan lokal diblokir peramban
    }
    applyMetaAndDataTheme(target);
  }

  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

export interface ThemeToggleProps {
  compact?: boolean;
}

/**
 * Pengalih tema tampilan terang dan gelap berbentuk pil dua segmen.
 * Menghormati prefers-color-scheme sebagai nilai awal dan kembali ke preferensi sistem
 * bila pilihan pengguna sama dengan tema sistem operasi saat ini.
 */
export function ThemeToggle({ compact = false }: ThemeToggleProps) {
  const activeScheme = useSyncExternalStore<ResolvedScheme>(
    subscribeScheme,
    getEffectiveScheme,
    () => "light",
  );

  const isDark = activeScheme === "dark";

  if (compact) {
    const nextScheme: ResolvedScheme = isDark ? "light" : "dark";
    const buttonLabel = isDark ? STRINGS_ID.theme.lightLabel : STRINGS_ID.theme.darkLabel;

    return (
      <button
        type="button"
        aria-label={buttonLabel}
        onClick={() => setThemePreference(nextScheme)}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text)] transition-colors hover:bg-[var(--brand-100)]"
      >
        {isDark ? (
          <Sun aria-hidden="true" className="h-4 w-4 text-[var(--accent-500)]" />
        ) : (
          <Moon aria-hidden="true" className="h-4 w-4 text-[var(--brand-fg)]" />
        )}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={STRINGS_ID.theme.groupLabel}
      className="inline-flex min-h-11 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] p-1 sm:min-h-9"
    >
      <button
        type="button"
        aria-label={STRINGS_ID.theme.lightLabel}
        aria-pressed={!isDark}
        onClick={() => setThemePreference("light")}
        className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors sm:h-7 sm:w-7 ${
          !isDark
            ? "bg-[var(--brand-900)] text-white shadow-xs"
            : "text-[var(--text-muted)] hover:text-[var(--text)]"
        }`}
      >
        <Sun aria-hidden="true" className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label={STRINGS_ID.theme.darkLabel}
        aria-pressed={isDark}
        onClick={() => setThemePreference("dark")}
        className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors sm:h-7 sm:w-7 ${
          isDark
            ? "bg-[var(--accent-500)] text-[var(--accent-on-gold)] shadow-xs"
            : "text-[var(--text-muted)] hover:text-[var(--text)]"
        }`}
      >
        <Moon aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}
