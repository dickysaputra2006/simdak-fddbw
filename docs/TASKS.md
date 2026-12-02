# TASKS.md — Tahapan Kerja dan Kriteria Selesai

Kerjakan **satu tahap per sesi**. Awali sesi dengan membaca `AGENTS.md` dan berkas dokumentasi di `docs/` sesuai tahap yang dikerjakan. Centang hanya jika kriteria benar-benar terpenuhi dan teruji.

## Tahap 0 — Inisialisasi proyek
Baca: `docs/TECH_STACK.md`.
- [x] Proyek Next.js + TypeScript `strict` + Tailwind + pnpm berjalan (`pnpm dev`).
- [x] Skrip `lint`, `typecheck`, `test`, `test:e2e` tersedia dan lulus.
- [x] `.env.example` dan `.gitignore` (menolak `.env*` dan kunci) benar.
- [x] Struktur folder sesuai `docs/TECH_STACK.md`; `mockups/` dan `data/documents.seed.csv` ada.

## Tahap 1 — Fondasi dan sistem desain
Baca: `docs/DESIGN_SYSTEM.md`, `docs/AUTH_RBAC.md` (menu).
- [x] Token warna light dan dark di `tokens.css`; Plus Jakarta Sans via `next/font`.
- [x] `AppShell` dengan **Sidebar desktop** (menu, item aktif, footer profil), **Topbar** (sapaan, pencarian `Ctrl + K`, lonceng, toggle tema), dan **BottomNav mobile**.
- [x] `StatusBadge`, `StatusDot`, `ProgressBar` (unggah/setuju), kartu dasar.
- [x] Teks UI semuanya di `strings.id.ts`.
- [x] Tampilan 1280 × 720 dan 390 × 844 cocok dengan mockup (kerangka saja), light dan dark.
- [x] Kontras AA terverifikasi untuk semua pill status.

## Tahap 2 — Dashboard Prodi dan 3D halus
Baca: `docs/DESIGN_SYSTEM.md` (bagian 4, 7), `docs/DATA_MODEL.md` (hitungan), `docs/SEED_DATA.md`.
- [x] Repository `mock` memuat 250 dokumen dari seed; `stats.ts` memiliki tes unit.
- [x] Hero Prodi TI, Summary Strip (6 metrik + 2 progres), tab, dan Grid K1–K9 sesuai mockup.
- [x] **Angka sama persis dengan mockup:** 250 / 195 / 155 / 30 / 10 / 55, 78% dan 62%, serta semua kartu K1–K9 (lihat tabel di `docs/SEED_DATA.md`).
- [x] Hero 3D prosedural dengan parallax kursor; fallback SVG saat `prefers-reduced-motion`, tanpa WebGL, dan di mobile.
- [x] Tilt 3D pada kartu kriteria; tidak aktif pada sentuhan.
- [x] Tes: skor Lighthouse performa tidak turun drastis saat 3D aktif; kanvas dimuat dinamis.

## Tahap 3 — Dokumen, peran, dan rekap
Baca: `docs/AUTH_RBAC.md`, `docs/DATA_MODEL.md`, `docs/DESIGN_SYSTEM.md` (bagian 5, 8).
- [x] Tab Daftar Dokumen (cari, filter, paginasi 25), Detail Dokumen (tab Informasi, Riwayat, Catatan LPM), `UploadDialog`, `VerifyDialog`.
- [x] `RoleSwitcher` (hanya `DEMO_MODE`), `authorize()` dengan tes untuk setiap sel matriks izin.
- [x] State machine status sesuai tabel transisi; revisi tanpa catatan ditolak; versi lama tetap di Riwayat.
- [x] Rekapitulasi: dropdown Prodi, donut interaktif (155 / 30 / 10 / 55), progres, `Export Laporan` (CSV rapi ber-BOM untuk Excel).
- [x] `DOC-TI-003` tampil persis seperti mockup mobile (metadata, pill, tiga tombol sesuai role).
- [x] Tes e2e: alur Operator → Dekan (revisi) → Operator (versi baru) → Dekan (setuju); AuditLog dan notifikasi terbentuk.

## Tahap 4 — Integrasi Google Drive dan Sheets
Baca: `docs/GOOGLE_INTEGRATION.md`, `docs/DATA_MODEL.md`.
- [x] Periksa dokumentasi resmi Google; catat scope dan keputusan Shared Drive di bagian Keputusan di bawah.
- [x] Implementasi repository `google`; skrip `setup-sheets` dan `seed`.
- [x] Unggah (termasuk resumable), versi baru, pratinjau lewat endpoint server, konflik `row_version`.
- [x] Login Google dengan allowlist dari tab `Users`; `DEMO_MODE` dimatikan.
- [x] Tes integrasi pada lingkungan uji; tidak ada kunci atau data asli di repositori.

## Tahap 5 — Penguatan sebelum dipakai nyata
- [x] Tinjauan keamanan: semua endpoint melewati `authorize`; rate limit; header keamanan.
- [x] Audit aksesibilitas (keyboard, pembaca layar, kontras).
- [x] Cadangan spreadsheet dan prosedur pemulihan.
- [ ] Prodi 2–5 diaktifkan dengan data riil; nama kriteria dan daftar dokumen dicocokkan dengan **instrumen LAM resmi yang berlaku**. _(Nama resmi 5 Program Studi — Filsafat, Pramuwisata dan Keagamaan, Kepanditaan, Teknologi Informasi, Ilmu Komunikasi — beserta endpoint dan panel CRUD Prodi/Kriteria/Bagian sudah aktif; tersisa pengisian dokumen riil dan penyelarasan dengan instrumen LAM resmi dari pihak kampus.)_
- [ ] Logo resmi di `public/brand/`; konfirmasi izin pemakaian ornamen dan foto. _(Pemuat berkas resmi `NEXT_PUBLIC_BRAND_LOGO_PATH` di `BrandMark.tsx` dan panduan `public/brand/README.md` telah siap dengan fallback monogram `"SF"`; menunggu berkas logo resmi dari pihak kampus.)_

## Tahap 6 — Revisi Presentasi Dosen (`docs/LAPORAN_PERUBAHAN.md`, Fase 1–5)
- [x] Integrasi database MySQL/MariaDB (XAMPP lokal → MySQL VPS saat hosting), katalog resmi 5 Program Studi, dan seeder 23 akun ber-hash `bcrypt` (`pnpm db:seed`).
- [x] Beranda mode publik baca-saja (`/`), autentikasi username/email + kata sandi, 5 peran sistem (`OPERATOR_PRODI`, `WADEK`, `DEKAN`, `LPM`, `SUPER_ADMIN`), dan penegakan RBAC di server.
- [x] Alur verifikasi dua sisi (**Pimpinan** 1 sisi Dekan/Wadek + **LPM** 1 sisi), kewenangan Super Admin menghapus berkas/dokumen serta mereset verifikasi, dan riwayat unggahan & verifikasi *append-only*.
- [x] Panel CRUD Super Admin lengkap (Akun semua peran, Program Studi, Kriteria, Bagian dinamis per Prodi) serta pengaturan ID Google Drive, Google Sheets, dan kredensial terenkripsi AES-256-GCM + Uji Koneksi di `/pengaturan`.
- [x] Penghapusan singkatan `FDDBW` dan singkatan Prodi di seluruh UI serta pembaruan format Export CSV ber-BOM rapi untuk Excel (per Prodi maupun lintas Prodi).

## Tahap 7 — Refactoring Berbasis Fitur, UX `/pengaturan`, Persiapan Android & Penataan Repositori
- [x] Navigasi tab pintas sticky di `/pengaturan` (`PengaturanWorkspace.tsx`, 7 kategori Bahasa Indonesia tersinkronisasi `?tab=`) dan header tabel sticky (`StickyTableContainer.tsx` & `tokens.css`).
- [x] Refactoring struktur proyek berbasis domain fitur (`src/features/{auth,dashboard,documents,verification,governance,master-data,reporting,settings}`), isolasi total `googleapis` ke `src/lib/google/`, pemusatan RBAC (`assertAuthorized`), dan validasi skema `zod` (`schemas.ts`) di rute API.
- [x] Persiapan jalur **Capacitor Hosted HTTPS** (`isCapacitorNativeShell()` di `three-support.ts` untuk fallback SVG ringan dan tombol/catatan fallback PDF di `PreviewDialog.tsx`).
- [x] Pembersihan kode untuk serah-terima kampus (`0` simbol `§` dan `0` rujukan dokumen internal pada komentar `src/` & `scripts/`).
- [x] Penataan repositori GitHub: pemindahan 8 dokumen spesifikasi `.md` ke folder `docs/`, pembaruan `.gitignore`/`.prettierignore`, dan penulisan ulang panduan menjalankan di `localhost` pada `README.md`.
- [x] Verifikasi penuh: `pnpm typecheck`, `pnpm lint`, `pnpm format`, **88/88 unit test (16 berkas Vitest)**, dan **18/18 E2E test (Playwright desktop 1280×720 & mobile 390×844)**.
- [ ] Inisialisasi proyek Capacitor (`capacitor.config.ts` & build APK Android) setelah domain HTTPS VPS produksi aktif.

---

## Keputusan yang diambil
- **Peran & Verifikasi Dua Sisi (revisi pasca-presentasi):** `LPM` menjadi peran tersendiri (`5` peran total: `OPERATOR_PRODI`, `WADEK`, `DEKAN`, `LPM`, `SUPER_ADMIN`). Status `DISETUJUI` membutuhkan persetujuan dua sisi: **Pimpinan** (1 sisi, diwakili `DEKAN` atau `WADEK`) dan **LPM** (1 sisi). `SUPER_ADMIN` tidak ikut memverifikasi, tetapi berwenang mengelola master data, menghapus berkas/dokumen, mereset status verifikasi, dan tetap dapat mengunggah dokumen baru.
- **Daftar 5 Program Studi Resmi:**
  1. `PRODI-1` (`kode_prodi = 1`) — Filsafat
  2. `PRODI-2` (`kode_prodi = 2`) — Pramuwisata dan Keagamaan
  3. `PRODI-3` (`kode_prodi = 3`) — Kepanditaan
  4. `TI` (`kode_prodi = 4`) — Teknologi Informasi (`DOC-TI-xxx`)
  5. `PRODI-5` (`kode_prodi = 5`) — Ilmu Komunikasi
- Angka mockup diselaraskan ke total 250 / 195 / 155 / 30 / 10 / 55 (`docs/DESIGN_SYSTEM.md` bagian 6).
- Penginput dokumen tingkat Prodi (`OPERATOR_PRODI`) memakai label tampilan **Dosen** (mis. **Dosen Prodi**). Di UI tidak memakai singkatan `FDDBW` maupun singkatan Prodi; seluruhnya ditulis lengkap.
- **Database & Hosting:** Database relasional untuk akun pengguna, pengaturan terenkripsi, riwayat unggahan/verifikasi, serta master prodi/kriteria/bagian memakai MySQL (XAMPP lokal saat pengembangan, lalu MySQL langsung di dalam VPS saat hosting), sedangkan berkas dokumen berada di Google Drive & metadata spreadsheet di Google Sheets.
- **Strategi Android (APK):** Diputuskan memakai pendekatan **Capacitor Hosted HTTPS** (membungkus URL HTTPS produksi aplikasi web) tanpa menambah endpoint/autentikasi Bearer Token terpisah.
- **Penataan Repositori:** Dokumen rancangan dan catatan spesifikasi `.md` dikelompokkan ke `docs/`, sementara `README.md` (panduan setup `localhost`) dan `AGENTS.md` tetap berada di root.
- Logo resmi akan ditambahkan menyusul di `public/brand/`; sementara memakai monogram teks sederhana `"SF"`.
- Sebelum Shared Drive kampus dipastikan, Tahap 4 dapat memakai Google Drive pribadi (My Drive) melalui **OAuth 2.0 Refresh Token** pemilik akun (bukan Service Account murni yang memiliki kuota 0 byte di My Drive).
- **Verifikasi Dokumentasi Resmi Google Drive API v3 & Sheets API v4 (Tahap 4):**
  - **Scope minimum:** `https://www.googleapis.com/auth/spreadsheets` untuk membaca/menulis 10 tab pada spreadsheet tunggal, serta `https://www.googleapis.com/auth/drive` saat memakai `GOOGLE_DRIVE_AUTH_MODE=service_account` (mengakses folder Shared Drive yang dibagikan ke Service Account) atau `https://www.googleapis.com/auth/drive.file` saat memakai `GOOGLE_DRIVE_AUTH_MODE=oauth` (membuat/mengelola berkas aplikasi di dalam `DRIVE_ROOT_FOLDER_ID`).
  - **Parameter Shared Drive:** seluruh pemanggilan `files.get`, `files.create`, `files.update`, dan endpoint `uploadType=resumable` wajib menyertakan `supportsAllDrives: true`; pencarian folder (`files.list`) menyertakan `supportsAllDrives: true` dan `includeItemsFromAllDrives: true`.
  - **Protokol Resumable Upload:** diinisiasi lewat `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true` yang mengembalikan header `Location` (URI sesi); pengiriman potongan (`PUT`) memakai `Content-Range: bytes start-end/total` dengan ukuran setiap potongan (kecuali potongan terakhir) wajib kelipatan **256 KiB (`262.144` byte)**.

## Pertanyaan terbuka untuk pemilik proyek
1. Apakah Shared Drive akhirnya tersedia di Google Workspace kampus (atau tetap memakai Drive pribadi via OAuth pada tahap awal)?
2. Apakah daftar subkriteria dan dokumen pada instrumen LAM terbaru sudah siap untuk diisi sebagai data riil Prodi 1–5?
3. Siapa penyedia berkas logo dan foto bangunan resmi untuk `public/brand/` nanti?
4. Domain HTTPS VPS mana yang akan dipakai saat produksi, dan apakah login Google di APK Android akan dibuka melalui Chrome Custom Tabs (`@capacitor/browser`) atau cukup menggunakan login username/email + kata sandi di dalam APK?
