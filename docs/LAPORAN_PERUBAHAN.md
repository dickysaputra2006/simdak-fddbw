# LAPORAN PERUBAHAN SISTEM — Portal Dokumen Akreditasi Fakultas Dharma Duta dan Brahma Widya

> Dokumen ini adalah spesifikasi perubahan untuk dikerjakan oleh coding agent.
> Baca seluruh dokumen sebelum menulis kode. Kerjakan sesuai urutan di bagian 11.
> Bagian bertanda **[ASUMSI]** adalah interpretasi dari catatan mentah; jika bertentangan dengan kode yang sudah ada, ikuti kode yang ada lalu laporkan perbedaannya.

---

## 1. Ringkasan Singkat

Sistem saat ini berupa web pengelolaan dokumen (upload, verifikasi, progres) per program studi (prodi). Perubahan yang diminta:

1. Menambah sistem **login berbasis peran** (role) dan **hak akses (CRUD) per role**.
2. Menambah **riwayat upload** dan **riwayat verifikasi** yang hanya bisa dilihat admin.
3. Mengubah **alur verifikasi** menjadi dua pihak: **LPM** dan **Dekan/Wakil Dekan**, keduanya harus setuju.
4. Membuat **beranda publik** bersifat tontonan (read-only), tanpa fitur upload/verifikasi.
5. Melengkapi **semua prodi** (5 prodi).
6. Memberi **Super Admin** kemampuan mengelola semua isi web (termasuk kriteria K1, K2, dst. dan bagian seperti Visi).
7. **Tidak menyingkat** nama fakultas/prodi di tampilan.
8. Memperbaiki **tampilan export CSV**.
9. Menambah **pengaturan (Settings)** agar API Google Drive / env dapat diubah dari panel admin.

---

## 2. Istilah & Data Master

### 2.1 Fakultas
| Singkatan (JANGAN tampil di UI) | Nama lengkap (WAJIB tampil di UI) |
|---|---|
| FDDBW | Fakultas Dharma Duta dan Brahma Widya |

### 2.2 Program Studi (semua harus ada di sistem)
| Kode | Nama Prodi (tampil penuh) |
|---|---|
| 01 | Filsafat |
| 02 | Pramuwisata dan Keagamaan |
| 03 | Kepanditaan |
| 04 | Teknologi Informasi |
| 05 | Ilmu Komunikasi |

Catatan: tulis "Pramuwisata dan Keagamaan" (bukan "Pramuwisata & Keagamaan") di tampilan user. Seed data prodi harus idempotent (aman dijalankan ulang).

### 2.3 Istilah lain
- **K1, K2, …** = kriteria/standar dokumen akreditasi **[ASUMSI]**. Super Admin dapat menambah, mengubah, menghapus.
- **Visi** dan bagian serupa = bagian/section yang dapat berbeda per prodi (lihat 5.3).
- **LPM** = Lembaga Penjaminan Mutu.

---

## 3. Role & Akun

| Role | Jumlah akun awal | Keterangan |
|---|---|---|
| Super Admin | 1 | Akses penuh ke semua fitur dan data |
| Dosen | 3 per prodi (total 15) | Upload dokumen untuk prodinya sendiri |
| Dekan | 3 | Hanya verifikasi |
| Wakil Dekan (Wadek 1/2/3) | 3 | Hanya verifikasi (diperlakukan setara Dekan) |
| LPM | minimal 1 **[ASUMSI]** | Hanya verifikasi |
| Publik (tanpa login) | — | Hanya melihat |

Ketentuan:
- Password disimpan ter-hash (bcrypt/argon2). Jangan menyimpan atau meng-commit password plaintext. Buat seeder dengan password awal dari env/seed, wajib diganti saat login pertama jika memungkinkan.
- Setiap akun dosen terikat ke satu `prodi_id`.
- Super Admin dapat membuat, mengubah, menonaktifkan, dan menghapus user (CRUD user).
- Halaman login/home dibedakan sesuai role setelah login (dashboard menyesuaikan role).

---

## 4. Matriks Hak Akses

Keterangan: C=Create, R=Read, U=Update, D=Delete, —=tidak ada akses.

| Fitur | Publik | Dosen | Dekan/Wadek | LPM | Super Admin |
|---|---|---|---|---|---|
| Lihat beranda & progres per prodi | R | R | R | R | R |
| Preview dokumen | R | R | R | R | R |
| Upload dokumen | — | C (prodi sendiri) | — | — | C/U/D (semua) |
| Verifikasi (setuju/tolak) | — | — | Ya | Ya | R saja **[ASUMSI]** |
| Riwayat upload | — | — | — | — | R (read-only) |
| Riwayat verifikasi | — | — | — | — | R (read-only) |
| Kelola kriteria (K1, K2, …) | — | — | — | — | CRUD |
| Kelola bagian per prodi (Visi, dll.) | — | — | — | — | CRUD |
| Kelola user | — | — | — | — | CRUD |
| Settings (API/env Google Drive) | — | — | — | — | CRUD |
| Export CSV | — | R (prodi sendiri) | R | R | R (semua) |

Catatan penting:
- Role **Dekan, Wadek, dan LPM hanya boleh memverifikasi**. Tidak boleh upload, edit, atau hapus.
- Penegakan hak akses harus dilakukan di **backend (middleware/guard di setiap endpoint)**, bukan hanya menyembunyikan tombol di UI.
- Pertanyaan terbuka: apakah Super Admin boleh ikut memverifikasi? **[ASUMSI]**: tidak, karena tidak disebut; Super Admin hanya mengelola.

---

## 5. Perubahan Fitur Rinci

### 5.1 Beranda Publik (read-only)
- Menampilkan progres per prodi (tampilan beranda yang sudah ada dipertahankan).
- Pengunjung bisa membuka halaman prodi, melihat proses/status tiap dokumen, dan **preview dokumen**.
- Pengunjung **tidak** melihat tombol upload, verifikasi, hapus, atau menu admin.
- Tombol **Login** tersedia di header. Rute yang butuh aksi (upload, verifikasi, admin) harus redirect ke login jika belum login, dan mengembalikan 403 jika role tidak sesuai.

### 5.2 Riwayat (khusus admin, read-only)
**Riwayat Upload** — setiap upload/penggantian dokumen dicatat:
- siapa yang upload (nama user dan role; dosen yang mana)
- prodi, kriteria/dokumen terkait
- nama file, ukuran, tipe, tautan Drive/ID file
- waktu (timestamp)
- versi/revisi ke berapa

**Riwayat Verifikasi** — setiap keputusan verifikasi dicatat:
- siapa yang memverifikasi (nama, role: Dekan/Wadek/LPM)
- dokumen yang diverifikasi
- keputusan (setuju/tolak), catatan/alasan
- waktu (timestamp)

Aturan: tabel riwayat bersifat **append-only** (tidak ada endpoint update/delete, termasuk untuk Super Admin). Hanya ada halaman tampilan (filter prodi, tanggal, user) dan, bila perlu, export.

### 5.3 Super Admin mengelola semuanya
- CRUD **kriteria** (K1, K2, … termasuk menghapus/menambah).
- CRUD **bagian dokumen per prodi**. Contoh: prodi Teknologi Informasi tidak membutuhkan "Visi" → admin dapat menghapusnya untuk prodi itu; bila nanti dibutuhkan, admin dapat menambah kembali. Artinya struktur bagian/kriteria harus **dinamis dan berbasis data per prodi**, bukan hardcode.
- CRUD prodi, user, dan pengaturan sistem.
- Penghapusan yang mengenai data berelasi (dokumen/riwayat) harus meminta konfirmasi; gunakan soft delete atau cegah penghapusan yang memutus riwayat.

### 5.4 Alur Verifikasi (LPM + Dekan/Wadek)

Dua "sisi" verifikasi:
- **Sisi Pimpinan Fakultas**: Dekan atau Wadek 1/2/3 (salah satu akun dari kelompok ini cukup mewakili sisi ini) **[ASUMSI]**
- **Sisi LPM**: akun LPM

Aturan status dokumen:
| Sisi Pimpinan | Sisi LPM | Status akhir |
|---|---|---|
| Setuju | Setuju | **Disetujui (OK)** |
| Setuju | Tolak | **Perlu Revisi** |
| Tolak | Setuju | **Perlu Revisi** |
| Tolak | Tolak | **Perlu Revisi** |
| Belum memutuskan | apa pun | **Menunggu Verifikasi** |

- Dokumen hanya "Disetujui" jika **kedua sisi** setuju.
- Jika salah satu menolak → status **Perlu Revisi**; dosen mengunggah revisi, lalu siklus verifikasi **diulang dari awal** (suara lama di-reset untuk versi baru, tapi tetap tersimpan di riwayat).
- Dekan dan LPM adalah pihak berbeda; satu akun tidak boleh mewakili kedua sisi.
- Tolak wajib menyertakan catatan alasan.
- Satu user hanya punya satu suara per versi dokumen; bila mengubah keputusan, catat di riwayat.

### 5.5 Login wajib untuk aksi
- Upload dan verifikasi **hanya** bisa dilakukan setelah login.
- Gunakan session/JWT yang aman, logout, dan proteksi rute sisi server.

### 5.6 Penamaan tampilan (tanpa singkatan)
- Semua teks yang terlihat user (header, judul halaman, breadcrumb, tabel, kartu, export) memakai nama lengkap:
  - "Fakultas Dharma Duta dan Brahma Widya" (bukan "FDDBW")
  - nama prodi lengkap sesuai bagian 2.2
- Singkatan boleh dipakai di kode/DB sebagai kode internal, tetapi tidak di UI. Lakukan pencarian global untuk string "FDDBW" dan singkatan prodi lalu ganti pada lapisan tampilan.
- Pastikan layout header tetap rapi pada layar kecil (wrap/ellipsis dengan tooltip), bukan memotong ke singkatan.

### 5.7 Export CSV lebih rapi
- Header kolom berbahasa Indonesia yang jelas (mis. Prodi, Kriteria, Nama Dokumen, Diunggah Oleh, Tanggal Upload, Status, Diverifikasi Oleh (Pimpinan), Diverifikasi Oleh (LPM), Catatan).
- Nama lengkap prodi/fakultas (tanpa singkatan).
- Tanggal format konsisten (mis. `DD-MM-YYYY HH:mm`, zona Asia/Jakarta).
- Encoding UTF-8 dengan BOM agar terbuka benar di Excel; escape koma/kutip/newline dengan benar.
- Urutan kolom dan baris konsisten (urut prodi lalu kriteria).
- Tidak ada kolom ID internal/teknis yang membingungkan, tidak ada nilai `null`/`undefined` (kosongkan atau isi "-").

### 5.8 Settings: API/env Google Drive dapat diubah dari admin
- Halaman **Pengaturan** (khusus Super Admin) untuk mengubah konfigurasi Google Drive: API key/credential, ID folder root, dan nilai env terkait.
- Penyimpanan: simpan di database tabel `settings` dengan **enkripsi** untuk nilai rahasia; fallback ke env bila belum diatur.
- UI: nilai rahasia **di-mask** (mis. `••••abcd`), hanya diganti bila diisi ulang; jangan pernah mengirim nilai rahasia penuh ke klien atau menuliskannya di log.
- Tambah tombol **Uji Koneksi** (test) ke Google Drive sebelum/sesudah menyimpan.
- Perubahan pengaturan dicatat (siapa, kapan, key apa — tanpa nilainya).
- Layanan Drive harus membaca konfigurasi saat runtime (bukan hanya saat start server) agar perubahan langsung berlaku.

---

## 6. Rancangan Data (saran, sesuaikan dengan skema yang ada)

- `users`: id, nama, email/username, password_hash, role (`super_admin|dosen|dekan|wadek|lpm`), prodi_id (nullable; wajib untuk dosen), aktif
- `prodi`: id, kode (01–05), nama, urutan
- `kriteria`: id, kode (K1, K2, …), nama, urutan
- `prodi_bagian`: id, prodi_id, kriteria_id/bagian (mis. Visi), aktif — menentukan bagian apa yang dipakai tiap prodi
- `dokumen`: id, prodi_id, bagian_id, versi, file_ref (Drive), diunggah_oleh, status (`menunggu|disetujui|perlu_revisi`), timestamps
- `riwayat_upload`: id, dokumen_id, user_id, prodi_id, nama_file, versi, waktu (append-only)
- `verifikasi`: id, dokumen_id, versi, user_id, sisi (`pimpinan|lpm`), keputusan (`setuju|tolak`), catatan, waktu
- `riwayat_verifikasi`: log append-only dari semua keputusan (termasuk perubahan keputusan)
- `settings`: key, value (terenkripsi bila rahasia), diubah_oleh, diubah_pada

---

## 7. Daftar Kerja (dari catatan asli)

1. Riwayat upload dan riwayat verifikasi (admin hanya melihat).
2. Dekan, wadek, dan LPM hanya bisa verifikasi.
3. LPM dan Dekan/Wadek perlu memverifikasi bersamaan (jika salah satu tidak setuju → revisi).
4. Upload dan verifikasi mewajibkan login terlebih dahulu.
5. Semua prodi tersedia (5 prodi, lihat 2.2).
6. Admin dapat mengelola semua yang ada di web.
7. Header, nama prodi, dan fakultas tidak disingkat.
8. Menu pengaturan dapat mengubah API Google Drive.
9. Export CSV dirapikan.

---

## 8. Kriteria Penerimaan (Acceptance Criteria)

- [ ] Pengunjung tanpa login dapat melihat beranda, progres tiap prodi, dan preview dokumen, tetapi tidak melihat/dapat mengakses upload, verifikasi, atau admin (UI dan API).
- [ ] 5 prodi muncul semua di beranda dan semua dropdown/menu.
- [ ] Akun seed tersedia: 1 super admin, 15 dosen (3 per prodi), 3 dekan, 3 wadek, ≥1 LPM.
- [ ] Dosen hanya bisa upload ke prodinya sendiri; mencoba prodi lain → 403.
- [ ] Dekan/Wadek/LPM tidak bisa upload/edit/hapus; hanya tombol verifikasi tampil.
- [ ] Dokumen berstatus Disetujui hanya jika Pimpinan **dan** LPM sama-sama setuju; selain itu Perlu Revisi atau Menunggu.
- [ ] Setelah revisi diunggah, siklus verifikasi dimulai ulang.
- [ ] Riwayat upload dan verifikasi tampil di panel Super Admin (read-only, lengkap dengan siapa dan kapan), dan tidak bisa diubah/dihapus.
- [ ] Super Admin dapat menambah/mengubah/menghapus kriteria dan bagian per prodi (contoh: menghapus Visi dari Teknologi Informasi lalu menambahkannya kembali).
- [ ] Tidak ada tulisan "FDDBW" atau singkatan prodi di tampilan user.
- [ ] CSV terbuka rapi di Excel (UTF-8, header Indonesia, tanggal konsisten, nama lengkap).
- [ ] Super Admin dapat mengganti kredensial Google Drive di Pengaturan, nilai rahasia ter-mask, tombol Uji Koneksi berfungsi, dan perubahan berlaku tanpa restart.

---

## 9. Keamanan & Catatan Teknis

- Otorisasi di server untuk setiap endpoint; jangan percaya pembatasan UI saja.
- Jangan commit rahasia (API key, password) ke repository; gunakan env/seed.
- Validasi tipe dan ukuran file upload.
- Log audit untuk aksi sensitif (login, perubahan settings, hapus data).
- Migrasi database harus aman untuk data yang sudah ada (jangan menghapus dokumen/progres lama).

## 10. Pertanyaan Terbuka (konfirmasi ke pemilik proyek bila perlu)

1. Apakah sisi "Pimpinan" cukup 1 orang dari Dekan/Wadek, atau semua yang ditugaskan harus setuju? (default: cukup 1)
2. Berapa akun LPM yang dibuat? (default: 1)
3. Apakah Super Admin juga boleh memverifikasi? (default: tidak)
4. Apakah dosen bisa melihat status verifikasi dokumen prodinya sendiri? (default: ya, read-only)

## 11. Urutan Pengerjaan yang Disarankan

1. Audit kode saat ini (struktur, auth yang ada, skema DB) dan laporkan temuan singkat.
2. Migrasi DB + seed prodi, kriteria, dan user per role.
3. Autentikasi + middleware otorisasi per role.
4. Pemisahan beranda publik (read-only) vs area login.
5. Alur verifikasi dua sisi + status dokumen.
6. Riwayat upload/verifikasi + halaman admin read-only.
7. CRUD Super Admin (kriteria, bagian per prodi, user, prodi).
8. Halaman Settings (Google Drive) + enkripsi + uji koneksi.
9. Penggantian singkatan di UI + perbaikan export CSV.
10. Pengujian terhadap Kriteria Penerimaan (bagian 8) dan laporan hasil.
