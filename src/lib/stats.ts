import type { CriterionStats, Doc, Kriteria, Stats } from "@/lib/domain/types";

function roundPercentage(part: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.round((part / total) * 100);
}

/**
 * Menghitung seluruh metrik statistik dashboard akreditasi secara dinamis dari daftar dokumen.
 * Semua angka pada UI wajib berasal dari fungsi ini (tanpa penulisan angka manual).
 */
export function calculateStats(docs: readonly Pick<Doc, "status">[]): Stats {
  const kebutuhan = docs.length;
  let disetujui = 0;
  let menunggu = 0;
  let revisi = 0;
  let belum = 0;

  for (const doc of docs) {
    switch (doc.status) {
      case "DISETUJUI":
        disetujui += 1;
        break;
      case "MENUNGGU_VERIFIKASI":
        menunggu += 1;
        break;
      case "PERLU_REVISI":
        revisi += 1;
        break;
      case "BELUM_DIUNGGAH":
        belum += 1;
        break;
    }
  }

  const terunggah = kebutuhan - belum;

  return {
    kebutuhan,
    terunggah,
    disetujui,
    menunggu,
    revisi,
    belum,
    progresUnggah: roundPercentage(terunggah, kebutuhan),
    progresPersetujuan: roundPercentage(disetujui, kebutuhan),
    persenDisetujui: roundPercentage(disetujui, kebutuhan),
    persenMenunggu: roundPercentage(menunggu, kebutuhan),
    persenRevisi: roundPercentage(revisi, kebutuhan),
    persenBelum: roundPercentage(belum, kebutuhan),
  };
}

/**
 * Menyaring dokumen berdasarkan cakupan prodiId dan/atau kriteriaId.
 */
export function filterDocsByScope<T extends Pick<Doc, "prodiId" | "kriteriaId">>(
  docs: readonly T[],
  scope: { prodiId?: string; kriteriaId?: string },
): T[] {
  const normalizedProdi = scope.prodiId?.trim().toUpperCase();
  const normalizedKriteria = scope.kriteriaId?.trim().toUpperCase();

  return docs.filter((doc) => {
    if (normalizedProdi && doc.prodiId.toUpperCase() !== normalizedProdi) {
      return false;
    }
    if (normalizedKriteria && doc.kriteriaId.toUpperCase() !== normalizedKriteria) {
      return false;
    }
    return true;
  });
}

/**
 * Menghitung statistik berurutan untuk setiap kriteria K1-K9.
 */
export function calculateCriteriaStats(
  criteria: readonly Kriteria[],
  docs: readonly Pick<Doc, "kriteriaId" | "status">[],
): CriterionStats[] {
  const sortedCriteria = [...criteria].sort((a, b) => a.urutan - b.urutan);

  return sortedCriteria.map((kriteria) => {
    const criterionDocs = docs.filter(
      (doc) => doc.kriteriaId.toUpperCase() === kriteria.kriteriaId.toUpperCase(),
    );
    return {
      kriteria,
      stats: calculateStats(criterionDocs),
    };
  });
}
