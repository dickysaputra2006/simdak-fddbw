# GOOGLE_INTEGRATION.md — Drive dan Sheets (Tahap 4)

Dikerjakan **setelah** Tahap 1–3 selesai dengan data `mock`. Nama API, cakupan (scope), dan batas kuota Google bisa berubah, jadi agent wajib memeriksa dokumentasi resmi Google sebelum menulis kode dan mencatat hasilnya di `TASKS.md`.

## Struktur Drive
Letakkan seluruhnya di **Shared Drive** (Drive Bersama) milik institusi, bukan My Drive pribadi.

```
FDDBW - SIMDAK/                       ← akar (drive_folder_id disimpan di konfigurasi)
└─ Prodi TI/
   ├─ K1 Visi, Misi, Tujuan, Strategi/
   │   └─ K1.1 Visi, Misi, Tujuan, dan Strategi (VMTS)/
   │       └─ DOC-TI-0xx_v1_<slug-nama>.pdf
   ├─ K6 Pendidikan/
   │   └─ K6.3 Evaluasi Pembelajaran/
   │       ├─ DOC-TI-003_v1_laporan-evaluasi-pembelajaran.pdf
   │       └─ DOC-TI-003_v2_laporan-evaluasi-pembelajaran.pdf
   └─ ...
```
- Folder dibuat otomatis oleh server saat pertama kali dibutuhkan (idempoten: cari dulu, baru buat) dan ID-nya dicatat agar tidak dicari ulang.
- Penamaan berkas: `{doc_id}_v{n}_{slug}.{ext}`. Versi baru adalah **berkas baru** di folder yang sama, bukan menimpa. Riwayat berada di tab `Versions`.
- Prodi lain memakai pola yang sama (`Prodi <nama>`), dibuat saat Prodi diaktifkan.

## Mengapa Shared Drive
Service Account tidak punya kuota penyimpanan sendiri. Mengunggah ke folder My Drive yang hanya dibagikan ke Service Account dapat gagal karena kuota. Karena itu gunakan Shared Drive (biasanya tersedia pada Google Workspace for Education) dan tambahkan Service Account sebagai anggota dengan peran pengelola konten. **Konfirmasikan dengan admin Workspace kampus** apakah Shared Drive tersedia. Jika tidak, alternatifnya autentikasi OAuth atas nama akun institusi khusus; ini keputusan terbuka untuk pemilik proyek.

## Kredensial dan konfigurasi
- Service Account dibuat di proyek Google Cloud institusi. Kunci JSON **tidak masuk repositori**.
- `.env.example` (isi nyata hanya di server):
```
DATA_SOURCE=mock                      # mock | google
DEMO_MODE=true                        # harus false di produksi
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=
GOOGLE_CLIENT_ID=                     # untuk login pengguna
GOOGLE_CLIENT_SECRET=
GOOGLE_SA_EMAIL=
GOOGLE_SA_PRIVATE_KEY=                # simpan dengan \n escape, atau pakai secret manager
DRIVE_ROOT_FOLDER_ID=
SHEETS_SPREADSHEET_ID=
UPLOAD_MAX_MB=25
```
- Gunakan cakupan sesempit mungkin. Mulai dari yang paling kecil yang berhasil, lalu catat alasannya. Jangan meminta akses ke seluruh Drive jika folder khusus cukup.

## Alur unggah
1. Operator memilih berkas di `UploadDialog`; klien memeriksa tipe dan ukuran (hanya kenyamanan).
2. Server memeriksa izin (`authorize`), `row_version`, tipe, ukuran; menghitung `sha256`.
3. Server mengunggah ke folder subkriteria. Untuk berkas besar, gunakan **resumable upload**. Banyak hosting serverless membatasi ukuran body permintaan, jadi jangan mengandalkan satu POST besar; rancang sesuai hosting yang dipilih.
4. Setelah Drive berhasil: tulis baris `Versions`, perbarui `Documents` (`status`, `versi_terkini`, `current_version_id`, `row_version`), tambah `AuditLog` dan `Notifications` dalam satu batch.
5. Jika langkah 4 gagal setelah 3 berhasil, tandai berkas yatim di log agar bisa dibersihkan; jangan membiarkan status melompat tanpa versi.

## Pratinjau
Pengguna (Dekan, Wadek) tidak diberi akses langsung ke berkas di Drive. Sediakan endpoint `GET /api/documents/[docId]/preview?v=n` yang:
1. memeriksa izin dan cakupan Prodi,
2. mengambil berkas dari Drive dengan Service Account,
3. mengalirkannya (`Content-Disposition: inline`, `Content-Type` sesuai) untuk PDF; untuk DOCX/XLSX tampilkan tombol unduh atau konversi PDF jika tersedia.

Dengan cara ini pratinjau tetap berfungsi tanpa mengatur izin folder satu per satu dan tautan Drive tidak bocor.

## Sheets
- Skema ada di `DATA_MODEL.md`. Buat skrip `scripts/setup-sheets.ts` yang membuat tab dan header bila belum ada, dan skrip `scripts/seed.ts` yang mengisi dari `data/documents.seed.csv`.
- Semua akses lewat `src/lib/data/google/` yang mengimplementasikan `DocumentRepository`.
- Terapkan cache server dan baca per rentang (batch). Tangani galat kuota dengan percobaan ulang bertahap (exponential backoff) dan pesan ramah ke pengguna.

## Keamanan operasional
- Spreadsheet dan folder akar hanya dibagikan ke Service Account dan beberapa admin.
- Kunci diganti berkala; keluarkan anggota yang tidak lagi bertugas.
- Cadangkan spreadsheet secara berkala (salinan terjadwal atau ekspor).
- Jangan mencatat isi berkas atau data pribadi ke log aplikasi.

## Pengujian Tahap 4
- Tes integrasi memakai spreadsheet dan Shared Drive khusus uji, bukan data asli.
- Skenario: unggah v1, unggah v2, pratinjau, konflik `row_version`, kuota habis (simulasi), pengguna tanpa izin mencoba pratinjau.
