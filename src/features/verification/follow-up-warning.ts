import type { VerificationFollowUp } from "@/lib/domain/types";

const FOLLOW_UP_LABELS: Record<VerificationFollowUp, string> = {
  catatan: "catatan verifikasi",
  log: "log aktivitas",
  notifikasi: "notifikasi",
  riwayat: "riwayat verifikasi",
};

const FOLLOW_UP_ADVICE: Partial<Record<VerificationFollowUp, string>> = {
  catatan: "Tambahkan kembali catatan Anda dari halaman rincian dokumen.",
  notifikasi: "Beri tahu pihak terkait secara langsung.",
};

/** Peringatan untuk keputusan yang sudah tersimpan tetapi tidak lengkap; `null` bila tidak ada masalah. */
export function buildVerificationWarning(
  failedFollowUps: readonly VerificationFollowUp[],
  hasFreshDetail: boolean,
): string | null {
  const sentences: string[] = [];
  if (failedFollowUps.length > 0) {
    const labels = new Intl.ListFormat("id-ID").format(
      failedFollowUps.map((part) => FOLLOW_UP_LABELS[part]),
    );
    sentences.push(`Keputusan Anda sudah tersimpan, tetapi ${labels} gagal dicatat.`);
    for (const part of failedFollowUps) {
      const advice = FOLLOW_UP_ADVICE[part];
      if (advice) {
        sentences.push(advice);
      }
    }
  }
  if (!hasFreshDetail) {
    if (sentences.length === 0) {
      sentences.push("Keputusan Anda sudah tersimpan.");
    }
    sentences.push("Rincian terbaru belum dapat dimuat; muat ulang halaman ini.");
  }
  return sentences.length > 0 ? sentences.join(" ") : null;
}
