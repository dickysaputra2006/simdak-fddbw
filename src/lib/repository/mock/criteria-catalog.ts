import { DEFAULT_INSTRUMEN } from "@/features/master-data/prodi-catalog";
import type { Kriteria, Subkriteria } from "@/lib/domain/types";

const INSTRUMEN_ID = DEFAULT_INSTRUMEN.instrumenId;

/**
 * Daftar 9 Kriteria Akreditasi standar fakultas beserta nama ikon.
 */
export const MOCK_KRITERIA_LIST: readonly Kriteria[] = [
  {
    kriteriaId: "K1",
    instrumenId: INSTRUMEN_ID,
    nama: "Visi, Misi, Tujuan, Strategi",
    urutan: 1,
    ikon: "target",
  },
  {
    kriteriaId: "K2",
    instrumenId: INSTRUMEN_ID,
    nama: "Tata Pamong & Kerja Sama",
    urutan: 2,
    ikon: "network",
  },
  {
    kriteriaId: "K3",
    instrumenId: INSTRUMEN_ID,
    nama: "Mahasiswa",
    urutan: 3,
    ikon: "users",
  },
  {
    kriteriaId: "K4",
    instrumenId: INSTRUMEN_ID,
    nama: "Sumber Daya Manusia",
    urutan: 4,
    ikon: "user-check",
  },
  {
    kriteriaId: "K5",
    instrumenId: INSTRUMEN_ID,
    nama: "Keuangan & Sarana Prasarana",
    urutan: 5,
    ikon: "database",
  },
  {
    kriteriaId: "K6",
    instrumenId: INSTRUMEN_ID,
    nama: "Pendidikan",
    urutan: 6,
    ikon: "book-open",
  },
  {
    kriteriaId: "K7",
    instrumenId: INSTRUMEN_ID,
    nama: "Penelitian",
    urutan: 7,
    ikon: "flask-conical",
  },
  {
    kriteriaId: "K8",
    instrumenId: INSTRUMEN_ID,
    nama: "Pengabdian kepada Masyarakat",
    urutan: 8,
    ikon: "hand-heart",
  },
  {
    kriteriaId: "K9",
    instrumenId: INSTRUMEN_ID,
    nama: "Luaran & Capaian",
    urutan: 9,
    ikon: "trophy",
  },
];

/**
 * Daftar lengkap Subkriteria K1.1 s.d. K9.3.
 */
export const MOCK_SUBKRITERIA_LIST: readonly Subkriteria[] = [
  // K1
  {
    subkriteriaId: "K1.1",
    kriteriaId: "K1",
    nama: "Visi, Misi, Tujuan, dan Strategi (VMTS)",
    urutan: 1,
  },
  {
    subkriteriaId: "K1.2",
    kriteriaId: "K1",
    nama: "Penyusunan dan Sosialisasi VMTS",
    urutan: 2,
  },
  {
    subkriteriaId: "K1.3",
    kriteriaId: "K1",
    nama: "Strategi Pencapaian dan Rencana Strategis",
    urutan: 3,
  },
  // K2
  { subkriteriaId: "K2.1", kriteriaId: "K2", nama: "Tata Pamong", urutan: 1 },
  {
    subkriteriaId: "K2.2",
    kriteriaId: "K2",
    nama: "Kepemimpinan dan Struktur Organisasi",
    urutan: 2,
  },
  { subkriteriaId: "K2.3", kriteriaId: "K2", nama: "Sistem Penjaminan Mutu", urutan: 3 },
  { subkriteriaId: "K2.4", kriteriaId: "K2", nama: "Kerja Sama", urutan: 4 },
  // K3
  { subkriteriaId: "K3.1", kriteriaId: "K3", nama: "Penerimaan Mahasiswa Baru", urutan: 1 },
  { subkriteriaId: "K3.2", kriteriaId: "K3", nama: "Layanan Kemahasiswaan", urutan: 2 },
  { subkriteriaId: "K3.3", kriteriaId: "K3", nama: "Prestasi dan Kegiatan Mahasiswa", urutan: 3 },
  { subkriteriaId: "K3.4", kriteriaId: "K3", nama: "Alumni dan Penelusuran Lulusan", urutan: 4 },
  // K4
  { subkriteriaId: "K4.1", kriteriaId: "K4", nama: "Profil Dosen", urutan: 1 },
  {
    subkriteriaId: "K4.2",
    kriteriaId: "K4",
    nama: "Kualifikasi dan Sertifikasi Dosen",
    urutan: 2,
  },
  { subkriteriaId: "K4.3", kriteriaId: "K4", nama: "Beban Kerja dan Kinerja Dosen", urutan: 3 },
  { subkriteriaId: "K4.4", kriteriaId: "K4", nama: "Pengembangan Dosen", urutan: 4 },
  { subkriteriaId: "K4.5", kriteriaId: "K4", nama: "Tenaga Kependidikan", urutan: 5 },
  // K5
  { subkriteriaId: "K5.1", kriteriaId: "K5", nama: "Keuangan", urutan: 1 },
  { subkriteriaId: "K5.2", kriteriaId: "K5", nama: "Sarana dan Prasarana", urutan: 2 },
  {
    subkriteriaId: "K5.3",
    kriteriaId: "K5",
    nama: "Laboratorium dan Sistem Informasi",
    urutan: 3,
  },
  // K6
  { subkriteriaId: "K6.1", kriteriaId: "K6", nama: "Kurikulum", urutan: 1 },
  {
    subkriteriaId: "K6.2",
    kriteriaId: "K6",
    nama: "Rencana dan Pelaksanaan Pembelajaran",
    urutan: 2,
  },
  { subkriteriaId: "K6.3", kriteriaId: "K6", nama: "Evaluasi Pembelajaran", urutan: 3 },
  { subkriteriaId: "K6.4", kriteriaId: "K6", nama: "Suasana Akademik", urutan: 4 },
  {
    subkriteriaId: "K6.5",
    kriteriaId: "K6",
    nama: "Tugas Akhir dan Kompetensi Lulusan",
    urutan: 5,
  },
  // K7
  {
    subkriteriaId: "K7.1",
    kriteriaId: "K7",
    nama: "Peta Jalan dan Kebijakan Penelitian",
    urutan: 1,
  },
  { subkriteriaId: "K7.2", kriteriaId: "K7", nama: "Penelitian Dosen", urutan: 2 },
  {
    subkriteriaId: "K7.3",
    kriteriaId: "K7",
    nama: "Penelitian yang Melibatkan Mahasiswa",
    urutan: 3,
  },
  { subkriteriaId: "K7.4", kriteriaId: "K7", nama: "Pendanaan Penelitian", urutan: 4 },
  // K8
  {
    subkriteriaId: "K8.1",
    kriteriaId: "K8",
    nama: "Kebijakan Pengabdian kepada Masyarakat",
    urutan: 1,
  },
  {
    subkriteriaId: "K8.2",
    kriteriaId: "K8",
    nama: "Pengabdian kepada Masyarakat oleh Dosen",
    urutan: 2,
  },
  {
    subkriteriaId: "K8.3",
    kriteriaId: "K8",
    nama: "Pengabdian yang Melibatkan Mahasiswa",
    urutan: 3,
  },
  {
    subkriteriaId: "K8.4",
    kriteriaId: "K8",
    nama: "Pendanaan dan Kemitraan Pengabdian",
    urutan: 4,
  },
  // K9
  { subkriteriaId: "K9.1", kriteriaId: "K9", nama: "Publikasi Ilmiah", urutan: 1 },
  { subkriteriaId: "K9.2", kriteriaId: "K9", nama: "HKI dan Karya Inovatif", urutan: 2 },
  { subkriteriaId: "K9.3", kriteriaId: "K9", nama: "Capaian Lulusan", urutan: 3 },
];
