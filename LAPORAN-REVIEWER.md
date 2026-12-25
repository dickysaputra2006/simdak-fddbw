# Laporan Perbaikan SIMDAK FDDBW untuk Reviewer

**Tanggal:** 25 Desember 2026
**Repositori:** `dickysaputra2006/simdak-fddbw`
**Branch:** `perbaikan/tahap-1-integritas-data`, 8 commit perbaikan di atas `main`, ditambah laporan ini
**Status:** lulus test otomatis, sudah di-push ke GitHub, belum di-merge, belum dipakai dengan data asli

Perbaikan dikerjakan oleh Claude Code atas arahan pemilik proyek.

## Ringkasan

SIMDAK adalah aplikasi dokumen akreditasi Fakultas Dharma Duta dan Brahma Widya. Berkas disimpan di Google Drive, dokumen di Google Sheets, sedangkan akun dan suara verifikasi di MySQL.

Pekerjaan ini memperbaiki **keutuhan data**. Temuan paling serius: menyimpan satu dokumen bisa menimpa dokumen lain di spreadsheet. Bug itu berhasil dipicu di spreadsheet uji, diperbaiki, lalu skenario yang sama diulang dan tidak terjadi lagi.

## Yang diperbaiki

| Commit | Masalah | Perbaikan |
| :-- | :-- | :-- |
| `072add0` | Log terbaru tidak tampil, pembacaan dibatasi 2.000 baris, notifikasi hanya ke akun contoh, cadangan tidak lengkap, ID dokumen terhapus dipakai lagi, kontras Rekap kurang di mode gelap | Kedelapan masalah tahap 1 diperbaiki |
| `648ae82` | Verifikasi yang gagal di tengah jalan membuat dokumen macet | Bisa dikirim ulang tanpa suara atau riwayat ganda |
| `1b2aa35` | Dokumen yang dihapus bisa muncul lagi | Penghapusan memakai kunci per dokumen yang sama dengan aksi lain |
| `b90ee8e` | **Baris spreadsheet bergeser, sehingga dokumen lain tertimpa** | Baris baru selalu ditambahkan di bawah |
| `00c4137` | Google yang macet menjadi halaman galat, hapus berkas bisa mengenai versi baru, halaman Dokumen tidak ikut segar, `seed` mencampur data | Pembacaan diulang sekali, konflik ditolak, halaman ikut segar, `seed` menolak spreadsheet berisi |
| `c9b91e7` | Pemulihan cadangan menyisakan data lama | Hasil sama persis dengan cadangan |
| `d81be31` | Belum ada panduan uji | `PANDUAN-UJI.md` |
| `7cc7ec6` | Data MySQL tidak bisa dicadangkan lewat aplikasi | Perintah `backup-mysql` dan `restore-mysql` |

## Bukti pengujian

| Pemeriksaan | Hasil |
| :-- | :-- |
| Typecheck | Lulus |
| Lint | 0 error, 2 peringatan lama |
| Test unit | 268 lulus dengan MySQL uji; tanpa MySQL, 260 lulus dan 8 dilewati |
| Test browser, desktop dan seluler | 44 lulus, dijalankan sebelum `00c4137` di-commit. Dua commit kode sesudahnya hanya menyentuh cadangan, pemulihan, `seed`, dan daftar tabel MySQL |
| Google sungguhan, di spreadsheet dan folder uji | Alur dokumen lengkap, lebih dari 2.000 log, cadangan, dan pemulihan berhasil |

**Kecepatan pada build produksi (median, jaringan tidak stabil, belum dioptimasi):**

| Aksi | Waktu |
| :-- | :-- |
| Membuka halaman, cache kosong | 0,8–0,9 detik |
| Membuka halaman, cache terisi | 0,1–0,2 detik |
| Menyimpan verifikasi | 2,4 detik |
| Menyimpan catatan | 3,7 detik |
| Mengunggah PDF 1 MB | 6,6–10,9 detik |

## Risiko dan batasan

1. **MySQL wajib untuk data asli.** Bila `DATABASE_URL` kosong, akun baru, suara verifikasi, riwayat, dan pengaturan hilang setiap server dimulai ulang.
2. **Hanya untuk satu proses server.** Kunci per dokumen disimpan di memori, jadi menjalankan beberapa server sekaligus belum aman.
3. **Spreadsheet tidak boleh diurutkan atau disisipi baris dengan tangan** saat aplikasi dipakai.
4. **Pembuatan dokumen atau unggahan yang gagal di tengah jalan** masih bisa meninggalkan hasil sebagian. Mengulang pembuatan bisa menghasilkan dokumen ganda.
5. **Timeout verifikasi:** bila pemeriksa memuat ulang halaman alih-alih mengirim ulang, catatan, log, notifikasi, dan riwayatnya bisa kosong walaupun status tersimpan.
6. **Belum diuji:** VPS, MySQL 8, dan aplikasi yang berjalan di atas database hasil pemulihan. Uji MySQL memakai MariaDB 10.4.
7. **Uji manual oleh pemilik proyek** belum dilaporkan selesai.

## Yang perlu ditinjau

- [ ] Cara menambah baris ke spreadsheet: `src/lib/google/sheets-client.ts`
- [ ] Urutan penyimpanan status dan suara saat gagal: `src/lib/repository/google-repository.ts`
- [ ] Kunci per dokumen: `src/features/governance/verification-lock.ts`
- [ ] Pemulihan MySQL dan penanganan berkas rahasia: `src/features/settings/mysql-backup.ts`
- [ ] Apakah batas satu proses server dapat diterima untuk VPS

Cara menguji sendiri ada di `PANDUAN-UJI.md`.

## Rencana: melanjutkan lewat Claude Code di cloud

Pemilik proyek berniat melanjutkan pengerjaan melalui **Claude Code di cloud**, sehingga Claude dapat mengerjakan perubahan, menjalankan test, dan menyiapkan pull request tanpa bergantung pada komputer lokal.

**Pembagian peran yang diusulkan**

| Bagian | Penanggung jawab |
| :-- | :-- |
| Menulis kode, test, dan dokumentasi | Claude Code |
| Menyetujui dan menggabungkan perubahan ke `main` | Pemilik proyek dan reviewer |
| Kredensial, data asli, dan akses VPS | Pemilik proyek |
| Menjalankan aplikasi untuk pengguna | VPS, bukan sesi cloud Claude |

**Yang perlu disiapkan**

- [x] Push branch ini ke GitHub, karena sesi cloud mengambil kode dari sana.
- [ ] Hubungkan repositori GitHub ke Claude Code.
- [ ] Pakai data simulasi di cloud (`DATA_SOURCE=mock`). Semua test utama berjalan tanpa Google.
- [ ] Jangan menaruh kunci Google, `DATABASE_URL` produksi, atau kata sandi di variabel lingkungan cloud. Nilainya bisa dibaca oleh siapa pun yang memakai lingkungan itu.
- [ ] Wajibkan peninjauan pull request sebelum perubahan masuk ke `main`.

Setiap sesi cloud dimulai dari salinan kode baru. `.env.local`, folder `backups/`, dan database di komputer lokal tidak ikut terbawa.

Acuan: <https://code.claude.com/docs/en/claude-code-on-the-web>

**Persetujuan yang diminta dari reviewer:** apakah cara kerja dan pembagian peran di atas dapat diterima?

## Langkah berikutnya

1. Pemilik proyek menyelesaikan `PANDUAN-UJI.md`.
2. Reviewer meninjau branch ini.
3. Siapkan VPS, MySQL, spreadsheet dan folder Drive baru, serta cadangan harian ke luar VPS.
4. Optimasi kecepatan, dimulai dari unggah berkas.
