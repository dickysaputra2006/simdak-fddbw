# TASKS.md — Tahapan Kerja dan Kriteria Selesai

Kerjakan **satu tahap per sesi**. Awali sesi dengan membaca `AGENTS.md` dan berkas yang diminta tahap tersebut. Centang hanya jika kriteria benar-benar terpenuhi dan teruji.

## Tahap 0 — Inisialisasi proyek
Baca: `TECH_STACK.md`.
- [x] Proyek Next.js + TypeScript `strict` + Tailwind + pnpm berjalan (`pnpm dev`).
- [x] Skrip `lint`, `typecheck`, `test`, `test:e2e` tersedia dan lulus (boleh kosong).
- [x] `.env.example` dan `.gitignore` (menolak `.env*` dan kunci) benar.
- [x] Struktur folder sesuai `TECH_STACK.md`; `mockups/` dan `data/documents.seed.csv` ada.

## Tahap 1 — Fondasi dan sistem desain
Baca: `DESIGN_SYSTEM.md`, `AUTH_RBAC.md` (menu).
- [x] Token warna light dan dark di `tokens.css`; Plus Jakarta Sans via `next/font`.
- [x] `AppShell` dengan **Sidebar desktop** (menu, item aktif, footer profil), **Topbar** (sapaan, pencarian `Ctrl + K`, lonceng, toggle tema), dan **BottomNav mobile**.
- [x] `StatusBadge`, `StatusDot`, `ProgressBar` (unggah/setuju), kartu dasar.
- [x] Teks UI semuanya di `strings.id.ts`.
- [x] Tampilan 1280 × 720 dan 390 × 844 cocok dengan mockup (kerangka saja), light dan dark.
- [x] Kontras AA terverifikasi untuk semua pill status.

## Tahap 2 — Dashboard Prodi dan 3D halus
Baca: `DESIGN_SYSTEM.md` (bagian 4, 7), `DATA_MODEL.md` (hitungan), `SEED_DATA.md`.
- [x] Repository `mock` memuat 250 dokumen dari seed; `stats.ts` memiliki tes unit.
- [x] Hero Prodi TI, Summary Strip (6 metrik + 2 progres), tab, dan Grid K1–K9 sesuai mockup.
- [x] **Angka sama persis dengan mockup:** 250 / 195 / 155 / 30 / 10 / 55, 78% dan 62%, serta semua kartu K1–K9 (lihat tabel di `SEED_DATA.md`).
- [x] Hero 3D prosedural dengan parallax kursor; fallback SVG saat `prefers-reduced-motion`, tanpa WebGL, dan di mobile.
- [x] Tilt 3D pada kartu kriteria; tidak aktif pada sentuhan.
- [x] Tes: skor Lighthouse performa tidak turun drastis saat 3D aktif; kanvas dimuat dinamis.

## Tahap 3 — Dokumen, peran, dan rekap
Baca: `AUTH_RBAC.md`, `DATA_MODEL.md`, `DESIGN_SYSTEM.md` (bagian 5, 8).
- [x] Tab Daftar Dokumen (cari, filter, paginasi 25), Detail Dokumen (tab Informasi, Riwayat, Catatan LPM), `UploadDialog`, `VerifyDialog`.
- [x] `RoleSwitcher` (hanya `DEMO_MODE`), `authorize()` dengan tes untuk setiap sel matriks izin.
- [x] State machine status sesuai tabel transisi; revisi tanpa catatan ditolak; versi lama tetap di Riwayat.
- [x] Rekapitulasi: dropdown Prodi, donut interaktif (155 / 30 / 10 / 55), progres, `Export Laporan` (CSV dan PDF atau sesuai keputusan).
- [x] `DOC-TI-003` tampil persis seperti mockup mobile (metadata, pill, tiga tombol sesuai role).
- [x] Tes e2e: alur Operator → Dekan (revisi) → Operator (versi baru) → Dekan (setuju); AuditLog dan notifikasi terbentuk.

## Tahap 4 — Integrasi Google Drive dan Sheets
Baca: `GOOGLE_INTEGRATION.md`, `DATA_MODEL.md`.
- [x] Periksa dokumentasi resmi Google; catat scope dan keputusan Shared Drive di bagian Keputusan di bawah.
- [x] Implementasi repository `google`; skrip `setup-sheets` dan `seed`.
- [x] Unggah (termasuk resumable), versi baru, pratinjau lewat endpoint server, konflik `row_version`.
- [x] Login Google dengan allowlist dari tab `Users`; `DEMO_MODE` dimatikan.
- [x] Tes integrasi pada lingkungan uji; tidak ada kunci atau data asli di repositori.

## Tahap 5 — Penguatan sebelum dipakai nyata
- [x] Tinjauan keamanan: semua endpoint melewati `authorize`; rate limit; header keamanan.
- [x] Audit aksesibilitas (keyboard, pembaca layar, kontras).
- [x] Cadangan spreadsheet dan prosedur pemulihan.
- [ ] Prodi 2–5 diaktifkan dengan data riil; nama kriteria dan daftar dokumen dicocokkan dengan **instrumen LAM resmi yang berlaku**. _(Mekanisme teknis 5 Prodi `kode_prodi` 1–5, endpoint `/api/admin/prodi`, dan panel aktivasi `SUPER_ADMIN` di `/pengaturan` telah siap; menunggu nama resmi Prodi 1/2/3/5 dan instrumen LAM dari pihak kampus sesuai Aturan 2 `AGENTS.md`.)_
- [ ] Logo resmi di `public/brand/`; konfirmasi izin pemakaian ornamen dan foto. _(Pemuat berkas resmi `NEXT_PUBLIC_BRAND_LOGO_PATH` di `BrandMark.tsx` dan panduan `public/brand/README.md` telah siap dengan fallback monogram `"SF"`; menunggu berkas logo resmi dari pihak kampus sesuai Aturan 9 `AGENTS.md`.)_

---

## Keputusan yang diambil
- LPM bukan role tersendiri; Dekan memverifikasi. (`AUTH_RBAC.md`)
- Angka mockup diselaraskan ke total 250 / 195 / 155 / 30 / 10 / 55. (`DESIGN_SYSTEM.md` bagian 6)
- `SUPER_ADMIN` (`Admin FDDBW`) tetap dipertahankan untuk pengelolaan sistem; penginput dokumen tingkat Prodi memakai label tampilan **Dosen** (`Dosen TI`) pada role `OPERATOR_PRODI` karena istilah "Operator TI" pada mockup berasal dari generator AI.
- Entitas `Prodi` memiliki atribut `kode_prodi`; Prodi Teknologi Informasi (`prodi_id = TI`) memakai `kode_prodi = 4`, sedangkan kode dokumen tetap `DOC-TI-xxx`.
- Logo resmi akan ditambahkan menyusul di `public/brand/`; sementara memakai monogram teks sederhana.
- Sebelum Shared Drive kampus dipastikan, Tahap 4 dapat memakai Google Drive pribadi (My Drive) melalui **OAuth 2.0 Refresh Token** pemilik akun (bukan Service Account murni yang memiliki kuota 0 byte di My Drive).
- **Verifikasi Dokumentasi Resmi Google Drive API v3 & Sheets API v4 (Tahap 4):**
  - **Scope minimum:** `https://www.googleapis.com/auth/spreadsheets` untuk membaca/menulis 10 tab pada spreadsheet tunggal, serta `https://www.googleapis.com/auth/drive` saat memakai `GOOGLE_DRIVE_AUTH_MODE=service_account` (mengakses folder Shared Drive yang dibagikan ke Service Account) atau `https://www.googleapis.com/auth/drive.file` saat memakai `GOOGLE_DRIVE_AUTH_MODE=oauth` (membuat/mengelola berkas aplikasi di dalam `DRIVE_ROOT_FOLDER_ID`).
  - **Parameter Shared Drive:** seluruh pemanggilan `files.get`, `files.create`, `files.update`, dan endpoint `uploadType=resumable` wajib menyertakan `supportsAllDrives: true`; pencarian folder (`files.list`) menyertakan `supportsAllDrives: true` dan `includeItemsFromAllDrives: true`.
  - **Protokol Resumable Upload:** diinisiasi lewat `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true` yang mengembalikan header `Location` (URI sesi); pengiriman potongan (`PUT`) memakai `Content-Range: bytes start-end/total` dengan ukuran setiap potongan (kecuali potongan terakhir) wajib kelipatan **256 KiB (`262.144` byte)**.
- Hosting dan batas ukuran berkas akhir: _belum diputuskan_.

## Pertanyaan terbuka untuk pemilik proyek
1. Nama resmi dan jenjang 4 Prodi lainnya di FDDBW (selain Kode Prodi 4 — Teknologi Informasi)?
2. Apakah Shared Drive akhirnya tersedia di Google Workspace kampus (atau tetap memakai Drive pribadi via OAuth pada tahap awal)?
3. Apakah ada role LPM terpisah di kampus?
4. Apakah daftar subkriteria dan dokumen di `SEED_DATA.md` sudah sesuai instrumen LAM yang berlaku?
5. Siapa penyedia logo dan foto bangunan resmi nanti?
6. Apakah dosen pembimbing menyetujui keputusan pada `DESIGN_SYSTEM.md` bagian 6 (angka mobile dan titik status)?
