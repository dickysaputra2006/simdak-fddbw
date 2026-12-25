# Panduan Uji Perbaikan SIMDAK

Isi: apa saja yang diubah, dan langkah untuk mengujinya sendiri. Kerjakan bagian C sampai F berurutan.

- **Branch:** `perbaikan/tahap-1-integritas-data` (lokal, belum di-push)
- **Terakhir diperbarui:** 25 Desember 2026

## A. Yang diubah

| Commit | Dulu | Sekarang | Diuji di |
| :-- | :-- | :-- | :-- |
| `072add0` | Log terbaru tidak muncul, notifikasi hanya ke akun contoh, isi cadangan tidak lengkap, ID dokumen terhapus dipakai lagi, teks Rekap sulit dibaca di mode gelap | Semuanya diperbaiki | C, E, F |
| `648ae82` | Verifikasi yang gagal di tengah jalan membuat dokumen macet | Pemeriksa bisa mengirim ulang tanpa suara ganda | Test otomatis |
| `648ae82` | Kartu kesehatan tidak memperingatkan data yang hanya ada di memori | Ada peringatan | C |
| `1b2aa35` | Dokumen yang dihapus bisa muncul lagi | Penghapusan mengantre bersama aksi lain | Test otomatis |
| `b90ee8e` | Menyimpan satu dokumen bisa menimpa dokumen lain | Baris baru selalu ditambahkan di bawah | E |
| `00c4137` | Google yang macet langsung menjadi halaman galat | Pembacaan diulang sekali | Test otomatis |
| `00c4137` | Daftar dan Rincian Dokumen tidak ikut segar | Ikut segar saat jendela dibuka kembali | D |
| `00c4137` | Hapus berkas bisa mengenai versi baru yang belum dilihat | Ditolak dengan pesan | D |
| `00c4137` | `pnpm seed` mencampur data lama dan baru | Ditolak bila spreadsheet sudah berisi | F |
| `c9b91e7` | Pemulihan cadangan menyisakan data lama | Hasil sama persis dengan cadangan | F |

## B. Persiapan

1. Pastikan `.env.local` menunjuk ke spreadsheet dan folder Drive **uji**. Langkah di bawah menulis dan menghapus data.
2. Buka terminal di folder proyek, lalu jalankan:

   ```powershell
   pnpm dev
   ```

3. Buka `http://localhost:3000/login`. Kata sandi awal semua akun ada di `README.md`, bagian "Akun Uji Bawaan".

| Sebutan di panduan ini | Username |
| :-- | :-- |
| Dosen | `dosen1.ti` |
| Dekan | `dekan1` |
| LPM | `lpm1` |
| Admin | `superadmin` |

4. Untuk memakai dua akun sekaligus, buka satu di jendela biasa dan satu di jendela InPrivate/Incognito.

> **Jangan matikan `pnpm dev` di tengah pengujian.** Selama `DATABASE_URL` kosong, suara verifikasi hilang saat server dimatikan. Lihat bagian H.

## C. Alur utama

- [ ] **1. Dosen:** buka Dokumen, klik **Tambah Dokumen**, isi, lalu simpan. Catat kodenya, misalnya `DOC-TI-272`.
- [ ] **2. Dosen:** buka dokumen itu, klik **Unggah Dokumen Pertama**, pilih PDF kecil.
  Hasil: status **Menunggu Verifikasi**, versi **v1**.
- [ ] **3. Dekan:** buka dokumen yang sama, klik **Minta Revisi**, isi alasan.
  Hasil: status **Perlu Revisi**.
- [ ] **4. Dosen:** periksa lonceng notifikasi.
  Hasil: ada pemberitahuan revisi.
- [ ] **5. Dosen:** klik **Unggah Versi Baru**.
  Hasil: versi **v2**, status kembali **Menunggu Verifikasi**.
- [ ] **6. Dekan:** klik **Setujui Dokumen**.
  Hasil: status masih **Menunggu Verifikasi**, karena LPM belum menyetujui.
- [ ] **7. LPM:** klik **Setujui Dokumen**.
  Hasil: status **Disetujui**.
- [ ] **8. Spreadsheet:** buka tab `AuditLog` dan gulir ke paling bawah.
  Hasil: aksi tadi tercatat di baris terakhir.
- [ ] **9. Admin:** buka Pengaturan, tab **Integrasi Google**, lalu lihat kartu kesehatan sistem.
  Hasil: ada peringatan bahwa `DATABASE_URL` belum diatur.
- [ ] **10. Rekap:** buka Ekspor / Rekap, lalu ganti ke mode gelap.
  Hasil: semua angka dan teks hijau mudah dibaca.

## D. Dua jendela sekaligus

**Penyegaran otomatis**

- [ ] **1.** Buat dokumen baru dan unggah v1 sebagai Dosen.
- [ ] **2.** Jendela 1, Dekan: buka Rincian dokumen itu.
- [ ] **3.** Jendela 2, LPM: klik **Setujui Dokumen** pada dokumen yang sama.
- [ ] **4.** Tunggu 5 detik, lalu klik kembali jendela 1 **tanpa memuat ulang**.
  Hasil: kartu LPM menjadi **Setuju** dan muncul "Ada perubahan dokumen — tampilan diperbarui."
- [ ] **5.** Ulangi dengan jendela 1 di Daftar Dokumen dan kolom pencarian terisi. Sebagai aksinya, biarkan Dosen menambah satu dokumen lagi di jendela 2.
  Hasil: daftar diperbarui dan isi pencarian tidak hilang.

**Perlindungan versi baru**

- [ ] **6.** Siapkan dokumen berstatus **Perlu Revisi** dengan v1.
- [ ] **7.** Jendela 1, Admin: buka Rincian dokumen itu, klik **Hapus Berkas Terkini**, tetapi **jangan dilanjutkan dulu**.
- [ ] **8.** Jendela 2, Dosen: unggah v2.
- [ ] **9.** Jendela 1: klik **Ya, Lanjutkan**.
  Hasil: muncul pesan "Dokumen ini sudah berubah… Berkas tidak dihapus." Setelah jendela ditutup, v2 masih ada.

## E. Hapus lalu buat dokumen

- [ ] **1. Dosen:** buat dua dokumen, misalnya A lalu B.
- [ ] **2. Admin:** buka dokumen A dan klik **Hapus Dokumen**.
  Hasil di tab `Documents`: baris A kosong, dan B tetap di baris semula.
- [ ] **3. Dosen:** buat dokumen C.
  Hasil: C berada di **baris paling bawah**, bukan di baris kosong bekas A, dan B tidak berubah.
- [ ] **4. Admin:** hapus C. **Dosen:** buat dokumen D.
  Hasil: kode D berbeda dari C, versinya kosong, dan tidak ada catatan lama.

> Jangan mengurutkan, menyisipkan, atau menghapus baris langsung di spreadsheet saat aplikasi dipakai. Aplikasi bisa menulis ke dokumen yang salah.

## F. Cadangan, pemulihan, dan seed

Buka terminal kedua. Pastikan tidak ada yang sedang memakai aplikasi.

- [ ] **1.** Buat cadangan:

  ```powershell
  pnpm backup-sheets backups/uji-pulih.json
  ```

- [ ] **2.** Di aplikasi, buat satu dokumen baru bernama "Harus hilang".
- [ ] **3.** Pulihkan cadangan. **Perintah ini mengganti seluruh isi spreadsheet:**

  ```powershell
  pnpm restore-sheets backups/uji-pulih.json
  ```

- [ ] **4.** Tunggu 1 menit, lalu muat ulang aplikasi.
  Hasil: "Harus hilang" tidak ada lagi, dokumen lain tetap ada.
- [ ] **5.** Coba seed **tanpa** `--reset`:

  ```powershell
  pnpm seed --demo
  ```

  Hasil: ditolak dengan pesan "Spreadsheet sudah berisi data… Tidak ada yang diubah."
- [ ] **6. Admin:** buka Pengaturan, tab **Program Studi & Cadangan**, klik **Uji Verifikasi Checksum Cadangan**.
  Hasil: cadangan dinyatakan terverifikasi.

> Jangan menambahkan `--reset` pada spreadsheet berisi data asli. Seluruh isinya akan diganti.

## G. Test otomatis

Gangguan jaringan dan kegagalan di tengah jalan sulit dibuat dengan tangan, jadi diperiksa di sini. Test ini memakai data simulasi dan tidak menyentuh Google. Hentikan `pnpm dev` dulu dengan `Ctrl + C`.

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
```

- [ ] `typecheck` selesai tanpa galat.
- [ ] `lint` menampilkan 0 error. Dua peringatan di `CommandPalette.tsx` memang sudah lama ada.
- [ ] `test` menampilkan 260 lulus dan 8 dilewati. Yang dilewati membutuhkan server MySQL uji.
- [ ] `test:e2e` menampilkan 44 lulus. Bila satu test gagal saat komputer sibuk, jalankan sekali lagi.

## H. Apa itu `DATABASE_URL`?

Alamat database MySQL. Google Drive menyimpan berkas dan Google Sheets menyimpan dokumen, tetapi beberapa data saat ini hanya bisa disimpan permanen di MySQL:

| Data | Tempat sekarang | Bila `DATABASE_URL` kosong |
| :-- | :-- | :-- |
| Berkas | Google Drive | Aman |
| Dokumen, versi, catatan, log, notifikasi | Google Sheets | Aman |
| Akun dan kata sandi | MySQL | Akun baru hilang dan kata sandi kembali ke awal |
| Suara Dekan/Wadek dan LPM | MySQL | Hilang, dokumen yang baru disetujui satu sisi harus diperiksa ulang |
| Riwayat unggah dan verifikasi | MySQL | Hilang |
| Pengaturan serta perubahan prodi, kriteria, dan bagian dari Pengaturan | MySQL | Bisa hilang atau kembali ke awal |

"Hilang" berarti setiap kali server dimulai ulang. **Isi `DATABASE_URL` sebelum memakai data asli.**

### MySQL di dalam VPS

Tidak perlu menyewa layanan database terpisah. MySQL bisa dipasang di VPS yang sama dengan aplikasi, dan datanya tetap ada saat aplikasi atau VPS dimulai ulang. Syaratnya:

- [ ] MySQL hanya bisa diakses dari dalam VPS (`127.0.0.1`), port 3306 tidak dibuka ke internet.
- [ ] Aplikasi memakai akun MySQL khusus dengan kata sandi kuat, bukan `root`.
- [ ] MySQL menyala otomatis saat VPS dimulai ulang.
- [ ] Database dicadangkan setiap hari, dan salinannya disimpan **di luar VPS**. Bila VPS rusak atau terhapus, database di dalamnya ikut hilang.

### Cadangan dan pemulihan MySQL

`pnpm backup-sheets` hanya menyalin spreadsheet. Untuk MySQL, isi `DATABASE_URL` lalu pakai perintah ini.

- [ ] **1.** Buat cadangan:

  ```powershell
  pnpm backup-mysql backups/uji-mysql.json
  ```

- [ ] **2.** Di Pengaturan, tambahkan satu akun bernama "Harus hilang".
- [ ] **3.** Coba pulihkan **tanpa** `--reset`:

  ```powershell
  pnpm restore-mysql backups/uji-mysql.json
  ```

  Hasil: ditolak karena database sudah berisi data.
- [ ] **4.** Hentikan aplikasi, lalu pulihkan dengan `--reset`. **Perintah ini mengganti seluruh isi database:**

  ```powershell
  pnpm restore-mysql backups/uji-mysql.json --reset
  ```

- [ ] **5.** Jalankan lagi aplikasi.
  Hasil: akun "Harus hilang" tidak ada lagi, akun lain tetap bisa masuk.

Yang perlu diingat:

- **Cadangkan Sheets dan MySQL berurutan**, dan pulihkan pasangan yang sama. Bila waktunya berbeda, status dokumen dan suara verifikasi bisa tidak cocok.
- **Berkas cadangan bersifat rahasia**, karena memuat hash kata sandi.
- **Simpan `SETTINGS_ENCRYPTION_KEY` secara terpisah.** Tanpa kunci yang sama, kredensial Google yang tersimpan di Pengaturan tidak bisa dibaca setelah dipulihkan.

## I. Bila hasilnya berbeda

Catat hal berikut, lalu kirimkan:

1. Nomor langkah, misalnya D-4.
2. Akun yang dipakai dan kode dokumennya.
3. Pesan yang muncul atau tangkapan layar.
4. Jam kejadian.
