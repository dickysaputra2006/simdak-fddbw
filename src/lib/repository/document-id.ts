const DOC_NUMBER_MIN_DIGITS = 3;

/**
 * Membentuk ID dokumen berikutnya untuk satu prodi. `usedDocIds` harus memuat juga ID dokumen yang
 * sudah dihapus (dari versi, catatan, dan log) supaya riwayat lama tidak menempel pada dokumen baru.
 */
export function buildNextDocumentId(prodiId: string, usedDocIds: Iterable<string>): string {
  const prefix = `DOC-${prodiId.toUpperCase()}-`;
  let highestNumber = 0;
  for (const usedId of usedDocIds) {
    const docId = usedId.trim().toUpperCase();
    const suffix = docId.slice(prefix.length);
    if (docId.startsWith(prefix) && /^\d+$/.test(suffix)) {
      highestNumber = Math.max(highestNumber, Number.parseInt(suffix, 10));
    }
  }
  return `${prefix}${String(highestNumber + 1).padStart(DOC_NUMBER_MIN_DIGITS, "0")}`;
}
