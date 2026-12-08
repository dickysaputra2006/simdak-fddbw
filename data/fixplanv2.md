# Rencana Perbaikan Aplikasi SIMDAK FDDBW (`fixplanv2.md`)

Dokumen ini merangkum seluruh temuan audit **keamanan, sesi login, UI/UX, aksesibilitas, dan kompleksitas kode** beserta kesepakatan **penataan ulang tampilan Beranda & Daftar Dokumen** agar halaman tidak dipenuhi pengulangan kartu Program Studi.

Seluruh item diurutkan **dari pekerjaan paling ringan hingga paling berat (atas ke bawah)** agar dapat dieksekusi bertahap tanpa merusak fitur yang sudah stabil.

> **Catatan batasan audit:** Server pengembangan lokal sempat dijalankan, namun pengujian visual otomatis di browser dihentikan karena panel browser diambil alih oleh pengguna. Rujukan berkas dan baris pada dokumen ini berasal dari inspeksi langsung kode sumber; verifikasi visual langsung pada viewport `360×800`, `1280×720`, dan `1920×1080` (mode terang & gelap) wajib dilakukan saat implementasi tiap tahap.

---

## Ringkasan Arah Penataan Halaman Utama

| Menu | Peran & Fokus Utama | Perubahan yang Disepakati |
| :--- | :--- | :--- |
| **Beranda (`/`)** | Ringkasan eksekutif & aksi paling mendesak hari ini (untuk Dekan, Wadek, LPM, & Super Admin) | **Hapus pengulangan 5 kartu Prodi.** Ganti menjadi **3 blok ringkas**: (1) Strip KPI Fakultas 4 metrik, (2) 1 tabel ringkas kesiapan 5 Prodi (5 baris), dan (3) Blok Aksi Cepat sesuai peran. |
| **Program Studi (`/program-studi`)** | Galeri & pintu masuk dashboard setiap Prodi | **Biarkan tetap seperti sekarang** (grid kartu Prodi lengkap dengan metrik Kebutuhan / Terunggah / Disetujui). |
| **Daftar Dokumen (`/dokumen`)** | Pencarian, penambahan kebutuhan, & pengelolaan berkas | **Hapus 5 kartu Prodi di atas tabel.** Ganti dengan **dropdown filter Prodi di toolbar tabel** (menyerupai menu *Verifikasi Dokumen*) dan tampilkan untuk Super Admin, Dekan, Wadek, & LPM. |
| **Verifikasi Dokumen (`/verifikasi`)** | Antrean pemeriksaan & keputusan Pimpinan/LPM | Pertahankan alur verifikasi dua sisi; hilangkan duplikasi heading di atas tabel. |

---

## Urutan Perbaikan dari Ringan ke Berat (Atas ke Bawah)

### Tahap 1 — Ringan (Perbaikan Cepat, Keamanan Dasar, & Pembersihan)

- [ ] **1. Perketat kunci enkripsi pengaturan, Host Header OAuth, cookie demo di callback Google, & CSRF logout** *(Menunggu konfirmasi dampak data terenkripsi & env wajib)*
  - **Prioritas:** Tinggi | **Estimasi:** Ringan
  - **Berkas:**
    - `src/lib/security/crypto.ts:10-16`
    - `src/features/auth/session.ts:120-142`
    - `src/app/api/auth/callback/google/route.ts:50-58`
    - `src/app/api/auth/signout/route.ts:4-20`
  - **Masalah:**
    1. `getRawEncryptionSecret()` masih memakai fallback hardcoded `"simdak-dev-settings-key-change-me"` di `NODE_ENV=production` dan tidak memeriksa `NEXTAUTH_SECRET`.
    2. `resolvePublicBaseUrl()` mempercayai header `x-forwarded-host`/`host` mentah jika `NEXTAUTH_URL` kosong (risiko *Host Header Injection* pada tautan callback OAuth).
    3. Callback OAuth Google tidak menghapus cookie `simdak_demo_role`.
    4. `POST /api/auth/signout` belum memanggil `enforceFetchMetadataIsolation(request)`.
  - **Langkah perbaikan:**
    - Wajibkan `SETTINGS_ENCRYPTION_KEY` (atau `NEXTAUTH_SECRET` ≥ 16 karakter) saat `NODE_ENV === "production"`, lempar error jika kosong (samakan pola dengan `session.ts:51-53`).
    - Wajibkan `NEXTAUTH_URL` saat `NODE_ENV === "production"` pada `resolvePublicBaseUrl()`.
    - Hapus `DEMO_ROLE_COOKIE_NAME` pada respons sukses di `callback/google/route.ts`.
    - Tambahkan `enforceFetchMetadataIsolation(request)` di `signout/route.ts`.

- [x] **2. Saring menu navigasi bawah mobile (`BottomNav`) berdasarkan peran pengguna** *(Selesai pada Batch 1 — commit `b850580`)*
  - **Prioritas:** Tinggi | **Estimasi:** Ringan
  - **Berkas:**
    - `src/lib/domain/types.ts`
    - `src/lib/strings.id.ts`
    - `src/lib/domain/navigation.ts`
    - `src/components/layout/BottomNav.tsx`
    - `tests/unit/navigation.test.ts`
  - **Keputusan final:**
    - Dosen Prodi (`OPERATOR_PRODI`): Beranda, Dokumen, Rekap.
    - Dekan / Wadek / LPM: Beranda, Prodi (`/program-studi`), Verifikasi, Rekap.
    - Super Admin: Beranda, Dokumen, Verifikasi, Rekap (menu Pengaturan tetap tersedia di Sidebar/Drawer).
    - Pengunjung Publik: Beranda, Dokumen, Masuk (tidak dipaksa login).

- [x] **Item Baru (Batch 1) — Timeout Google API & penanganan token kedaluwarsa (`invalid_grant`) tanpa bocorkan rahasia** *(Selesai pada Batch 1 — commit `907fde9`)*
  - **Prioritas:** Tinggi | **Estimasi:** Ringan
  - **Berkas:**
    - `src/lib/google/backoff.ts`
    - `src/lib/google/connection-test.ts`
    - `src/lib/strings.id.ts`
    - `src/app/(app)/error.tsx`
    - `tests/unit/google-integration.test.ts`
  - **Akar masalah dari log server:** `GoogleApisSheetsTransport.batchGetRanges` melempar `invalid_grant` (*Token has been expired or revoked.*), permintaan Google tidak memakai batas timeout (`totalTimeout` tak terbatas pada gaxios), error mentah mencetak `refresh_token`/`client_id` ke log, dan `error.tsx` tidak mengenali `invalid_grant`.
  - **Perbaikan yang diterapkan:** Tambah `withTimeout()` (default 12 detik pada `withExponentialBackoff` dan 10 detik pada `testGoogleConnection`), tangani `GoogleAuthTokenError` dan `GoogleTimeoutError` tanpa retry berulang dan tanpa `cause` mentah berisi token, serta tampilkan pesan error yang jelas beserta tombol **"Coba lagi"** di `error.tsx`.

- [ ] **3. Hapus dependensi tidak terpakai `@react-three/drei` & bersihkan kode mati / file orphan**
  - **Prioritas:** Rendah | **Estimasi:** Ringan
  - **Berkas:**
    - `package.json:26` (`@react-three/drei` — 0 import di seluruh repositori)
    - `src/features/dashboard/components/CriteriaGrid.tsx:7-14, 20` & `ProdiDashboardClient.tsx:61, 138-145` (props `subcriteria`, `documents`, `onSelectKriteria` & state `selectedKriteriaId` tidak terpakai)
    - `src/lib/domain/navigation.ts:1, 18-20, 92-94` (parameter `fallbackProdiId` & fungsi `canAccessMyDocumentsMenu` tidak terpakai)
    - `src/lib/contrast.ts:1-92` (hanya dipakai `tests/unit/contrast.test.ts` dengan nilai hex duplikat)
    - 4 file `.gitkeep` orphan (`src/app/(app)/dokumen/[docId]/.gitkeep`, `src/app/(app)/program-studi/[prodiId]/.gitkeep`, `src/app/api/.gitkeep`, `src/lib/authz/.gitkeep`)
    - Export internal yang tidak dipakai di luar modul (`buildStandardDriveFileName`, `upsertVerificationVote`, `loadRuntimeSettingsOverrides`, `SETTINGS_TAB_KEYS`, `CRITERIA_ICON_MAP`)
  - **Langkah perbaikan:** Hapus `@react-three/drei` dari `package.json` dan catat di `TECH_STACK.md`; hapus props/state/fungsi mati dan 4 `.gitkeep`; pindahkan helper test `contrast.ts` ke `tests/unit/`; ubah export internal menjadi non-exported.

- [ ] **4. Rapikan konsistensi istilah Bahasa Indonesia formal, tipe berkas dinamis, warna progres, heading mobile, & `break-words`**
  - **Prioritas:** Sedang | **Estimasi:** Ringan
  - **Berkas:**
    - `src/lib/strings.id.ts:58, 115, 167-171, 444-448, 492-509, 562, 602, 608-612`
    - `src/features/settings/components/AdminSystemHealthCard.tsx:131, 136` (`"restart PM2"`, `"In production"`)
    - `src/features/documents/components/DocumentDetailView.tsx:201-203, 333-340, 514`
    - `src/features/dashboard/components/MobileDashboardView.tsx:112, 193-198`
    - `src/features/reporting/components/RekapClient.tsx:85-102, 180-185`
    - `src/features/dashboard/components/FacultyHomeView.tsx:70`
    - `src/features/verification/components/VerifikasiQueueClient.tsx:91-94, 133-134`
    - `src/components/layout/Sidebar.tsx:29` & `src/components/layout/BottomNav.tsx:16`
  - **Masalah & Langkah perbaikan:**
    - Ganti sisa istilah Inggris/jargon teknis di `strings.id.ts` & `AdminSystemHealthCard.tsx` (`Export` -> `Ekspor`/`Unduh`, `Dashboard` -> `Dasbor`/`Ringkasan`, `Riwayat Upload` -> `Riwayat Unggahan`, `Reset` -> `Atur Ulang`, `soft delete` -> `dinonaktifkan sementara`, `append-only` -> `tersimpan permanen`, `Environment Server` -> `Pengaturan Server`, hapus teks mentah perintah CLI).
    - Buat helper `getFileTypeLabel(mimeType, fileName)` untuk menggantikan badge/teks `(PDF)` yang di-hardcode di `DocumentDetailView` & `MobileDashboardView` agar DOCX/XLSX dan status `BELUM_DIUNGGAH` tampil akurat.
    - Di `RekapClient.tsx`: gunakan warna emas (`--progress-approve-fill` / `<ProgressBar variant="approve">`) pada bilah *Progres Akreditasi*, perbaiki `aria-label` tombol kembali ke `STRINGS_ID.states.backToHome`, dan ganti tombol ikon Filter yang membingungkan menjadi tombol toggle tabel kriteria yang eksplisit (`aria-expanded`).
    - Ubah `<h2>` utama di `MobileDashboardView.tsx:112` menjadi `<h1>` agar struktur heading mobile konsisten.
    - Tambahkan `min-w-0 break-words` pada `<dd>` di `DocumentDetailView.tsx:514` agar nama berkas panjang tidak memicu scroll horizontal di layar 360px.
    - Ganti teks statis `"5 Program Studi"` di `FacultyHomeView.tsx:70` menjadi dinamis (`prodiCards.length`).
    - Hilangkan duplikasi judul & deskripsi halaman antara header `/verifikasi` dan `DocumentTable` di `VerifikasiQueueClient.tsx`.
    - Samakan ikon navigasi menu *Rekap* antara `Sidebar.tsx` dan `BottomNav.tsx` (pakai `BarChart3`).

---

### Tahap 2 — Ringan–Sedang (UX Dialog, Keamanan Unggahan, & Panel Admin)

- [ ] **5. Perbaiki `UploadDialog`, tambahkan umpan balik sukses pasca-aksi, & pertahankan `?prodiId=` di tautan kembali detail dokumen**
  - **Prioritas:** Sedang | **Estimasi:** Ringan–Sedang
  - **Berkas:**
    - `src/features/documents/components/UploadDialog.tsx:39-58, 178-181, 269-302`
    - `src/features/documents/components/CreateDocumentDialog.tsx:123-125`
    - `src/features/documents/components/NoteDialog.tsx:88-91`
    - `src/features/verification/components/VerifyDialog.tsx:115-118`
    - `src/features/documents/components/DocumentDetailView.tsx:156-188, 291`
    - `src/app/(app)/dokumen/[docId]/page.tsx:59`
    - `src/features/master-data/components/AdminSystemPanel.tsx:105-204`
  - **Masalah:**
    1. `UploadDialog` mengisi nama berkas palsu (`DOC-...pdf`) dan menampilkan `Ukuran Berkas: 0 B` sebelum file dipilih, sementara tombol kirim nonaktif.
    2. Dialog unggah, tambah dokumen, catatan, verifikasi, dan pengelolaan sistem langsung menutup modal tanpa banner/toast konfirmasi sukses.
    3. Breadcrumb dan tombol kembali di detail dokumen mengarah ke `/dokumen` tanpa `?prodiId=...`, membuat Super Admin/Pimpinan terpental balik ke Prodi default.
  - **Langkah perbaikan:**
    - Kosongkan/sembunyikan preview nama & ukuran berkas di `UploadDialog` hingga `selectedFile` dipilih.
    - Tambahkan status banner ringan (`role="status" aria-live="polite"`) berdurasi 4 detik pada `DocumentDetailView`, `DocumentTable`, dan `AdminSystemPanel` setelah aksi sukses.
    - Sertakan `?prodiId=${encodeURIComponent(doc.prodiId)}` pada tautan kembali & breadcrumb detail dokumen, dan ubah label breadcrumb non-operator menjadi `"Daftar Dokumen"`.

- [ ] **6. Perketat validasi unggahan (*magic bytes* & `UPLOAD_MAX_MB` dinamis) + perbaikan *rate limiter***
  - **Prioritas:** Sedang | **Estimasi:** Ringan–Sedang
  - **Berkas:**
    - `src/features/documents/state-machine.ts:3, 158-201`
    - `src/app/api/documents/[docId]/versions/route.ts:153-187`
    - `src/lib/security/rate-limit.ts:96-108`
  - **Masalah:**
    1. Validasi berkas hanya memeriksa ekstensi dan header MIME tanpa memeriksa *magic bytes* (`%PDF-` untuk PDF, `PK\x03\x04` untuk DOCX/XLSX), dan batas ukuran masih hardcoded 25 MB (tidak membaca pengaturan `UPLOAD_MAX_MB` di `settings-store.ts`).
    2. Rate limiter login mempercayai nilai pertama `X-Forwarded-For` tanpa sanitasi IP/proxy tepercaya dan `Map` penyimpan timestamp tidak dibersihkan secara berkala.
  - **Langkah perbaikan:** Tambahkan pemeriksaan *magic bytes* buffer unggahan di server, baca batas maksimum dari konfigurasi `UPLOAD_MAX_MB`, serta tambahkan pembersihan entri kedaluwarsa (`sweepExpired`) di `SlidingWindowRateLimiter`.

- [ ] **7. Lengkapi aksesibilitas form, *empty state*, penanganan galat API, & konfirmasi aksi di seluruh panel Admin**
  - **Prioritas:** Sedang | **Estimasi:** Sedang
  - **Berkas:**
    - `src/features/master-data/components/AdminUsersPanel.tsx:335-496`
    - `src/features/master-data/components/AdminSystemPanel.tsx:105-126, 340-458`
    - `src/features/master-data/components/AdminCriteriaSectionsPanel.tsx:149-304, 370-399, 552-846`
    - `src/features/settings/components/AdminSystemHealthCard.tsx:26-42`
    - `src/features/governance/components/AdminHistoryPanel.tsx:103-124`
    - `src/app/(app)/pengaturan/page.tsx:149-166`
  - **Masalah:**
    1. 18 `<label>` pada dialog CRUD Admin tidak memiliki `htmlFor`/`id`.
    2. Galat API ditelan diam-diam pada `AdminSystemHealthCard`, `AdminHistoryPanel`, `AdminSystemPanel.handleToggleProdi`, dan `AdminCriteriaSectionsPanel`.
    3. Tabel pengguna, bagian Prodi, dan log audit tidak memiliki baris *empty state* saat kosong/hasil filter nihil.
    4. Tombol **Nonaktifkan** Program Studi langsung mengeksekusi perubahan tanpa konfirmasi.
    5. Form Admin tidak memakai `noValidate`, sehingga validasi memunculkan tooltip bawaan browser berbahasa Inggris; tab kriteria belum memakai `role="tablist"`/`role="tab"`/`aria-selected`.
  - **Langkah perbaikan:** Pasangkan `useId()` + `htmlFor`/`id`, tampilkan alert `role="alert"` untuk seluruh kegagalan API, tambahkan baris *empty state*, tambahkan konfirmasi sebelum menonaktifkan Prodi, terapkan `noValidate` + validasi Bahasa Indonesia, dan lengkapi atribut ARIA tab.

---

### Tahap 3 — Sedang (Mode Gelap, Konsistensi Prodi, Sticky Header Mobile, & Sesi 401)

- [ ] **8. Perbaiki kontras Mode Gelap & aktifkan `@custom-variant dark` Tailwind v4**
  - **Prioritas:** Tinggi | **Estimasi:** Sedang
  - **Berkas:**
    - `src/styles/tokens.css:1-7, 170-189`
    - `src/features/verification/components/VerifyDialog.tsx:210`
    - `src/features/dashboard/components/FacultyHomeView.tsx:243`
    - `src/features/documents/components/DocumentTable.tsx:492, 504, 577`
    - `src/features/reporting/components/RekapClient.tsx:174, 202, 291, 299`
    - Seluruh komponen pemakai `text-[var(--brand-700)]` / `text-[var(--brand-900)]` di atas permukaan gelap (`Breadcrumb`, `ProdiDashboardClient`, `DocumentDetailView`, `CommandPalette`, `MobileDashboardView`, `BottomNav`, `login/page.tsx`, panel Admin)
  - **Masalah:** `tokens.css` tidak mendeklarasikan `@custom-variant dark` sehingga tombol `ThemeToggle` (`html[data-theme="dark"]`) tidak mengaktifkan kelas `dark:*` Tailwind v4. Selain itu, `--brand-700` (`#146c4e`) dan `--brand-900` (`#0b4f3a`) tetap gelap saat mode gelap sehingga kontras teks di atas `--surface` (`#12201c`) jatuh ke `1.8:1–2.7:1` (gagal WCAG AA).
  - **Langkah perbaikan:**
    - Tambahkan `@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));` setelah `@import "tailwindcss";` di `tokens.css`.
    - Definisikan token semantik `--brand-fg` (`#0f5d44` di mode terang, `#6ee7b7` di mode gelap) dan gunakan pada seluruh teks/tautan/ikon hijau di atas latar permukaan (tetap pertahankan `--brand-900` sebagai latar tombol teks putih).

- [x] **9. Hapus hardcode `activeProdiId="TI"` di `AppGroupLayout` & sesuaikan `Topbar` / `CommandPalette`** *(Selesai pada Batch 1 — commit `f47e586`)*
  - **Prioritas:** Tinggi | **Estimasi:** Sedang
  - **Berkas:**
    - `src/app/(app)/layout.tsx:64`
    - `src/components/layout/AppShell.tsx:49`
    - `src/components/layout/Topbar.tsx:142-145`
    - `src/components/layout/CommandPalette.tsx:139-184`
  - **Masalah:**
    1. `AppGroupLayout` selalu mengirim `activeProdiId="TI"`, sehingga di header mobile semua role (termasuk Dosen Prodi non-TI, Dekan, Wadek, LPM, & Super Admin) melihat label `"Program Studi Teknologi Informasi"`.
    2. `CommandPalette` selalu mencari ke `?prodiId=TI`, macet di status *"Mencari dokumen..."* saat API gagal, dan tidak mendukung navigasi panah `ArrowUp`/`ArrowDown`/`Enter`.
  - **Langkah perbaikan:**
    - Turunkan `activeProdiId` dari `user.prodiId` hanya untuk `OPERATOR_PRODI`; untuk peran lintas prodi (`DEKAN`, `WADEK`, `LPM`, `SUPER_ADMIN`), tampilkan nama peran / cakupan fakultas di `Topbar` mobile.
    - Di `CommandPalette`, gunakan `prodiId` dari URL/prodi aktif pengguna (atau pencarian lintas prodi untuk pimpinan/admin), hentikan `isSearching` dengan state `searchError` saat gagal, dan tambahkan navigasi keyboard `ArrowDown`/`ArrowUp`/`Enter`.

- [ ] **10. Perbaiki header `sticky` mobile (~190px) agar tidak menimpa toolbar & tab di bawahnya**
  - **Prioritas:** Tinggi | **Estimasi:** Sedang
  - **Berkas:**
    - `src/components/layout/Topbar.tsx:46, 128-167`
    - `src/features/documents/components/DocumentTable.tsx:226`
    - `src/features/settings/components/PengaturanWorkspace.tsx:120`
  - **Masalah:** `<header sticky top-0 z-20>` membungkus baris navbar sekaligus sapaan + kolom pencarian mobile (~190px tinggi total), menyebabkan `sticky top-[60px]` pada `DocumentTable` dan `sticky top-[132px]` pada `PengaturanWorkspace` tenggelam di balik header saat layar 360px digulir.
  - **Langkah perbaikan:** Keluarkan blok sapaan & tombol pencarian mobile dari `<header sticky>` sehingga hanya baris navbar atas (~56px) yang menempel saat scroll, lalu seragamkan offset sticky anak ke `top-[60px]`.

- [x] **11. Tangani token sesi kedaluwarsa (HTTP 401) secara terpusat di klien & tampilkan pesan sesi habis** *(Selesai pada Batch 1 — commit `6eab7b2`)*
  - **Prioritas:** Tinggi | **Estimasi:** Sedang
  - **Berkas:**
    - `src/features/auth/session.ts:10, 240-271`
    - `src/app/(auth)/login/page.tsx:18-125`
    - `src/lib/api-client.ts` *(baru)* + 27 pemanggilan `fetch` di `src/features/**`
  - **Masalah:** Token sesi berlaku 8 jam tanpa *sliding refresh*. Ketika sesi habis: SSR diam-diam mengembalikan `UNAUTHENTICATED_USER` ("Pengunjung Publik") tanpa membersihkan cookie basi, sedangkan mutasi API mengembalikan `401` namun tidak ada klien yang mendeteksi `401` untuk mengarahkan ulang ke `/login`.
  - **Langkah perbaikan:**
    - Buat helper ringan `apiFetchJson<T>(url, init)` di `src/lib/api-client.ts` (sekaligus menghilangkan duplikasi 27× parsing JSON error) yang otomatis mengarahkan pengguna ke `/login?reason=expired&next=<currentPath>` saat menerima `res.status === 401`.
    - Tambahkan penanganan parameter `?reason=expired` di `login/page.tsx` dengan pesan Bahasa Indonesia formal (*"Sesi masuk Anda telah berakhir. Silakan masuk kembali untuk melanjutkan."*).
    - Pertimbangkan pula untuk halaman yang mewajibkan login agar mengarahkan ke `/login?reason=expired` bila cookie sesi ada namun sudah kedaluwarsa.

---

### Tahap 4 — Sedang–Berat (Penataan Ulang Halaman Utama, Konsolidasi Kode, & Optimasi Bundle)

- [ ] **12. Tata ulang Halaman Dokumen (`/dokumen`): hapus 5 kartu Prodi, pakai filter Prodi di toolbar (seperti Verifikasi Dokumen)**
  - **Prioritas:** Tinggi | **Estimasi:** Sedang
  - **Berkas:**
    - `src/app/(app)/dokumen/page.tsx:40-182`
    - `src/features/documents/components/DocumentTable.tsx`
    - `src/lib/domain/navigation.ts:35-41` & `src/lib/strings.id.ts`
  - **Masalah:** Super Admin melihat 5 kartu Prodi besar di atas tabel dokumen sehingga tabel terdorong jauh ke bawah, sedangkan Dekan/Wadek/LPM yang membuka `/dokumen` tidak memiliki pemilih Prodi sama sekali (terjebak di Prodi TI).
  - **Langkah perbaikan:**
    - Hapus grid 5 kartu Prodi (`superAdminProdiCards`) di `src/app/(app)/dokumen/page.tsx`.
    - Tambahkan filter dropdown **Program Studi** di toolbar `DocumentTable` (sejajar dengan pencarian, filter Kriteria, dan filter Status, mengikuti pola `VerifikasiQueueClient`) untuk seluruh peran lintas prodi (`SUPER_ADMIN`, `DEKAN`, `WADEK`, `LPM`), sehingga tabel dokumen langsung tampil di bagian atas layar.
    - Sesuaikan label navigasi menu menjadi `"Daftar Dokumen"` untuk peran selain `OPERATOR_PRODI` (tetap `"Dokumen Saya"` untuk Dosen Prodi).

- [ ] **13. Tata ulang Halaman Beranda (`/`) untuk Dekan, Wadek, LPM, & Super Admin**
  - **Prioritas:** Tinggi | **Estimasi:** Sedang–Berat
  - **Berkas:**
    - `src/features/dashboard/components/FacultyHomeView.tsx`
    - `src/app/(app)/page.tsx`
  - **Masalah:** Halaman Beranda untuk pimpinan & Super Admin saat ini mengulang 5 kartu Program Studi yang nyaris identik dengan menu **Program Studi**, sehingga layar penuh kartu dan fungsi kedua menu bertumpukan.
  - **Langkah perbaikan:** Pertahankan **Halaman Program Studi (`/program-studi`)** sebagai tempat galeri 5 kartu Prodi, lalu ubah **Beranda (`/`)** untuk Dekan, Wadek, LPM, & Super Admin menjadi **3 blok ringkas**:
    1. **Strip KPI Fakultas (1 baris, 4 metrik):** Total Kebutuhan | Terunggah (%) | Disetujui (%) | Menunggu Verifikasi (tautan cepat ke `/verifikasi`).
    2. **Tabel Ringkas Kesiapan per Prodi (1 kartu berisi 5 baris):** kolom `Program Studi | Unggah | Disetujui | Menunggu | Revisi | Buka →` agar pimpinan dapat membandingkan progres seluruh Prodi dalam sekali pandang.
    3. **Blok Aksi Cepat sesuai peran:**
       - *Dekan, Wadek, & LPM:* Antrean Verifikasi Terbaru (maks. 5 dokumen menunggu giliran sisi mereka + tombol `Detail`/`Verifikasi` + tautan ke `/verifikasi`).
       - *Super Admin:* Aktivitas/Notifikasi Terbaru (maks. 5 baris) + 1 baris ringkas status kesehatan sistem (MySQL & Google Drive/Sheets: *Normal* / *Perlu Perhatian* → klik ke `/pengaturan`).

- [ ] **14. Konsolidasi 16 `<dialog>` ke komponen `NativeDialog` terpusat & perbesar target sentuh mobile (≥44px)**
  - **Prioritas:** Sedang | **Estimasi:** Sedang
  - **Berkas:**
    - `src/components/ui/NativeDialog.tsx` *(baru)*
    - 12 file pemakai `<dialog>` (`CommandPalette`, `MobileDrawer`, `RoleSwitcher`, `CreateDocumentDialog`, `DocumentDetailView`, `NoteDialog`, `PreviewDialog`, `UploadDialog`, `AdminCriteriaSectionsPanel` [3×], `AdminSystemPanel` [2×], `AdminUsersPanel` [2×], `VerifyDialog`)
    - `src/components/layout/ThemeToggle.tsx:159, 172` & `src/features/documents/components/DocumentTable.tsx:566-602` & `VersionTimeline.tsx:90, 102`
  - **Masalah:** Boilerplate `showModal()`/`close()`/`returnValue` dan fallback `closedBy` diduplikasi 16 kali di 12 file (~350 baris) tanpa `max-h` + `overflow-y-auto`, dan tombol di mobile (`ThemeToggle`, tombol aksi tabel, tombol tutup `X`) berukuran 24–36px (<44px).
  - **Langkah perbaikan:** Ekstrak 1 komponen `NativeDialog` dengan `my-auto max-h-[calc(100dvh-2rem)] overflow-y-auto` serta fallback klik-luar yang seragam; perbesar target sentuh di mobile menjadi `min-h-11 min-w-11 sm:min-h-9 sm:min-w-9` (tombol aksi tabel `min-h-10 sm:min-h-8`).

- [ ] **15. Sinkronisasi `google-repository.ts` & `mock-repository.ts` (serialisasi Sheets & logika query bersama)**
  - **Prioritas:** Sedang | **Estimasi:** Sedang
  - **Berkas:**
    - `src/lib/repository/google-repository.ts:501-537, 655-1208, 1342-1349`
    - `src/lib/repository/mock/mock-repository.ts:276-324, 871-884`
  - **Masalah:** Pemetaan 11-kolom `Doc -> string[]` ditulis ulang 5 kali di `google-repository.ts`, sementara `listDocuments` dan `listRecentDocuments` antara repo Google dan Mock sudah mulai berbeda urutan (*drift* antara mode dev dan produksi).
  - **Langkah perbaikan:** Tambahkan helper `serializeDocToSheetRow(doc)` di `google-repository.ts` dan ekstrak fungsi murni `filterAndPaginateDocuments()` + `selectRecentDocuments()` di modul bersama `src/lib/repository/query-helpers.ts`.

- [ ] **16. Hapus library berlebih `motion` & `recharts` menggunakan fitur native CSS/SVG yang sudah ada**
  - **Prioritas:** Sedang | **Estimasi:** Sedang–Berat
  - **Berkas:**
    - `package.json:32, 37`
    - `src/features/dashboard/components/SummaryStrip.tsx:14, 43, 91, 151-155` & `CriteriaCard.tsx:17, 57`
    - `src/features/reporting/components/DonutChart.tsx:4, 75-127` & `RekapPrintSheet.tsx:17-44`
  - **Masalah:** `motion` (~45 KB gz) hanya dipakai untuk 1 transisi fade-in 6px dan `useReducedMotion`; `recharts` hanya dipakai untuk 1 donut statis 160×160 px padahal `RekapPrintSheet.tsx` sudah memiliki generator busur SVG `buildPrintDonutArcs` yang identik. *(Catatan: pertahankan `three`/`@react-three/fiber` apabila 3D prosedural pada `HeroProdi` masih diinginkan sesuai `DESIGN_SYSTEM.md` bagian 7, atau diskusikan terpisah bila ingin diganti `PavilionSvgFallback` + CSS.)*
  - **Langkah perbaikan:** Ganti `motion` dengan CSS `@keyframes` + hook `usePrefersReducedMotion` berbasis `matchMedia`; pakai ulang `buildPrintDonutArcs` di `DonutChart.tsx` dengan interaktivitas klik & tooltip ringan, lalu hapus `motion` dan `recharts` dari `package.json`.

- [ ] **17. Putuskan tindak lanjut fitur `mustChangePassword` & evaluasi penggunaan Three.js**
  - **Prioritas:** Rendah | **Estimasi:** Berat (bila fitur ubah sandi dibangun penuh)
  - **Berkas:**
    - `src/features/master-data/user-store.ts:12, 360, 452-455`
    - `src/features/dashboard/components/three/*` & `src/lib/three-support.ts`
  - **Masalah:** Kolom/flag `mustChangePassword` disimpan di database untuk seluruh akun baru, tetapi belum ada halaman atau dialog bagi pengguna untuk mengubah kata sandi sendiri.
  - **Langkah perbaikan:** Tentukan apakah akan dibuat halaman/dialog **Ubah Kata Sandi** (termasuk paksa ubah sandi saat login pertama) atau menghapus flag tersebut jika autentikasi diarahkan sepenuhnya ke Google OAuth.

---

## Yang Sudah Baik dan Jangan Diubah

1. **Halaman Rekap (`/rekap`) — SUDAH DISETUJUI (ACC):** Tampilan halaman Rekap di HP maupun desktop sudah final sesuai persetujuan pengguna; jangan diubah lagi (`RekapClient.tsx`, `rekap/page.tsx`, `RekapPrintSheet.tsx`).
2. **Halaman Program Studi (`/program-studi`):** Layout grid kartu Prodi dengan ringkasan Kebutuhan, Terunggah, dan Disetujui sudah tepat guna dan jelas perannya.
2. **Keamanan Database & Otorisasi Server:** Seluruh kueri MySQL memakai *parameterized query* (aman dari SQL injection), `getSafeRedirectTarget()` aman dari open redirect `?next=`, `authorize()` menegakkan RBAC & batas Prodi di server, dan header keamanan HTTP terpasang lengkap di `next.config.ts`.
3. **Sumber Kebenaran Statistik & Format:** `src/lib/stats.ts` dan `src/lib/format.ts` terpusat tanpa angka hardcoded, dengan angka memakai `tabular-nums`.
4. **Caching & Live Refresh:** `GoogleReadCache` (TTL 5 detik + invalidasi pada write) dan `useLiveRefresh` (berbasis event `focus`/`visibilitychange`, bukan polling) sudah hemat kuota dan bersih.
5. **Tabel Responsif & Cetak A4:** CSS Container Query pada `DocumentTable` (`tokens.css:314-401`) dan `RekapPrintSheet.tsx` sudah sangat rapi serta mendukung `forced-colors` dan `prefers-reduced-motion`.
6. **Verifikasi Dua Sisi, Mitigasi CSV Injection, & Konfirmasi Hapus:** Alur Pimpinan + LPM (`rules.ts`), proteksi formula Excel (`csv-builder.ts`), pratinjau lewat server terotorisasi (`preview/route.ts`), dan dialog konfirmasi hapus dokumen/akun/master data sudah berjalan baik.

---

## Kriteria Selesai Setelah Eksekusi

- `pnpm typecheck`, `pnpm lint`, dan `pnpm test` seluruhnya lulus tanpa error.
- Pengecekan tampilan berjalan di **360×800** (mobile), **1280×720** (desktop standar), dan **1920×1080** (desktop lebar) pada mode **terang** dan **gelap** untuk semua peran (`OPERATOR_PRODI`, `DEKAN`, `WADEK`, `LPM`, `SUPER_ADMIN`).
- Tidak ada `console.error`, tidak ada teks Inggris tersisa di UI, dan seluruh angka tetap dihitung dinamis dari `src/lib/stats.ts`.
