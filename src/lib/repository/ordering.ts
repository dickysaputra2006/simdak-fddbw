import type { AuditLogEntry, Doc } from "@/lib/domain/types";

/** Mengurutkan dokumen dari yang terakhir diperbarui; bila waktunya sama, menurut ID dokumen. */
export function compareDocsByLatestUpdate(a: Doc, b: Doc): number {
  const byTime = b.diperbaruiPada.localeCompare(a.diperbaruiPada);
  return byTime !== 0 ? byTime : a.docId.localeCompare(b.docId);
}

/**
 * Mengurutkan log dari yang terbaru. Baris log ditambahkan di bawah, jadi pada waktu yang sama
 * baris paling bawah dianggap paling baru.
 */
export function sortAuditLogsNewestFirst(logs: readonly AuditLogEntry[]): AuditLogEntry[] {
  return [...logs].reverse().sort((a, b) => b.waktu.localeCompare(a.waktu));
}
