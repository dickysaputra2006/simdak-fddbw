import type { Instrumen, Prodi } from "@/lib/domain/types";

export const DEFAULT_INSTRUMEN: Instrumen = {
  instrumenId: "IAPS-LAM-2024-SIM",
  nama: "Instrumen Akreditasi Program Studi (IAPS) – LAM (Simulasi)",
  versi: "2.0 (2024)",
  jumlahKriteria: 9,
  simulasi: true,
};

/**
 * Daftar resmi 5 Program Studi di lingkungan Fakultas Dharma Duta dan Brahma Widya.
 * Kode internal prodiId (PRODI-1, PRODI-2, PRODI-3, TI, PRODI-5) dipertahankan untuk kompatibilitas dokumen yang ada.
 */
export const INITIAL_PRODI_LIST: readonly Prodi[] = [
  {
    prodiId: "PRODI-1",
    kodeProdi: "01",
    nama: "Filsafat",
    aktif: true,
    instrumenId: DEFAULT_INSTRUMEN.instrumenId,
  },
  {
    prodiId: "PRODI-2",
    kodeProdi: "02",
    nama: "Pramuwisata dan Keagamaan",
    aktif: true,
    instrumenId: DEFAULT_INSTRUMEN.instrumenId,
  },
  {
    prodiId: "PRODI-3",
    kodeProdi: "03",
    nama: "Kepanditaan",
    aktif: true,
    instrumenId: DEFAULT_INSTRUMEN.instrumenId,
  },
  {
    prodiId: "TI",
    kodeProdi: "04",
    nama: "Teknologi Informasi",
    aktif: true,
    instrumenId: DEFAULT_INSTRUMEN.instrumenId,
  },
  {
    prodiId: "PRODI-5",
    kodeProdi: "05",
    nama: "Ilmu Komunikasi",
    aktif: true,
    instrumenId: DEFAULT_INSTRUMEN.instrumenId,
  },
];

export const DEFAULT_ACTIVE_PRODI_ID = "TI";

export function findProdiById(prodiId: string): Prodi | undefined {
  return INITIAL_PRODI_LIST.find((item) => item.prodiId.toUpperCase() === prodiId.toUpperCase());
}
