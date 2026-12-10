# SIMDAK FDDBW

**Sistem Dokumen Akreditasi — Fakultas Dharma Duta dan Brahma Widya**

Aplikasi web resmi untuk pengelolaan, pemantauan progres, pratinjau aman, dan verifikasi dua sisi (Pimpinan dan LPM) dokumen akreditasi pada **5 Program Studi** di lingkungan Fakultas Dharma Duta dan Brahma Widya.

---

## Prasyarat Sistem

Pastikan perangkat Anda sudah terpasang:
- **Node.js** versi `22.13+` (22 LTS) atau `24.x` LTS (`node -v`)
- **pnpm** sebagai *package manager* (rekomendasi, `pnpm -v`)
  - Aktifkan lewat Corepack bawaan Node.js:
    ```bash
    corepack enable
    ```
  - Atau pasang secara global:
    ```bash
    npm install -g pnpm
    ```
- **Git** (`git --version`)
- **XAMPP (MySQL / MariaDB)** — disarankan jika ingin menjalankan fitur penuh (login database akun, riwayat persisten, CRUD prodi/kriteria/bagian, dan pengaturan Google Drive/Sheets di database)

---

## Langkah Menjalankan di Localhost

### 1. Clone Repositori & Pasang Dependensi

```bash
git clone <url-repositori-github-anda>
cd simdak-md
pnpm install
```

### 2. Siapkan Berkas Konfigurasi Lingkungan (`.env.local`)

Salin berkas templat `.env.example` menjadi `.env.local`:

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env.local
```

**macOS / Linux (Bash):**
```bash
cp .env.example .env.local
```

> Catatan: `.env.local` otomatis diabaikan oleh `.gitignore` sehingga aman dan tidak ikut terunggah ke GitHub.

### 3. Pilih Mode Menjalankan Aplikasi

#### Opsi A — Dengan Database MySQL Lokal via XAMPP (Direkomendasikan)

Gunakan opsi ini untuk mencoba login kata sandi nyata, CRUD akun/kriteria/bagian, riwayat append-only, dan penyimpanan pengaturan di database.

1. Buka **XAMPP Control Panel** lalu jalankan layanan **MySQL** (port default `3306`).
2. Pastikan isi `.env.local` memuat baris koneksi lokal berikut (sudah tersedia pada `.env.example`, dimulai bersih dengan `0` data dokumen):
   ```env
   DATA_SOURCE=mock
   DATABASE_URL=mysql://root@127.0.0.1:3306/simdak_fddbw
   MOCK_SEED_MODE=empty
   DEMO_MODE=true
   NEXTAUTH_URL=http://localhost:3000
   ```
   *(Secara bawaan aplikasi mulai dalam kondisi bersih/0 data agar mudah diuji dari awal. Jika secara khusus ingin memuat 250 dokumen contoh, ubah `MOCK_SEED_MODE=empty` menjadi `MOCK_SEED_MODE=demo`.)*
3. Jalankan perintah *seeder* database (skrip akan membuat database `simdak_fddbw`, tabel-tabelnya, 5 Program Studi, kriteria, dan 23 akun awal secara otomatis):
   ```bash
   pnpm db:seed
   ```
4. Jalankan server pengembangan:
   ```bash
   pnpm dev
   ```

#### Opsi B — Tanpa MySQL / Database (Mode Mock Penuh)

Gunakan opsi ini jika hanya ingin meninjau antarmuka secara cepat tanpa menyalakan XAMPP:

1. Di `.env.local`, kosongkan `DATABASE_URL` dan biarkan `MOCK_SEED_MODE=empty` untuk kondisi bersih (`0` dokumen):
   ```env
   DATA_SOURCE=mock
   DATABASE_URL=
   MOCK_SEED_MODE=empty
   DEMO_MODE=true
   ```
2. Langsung jalankan server pengembangan:
   ```bash
   pnpm dev
   ```

### 4. Buka di Peramban (Browser)

- Beranda Publik / Pemantauan Fakultas: **http://localhost:3000**
- Halaman Masuk (Login): **http://localhost:3000/login**
- Dashboard Program Studi Teknologi Informasi: **http://localhost:3000/program-studi/TI**

---

## Akun Uji Bawaan (`pnpm db:seed`)

Jika Anda menjalankan `pnpm db:seed` (dengan `SEED_DEFAULT_PASSWORD` kosong), seluruh akun awal dibuat dengan kata sandi standar **`Simdak2026!`**:

| Peran | Username | Email | Cakupan |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `superadmin` | `superadmin@fddbw.ac.id` | Pengelolaan akun, prodi, kriteria, bagian, audit & pengaturan Google |
| **Dosen Prodi TI** | `dosen1.ti` | `dosen1.ti@fddbw.ac.id` | Unggah dokumen & balas revisi Prodi Teknologi Informasi |
| **Dosen Prodi Filsafat** | `dosen1.filsafat` | `dosen1.filsafat@fddbw.ac.id` | Unggah dokumen & balas revisi Prodi Filsafat |
| **Wakil Dekan** | `wadek1` | `wadek1@fddbw.ac.id` | Pemantauan lintas prodi & catatan pra-verifikasi |
| **Dekan** | `dekan1` | `dekan1@fddbw.ac.id` | Verifikasi Pimpinan lintas prodi |
| **Tim LPM** | `lpm1` | `lpm1@fddbw.ac.id` | Verifikasi LPM lintas prodi |

*(Untuk produksi/VPS, pastikan `SEED_DEFAULT_PASSWORD`, `SETTINGS_ENCRYPTION_KEY`, dan `NEXTAUTH_SECRET` diisi nilai acak yang kuat serta `DEMO_MODE=false`.)*

---

## Daftar Halaman Utama

| Rute | Keterangan |
| :--- | :--- |
| `/` | Ringkasan publik pemantauan capaian akreditasi fakultas (mode baca). |
| `/program-studi/[prodiId]` | Dashboard per Program Studi (contoh: `/program-studi/TI`), metrik progres, dan kartu Kriteria K1–K9. |
| `/dokumen` | Daftar dokumen akreditasi, pencarian, filter kriteria/status, serta unggah dokumen. |
| `/dokumen/[docId]` | Rincian dokumen, pratinjau aman server, riwayat versi, utas catatan, dan aksi verifikasi. |
| `/verifikasi` | Antrean pemeriksaan dan verifikasi dokumen oleh Pimpinan dan LPM. |
| `/rekap` | Grafik status akreditasi per Program Studi dan ekspor laporan CSV untuk Excel. |
| `/pengaturan` | Panel Super Admin (tab pintas kategori: Akun, Prodi & Cadangan, Kriteria & Bagian, Integrasi Google, Riwayat & Audit, serta Profil & Tema). |
| `/login` | Halaman masuk menggunakan username/email + kata sandi atau Google OAuth. |

---

## Integrasi Google Drive & Google Sheets (Opsional)

Untuk mengaktifkan penyimpanan nyata di Google Drive v3 dan Google Sheets v4:
1. Isi kredensial pada `.env.local` (`DRIVE_ROOT_FOLDER_ID`, `SHEETS_SPREADSHEET_ID`, dan kredensial Service Account atau OAuth) **atau** atur langsung melalui menu `/pengaturan` tab **Integrasi Google** setelah masuk sebagai Super Admin.
2. Ubah `DATA_SOURCE=google` pada `.env.local` (atau pengaturan sistem).
3. Jalankan inisialisasi tab spreadsheet & cek koneksi:
   ```bash
   pnpm google:check
   pnpm setup-sheets
   ```

---

## Perintah Pengembangan & Pengujian

```bash
pnpm dev           # Menjalankan server pengembangan Next.js (localhost:3000)
pnpm build         # Build produksi Next.js
pnpm start         # Menjalankan hasil build produksi
pnpm typecheck     # Pemeriksaan tipe TypeScript (next typegen && tsc --noEmit)
pnpm lint          # Pemeriksaan ESLint
pnpm format        # Merapikan format kode dengan Prettier
pnpm test          # Menjalankan unit test (Vitest)
pnpm test:e2e      # Menjalankan pengujian end-to-end desktop & mobile (Playwright)
pnpm db:seed       # Mengisi skema & data awal MySQL lokal / VPS
```

---

## Struktur Folder Proyek

```text
simdak-md/
├── src/
│   ├── app/            # Next.js App Router (halaman & API routes)
│   ├── components/     # Komponen tata letak & UI bersama (Sidebar, Topbar, Card, StickyTableContainer)
│   ├── features/       # Modul domain fitur (auth, dashboard, documents, verification, governance, master-data, reporting, settings)
│   ├── lib/            # Utilitas inti (stats.ts, authz/, db/, google/, repository/, security/, domain/)
│   └── styles/         # Token warna & gaya CSS (tokens.css)
├── data/               # Data seed awal daftar 250 kebutuhan dokumen contoh (documents.seed.csv)
├── docs/               # Dokumen rancangan & spesifikasi proyek (.md)
├── mockups/            # Referensi visual desain antarmuka
├── public/             # Aset statis publik
├── scripts/            # Skrip CLI setup database, Google Sheets, backup & cek koneksi
└── tests/              # Pengujian unit (Vitest) dan E2E (Playwright)
```

### Dokumentasi Teknis (`./docs`)
- [Arsitektur & Aturan Umum (`AGENTS.md`)](./AGENTS.md)
- [Teknologi & Dependensi (`docs/TECH_STACK.md`)](./docs/TECH_STACK.md)
- [Model Data & Alur Status (`docs/DATA_MODEL.md`)](./docs/DATA_MODEL.md)
- [Hak Akses & Autentikasi (`docs/AUTH_RBAC.md`)](./docs/AUTH_RBAC.md)
- [Sistem Desain & Palet Warna (`docs/DESIGN_SYSTEM.md`)](./docs/DESIGN_SYSTEM.md)
- [Integrasi Google Drive & Sheets (`docs/GOOGLE_INTEGRATION.md`)](./docs/GOOGLE_INTEGRATION.md)
- [Data Awal & Acuan Statistik (`docs/SEED_DATA.md`)](./docs/SEED_DATA.md)
- [Catatan Pembaruan (`docs/LAPORAN_PERUBAHAN.md`)](./docs/LAPORAN_PERUBAHAN.md)
- [Riwayat Tahap Pengembangan (`docs/TASKS.md`)](./docs/TASKS.md)
