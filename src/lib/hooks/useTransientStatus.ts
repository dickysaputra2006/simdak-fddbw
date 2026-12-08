"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const DEFAULT_STATUS_TIMEOUT_MS = 4000;

/**
 * Mengelola pesan status sementara (auto-hilang setelah durasi tertentu) untuk umpan balik aksi.
 */
export function useTransientStatus(durationMs = DEFAULT_STATUS_TIMEOUT_MS) {
  const [message, setMessage] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearStatus = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setMessage(null);
  }, []);

  const showStatus = useCallback(
    (nextMessage: string) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      setMessage(nextMessage);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setMessage(null);
      }, durationMs);
    },
    [durationMs],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { message, showStatus, clearStatus };
}
