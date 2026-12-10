# Rencana perbaikan SIMDAK

Rencana disetujui pada 10 Desember 2026. Kerjakan satu perbaikan per sesi, sesuai urutan berikut.

Batasi perubahan pada perilaku yang disebutkan, jalur kode yang menjalankannya, dan pengujian terkait. Pertahankan fitur lain dan gunakan alur, endpoint, serta komponen yang sudah tersedia. Hindari refaktor umum, perubahan desain di luar kebutuhan, dan penambahan kanal notifikasi atau format pratinjau baru.

## 1. Kunci persetujuan final

- [x] Kunci keputusan untuk versi dokumen setelah sisi Pimpinan (Dekan atau Wadek) dan sisi LPM sama-sama menyetujui. Tampilkan status **Disetujui** dan kedua keputusan di detail dokumen. Sembunyikan aksi **Cabut Persetujuan** bagi verifikator setelah persetujuan final.
- [x] Tegakkan aturan yang sama pada jalur perubahan keputusan di server. Periksa keadaan versi terkini saat menyimpan agar permintaan dari halaman lama tidak dapat membuka kembali keputusan final.
- [x] Gunakan aksi **Atur Ulang Verifikasi** yang sudah dimiliki Super Admin untuk kasus mendesak. Wajibkan alasan dan catat pelaku, versi, alasan, serta perubahan keputusan di riwayat audit. Pertahankan riwayat keputusan sebelumnya.
- [x] Uji bahwa sisi yang belum memutuskan masih dapat menyetujui atau meminta revisi sebelum keputusan final. Setelah final, uji penolakan perubahan melalui UI dan API untuk Dekan, Wadek, dan LPM. Setelah Super Admin mengatur ulang satu sisi, pastikan hanya sisi tersebut yang perlu memverifikasi kembali.

## 2. Perbaiki penerima notifikasi unggahan Dosen

- [x] Perbaiki pemilihan penerima di repositori Google dan mock. Setelah unggahan pertama atau versi revisi berhasil masuk antrean, kirim notifikasi ke setiap akun aktif Dekan, Wadek, dan LPM yang berwenang melihat dokumen tersebut. Gunakan identitas akun aktual dan deduplikasi per penerima untuk versi yang sama.
- [x] Tampilkan nama dokumen, Prodi, versi, dan tautan ke detail melalui daftar notifikasi yang ada. Perbarui daftar dan angka pada lonceng tanpa muat ulang manual. Tandai dibaca hanya untuk akun yang membuka notifikasinya.
- [x] Uji dengan akun ber-ID non-demo untuk unggahan pertama dan unggahan revisi. Pastikan setiap penerima mendapat satu notifikasi, unggahan gagal tidak memicu notifikasi, dan saat Wadek membaca notifikasinya, penanda milik Dekan dan LPM tetap utuh.

## 3. Tampilkan PDF di dalam dialog pratinjau HP

- [x] Pada ponsel, tampilkan halaman pertama PDF sesuai lebar dialog menggunakan penampil yang berjalan lokal. Gunakan endpoint pratinjau SIMDAK dengan pemeriksaan izin dan versi yang sudah ada. Periksa lisensi dan catat di `docs/TECH_STACK.md` jika implementasi membutuhkan dependensi baru.
- [x] Sediakan navigasi halaman dan pembesaran. Muat halaman sesuai kebutuhan. Pertahankan **Buka Tampilan Penuh** dan **Unduh Berkas Asli**, termasuk saat penampil gagal memuat PDF. Pertahankan perilaku desktop serta akses berkas asli untuk DOCX dan XLSX.
- [ ] Uji PDF beberapa halaman pada perangkat nyata dengan Chrome Android dan Safari iPhone. Pastikan halaman pertama terbaca dan halaman kedua dapat dibuka tanpa meninggalkan dialog. Uji pembesaran, kegagalan memuat PDF, dan kedua tombol akses berkas.
  - Uji otomatis lulus pada Chromium desktop dan seluler serta emulasi iPhone dengan WebKit. Uji perangkat fisik masih tertunda.

## Pemeriksaan akhir setiap sesi

Jalankan `pnpm typecheck`, `pnpm lint`, dan `pnpm test`. Periksa alur yang disentuh pada 1280 × 720 dan 390 × 844 dalam tema terang dan gelap. Pastikan teks antarmuka menggunakan Bahasa Indonesia dan tidak muncul kesalahan konsol. Centang butir hanya setelah hasilnya terverifikasi, lalu catat pekerjaan yang masih tertunda.
