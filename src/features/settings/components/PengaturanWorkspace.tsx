"use client";

import {
  Building2,
  CloudCog,
  FolderTree,
  History,
  LayoutGrid,
  UserCircle2,
  Users,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ComponentType, type KeyboardEvent, type ReactNode } from "react";
import { STRINGS_ID } from "@/lib/strings.id";

export const SETTINGS_TAB_KEYS = [
  "akun",
  "prodi",
  "kriteria",
  "google",
  "riwayat",
  "profil",
  "semua",
] as const;

export type SettingsTabKey = (typeof SETTINGS_TAB_KEYS)[number];

export interface PengaturanWorkspaceProps {
  userCount: number;
  prodiCount: number;
  akunSlot: ReactNode;
  prodiSlot: ReactNode;
  kriteriaSlot: ReactNode;
  googleSlot: ReactNode;
  riwayatSlot: ReactNode;
  profilSlot: ReactNode;
}

const TAB_ICONS: Record<
  SettingsTabKey,
  ComponentType<{ className?: string; "aria-hidden"?: boolean }>
> = {
  akun: Users,
  prodi: Building2,
  kriteria: FolderTree,
  google: CloudCog,
  riwayat: History,
  profil: UserCircle2,
  semua: LayoutGrid,
};

function isValidSettingsTab(value: string | null): value is SettingsTabKey {
  return Boolean(value && (SETTINGS_TAB_KEYS as readonly string[]).includes(value));
}

/**
 * Tata letak tab dan tombol pintas kategori halaman Pengaturan Super Admin
 * agar setiap bagian mudah diakses tanpa menggulir panjang.
 */
export function PengaturanWorkspace({
  userCount,
  prodiCount,
  akunSlot,
  prodiSlot,
  kriteriaSlot,
  googleSlot,
  riwayatSlot,
  profilSlot,
}: PengaturanWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const labels = STRINGS_ID.pengaturanPage.tabs;

  const rawTab = searchParams.get("tab");
  const activeTab: SettingsTabKey = isValidSettingsTab(rawTab) ? rawTab : "akun";

  const selectTab = (nextTab: SettingsTabKey) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextTab === "akun") {
      params.delete("tab");
    } else {
      params.set("tab", nextTab);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % SETTINGS_TAB_KEYS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + SETTINGS_TAB_KEYS.length) % SETTINGS_TAB_KEYS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = SETTINGS_TAB_KEYS.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const targetKey = SETTINGS_TAB_KEYS[nextIndex];
      if (targetKey) {
        selectTab(targetKey);
        document.getElementById(`settings-tab-${targetKey}`)?.focus();
      }
    }
  };

  const showAll = activeTab === "semua";

  return (
    <div className="flex flex-col gap-5">
      {/* Bilah pintas kategori menempel (sticky) saat halaman digulir */}
      <div
        role="tablist"
        aria-label={labels.navLabel}
        data-testid="settings-tab-nav"
        className="sticky top-[132px] z-10 flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-2 shadow-xs backdrop-blur-xs md:top-[64px]"
      >
        {SETTINGS_TAB_KEYS.map((key, idx) => {
          const Icon = TAB_ICONS[key];
          const isSelected = activeTab === key;
          const badge = key === "akun" ? userCount : key === "prodi" ? prodiCount : undefined;

          return (
            <button
              key={key}
              id={`settings-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              data-testid={`settings-tab-${key}`}
              onClick={() => selectTab(key)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                isSelected
                  ? "bg-[var(--brand-900)] text-white shadow-2xs"
                  : "bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              <Icon aria-hidden={true} className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">{labels[key]}</span>
              {badge !== undefined ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    isSelected
                      ? "bg-white/20 text-white"
                      : "bg-[var(--surface)] text-[var(--text-muted)]"
                  }`}
                >
                  {badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {showAll || activeTab === "akun" ? (
        <section aria-labelledby="settings-tab-akun">{akunSlot}</section>
      ) : null}

      {showAll || activeTab === "prodi" ? (
        <section aria-labelledby="settings-tab-prodi">{prodiSlot}</section>
      ) : null}

      {showAll || activeTab === "kriteria" ? (
        <section aria-labelledby="settings-tab-kriteria">{kriteriaSlot}</section>
      ) : null}

      {showAll || activeTab === "google" ? (
        <section aria-labelledby="settings-tab-google">{googleSlot}</section>
      ) : null}

      {showAll || activeTab === "riwayat" ? (
        <section aria-labelledby="settings-tab-riwayat" className="flex flex-col gap-5">
          {riwayatSlot}
        </section>
      ) : null}

      {showAll || activeTab === "profil" ? (
        <section aria-labelledby="settings-tab-profil">{profilSlot}</section>
      ) : null}
    </div>
  );
}
