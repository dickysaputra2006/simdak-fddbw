# FixPlan.md — Rencana Perbaikan Terstruktur (Hasil Audit Tim & Uji Produksi)

Dokumen ini menjadi daftar kerja tunggal untuk setiap perbaikan berikutnya. Seluruh item diurutkan dari **paling ringan ke paling berat** (`Fix #1` s.d. `Fix #10`) agar bisa dikerjakan bertahap sesuai jumlah fix per sesi yang Anda pilih (misalnya: *"kerjakan Fix #1 sampai #4"*, atau *"kerjakan Fix #5 sampai #10"*).

---

## Sudah Diterapkan (Siap Diuji Setelah Deploy Terbaru)

- [x] **Navigasi Dashboard Prodi Lain (Mode Baca Dosen):** Saat Dosen Prodi TI membuka dashboard Program Studi lain lalu mengklik kartu Kriteria / Ringkasan, URL membawa `?prodiId=...` sehingga membuka daftar dokumen Prodi tersebut dalam **mode baca** (tanpa tombol tambah/unggah).
- [x] **Pembaruan Istilah Status & Menu:** `"Verifikasi LPM"` di menu/halaman diubah menjadi **`Verifikasi Dokumen`**, dan `"Menunggu LPM"` diubah menjadi **`Menunggu Verifikasi`**.
- [x] **Beranda Otomatis Sesuai Prodi untuk Role Dosen:** Login kata sandi maupun Google untuk role `OPERATOR_PRODI` mengarahkan dan membuka dashboard sesuai `prodiId` miliknya.

---

## Daftar Perbaikan (Urut Teringan → Terberat)

### - [x] Fix #1 — Ubah Label Tombol Pratinjau Menjadi `"Buka Tampilan Penuh"` *(Sangat Ringan)*
- **Target berkas:**
  - `src/lib/strings.id.ts`
- **Detail perubahan:**
  - Mengubah `previewDialog.openExternalButton` dari `"Buka Dokumen Secara Penuh"` menjadi **`"Buka Tampilan Penuh"`**.
  - Memastikan label di dialog pratinjau konsisten dengan catatan uji tim.

---

### - [x] Fix #2 — Sinkronisasi Nama Resmi 5 Prodi dari MySQL/Catalog ke Dashboard & Google Repository *(Ringan)*
- **Masalah:** Saat terhubung ke spreadsheet lama yang pernah dibuat sebelum pembaruan nama Prodi, `GoogleDocumentRepository.listProdi()` membaca label lama seperti `"Program Studi Uji 1 (Sementara)"` pada header/kartu (`Program Studi · Kode Prodi 1`).
- **Target berkas:**
  - `src/lib/repository/google-repository.ts`
  - `src/features/master-data/master-store.ts`
- **Detail perubahan:**
  - Mengutamakan data `listMasterProdi()` (MySQL / katalog resmi 5 Prodi: *Filsafat, Pramuwisata dan Keagamaan, Kepanditaan, Teknologi Informasi, Ilmu Komunikasi*) saat `GoogleDocumentRepository.listProdi()` dijalankan, sambil tetap menggabungkan `driveFolderId` dari spreadsheet bila tersedia.
  - Menyediakan sinkronisasi ulang nama Prodi ke tab `Prodi` Sheets bila nama lama (`Uji ... (Sementara)`) masih tertinggal di spreadsheet.

---

### - [x] Fix #3 — Optimasi Skala & Lebar Kontainer untuk Layar PC Lebar (`1920px+` / Monitor Lab) *(Ringan)*
- **Masalah:** Saat aplikasi dibuka di monitor PC lab yang lebar, halaman dibatasi `max-w-5xl` / `max-w-6xl` (`1024–1152px`) sehingga konten tampak menyempit di tengah dengan banyak ruang kosong di kiri-kanan.
- **Target berkas:**
  - `src/app/(app)/page.tsx`, `src/app/(app)/program-studi/page.tsx`, `src/app/(app)/program-studi/[prodiId]/page.tsx`, `src/app/(app)/dokumen/page.tsx`, `src/app/(app)/verifikasi/page.tsx`, `src/app/(app)/rekap/page.tsx`, `src/app/(app)/pengaturan/page.tsx`
  - `src/features/reporting/components/RekapClient.tsx`, `src/features/dashboard/components/CriteriaGrid.tsx`, `src/components/layout/AppShell.tsx`
- **Detail perubahan:**
  - Memperluas batas kontainer halaman dari `max-w-5xl` / `max-w-6xl` menjadi responsif **`max-w-7xl 2xl:max-w-[1600px]`** (proporsional mengikuti lebar layar besar tanpa menyisakan ruang kosong berlebih).
  - Menyesuaikan grid kartu kriteria (`2xl:grid-cols-4` pada layar sangat lebar) serta padding dan proporsi kartu agar nyaman dilihat di monitor lab `1920px+` maupun laptop `1280×720` dan mobile `390×844`.

---

### - [x] Fix #4 — Privasi Pelaku & Format Waktu WIB di Tab "Riwayat Perubahan" Dashboard Prodi *(Ringan)*
- **Masalah:** Pada dashboard Prodi tab **Riwayat Perubahan**, format waktu masih tampil mentah ISO (`2026-11-30T06:02:25.857Z`) dan `item.userId` pengubah/pengunggah terlihat oleh semua role.
- **Target berkas:**
  - `src/features/dashboard/components/ProdiDashboardClient.tsx`
- **Detail perubahan:**
  - Memformat seluruh kolom waktu memakai `formatDateTimeWib(item.waktu)` (zona WIB rapi).
  - Menampilkan pelaku aksi (`item.userId` / nama) **hanya untuk `SUPER_ADMIN`**.
  - Untuk role selain Super Admin (`OPERATOR_PRODI`, `WADEK`, `DEKAN`, `LPM`, maupun publik), hanya menampilkan `DOC-TI-001 • TAMBAH_DOKUMEN`, status hasil, dan waktu WIB terformat.

---

### - [x] Fix #5 — Privasi Nama Penilai & Pelacakan ACC Detail untuk Super Admin *(Ringan–Sedang)*
- **Masalah:** Di halaman Detail Dokumen (`DocumentDetailView.tsx`), nama penilai ACC (Pimpinan/LPM) tampil ke semua role; sementara di tabel/status `Menunggu Verifikasi`, Super Admin belum langsung melihat ringkasan siapa yang sudah ACC dan siapa yang belum dari sisi Dekan/Wadek & LPM.
- **Target berkas:**
  - `src/features/documents/components/DocumentDetailView.tsx`
  - `src/features/documents/components/DocumentTable.tsx`
  - `src/app/(app)/dokumen/page.tsx` & `src/app/(app)/verifikasi/page.tsx` *(bila perlu ringkasan sisi verifikasi untuk Super Admin)*
- **Detail perubahan:**
  - Pada kartu status dua sisi di `DocumentDetailView.tsx`: seluruh role tetap melihat status sisi (**Pimpinan Fakultas** & **LPM**) beserta jam WIB-nya, tetapi **nama orang yang meng-ACC disembunyikan kecuali untuk `SUPER_ADMIN`**.
  - Khusus **`SUPER_ADMIN`**, pada dokumen berstatus `Menunggu Verifikasi` (di detail maupun tabel), ditampilkan rincian siapa yang sudah ACC dan siapa yang belum antara sisi Pimpinan (Dekan/Wadek) dan LPM.

---

### - [x] Fix #6 — Wajib Memilih Berkas Nyata Saat Unggah Dokumen (Anti Upload Kosong) *(Sedang)*
- **Masalah:** Dosen masih bisa mengirim unggahan tanpa memilih file dari perangkat karena `UploadDialog.tsx` memakai `defaultFileName` dan `fileSize = 1_450_000` bawaan, serta API `versions/route.ts` belum menolak request unggah tanpa konten berkas nyata pada produksi.
- **Target berkas:**
  - `src/features/documents/components/UploadDialog.tsx`
  - `src/app/api/documents/[docId]/versions/route.ts`
  - `src/lib/strings.id.ts`
- **Detail perubahan:**
  - Di `UploadDialog.tsx`: wajibkan `selectedFile !== null && selectedFile.size > 0`; tampilkan keterangan/peringatan jelas dan nonaktifkan/tolak submit bila pengguna belum memilih berkas asli dari perangkat.
  - Di `POST /api/documents/[docId]/versions`: wajibkan keberadaan berkas biner nyata (`File` dengan `size > 0` pada `multipart/form-data`, atau `contentBytes.byteLength > 0`) dan kembalikan HTTP `400` dengan pesan jelas bila kosong *(tetap menjaga kompatibilitas test unit bila dipanggil internal melalui payload uji terstruktur jika diperlukan)*.

---

### - [x] Fix #7 — Tampilan `/rekap` & Export Sesuai Peran di HP maupun Laptop *(Sedang)*
- **Masalah:** Halaman `/rekap` perlu memastikan cakupan Prodi & tombol ekspor sesuai peran pada tampilan HP dan desktop, serta mendukung ekspor satuan per Prodi terpilih maupun sekaligus semua Prodi.
- **Target berkas:**
  - `src/app/(app)/rekap/page.tsx`
  - `src/features/reporting/components/RekapClient.tsx`
  - `src/app/api/export/route.ts`
- **Detail perubahan:**
  - **Dosen Prodi (`OPERATOR_PRODI`):** otomatis terkunci pada `user.prodiId` miliknya (dropdown pilih Prodi disembunyikan/dinonaktifkan, tidak bisa mengintip/ekspor Prodi lain); tombol ekspor (`.xlsx` & PDF) hanya mengekspor Prodi-nya sendiri.
  - **Wadek / Dekan / LPM / Super Admin:** dapat memilih 1 Program Studi dari dropdown untuk melihat statistik, grafik donat, serta tabel ringkasan capaian per kriteria khusus Prodi tersebut secara responsif di HP dan laptop, dengan **2 tombol ekspor**:
    1. **Export Prodi Terpilih (`.xlsx`)** (`/api/export?prodiId=<selected>&format=xlsx`)
    2. **Export Semua Prodi (`.xlsx`)** (`/api/export?prodiId=ALL&format=xlsx`)
    *(ditambah tombol **Cetak / Simpan PDF** untuk tampilan Prodi terpilih).*

---

### - [x] Fix #8 — Perbaikan Pratinjau Dokumen di Android (Web & WebView) *(Sedang)*
- **Masalah:** Saat pratinjau PDF dibuka di browser HP Android / WebView, `<iframe src="...&raw=1">` gagal merender PDF dan header `Cache-Control: private, no-store` menyebabkan penampil eksternal Android error saat membuka dokumen.
- **Target berkas:**
  - `src/app/api/documents/[docId]/preview/route.ts`
  - `src/features/documents/components/PreviewDialog.tsx`
- **Detail perubahan:**
  - Di `preview/route.ts`: dukung `?download=1` untuk memaksa `Content-Disposition: attachment` saat diunduh, dan gunakan `Cache-Control: private, max-age=60` pada respons biner agar penampil dokumen Android dapat membaca berkas sementara dengan aman.
  - Di `PreviewDialog.tsx`: deteksi peramban Android / layar seluler atau shell Capacitor native — daripada menampilkan kotak `<iframe>` kosong/error di Android, tampilkan kartu pratinjau mobile dengan metadata lengkap, tombol utama **`Buka Tampilan Penuh`** (membuka viewer/PDF langsung tanpa frame terbatas), dan tombol **`Unduh Berkas Asli`** (`&download=1`).

---

### - [x] Fix #9 — Nonaktifkan Tombol Verifikasi Setelah Sisi Tersebut Selesai Memverifikasi (Dekan ↔ Wadek Satu Sisi) *(Sedang–Berat)*
- **Masalah:** Jika salah satu (Dekan atau Wadek) sudah memverifikasi dari sisi **Pimpinan**, maupun LPM dari sisi **LPM**, tombol **Setujui / Minta Revisi / Verifikasi** masih aktif dan bisa diklik lagi selama status masih `Menunggu Verifikasi`.
- **Target berkas:**
  - `src/features/verification/rules.ts`
  - `src/features/documents/components/DocumentDetailView.tsx`
  - `src/features/documents/components/DocumentTable.tsx`
  - `src/lib/repository/mock/mock-repository.ts` & `src/lib/repository/google-repository.ts`
  - `src/lib/repository/index.ts` *(agar `Doc` / list ikut membawa info sisi mana yang sudah ACC bila diperlukan tabel antrean)*
- **Detail perubahan:**
  - Samakan aturan di UI dan server: `DEKAN` dan `WADEK` berbagi satu sisi (`PIMPINAN`), sedangkan `LPM` memegang sisi `LPM`.
  - Apabila sisi pengguna sudah memberi keputusan pada versi dokumen terkini (mis. Wadek sudah ACC → Dekan pun ikut dianggap sudah selesai di sisi Pimpinan), maka:
    - Tombol **Setujui** & **Minta Revisi** di Detail Dokumen dan tombol aksi **Verifikasi** di tabel antrean langsung **dinonaktifkan (`disabled`)** beserta badge keterangan *"Sudah Diverifikasi (Sisi Pimpinan)"* / *"Sudah Diverifikasi (Sisi LPM)"*.
    - Di server (`transition`), tolak upaya verifikasi ulang pada sisi & versi yang sama (`RepositoryValidationError` / `400`).

---

### - [x] Fix #10 — Upgrade Halaman `/verifikasi` (Filter 5 Prodi, Paginasi 10, Sticky) & Beranda Khusus Pimpinan/LPM/Super Admin *(Berat)*
- **Masalah:**
  1. Di `/verifikasi`, saat ini antrean masih memuat 1 Prodi (`user.prodiId ?? "TI"`), paginasi tabel masih 25 baris, dan belum ada filter 5 Prodi sticky di bawah kotak pencarian.
  2. Di Beranda (`/`), `SUPER_ADMIN`, `DEKAN`, `WADEK`, dan `LPM` masih langsung diarahkan ke tampilan Dashboard Prodi TI alih-alih halaman beranda lintas fakultas berisi daftar 5 Program Studi + notifikasi antrean verifikasi.
- **Target berkas:**
  - `src/app/(app)/verifikasi/page.tsx`
  - `src/features/verification/components/VerifikasiQueueClient.tsx`
  - `src/features/documents/components/DocumentTable.tsx` *(mendukung `pageSize` dinamis & filter Prodi opsional)*
  - `src/app/(app)/page.tsx` + komponen baru beranda lintas Prodi di `src/features/dashboard/components/`
- **Detail perubahan:**
  - **Halaman `/verifikasi`:**
    - Muat dokumen **lintas seluruh 5 Program Studi aktif** (`PRODI-1`, `PRODI-2`, `PRODI-3`, `TI`, `PRODI-5`).
    - Tambahkan bilah filter sticky tepat di bawah kolom pencarian berisi tombol: **`Semua`** + **5 nama lengkap Program Studi**.
    - Terapkan paginasi **`10` dokumen per halaman** beserta sticky toolbar & sticky header tabel.
  - **Beranda (`/`) untuk `SUPER_ADMIN` / `DEKAN` / `WADEK` / `LPM`:**
    - Tampilkan **Kartu Pilih 5 Program Studi** (klik langsung membuka `/program-studi/[prodiId]`, memakai nama resmi dari master data).
    - Tampilkan **Panel Notifikasi Dokumen Perlu Diverifikasi** lintas Prodi: dokumen yang masih perlu ditindak oleh sisi peran pengguna tampil terang dengan tautan ke detail dokumen, sedangkan dokumen yang sudah diverifikasi sisinya / sudah `DISETUJUI` otomatis **memudar** (redup dengan label *Selesai*) atau menghilang dari antrean aktif.
  - **Beranda (`/`) untuk `OPERATOR_PRODI` (Dosen):** tetap langsung menampilkan Dashboard Prodi miliknya (`user.prodiId`).


---

## Batch Tambahan (Fix #11 – #13)

### - [x] Fix #11 — Rapikan Panel Riwayat Unggahan & Verifikasi di `/pengaturan` *(Ringan)*
- **Masalah:** Judul panel masih memuat tulisan "(Khusus Admin — Hanya Baca)", padahal panel hanya bisa dibuka Super Admin. Filter tanggal belum punya label yang jelas, belum ada batas rentang, dan pesan kosong belum menyebut tanggal yang dipilih.
- **Target berkas:**
  - `src/lib/strings.id.ts` (`pengaturanPage.historyPanel`)
  - `src/features/governance/components/AdminHistoryPanel.tsx`
  - `src/app/api/admin/history/uploads/route.ts` & `src/app/api/admin/history/verifications/route.ts` *(validasi rentang di server)*
- **Detail perubahan:**
  - Judul jadi **"Riwayat Unggahan & Riwayat Verifikasi"** (tanpa "Khusus Admin — Hanya Baca").
  - Label tanggal: **"Mulai dari"** (tanggal 1) dan **"Sampai"** (tanggal 2).
  - Batas tanggal: `min = 2026-01-01`, `max = hari ini (WIB)`, berlaku di kedua kalender. Tanggal "Sampai" tidak boleh lebih awal dari "Mulai dari" (jika terbalik, tampilkan pesan dan jangan kirim filter). Server juga memotong rentang di luar batas.
  - Jika hasilnya kosong padahal tanggal diisi, tampilkan: *"Tidak ada riwayat unggahan pada rentang 1 Jan 2026 – 8 Des 2026."* (berlaku juga untuk riwayat verifikasi). Tanpa filter tanggal, pesan kosong yang lama tetap dipakai.

---

### - [x] Fix #12 — Panel "Kesehatan Sistem & Pemeliharaan" + Peringatan Kedaluwarsa untuk Super Admin *(Sedang)*
- **Masalah:** Jika refresh token Google OAuth (pemilik Drive/Sheets di `.env.local`) dicabut atau kedaluwarsa (`invalid_grant`), unggahan dan sinkronisasi gagal diam-diam. Super Admin tidak tahu sampai ada laporan dari pengguna.
- **Target berkas:**
  - `src/lib/google/connection-test.ts` *(klasifikasi galat: `invalid_grant` → "Token Google kedaluwarsa/dicabut")*
  - Modul baru `src/features/settings/system-health.ts` *(cek kesehatan, dengan cache singkat)*
  - `src/features/settings/components/` *(kartu Kesehatan Sistem di `/pengaturan`)*
  - `src/components/layout/AppShell.tsx` / `Topbar.tsx` *(banner peringatan khusus `SUPER_ADMIN`)*
  - `src/lib/strings.id.ts`
- **Detail perubahan:**
  - Kartu **Kesehatan Sistem** di `/pengaturan` (hanya Super Admin), berisi:
    1. **Koneksi Google Drive & Sheets:** status Terhubung / Gagal, waktu cek terakhir (WIB), dan alasan galat dalam Bahasa Indonesia.
    2. **Token OAuth Pemilik:** "Aktif" atau "Kedaluwarsa/Dicabut — perlu dibuat ulang", beserta langkah singkat pembuatan ulang (`pnpm google:token` → perbarui `.env.local`/pengaturan terenkripsi → `pm2 restart simdak`).
    3. **Basis data MySQL:** status koneksi.
    4. **Pengingat Cadangan Data Berkala (Backup):** catat kapan cadangan JSON 10 tab terakhir diunduh dan tampilkan pengingat lembut bila sudah > 7 hari belum dilakukan pencadangan.
    5. Tombol **"Cek Ulang Sekarang"**.
  - **Banner merah** di bagian atas aplikasi, hanya untuk `SUPER_ADMIN`, saat cek terakhir gagal karena token tidak valid. Banner bertautan ke kartu Kesehatan Sistem.
  - Cek berjalan saat Super Admin membuka aplikasi (dicache sekitar 10 menit agar tidak membebani kuota Google). Hasil cek tidak boleh memuat token, secret, atau isi dokumen.
  - Catatan: mode *Testing/In Production* di Google Console tidak bisa dibaca lewat API. Panel hanya menampilkan pengingat statis "Pastikan OAuth Consent Screen berstatus In production".

---

### - [x] Fix #13 — Pembaruan Otomatis Tanpa Refresh (Dashboard Progres & Halaman Verifikasi) *(Sedang–Berat)*
- **Masalah:** Saat ada dokumen baru diunggah atau diverifikasi, pengguna lain harus me-refresh browser untuk melihat angka progres dan antrean terbaru.
- **Target berkas:**
  - Endpoint ringan baru `src/app/api/documents/changes/route.ts` *(mengembalikan penanda perubahan terakhir, misalnya waktu/ID AuditLog terbaru per Prodi atau global)*
  - Hook klien baru `src/lib/hooks/useLiveRefresh.ts`
  - Dipasang di: Beranda Pimpinan (`FacultyHomeView`), Dashboard Prodi (`ProdiDashboardClient` / halaman `program-studi/[prodiId]`), `/verifikasi` (`VerifikasiQueueClient`), dan `/rekap`
- **Detail perubahan:**
  - Tidak ada polling terus-menerus di latar belakang; klien memeriksa penanda perubahan hanya ketika tab browser kembali aktif (`visibilitychange` / `focus` dengan jeda singkat anti-spam).
  - Jika penanda berubah dibanding saat halaman pertama dibuka, panggil `router.refresh()`. Hanya data server yang dimuat ulang tanpa reload penuh, sehingga filter/paginasi/scroll tetap terjaga dan angka tetap dihitung dari `src/lib/stats.ts`.
  - Indikator kecil *"Diperbarui • 22.15 WIB"* dan toast singkat *"Ada perubahan dokumen — tampilan diperbarui."*
  - Sangat hemat kuota Google Sheets dan nol beban tambahan ke Nginx/Cloudflare/VPS karena hanya memeriksa penanda ringan saat tab dibuka kembali.


---

## Batch Tambahan Lanjutan (Fix #14 – #24, Terurut Ringan → Berat)

### - [x] Fix #14 — Ubah Label Tab "Catatan LPM" Menjadi "Catatan" *(Ringan)*
- **Masalah:** Pada halaman Detail Dokumen (`DocumentDetailView.tsx`), tab ketiga masih tertulis `"Catatan LPM"` padahal isinya mencakup catatan Pra-Verifikasi Wadek, Verifikasi Pimpinan/LPM, dan Balasan Revisi Dosen.
- **Target berkas:**
  - `src/lib/strings.id.ts` (`documentDetail.tabNotes`)
- **Detail perubahan:** Ubah `tabNotes` dari `"Catatan LPM"` menjadi `"Catatan"`.

---

### - [x] Fix #15 — Rapikan Judul Atas & Breadcrumb Beranda Pimpinan/LPM/Super Admin *(Ringan)*
- **Masalah:** Di halaman Beranda (`/`) untuk peran `SUPER_ADMIN`, `DEKAN`, `WADEK`, dan `LPM`, bagian atas menampilkan breadcrumb `"Beranda / Program Studi"` lalu diikuti sub-judul `"Program Studi"`, sehingga terkesan ada dua label `"Program Studi"` bertumpuk sebelum masuk ke menu Program Studi.
- **Target berkas:**
  - `src/app/(app)/page.tsx`
  - `src/features/dashboard/components/FacultyHomeView.tsx`
- **Detail perubahan:**
  - Pada route `/` (`FacultyHomeView`), breadcrumb atas hanya menampilkan **`Beranda`** (menghilangkan item `"Program Studi"` di breadcrumb Beranda). Label `"Program Studi"` tetap muncul normal saat pengguna membuka `/program-studi` atau `/program-studi/[prodiId]`.

---

### - [x] Fix #16 — Sejajarkan Badge Status Sisi Verifikasi di PC & Hapus Pengulangan Status *(Ringan)*
- **Masalah:** Pada kartu dua sisi (`Sisi Pimpinan` & `Sisi LPM`) di `DocumentDetailView.tsx`, badge status (`Menunggu Keputusan` / `Setuju` / `Tolak`) perlu disejajarkan rapi di sebelah kanan judul sisi pada tampilan PC/desktop, serta baris keterangan di bawahnya tidak perlu mengulang tulisan `"Menunggu Keputusan"` atau status yang sudah tertera pada badge — cukup tampilkan waktu WIB (dan nama penilai khusus `SUPER_ADMIN`) + catatan bila ada.
- **Target berkas:**
  - `src/features/documents/components/DocumentDetailView.tsx`
- **Detail perubahan:**
  - Pertahankan layout baris atas kartu sisi tetap `flex items-center justify-between gap-2` agar di PC sejajar satu baris dengan judul sisi (`Sisi Pimpinan (Dekan / Wakil Dekan)` | badge status).
  - Hapus pengulangan teks status pada baris bawah kartu (`badgeLabel` / `voteWaitingBadge`): saat belum ada keputusan, baris bawah dikosongkan/dihilangkan (cukup badge `Menunggu Keputusan` di kanan atas); saat sudah ada keputusan, baris bawah hanya menampilkan waktu WIB (`formatDateTimeWib`) untuk non-`SUPER_ADMIN` atau `{userNama} • {waktu WIB}` untuk `SUPER_ADMIN`.

---

### - [x] Fix #17 — Perbaiki Dashboard Program Studi Ilmu Komunikasi (`PRODI-5`) yang Kosong *(Ringan)*
- **Masalah:** Di Pengaturan Admin (yang membaca MySQL `listMasterProdi()`), **Ilmu Komunikasi (`PRODI-5`)** sudah berstatus Aktif, tetapi ketika dashboard `/program-studi/PRODI-5` dibuka, daftar kriteria K1–K9 kosong (`[]`). Penyebabnya: `GoogleDocumentRepository.listCriteria()`, `listCriteriaStats()`, dan `createDocument()` masih memeriksa `snap.prodiList` dari tab `Prodi` Google Sheets (yang pada seed awal masih `aktif: FALSE`), bukan memeriksa `await this.listProdi()` yang sudah sinkron dengan MySQL.
- **Target berkas:**
  - `src/lib/repository/google-repository.ts` (`listCriteria`, `listCriteriaStats`, `createDocument`, serta sinkronisasi `listSubcriteria` / `listMasterCriteria`)
- **Detail perubahan:**
  - Gunakan `await this.listProdi()` (dan daftar kriteria aktif yang sinkron dengan MySQL bila dikonfigurasi) pada `listCriteria()`, `listCriteriaStats()`, dan `createDocument()`, sehingga semua 5 Prodi aktif — termasuk **Ilmu Komunikasi (`PRODI-5`)** — langsung menampilkan seluruh kartu kriteria K1–K9 dan progresnya di dashboard.

---

### - [x] Fix #18 — Perlebar Tombol "Tambah Catatan" di Detail Dokumen Versi PC *(Ringan)*
- **Masalah:** Pada layar PC/laptop, tombol **Tambah Catatan** (`btn-add-note`) di halaman Detail Dokumen (`DocumentDetailView.tsx`) berada dalam kontainer `max-w-3xl` yang sempit/memanjang ke bawah dibandingkan proporsi blok detail dokumen di layar lebar.
- **Target berkas:**
  - `src/features/documents/components/DocumentDetailView.tsx`
- **Detail perubahan:**
  - Perlebar pembungkus halaman/kartu detail di desktop (`max-w-3xl lg:max-w-5xl` atau mengikuti skala layout utama) dan atur tata letak tombol aksi (`detail-action-buttons`) di PC agar tombol **Tambah Catatan** sejajar menyamping selebar blok/grid kartu detail secara proporsional (di HP/Android tetap penuh/rapi menumpuk vertikal).

---

### - [x] Fix #19 — Rapikan Modal Profil & Notifikasi Sesuai Peran (Hapus Teks Demo) *(Ringan–Sedang)*
- **Masalah:** Saat mengklik profil di pojok kiri bawah (`RoleSwitcher.tsx`), teks *"Pilih Peran Prototipe (Mode Demo)"* masih muncul di modal profil pada produksi, dan bagian notifikasi tetap tampil kosong pada peran yang tidak menerima notifikasi dokumen (seperti `SUPER_ADMIN`).
- **Target berkas:**
  - `src/features/auth/components/RoleSwitcher.tsx`
  - `src/lib/strings.id.ts`
- **Detail perubahan:**
  - Saat `demoMode === false` (produksi), judul dan deskripsi modal diubah menjadi **"Profil & Sesi Pengguna"** (tanpa kata "Prototipe" / "Mode Demo"), menampilkan nama, email, dan peran aktif secara bersih.
  - Bagian **Notifikasi Terbaru** hanya ditampilkan untuk peran yang menerima notifikasi dokumen (`OPERATOR_PRODI`, `DEKAN`, `WADEK`, `LPM`), serta memastikan `WADEK` ikut menerima/melihat notifikasi antrean verifikasi sisi Pimpinan; untuk `SUPER_ADMIN`, modal langsung ringkas menampilkan informasi profil + tombol **Keluar dari Sesi (Logout)**.

---

### - [x] Fix #20 — Sembunyikan Nilai Integrasi Google di `/pengaturan` dengan Toggle Ikon Mata *(Ringan–Sedang)*
- **Masalah:** Di halaman Pengaturan Super Admin (`/pengaturan`), panel **Integrasi Google** menampilkan langsung seluruh ID Spreadsheet, Folder Drive, Client ID, dan alamat email pada layar secara terbuka.
- **Target berkas:**
  - `src/features/settings/components/AdminGoogleSettingsPanel.tsx`
  - `src/lib/strings.id.ts`
- **Detail perubahan:**
  - Nilai integrasi Google (Spreadsheet ID, Drive Folder ID, OAuth Client ID, Service Account Email, dsb.) secara default **disembunyikan (`masked` / tipe password atau blok tertutup)** agar aman dari penglihatan orang sekitar.
  - Tambahkan tombol ikon **Mata (Show / Hide)** per baris atau pada panel untuk membuka/menyembunyikan nilai secara sementara saat dibutuhkan pemeliharaan.

---

### - [x] Fix #21 — Kartu Pilihan 5 Program Studi Khusus Super Admin di Halaman `/dokumen` *(Sedang)*
- **Masalah:** Saat membuka menu **Daftar Dokumen** (`/dokumen`) sebagai `SUPER_ADMIN`, belum tersedia pilihan kartu 5 Program Studi di bagian atas untuk langsung melompat ke daftar dokumen masing-masing Prodi (harus lewat URL atau menu Program Studi dulu).
- **Target berkas:**
  - `src/app/(app)/dokumen/page.tsx`
  - Komponen kartu navigasi Prodi (reuse pola kartu dari `/program-studi`)
- **Detail perubahan:**
  - Khusus untuk peran `SUPER_ADMIN`, tampilkan **5 Kartu Program Studi** di atas tabel dokumen pada `/dokumen`: mengklik kartu Prodi langsung mengarahkan ke `/dokumen?prodiId=<PRODI_ID>` (menampilkan ringkasan jumlah dokumen/progres dan menyorot Prodi yang sedang dipilih).

---

### - [x] Fix #22 — Optimasi Kecepatan & Responsivitas Klik Web (Cache Google API + Route Loading UI) *(Sedang)*
- **Masalah:** Web terkadang terasa jeda/lambat saat menu diklik. Berdasarkan kode, hal ini bukan terutama disebabkan oleh VPS (2 vCPU, 4 GB RAM + Next.js produksi memadai), melainkan karena `GoogleDocumentRepository` menetapkan `cacheTtlMs = 5_000` (5 detik) — sehingga setiap jeda > 5 detik antar klik memicu pembacaan ulang penuh ke 10 tab Google Sheets lewat jaringan internet — ditambah belum adanya file `loading.tsx` sehingga klik tautan App Router tampak diam menunggu server merender.
- **Target berkas:**
  - `src/lib/repository/google-repository.ts` (`cacheTtlMs` & optimasi kueri)
  - `src/app/(app)/loading.tsx` (komponen kerangka loading App Router)
- **Detail perubahan:**
  - Naikkan TTL cache baca `GoogleDocumentRepository` dari `5_000 ms` menjadi `45_000 ms` (45 detik) — tetap aman karena setiap mutasi (`createDocument`, `createVersion`, `transition`, `addNote`, admin edit/hapus) langsung memanggil `invalidateCache()`.
  - Tambahkan `src/app/(app)/loading.tsx` dengan skeleton halus agar klik menu langsung memberi respons visual seketika tanpa layar membeku.

---

### - [x] Fix #23 — Perbaikan Total Fitur "Cetak / Simpan PDF" di `/rekap` *(Sedang–Berat)*
- **Masalah:** Saat menekan **Cetak / Simpan PDF** (`window.print()`) di `/rekap`, hasil PDF mencetak seluruh kerangka aplikasi (sidebar/navbar, sapaan *Om Swastyastu*, tombol tema, search bar, breadcrumb, tombol kembali, tombol ekspor Excel/PDF, navigasi bawah), terpengaruh mode gelap, dan header sticky kadang menimpa konten.
- **Target berkas:**
  - `src/features/reporting/components/RekapClient.tsx` *(komponen/blok cetak khusus & kelas `print:*`)*
  - `src/styles/tokens.css` *(aturan `@page { size: A4 portrait; margin: 0; }` dan `@media print` dengan `print-color-adjust: exact`)*
  - `src/components/layout/AppShell.tsx` / `Topbar.tsx` / `Sidebar.tsx` / `BottomNav.tsx` *(pastikan elemen navigasi menggunakan kelas `print:hidden`)*
- **Detail perubahan:**
  - **Yang tercetak di PDF hanya:**
    1. Kop resmi: **"Sistem Dokumen Akreditasi — Fakultas Dharma Duta dan Brahma Widya"**, nama Program Studi terpilih, dan tanggal cetak WIB.
    2. Bagian **Rekapitulasi**: judul *"Rekapitulasi"*, nama Prodi terpilih, Diagram Donat + ringkasan jumlah & persentase (*Disetujui, Menunggu, Revisi, Belum*), serta *Progres Akreditasi* & *Progres Unggah Bukti*.
    3. Bagian **Ringkasan Capaian per Kriteria**: judul, keterangan, dan tabel lengkap **K1 s.d. K9** semua kolom + baris **Total**.
  - **Yang disembunyikan (`print:hidden`) saat cetak:** header/navbar/sidebar, sapaan, toggle tema, search bar, breadcrumb, tombol kembali, ikon filter, select dropdown (ganti dengan teks nama Prodi), tombol Ekspor Excel/PDF, dan bottom navigation.
  - **Format & Tampilan Cetak:** `@page { size: A4 portrait; margin: 0; }` + padding konten dokumen, tata letak selalu memakai mode **desktop/dokumen 1 halaman** (bukan layout HP), paksa variabel warna tema **Terang** dengan `print-color-adjust: exact`, serta `break-inside: avoid` pada baris tabel dan kartu grafik agar tidak terpotong antar halaman.
  - Tampilan layar normal dan fitur ekspor Excel `.xlsx` tidak berubah.

---

### - [x] Fix #24 — Perbaiki Susunan & Ukuran Kartu Grid Kriteria (3×3) dan Kartu 5 Prodi di Laptop/Layar Lebar *(Ringan)*
- **Masalah:** Penambahan `2xl:grid-cols-4` pada grid Kriteria dan grid 5 Prodi membuat layar laptop/resolusi ≥ 1536px menampilkan 4 kolom per baris — akibatnya `K9` (dan Prodi ke-5) sendirian di baris paling bawah dan lebar kartu menyempit sehingga judul kriteria yang panjang turun baris tidak seragam antar kartu dalam satu baris.
- **Target berkas:**
  - `src/features/dashboard/components/CriteriaGrid.tsx`
  - `src/features/dashboard/components/CriteriaCard.tsx`
  - `src/app/(app)/program-studi/page.tsx`
  - `src/features/dashboard/components/FacultyHomeView.tsx`
- **Detail perubahan:**
  - Kembalikan grid Kriteria K1–K9 ke **3 kolom simetris** (`grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3`, membentuk 3×3 pas tanpa kartu tersisa sendirian di baris bawah) serta seragamkan posisi judul dan tinggi minimum antar kartu.
  - Kembalikan grid 5 Prodi ke `grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3` agar proporsional di laptop maupun monitor besar tanpa menyisakan 1 kartu sempit di baris keempat.
