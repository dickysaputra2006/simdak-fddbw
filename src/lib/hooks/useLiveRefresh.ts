"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { handleUnauthorizedRedirect } from "@/lib/api-client";
import { formatDateTimeWib } from "@/lib/format";

const RECHECK_COOLDOWN_MS = 5_000;

export interface LiveRefreshState {
  lastUpdatedLabel: string | null;
  justRefreshed: boolean;
}

/**
 * Memeriksa perubahan dokumen di server hanya saat tab browser dibuka kembali
 * (visibilitychange / window focus), lalu memanggil `router.refresh()` bila ada perubahan baru.
 */
export function useLiveRefresh(enabled: boolean, onRefreshed?: () => void): LiveRefreshState {
  const router = useRouter();
  const markerRef = useRef<string | null>(null);
  const lastCheckAtRef = useRef<number>(0);
  const refreshTimerRef = useRef<number | null>(null);
  const onRefreshedRef = useRef(onRefreshed);

  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string | null>(null);
  const [justRefreshed, setJustRefreshed] = useState(false);

  // Disimpan di ref agar render ulang tidak mengulang pencatatan penanda awal dan melewatkan perubahan.
  useEffect(() => {
    onRefreshedRef.current = onRefreshed;
  }, [onRefreshed]);

  const checkForChanges = useCallback(async () => {
    if (!enabled) {
      return;
    }
    const now = Date.now();
    if (now - lastCheckAtRef.current < RECHECK_COOLDOWN_MS) {
      return;
    }
    lastCheckAtRef.current = now;

    try {
      const res = await fetch("/api/documents/changes", { cache: "no-store" });
      if (res.status === 401) {
        handleUnauthorizedRedirect();
        return;
      }
      if (!res.ok) {
        return;
      }
      const data = (await res.json()) as { marker?: string; checkedAt?: string };
      const nextMarker = typeof data.marker === "string" ? data.marker : null;
      if (!nextMarker) {
        return;
      }

      if (markerRef.current === null) {
        markerRef.current = nextMarker;
        return;
      }

      if (markerRef.current !== nextMarker) {
        markerRef.current = nextMarker;
        setLastUpdatedLabel(formatDateTimeWib(data.checkedAt ?? new Date().toISOString()));
        setJustRefreshed(true);
        router.refresh();
        onRefreshedRef.current?.();

        if (refreshTimerRef.current !== null) {
          window.clearTimeout(refreshTimerRef.current);
        }
        refreshTimerRef.current = window.setTimeout(() => {
          setJustRefreshed(false);
        }, 4_500);
      }
    } catch {
      // Abaikan gangguan jaringan sesaat saat memeriksa perubahan latar.
    }
  }, [enabled, router]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;
    fetch("/api/documents/changes", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401 && !cancelled) {
          handleUnauthorizedRedirect();
          return;
        }
        if (!res.ok || cancelled) {
          return;
        }
        const data = (await res.json()) as { marker?: string };
        if (!cancelled && typeof data.marker === "string") {
          markerRef.current = data.marker;
          lastCheckAtRef.current = Date.now();
        }
      })
      .catch(() => {
        // Abaikan kegagalan inisialisasi penanda awal.
      });

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkForChanges();
      }
    };

    const handleFocus = () => {
      if (document.visibilityState === "visible") {
        void checkForChanges();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
    };
  }, [enabled, checkForChanges]);

  return { lastUpdatedLabel, justRefreshed };
}
