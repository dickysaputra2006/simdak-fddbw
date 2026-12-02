# DATA_MODEL.md — Model Data dan Alur Status

Seluruh data berada di balik **repository interface**. Tahap 1–3 memakai implementasi `mock`; Tahap 4 memakai Google Sheets + Drive. Google Sheets dipilih karena sederhana dan sudah ada di ekosistem kampus, tetapi bukan database transaksional, jadi desainnya sengaja berhati-hati (lihat bagian Konkurensi).

## Konsep inti
- **Dokumen (slot)** = satu kebutuhan bukti akreditasi (satu baris di tab `Documents`, ada 250 untuk Prodi TI). Slot sudah ada sebelum berkas diunggah, dengan status `BELUM_DIUNGGAH`. Karena itu "Kebutuhan Dokumen" = jumlah slot.
- **Versi** = satu berkas yang diunggah ke slot tersebut. Slot punya banyak versi; versi lama tidak pernah dihapus.
- **Catatan** = komentar Wadek/Dekan/Operator pada slot (dan versi tertentu).
- Statistik dashboard **dihitung**, tidak disimpan.

## Tab Google Sheets (satu spreadsheet per instalasi)
Baris pertama adalah header. Waktu disimpan ISO 8601 UTC, ditampilkan di zona `Asia/Jakarta`. Nilai boolean `TRUE`/`FALSE`.

| Tab | Kolom |
| :-- | :-- |
| `Instrumen` | `instrumen_id`, `nama`, `versi`, `jumlah_kriteria`, `simulasi` |
| `Prodi` | `prodi_id`, `nama`, `aktif`, `instrumen_id`, `drive_folder_id` |
| `Kriteria` | `kriteria_id` (`K1`), `instrumen_id`, `nama`, `urutan`, `ikon` (nama Lucide) |
| `Subkriteria` | `subkriteria_id` (`K6.3`), `kriteria_id`, `nama`, `urutan` |
| `Documents` | `doc_id`, `prodi_id`, `kriteria_id`, `subkriteria_id`, `nama_dokumen`, `status`, `versi_terkini`, `current_version_id`, `deskripsi`, `diperbarui_pada`, `row_version` |
| `Versions` | `version_id`, `doc_id`, `nomor_versi`, `drive_file_id`, `nama_berkas`, `mime_type`, `ukuran_byte`, `diunggah_oleh`, `diunggah_pada`, `deskripsi`, `sha256` |
| `Notes` | `note_id`, `doc_id`, `version_id`, `penulis`, `peran_penulis`, `jenis`, `isi`, `dibuat_pada` |
| `Users` | `user_id`, `email`, `nama`, `role`, `prodi_id` (kosong = lintas prodi), `aktif` |
| `AuditLog` | `log_id`, `waktu`, `user_id`, `aksi`, `entitas`, `entitas_id`, `sebelum`, `sesudah` |
| `Notifications` | `notif_id`, `user_id`, `doc_id`, `pesan`, `dibaca`, `dibuat_pada` |

Data awal Instrumen untuk prototipe: `nama` = `Instrumen Akreditasi Program Studi (IAPS) – LAM (Simulasi)`, `versi` = `2.0 (2024)`, `jumlah_kriteria` = `9`, `simulasi` = `TRUE`. Isi Kriteria, Subkriteria, dan Documents dari `SEED_DATA.md`.

Prodi: baris `TI` = `Teknologi Informasi (TI)`, `aktif = TRUE`. **Nama Prodi 2–5 belum diketahui**. Jangan diisi karangan; buat sebagai baris nonaktif setelah pemilik menyebutkan namanya.

## ID
| Entitas | Format | Contoh |
| :-- | :-- | :-- |
| Dokumen | `DOC-{PRODI}-{NNN}` | `DOC-TI-003` |
| Versi | `{doc_id}-v{n}` | `DOC-TI-003-v1` |
| Kriteria / Subkriteria | `K{n}` / `K{n}.{m}` | `K6`, `K6.3` |
| Lainnya | ULID/UUID dari server | |

Nomor dokumen adalah **nomor registrasi** dan tidak harus berurutan menurut kriteria (lihat `SEED_DATA.md`).

## Status dokumen
```ts
type DocStatus =
  | "BELUM_DIUNGGAH"        // label UI: Belum Diunggah
  | "MENUNGGU_VERIFIKASI"   // label UI: Menunggu LPM
  | "PERLU_REVISI"          // label UI: Perlu Revisi
  | "DISETUJUI";            // label UI: Disetujui
```
Label `Menunggu LPM` dipertahankan sesuai mockup walau tidak ada role LPM di prototipe; verifikasi dilakukan Dekan (lihat `AUTH_RBAC.md`).

### Transisi yang sah (selain ini ditolak server)
| Dari | Aksi | Oleh | Ke | Syarat |
| :-- | :-- | :-- | :-- | :-- |
| `BELUM_DIUNGGAH` | Unggah berkas | Operator | `MENUNGGU_VERIFIKASI` | Berkas lolos validasi; versi `v1` dibuat |
| `MENUNGGU_VERIFIKASI` | Setujui | Dekan | `DISETUJUI` | Catatan opsional |
| `MENUNGGU_VERIFIKASI` | Minta revisi | Dekan | `PERLU_REVISI` | **Catatan wajib** |
| `PERLU_REVISI` | Unggah versi baru | Operator | `MENUNGGU_VERIFIKASI` | Versi `n+1`; catatan balasan opsional |
| `DISETUJUI` | Unggah versi baru | Operator | `MENUNGGU_VERIFIKASI` | Persetujuan sebelumnya gugur; versi lama tetap di riwayat |
| `DISETUJUI` | Cabut persetujuan | Dekan | `PERLU_REVISI` | **Catatan wajib** |

Wadek menambah catatan (`jenis = PRA_VERIFIKASI`) tanpa mengubah status. Jenis catatan lain: `VERIFIKASI` (Dekan) dan `BALASAN_REVISI` (Operator).

## Validasi unggahan
Ekstensi dan MIME: `pdf`, `docx`, `xlsx`. Ukuran maksimum awal 25 MB (dapat diubah lewat konfigurasi). Nama berkas dibersihkan sebelum dipakai. `sha256` dihitung di server.

## Hitungan dashboard (`src/lib/stats.ts`)
```
kebutuhan   = jumlah dokumen
terunggah   = status ≠ BELUM_DIUNGGAH
disetujui, menunggu, revisi, belum = jumlah per status
progresUnggah     = round(terunggah / kebutuhan * 100)
progresPersetujuan = round(disetujui / kebutuhan * 100)
```
Berlaku untuk satu kriteria, satu Prodi, atau seluruh fakultas. Pembagian nol menghasilkan `0`.

## Repository interface
```ts
interface DocumentRepository {
  listProdi(): Promise<Prodi[]>;
  listCriteria(prodiId: string): Promise<Kriteria[]>;
  listDocuments(q: { prodiId: string; kriteriaId?: string; status?: DocStatus; search?: string; page: number }): Promise<Page<Doc>>;
  getDocument(docId: string): Promise<DocDetail>;            // + versi + catatan
  createVersion(docId: string, file: UploadedFile, by: User, expectedRowVersion: number): Promise<Doc>;
  transition(docId: string, action: StatusAction, by: User, note: string | undefined, expectedRowVersion: number): Promise<Doc>;
  addNote(docId: string, note: NewNote, by: User): Promise<Note>;
  stats(scope: { prodiId?: string; kriteriaId?: string }): Promise<Stats>;
}
```
Otorisasi **bukan** tanggung jawab repository; dilakukan di lapisan `authz` sebelum repository dipanggil.

## Konkurensi dan batas Google Sheets
- Hanya **server** yang menulis ke Sheets (tidak ada penulisan langsung dari browser).
- Setiap tulis ke `Documents` memeriksa `row_version`; jika berbeda, kembalikan konflik (`409`) agar UI memuat ulang. Naikkan `row_version` saat menulis.
- Gunakan pembacaan batch dan cache di server (beberapa detik, dibatalkan saat ada penulisan). Sheets punya kuota permintaan per menit; jangan membaca per baris.
- Penulisan beruntun (mis. `AuditLog` + `Documents`) dilakukan dalam satu panggilan batch sebisa mungkin.
- Rencana pindah database: karena semua akses lewat repository, penggantian ke Postgres/Supabase hanya menambah implementasi baru.
