# SEED_DATA.md — Data Awal Prodi TI (250 Dokumen)

> Sumber kebenaran untuk data contoh prototipe. Berkas mesin-baca: `documents.seed.csv` (250 baris, kolom sesuai `DATA_MODEL.md`). Semua angka di dashboard **dihitung dari data ini**, tidak ditulis manual di komponen.

## Catatan Penting

- Daftar **subkriteria dan nama dokumen** adalah struktur kerja internal SIMDAK berdasarkan bukti akreditasi yang lazim. **Wajib dicocokkan** dengan matriks dokumen resmi instrumen LAM yang berlaku sebelum dipakai untuk akreditasi nyata. Nama kriteria K1–K9 mengikuti mockup dan juga perlu diverifikasi.
- Status dibagi acak-deterministik (seed tetap) agar terlihat realistis dan hasilnya selalu sama.
- `DOC-TI-001`, `002`, `003` dikunci agar sama dengan mockup (lihat di bawah). Nomor `004`–`250` berurutan menurut urutan K1→K9, melewati tiga nomor tersebut. Jadi nomor dokumen adalah **nomor registrasi**, bukan urutan kriteria.

## Dokumen Terkunci (sesuai mockup)

| ID | Nama | Subkriteria | Status |
| :-- | :-- | :-- | :-- |
| DOC-TI-001 | SK Kurikulum Prodi TI 2026 | K6.1 Kurikulum | Menunggu LPM |
| DOC-TI-002 | Rencana Pembelajaran Semester | K6.2 Rencana dan Pelaksanaan Pembelajaran | Disetujui |
| DOC-TI-003 | Laporan Evaluasi Pembelajaran | K6.3 Evaluasi Pembelajaran | Perlu Revisi |

Detail `DOC-TI-003` (persis mockup mobile): PDF, versi `v1` diunggah **3 Nov 2026, 10.15 WIB**, pengunggah `Operator TI`, ukuran **2,8 MB**, deskripsi *"Laporan evaluasi pelaksanaan pembelajaran Semester Ganjil 2025/2026."*, status `Perlu Revisi` dengan satu catatan dari Dekan di tab `Catatan LPM`.

Mockup menampilkan `DOC-TI-001` sebagai Menunggu LPM dan `DOC-TI-002` sebagai Disetujui (daftar *Dokumen Terbaru* di dashboard mobile). Seed mengikuti itu.

## Distribusi per Kriteria

Unggah% = (Disetujui + Menunggu + Revisi) ÷ Kebutuhan. Setuju% = Disetujui ÷ Kebutuhan. Pembulatan: `Math.round`.

Kolom Kebutuhan, Terunggah, Disetujui, Belum, Unggah%, dan Setuju% **sama persis dengan kartu K1–K9 di mockup desktop**. Mockup hanya menunjukkan angka kuning (Menunggu + Revisi digabung) dan merah `0` pada tiap kartu, padahal ringkasan atas mockup menyebut 30 Menunggu dan 10 Revisi. Seed memisahkannya sehingga total tepat 30 dan 10, sehingga titik merah di sebagian kartu bernilai di atas 0.

| Kode | Kriteria | Kebutuhan | Terunggah | Disetujui | Menunggu | Revisi | Belum | Unggah% | Setuju% |
| :-- | :-- | --: | --: | --: | --: | --: | --: | --: | --: |
| K1 | Visi, Misi, Tujuan, Strategi | 25 | 20 | 16 | 3 | 1 | 5 | 80% | 64% |
| K2 | Tata Pamong & Kerja Sama | 25 | 20 | 16 | 4 | 0 | 5 | 80% | 64% |
| K3 | Mahasiswa | 30 | 23 | 18 | 3 | 2 | 7 | 77% | 60% |
| K4 | Sumber Daya Manusia | 25 | 18 | 14 | 3 | 1 | 7 | 72% | 56% |
| K5 | Keuangan & Sarana Prasarana | 35 | 28 | 22 | 4 | 2 | 7 | 80% | 63% |
| K6 | Pendidikan | 35 | 29 | 24 | 4 | 1 | 6 | 83% | 69% |
| K7 | Penelitian | 25 | 19 | 15 | 3 | 1 | 6 | 76% | 60% |
| K8 | Pengabdian kepada Masyarakat | 25 | 20 | 16 | 3 | 1 | 5 | 80% | 64% |
| K9 | Luaran & Capaian | 25 | 18 | 14 | 3 | 1 | 7 | 72% | 56% |
| **Total** | | **250** | **195** | **155** | **30** | **10** | **55** | **78%** | **62%** |

## Katalog Dokumen


### K1 — Visi, Misi, Tujuan, Strategi


**K1.1 Visi, Misi, Tujuan, dan Strategi (VMTS)**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-004 | SK Penetapan Visi, Misi, Tujuan, dan Strategi Prodi TI | Disetujui |
| DOC-TI-005 | Dokumen Visi, Misi, Tujuan, dan Strategi (VMTS) Prodi TI | Disetujui |
| DOC-TI-006 | Berita Acara Rapat Perumusan VMTS Prodi TI | Menunggu LPM |
| DOC-TI-007 | Dokumen Visi dan Misi Fakultas Dharma Duta dan Brahma Widya | Belum Diunggah |
| DOC-TI-008 | Dokumen Visi dan Misi Institusi | Belum Diunggah |
| DOC-TI-009 | Matriks Keselarasan VMTS Prodi, Fakultas, dan Institusi | Belum Diunggah |
| DOC-TI-010 | Laporan Evaluasi Capaian VMTS Tahun 2025 | Disetujui |
| DOC-TI-011 | Daftar Hadir dan Notulen Lokakarya Penyusunan VMTS | Menunggu LPM |
| DOC-TI-012 | Dokumen Nilai-Nilai Dasar dan Budaya Akademik Prodi TI | Disetujui |
| DOC-TI-013 | Dokumen Rumusan Tujuan dan Sasaran Strategis Prodi TI | Disetujui |

**K1.2 Penyusunan dan Sosialisasi VMTS**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-014 | Laporan Sosialisasi VMTS kepada Dosen dan Tenaga Kependidikan | Disetujui |
| DOC-TI-015 | Bukti Publikasi VMTS pada Laman Resmi Prodi TI | Disetujui |
| DOC-TI-016 | Materi dan Dokumentasi Sosialisasi VMTS kepada Mahasiswa Baru | Disetujui |
| DOC-TI-017 | Hasil Survei Pemahaman VMTS oleh Pemangku Kepentingan | Menunggu LPM |
| DOC-TI-018 | Notulen Rapat Tinjauan VMTS Bersama Pemangku Kepentingan | Perlu Revisi |
| DOC-TI-019 | SK Tim Penyusun VMTS Prodi TI | Disetujui |
| DOC-TI-020 | Bukti Pemasangan Media Informasi VMTS di Lingkungan Prodi | Disetujui |

**K1.3 Strategi Pencapaian dan Rencana Strategis**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-021 | Rencana Strategis (Renstra) Prodi TI 2026–2030 | Disetujui |
| DOC-TI-022 | Rencana Operasional Prodi TI Tahun Akademik 2026/2027 | Disetujui |
| DOC-TI-023 | Matriks Indikator Kinerja Utama (IKU) Prodi TI | Belum Diunggah |
| DOC-TI-024 | Laporan Capaian Renstra Prodi TI Tahun 2025 | Belum Diunggah |
| DOC-TI-025 | Dokumen Analisis SWOT Prodi TI | Disetujui |
| DOC-TI-026 | Laporan Monitoring dan Evaluasi Rencana Operasional Semester Ganjil | Disetujui |
| DOC-TI-027 | Dokumen Program Kerja Tahunan Prodi TI 2026 | Disetujui |
| DOC-TI-028 | Laporan Realisasi Program Kerja Prodi TI Tahun 2025 | Disetujui |

### K2 — Tata Pamong & Kerja Sama


**K2.1 Tata Pamong**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-029 | Dokumen Sistem Tata Pamong Prodi TI | Disetujui |
| DOC-TI-030 | Pedoman Tata Kelola Fakultas Dharma Duta dan Brahma Widya | Disetujui |
| DOC-TI-031 | Salinan Statuta atau Peraturan Dasar Institusi | Disetujui |
| DOC-TI-032 | SK Pembagian Tugas dan Wewenang Pimpinan Prodi TI | Disetujui |
| DOC-TI-033 | Pedoman Kode Etik Dosen dan Tenaga Kependidikan | Belum Diunggah |
| DOC-TI-034 | Pedoman Pencegahan dan Penanganan Kekerasan di Lingkungan Kampus | Disetujui |
| DOC-TI-035 | Dokumen Mekanisme Pengambilan Keputusan Prodi | Disetujui |
| DOC-TI-036 | Laporan Evaluasi Efektivitas Tata Pamong Tahun 2025 | Disetujui |

**K2.2 Kepemimpinan dan Struktur Organisasi**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-037 | Bagan Struktur Organisasi dan Tata Kerja Prodi TI | Menunggu LPM |
| DOC-TI-038 | SK Pengangkatan Ketua Program Studi TI | Menunggu LPM |
| DOC-TI-039 | SK Pengangkatan Sekretaris Prodi dan Koordinator Laboratorium | Disetujui |
| DOC-TI-040 | Dokumen Uraian Tugas dan Fungsi Jabatan Prodi TI | Disetujui |
| DOC-TI-041 | Laporan Hasil Penilaian Kinerja Pimpinan Prodi TI | Belum Diunggah |
| DOC-TI-042 | Hasil Survei Kepuasan terhadap Kepemimpinan Prodi | Disetujui |

**K2.3 Sistem Penjaminan Mutu**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-043 | Kebijakan Mutu Prodi TI | Disetujui |
| DOC-TI-044 | Manual Mutu dan Standar Mutu Prodi TI | Disetujui |
| DOC-TI-045 | SK Pembentukan Gugus Penjaminan Mutu Prodi | Disetujui |
| DOC-TI-046 | Laporan Audit Mutu Internal (AMI) Prodi TI Tahun 2025 | Belum Diunggah |
| DOC-TI-047 | Laporan Rapat Tinjauan Manajemen Prodi TI | Menunggu LPM |
| DOC-TI-048 | Laporan Tindak Lanjut Temuan Audit Mutu Internal | Belum Diunggah |

**K2.4 Kerja Sama**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-049 | Daftar Mitra Kerja Sama Prodi TI Tahun 2026 | Disetujui |
| DOC-TI-050 | Naskah Perjanjian Kerja Sama dengan Mitra Industri | Menunggu LPM |
| DOC-TI-051 | Naskah Perjanjian Kerja Sama dengan Perguruan Tinggi Mitra | Disetujui |
| DOC-TI-052 | Laporan Pelaksanaan Kerja Sama Bidang Pendidikan | Disetujui |
| DOC-TI-053 | Laporan Evaluasi Kepuasan Mitra Kerja Sama | Belum Diunggah |

### K3 — Mahasiswa


**K3.1 Penerimaan Mahasiswa Baru**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-054 | Kebijakan dan Pedoman Penerimaan Mahasiswa Baru | Disetujui |
| DOC-TI-055 | Pengumuman dan Brosur Penerimaan Mahasiswa Baru 2026/2027 | Belum Diunggah |
| DOC-TI-056 | Rekapitulasi Pendaftar, Lulus Seleksi, dan Registrasi 5 Tahun Terakhir | Disetujui |
| DOC-TI-057 | SK Panitia Penerimaan Mahasiswa Baru Prodi TI | Perlu Revisi |
| DOC-TI-058 | Laporan Evaluasi Proses Seleksi Mahasiswa Baru | Disetujui |
| DOC-TI-059 | Data Mahasiswa Aktif Prodi TI per Semester | Belum Diunggah |
| DOC-TI-060 | Pedoman Rekognisi Pembelajaran Lampau dan Mahasiswa Pindahan | Belum Diunggah |
| DOC-TI-061 | Rekapitulasi Rasio Pendaftar terhadap Daya Tampung Prodi TI | Disetujui |

**K3.2 Layanan Kemahasiswaan**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-062 | Pedoman Layanan Bimbingan dan Konseling Mahasiswa | Belum Diunggah |
| DOC-TI-063 | Pedoman Pembimbingan Akademik | Belum Diunggah |
| DOC-TI-064 | Laporan Pelaksanaan Pembimbingan Akademik Semester Ganjil 2025/2026 | Disetujui |
| DOC-TI-065 | Pedoman Pemberian Beasiswa Mahasiswa | Disetujui |
| DOC-TI-066 | Daftar Penerima Beasiswa Prodi TI Tahun 2025 | Belum Diunggah |
| DOC-TI-067 | Hasil Survei Kepuasan Mahasiswa terhadap Layanan Kemahasiswaan | Disetujui |
| DOC-TI-068 | Dokumen Layanan Kesehatan dan Kesejahteraan Mahasiswa | Menunggu LPM |

**K3.3 Prestasi dan Kegiatan Mahasiswa**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-069 | Daftar Prestasi Akademik dan Non-Akademik Mahasiswa TI | Menunggu LPM |
| DOC-TI-070 | Laporan Kegiatan Himpunan Mahasiswa Prodi TI | Belum Diunggah |
| DOC-TI-071 | Sertifikat dan Bukti Juara Lomba Bidang Teknologi Informasi | Disetujui |
| DOC-TI-072 | Laporan Pembinaan Minat dan Bakat Mahasiswa | Disetujui |
| DOC-TI-073 | Laporan Kegiatan Pelatihan Soft Skill Mahasiswa | Disetujui |
| DOC-TI-074 | Laporan Kegiatan Seminar dan Workshop Mahasiswa | Disetujui |
| DOC-TI-075 | Daftar Kegiatan Organisasi Kemahasiswaan Tahun 2025 | Disetujui |

**K3.4 Alumni dan Penelusuran Lulusan**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-076 | Data Alumni Prodi TI | Disetujui |
| DOC-TI-077 | Laporan Hasil Penelusuran Lulusan (Tracer Study) 2025 | Disetujui |
| DOC-TI-078 | Rekapitulasi Masa Tunggu Lulusan Memperoleh Pekerjaan Pertama | Disetujui |
| DOC-TI-079 | Hasil Survei Kepuasan Pengguna Lulusan | Disetujui |
| DOC-TI-080 | Dokumen Pembentukan dan Program Kerja Ikatan Alumni Prodi TI | Disetujui |
| DOC-TI-081 | Laporan Kegiatan Temu Alumni dan Kuliah Tamu Alumni | Disetujui |
| DOC-TI-082 | Daftar Pengguna Lulusan dan Mitra Penyerap Lulusan | Menunggu LPM |
| DOC-TI-083 | Rekapitulasi Respon Alumni terhadap Survei Relevansi Kurikulum | Perlu Revisi |

### K4 — Sumber Daya Manusia


**K4.1 Profil Dosen**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-084 | Daftar Dosen Tetap Prodi TI Beserta Kualifikasi | Belum Diunggah |
| DOC-TI-085 | SK Penugasan Dosen Tetap Prodi TI | Menunggu LPM |
| DOC-TI-086 | Rekapitulasi Rasio Dosen terhadap Mahasiswa | Belum Diunggah |
| DOC-TI-087 | Rekapitulasi Dosen Tetap Berdasarkan Jabatan Fungsional | Disetujui |
| DOC-TI-088 | Salinan Ijazah Pendidikan Terakhir Dosen Tetap | Belum Diunggah |
| DOC-TI-089 | Daftar Dosen Tidak Tetap dan Dosen Praktisi | Disetujui |
| DOC-TI-090 | Laporan Evaluasi Kecukupan Dosen Prodi TI | Menunggu LPM |

**K4.2 Kualifikasi dan Sertifikasi Dosen**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-091 | Rekapitulasi Dosen Bersertifikat Pendidik | Belum Diunggah |
| DOC-TI-092 | Salinan Sertifikat Pendidik Dosen Tetap | Disetujui |
| DOC-TI-093 | Rekapitulasi Dosen Bersertifikat Kompetensi Bidang TI | Disetujui |
| DOC-TI-094 | Daftar Dosen dengan NIDN dan NIDK | Belum Diunggah |
| DOC-TI-095 | Rekapitulasi Jabatan Fungsional Lektor dan Lektor Kepala | Disetujui |
| DOC-TI-096 | Laporan Evaluasi Kualifikasi Dosen terhadap Kebutuhan Kurikulum | Disetujui |

**K4.3 Beban Kerja dan Kinerja Dosen**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-097 | Pedoman Beban Kerja Dosen (BKD) | Disetujui |
| DOC-TI-098 | Rekapitulasi Laporan BKD Semester Ganjil 2025/2026 | Disetujui |
| DOC-TI-099 | Daftar Dosen Pembimbing Tugas Akhir dan Jumlah Bimbingan | Belum Diunggah |
| DOC-TI-100 | Jadwal Mengajar dan Rekapitulasi Beban SKS Dosen | Disetujui |
| DOC-TI-101 | Laporan Evaluasi Kinerja Dosen oleh Mahasiswa (EDOM) | Disetujui |

**K4.4 Pengembangan Dosen**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-102 | Rencana Pengembangan Dosen Prodi TI | Disetujui |
| DOC-TI-103 | SK Tugas Belajar Dosen (Bukti Studi Lanjut) | Menunggu LPM |
| DOC-TI-104 | Laporan Pelatihan dan Peningkatan Kompetensi Dosen | Disetujui |
| DOC-TI-105 | Laporan Evaluasi Program Pengembangan Dosen | Perlu Revisi |

**K4.5 Tenaga Kependidikan**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-106 | Daftar Tenaga Kependidikan Prodi TI | Disetujui |
| DOC-TI-107 | Rekapitulasi Kualifikasi Pranata Laboratorium dan Teknisi | Disetujui |
| DOC-TI-108 | Hasil Survei Kepuasan terhadap Layanan Tenaga Kependidikan | Belum Diunggah |

### K5 — Keuangan & Sarana Prasarana


**K5.1 Keuangan**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-109 | Rencana Kerja dan Anggaran Prodi TI Tahun 2026 | Disetujui |
| DOC-TI-110 | Laporan Realisasi Anggaran Prodi TI Tahun 2025 | Menunggu LPM |
| DOC-TI-111 | Rekapitulasi Sumber Dana Operasional Pendidikan | Menunggu LPM |
| DOC-TI-112 | Rekapitulasi Dana Penelitian dan Pengabdian kepada Masyarakat | Disetujui |
| DOC-TI-113 | Laporan Keuangan Fakultas yang Telah Diaudit | Disetujui |
| DOC-TI-114 | Pedoman Pengelolaan Keuangan Fakultas | Disetujui |
| DOC-TI-115 | Rekapitulasi Biaya Operasional Pendidikan per Mahasiswa | Disetujui |
| DOC-TI-116 | Laporan Evaluasi Kecukupan Dana Operasional Prodi | Disetujui |
| DOC-TI-117 | Dokumen Kebijakan Alokasi Dana Pendidikan, Penelitian, dan Pengabdian | Disetujui |
| DOC-TI-118 | Rekapitulasi Dana Pengembangan Sarana dan Prasarana | Disetujui |
| DOC-TI-119 | Laporan Pertanggungjawaban Dana Kegiatan Kemahasiswaan | Belum Diunggah |

**K5.2 Sarana dan Prasarana**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-120 | Daftar Aset Ruang Kuliah dan Ruang Dosen | Disetujui |
| DOC-TI-121 | Denah Gedung dan Ruang Fakultas | Disetujui |
| DOC-TI-122 | Daftar Inventaris Sarana Pembelajaran Prodi TI | Disetujui |
| DOC-TI-123 | Rekapitulasi Fasilitas Perpustakaan dan Koleksi Bidang TI | Belum Diunggah |
| DOC-TI-124 | Pedoman Pemeliharaan Sarana dan Prasarana | Perlu Revisi |
| DOC-TI-125 | Laporan Pemeliharaan Sarana dan Prasarana Tahun 2025 | Disetujui |
| DOC-TI-126 | Dokumen Fasilitas Penunjang Kehidupan Kampus | Disetujui |
| DOC-TI-127 | Dokumen Aksesibilitas bagi Mahasiswa Berkebutuhan Khusus | Disetujui |
| DOC-TI-128 | Hasil Survei Kepuasan Mahasiswa terhadap Sarana dan Prasarana | Belum Diunggah |
| DOC-TI-129 | Daftar Ruang Seminar dan Ruang Rapat Fakultas | Disetujui |
| DOC-TI-130 | Dokumen Fasilitas Keselamatan dan Kesehatan Kerja Kampus | Belum Diunggah |
| DOC-TI-131 | Rekapitulasi Ketersediaan Ruang Belajar Mandiri dan Area Diskusi | Disetujui |

**K5.3 Laboratorium dan Sistem Informasi**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-132 | Daftar Peralatan Laboratorium Komputer | Disetujui |
| DOC-TI-133 | Daftar Perangkat Lunak Berlisensi dan Perangkat Lunak Sumber Terbuka | Disetujui |
| DOC-TI-134 | Spesifikasi Laboratorium Jaringan Komputer | Belum Diunggah |
| DOC-TI-135 | Jadwal Penggunaan Laboratorium Prodi TI | Menunggu LPM |
| DOC-TI-136 | Pedoman Keselamatan dan Tata Tertib Laboratorium | Perlu Revisi |
| DOC-TI-137 | Dokumen Sistem Informasi Akademik dan Prosedur Pencadangan Data | Disetujui |
| DOC-TI-138 | Spesifikasi Bandwidth dan Jaringan Internet Kampus | Disetujui |
| DOC-TI-139 | Laporan Evaluasi Layanan Sistem Informasi | Disetujui |
| DOC-TI-140 | Daftar Perangkat Komputer Mahasiswa dan Rasio terhadap Jumlah Mahasiswa | Belum Diunggah |
| DOC-TI-141 | Spesifikasi Laboratorium Basis Data dan Rekayasa Perangkat Lunak | Belum Diunggah |
| DOC-TI-142 | Dokumen Kebijakan Keamanan Informasi dan Akses Data | Menunggu LPM |
| DOC-TI-143 | Laporan Pemeliharaan Perangkat Laboratorium Tahun 2025 | Disetujui |

### K6 — Pendidikan


**K6.1 Kurikulum**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-001 | SK Kurikulum Prodi TI 2026 | Menunggu LPM |
| DOC-TI-144 | Dokumen Kurikulum Prodi TI 2026 (Struktur dan Daftar Mata Kuliah) | Disetujui |
| DOC-TI-145 | Matriks Capaian Pembelajaran Lulusan (CPL) dan Mata Kuliah | Disetujui |
| DOC-TI-146 | Berita Acara Rapat Peninjauan Kurikulum | Belum Diunggah |
| DOC-TI-147 | Laporan Evaluasi dan Tinjauan Kurikulum Tahun 2025 | Menunggu LPM |
| DOC-TI-148 | Dokumen Profil Lulusan dan Rumusan CPL Prodi TI | Disetujui |
| DOC-TI-149 | Pedoman Implementasi Merdeka Belajar Kampus Merdeka (MBKM) Prodi TI | Menunggu LPM |
| DOC-TI-150 | Dokumen Kesesuaian Kurikulum dengan Kerangka Kualifikasi Nasional Indonesia (KKNI) | Disetujui |

**K6.2 Rencana dan Pelaksanaan Pembelajaran**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-002 | Rencana Pembelajaran Semester | Disetujui |
| DOC-TI-151 | Kumpulan RPS Mata Kuliah Semester Ganjil 2026/2027 | Belum Diunggah |
| DOC-TI-152 | Kontrak Perkuliahan dan Silabus Mata Kuliah Inti | Disetujui |
| DOC-TI-153 | Jadwal Perkuliahan Semester Ganjil 2026/2027 | Disetujui |
| DOC-TI-154 | Rekapitulasi Kehadiran Dosen dan Mahasiswa dalam Perkuliahan | Disetujui |
| DOC-TI-155 | Pedoman Penyelenggaraan Pembelajaran Daring dan Luring | Disetujui |
| DOC-TI-156 | Bahan Ajar dan Modul Praktikum Mata Kuliah Pemrograman | Disetujui |
| DOC-TI-157 | Laporan Pelaksanaan Pembelajaran Berbasis Proyek | Disetujui |
| DOC-TI-158 | Laporan Monitoring Pelaksanaan Pembelajaran oleh Gugus Mutu | Disetujui |

**K6.3 Evaluasi Pembelajaran**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-003 | Laporan Evaluasi Pembelajaran | Perlu Revisi |
| DOC-TI-159 | Pedoman Penilaian Hasil Belajar Mahasiswa | Disetujui |
| DOC-TI-160 | Contoh Soal dan Rubrik Penilaian UTS dan UAS | Disetujui |
| DOC-TI-161 | Rekapitulasi Nilai dan Distribusi Kelulusan Mata Kuliah | Belum Diunggah |
| DOC-TI-162 | Laporan Pengukuran Ketercapaian CPL | Disetujui |
| DOC-TI-163 | Laporan Rapat Evaluasi Hasil Belajar dan Perbaikan Pembelajaran | Disetujui |
| DOC-TI-164 | Laporan Tindak Lanjut Evaluasi Pembelajaran | Disetujui |

**K6.4 Suasana Akademik**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-165 | Pedoman Kebebasan Akademik dan Mimbar Akademik | Disetujui |
| DOC-TI-166 | Jadwal dan Laporan Kuliah Umum serta Kuliah Tamu | Disetujui |
| DOC-TI-167 | Laporan Kegiatan Seminar Ilmiah Prodi TI | Disetujui |
| DOC-TI-168 | Laporan Interaksi Dosen dan Mahasiswa dalam Kegiatan Akademik | Menunggu LPM |
| DOC-TI-169 | Laporan Kegiatan Kompetisi Pemrograman Mahasiswa | Belum Diunggah |

**K6.5 Tugas Akhir dan Kompetensi Lulusan**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-170 | Pedoman Penulisan Tugas Akhir Prodi TI | Disetujui |
| DOC-TI-171 | Rekapitulasi Lama Studi dan Kelulusan Tepat Waktu | Disetujui |
| DOC-TI-172 | Daftar Tugas Akhir Mahasiswa yang Telah Lulus | Belum Diunggah |
| DOC-TI-173 | Pedoman Pelaksanaan Magang dan Praktik Kerja Lapangan | Belum Diunggah |
| DOC-TI-174 | Laporan Pelaksanaan Magang Mahasiswa Tahun 2025 | Disetujui |
| DOC-TI-175 | Rekapitulasi Mahasiswa Peserta Program MBKM | Disetujui |

### K7 — Penelitian


**K7.1 Peta Jalan dan Kebijakan Penelitian**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-176 | Peta Jalan (Roadmap) Penelitian Prodi TI 2026–2030 | Disetujui |
| DOC-TI-177 | Kebijakan dan Pedoman Penelitian Fakultas | Perlu Revisi |
| DOC-TI-178 | Renstra Penelitian Fakultas Dharma Duta dan Brahma Widya | Belum Diunggah |
| DOC-TI-179 | Pedoman Etika Penelitian | Belum Diunggah |
| DOC-TI-180 | SK Pembentukan Kelompok Riset Prodi TI | Disetujui |
| DOC-TI-181 | Daftar Fokus Penelitian Prodi TI | Disetujui |
| DOC-TI-182 | Laporan Evaluasi Pelaksanaan Roadmap Penelitian | Belum Diunggah |

**K7.2 Penelitian Dosen**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-183 | Daftar Penelitian Dosen Tetap 3 Tahun Terakhir | Disetujui |
| DOC-TI-184 | Rekapitulasi Judul dan Skema Penelitian Dosen Tahun 2025 | Disetujui |
| DOC-TI-185 | Laporan Akhir Penelitian Dosen Bidang Rekayasa Perangkat Lunak | Menunggu LPM |
| DOC-TI-186 | Laporan Akhir Penelitian Dosen Bidang Jaringan dan Keamanan Informasi | Disetujui |
| DOC-TI-187 | Laporan Akhir Penelitian Dosen Bidang Sistem Informasi | Belum Diunggah |
| DOC-TI-188 | Laporan Monitoring dan Evaluasi Penelitian Internal | Disetujui |
| DOC-TI-189 | Rekapitulasi Penelitian Dosen Berdasarkan Sumber Pendanaan | Disetujui |
| DOC-TI-190 | Laporan Evaluasi Kualitas dan Relevansi Penelitian Dosen | Menunggu LPM |

**K7.3 Penelitian yang Melibatkan Mahasiswa**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-191 | Daftar Penelitian Dosen yang Melibatkan Mahasiswa | Disetujui |
| DOC-TI-192 | Rekapitulasi Tugas Akhir Mahasiswa yang Terkait Penelitian Dosen | Belum Diunggah |
| DOC-TI-193 | Laporan Penelitian Bersama Dosen dan Mahasiswa Tahun 2025 | Menunggu LPM |
| DOC-TI-194 | Bukti Publikasi Bersama Dosen dan Mahasiswa | Belum Diunggah |
| DOC-TI-195 | Laporan Evaluasi Keterlibatan Mahasiswa dalam Penelitian | Disetujui |

**K7.4 Pendanaan Penelitian**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-196 | Rekapitulasi Dana Penelitian Internal Tahun 2023–2025 | Disetujui |
| DOC-TI-197 | Rekapitulasi Dana Penelitian Eksternal Tahun 2023–2025 | Disetujui |
| DOC-TI-198 | Kontrak Penelitian dengan Pemberi Dana Eksternal | Disetujui |
| DOC-TI-199 | Laporan Penggunaan Dana Penelitian | Disetujui |
| DOC-TI-200 | Laporan Evaluasi Kecukupan Dana Penelitian | Disetujui |

### K8 — Pengabdian kepada Masyarakat


**K8.1 Kebijakan Pengabdian kepada Masyarakat**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-201 | Peta Jalan Pengabdian kepada Masyarakat Prodi TI | Disetujui |
| DOC-TI-202 | Pedoman Pengabdian kepada Masyarakat Fakultas | Disetujui |
| DOC-TI-203 | Renstra Pengabdian kepada Masyarakat Fakultas | Disetujui |
| DOC-TI-204 | SK Penetapan Kelompok Pengabdian Prodi TI | Disetujui |
| DOC-TI-205 | Pedoman Pelaporan dan Evaluasi Pengabdian kepada Masyarakat | Menunggu LPM |
| DOC-TI-206 | Laporan Evaluasi Pelaksanaan Roadmap Pengabdian | Menunggu LPM |

**K8.2 Pengabdian kepada Masyarakat oleh Dosen**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-207 | Daftar Kegiatan Pengabdian Dosen 3 Tahun Terakhir | Disetujui |
| DOC-TI-208 | Rekapitulasi Judul dan Skema Pengabdian Dosen Tahun 2025 | Belum Diunggah |
| DOC-TI-209 | Laporan Pengabdian Pelatihan Literasi Digital untuk Masyarakat | Disetujui |
| DOC-TI-210 | Laporan Pengabdian Pendampingan Sistem Informasi Desa | Belum Diunggah |
| DOC-TI-211 | Laporan Pengabdian Pelatihan Pemasaran Digital bagi UMKM | Belum Diunggah |
| DOC-TI-212 | Laporan Pengabdian Pelatihan Keamanan Siber bagi Guru | Belum Diunggah |
| DOC-TI-213 | Surat Tugas Pengabdian Dosen Tahun 2025 | Disetujui |
| DOC-TI-214 | Dokumentasi Kegiatan Pengabdian kepada Masyarakat | Disetujui |
| DOC-TI-215 | Laporan Monitoring dan Evaluasi Pengabdian Internal | Disetujui |
| DOC-TI-216 | Laporan Evaluasi Dampak dan Manfaat Pengabdian bagi Masyarakat | Disetujui |

**K8.3 Pengabdian yang Melibatkan Mahasiswa**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-217 | Daftar Pengabdian yang Melibatkan Mahasiswa | Disetujui |
| DOC-TI-218 | Laporan Kuliah Kerja Nyata (KKN) Mahasiswa TI | Disetujui |
| DOC-TI-219 | Surat Tugas Mahasiswa dalam Kegiatan Pengabdian | Disetujui |
| DOC-TI-220 | Dokumentasi Kegiatan Pengabdian Bersama Mahasiswa | Disetujui |
| DOC-TI-221 | Laporan Evaluasi Keterlibatan Mahasiswa dalam Pengabdian | Menunggu LPM |

**K8.4 Pendanaan dan Kemitraan Pengabdian**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-222 | Rekapitulasi Dana Pengabdian kepada Masyarakat 2023–2025 | Disetujui |
| DOC-TI-223 | Naskah Kerja Sama Pengabdian dengan Mitra Masyarakat | Belum Diunggah |
| DOC-TI-224 | Laporan Penggunaan Dana Pengabdian | Disetujui |
| DOC-TI-225 | Laporan Evaluasi Keberlanjutan Program Pengabdian | Perlu Revisi |

### K9 — Luaran & Capaian


**K9.1 Publikasi Ilmiah**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-226 | Rekapitulasi Publikasi Jurnal Nasional Terakreditasi Dosen | Disetujui |
| DOC-TI-227 | Rekapitulasi Publikasi Jurnal Internasional Bereputasi Dosen | Disetujui |
| DOC-TI-228 | Rekapitulasi Publikasi Prosiding Seminar Dosen | Belum Diunggah |
| DOC-TI-229 | Daftar Sitasi Karya Ilmiah Dosen | Menunggu LPM |
| DOC-TI-230 | Bukti Publikasi Mahasiswa pada Jurnal atau Prosiding | Belum Diunggah |
| DOC-TI-231 | Rekapitulasi Publikasi Berdasarkan Tahun dan Jenis Luaran | Disetujui |
| DOC-TI-232 | Laporan Evaluasi Capaian Publikasi Ilmiah | Perlu Revisi |
| DOC-TI-233 | Daftar Buku Ajar dan Buku Referensi Karya Dosen | Disetujui |
| DOC-TI-234 | Daftar Artikel Dosen yang Dipresentasikan pada Konferensi Ilmiah | Disetujui |

**K9.2 HKI dan Karya Inovatif**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-235 | Daftar Hak Kekayaan Intelektual (HKI) Dosen dan Mahasiswa | Disetujui |
| DOC-TI-236 | Salinan Sertifikat Hak Cipta Perangkat Lunak | Belum Diunggah |
| DOC-TI-237 | Dokumen Produk Teknologi Tepat Guna dan Aplikasi Hasil Karya Dosen | Belum Diunggah |
| DOC-TI-238 | Dokumen Pemanfaatan Produk Inovasi oleh Mitra | Menunggu LPM |
| DOC-TI-239 | Laporan Evaluasi Capaian Luaran Inovasi | Disetujui |
| DOC-TI-240 | Dokumen Pendaftaran Paten Sederhana Karya Dosen | Menunggu LPM |

**K9.3 Capaian Lulusan**

| ID | Nama Dokumen | Status |
| :-- | :-- | :-- |
| DOC-TI-241 | Rekapitulasi Kesesuaian Bidang Kerja Lulusan dengan Bidang Prodi TI | Disetujui |
| DOC-TI-242 | Rekapitulasi Tingkat Keterserapan Lulusan di Dunia Kerja | Disetujui |
| DOC-TI-243 | Rekapitulasi Kinerja Lulusan di Tingkat Wilayah, Nasional, dan Internasional | Disetujui |
| DOC-TI-244 | Rekapitulasi Rata-Rata Lama Studi Lulusan | Belum Diunggah |
| DOC-TI-245 | Rekapitulasi Persentase Kelulusan Tepat Waktu | Disetujui |
| DOC-TI-246 | Hasil Umpan Balik Pengguna Lulusan terhadap Kompetensi Lulusan | Disetujui |
| DOC-TI-247 | Daftar Lulusan Wirausaha dan Bekerja di Bidang Teknologi | Disetujui |
| DOC-TI-248 | Laporan Evaluasi Capaian Pembelajaran Lulusan (CPL) Prodi TI | Disetujui |
| DOC-TI-249 | Rekapitulasi Penghasilan Pertama Lulusan terhadap Upah Minimum Wilayah | Belum Diunggah |
| DOC-TI-250 | Daftar Testimoni Pengguna Lulusan dan Mitra Industri | Belum Diunggah |

## Aturan untuk Agent

1. Impor `documents.seed.csv` ke lapisan data mock (`src/lib/data/mock/`). Jangan menyalin angka ringkasan secara manual.
2. Tes otomatis wajib memastikan: total 250; 195 terunggah; 155/30/10/55; 78% dan 62%; ID unik.
3. Dokumen berstatus selain `BELUM_DIUNGGAH` memiliki minimal satu versi (`v1`). Metadata berkas (ukuran, tanggal, pengunggah) dibuat deterministik dari ID agar tidak berubah tiap muat ulang. Pengunggah selalu `Operator TI`.
4. Kriteria lain (selain TI) tidak diberi data. Prodi 2–5 hanya muncul sebagai pilihan nonaktif sampai datanya tersedia.
