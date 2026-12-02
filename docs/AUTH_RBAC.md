# AUTH_RBAC.md — Pengguna, Hak Akses, dan Keamanan

## Role
| Role (`role`) | Nama tampilan contoh | Cakupan Prodi | Tugas utama |
| :-- | :-- | :-- | :-- |
| `OPERATOR_PRODI` | Operator TI | Prodi sendiri | Mengunggah dokumen dan versi baru, membalas catatan revisi |
| `WADEK` | Wadek | Semua Prodi | Memantau progres, memberi catatan pra-verifikasi |
| `DEKAN` | Dekan | Semua Prodi | Menyetujui atau meminta revisi, export laporan |
| `SUPER_ADMIN` | Admin FDDBW | Semua Prodi | Mengelola pengguna, Prodi, dan pengaturan; melihat semua |

Keputusan yang diambil untuk prototipe (ubah di sini bila pemilik berkehendak lain):
- **LPM bukan role tersendiri.** Menu dan label "Verifikasi LPM" tetap sesuai mockup, tetapi pelaksana verifikasi adalah Dekan. Role `LPM` dapat ditambahkan nanti dengan hak yang sama seperti Dekan pada tahap verifikasi.
- **Super Admin tidak mengunggah dan tidak memverifikasi**, agar pemisahan tugas terjaga. Ia mengelola sistem dan boleh membaca semuanya.
- Pengguna di mockup: `Admin FDDBW / Super Admin` (desktop) dan `Operator TI` (mobile).

## Matriks izin
✔ = boleh, ✖ = tidak, ◐ = terbatas (lihat catatan).

| Aksi | Operator | Wadek | Dekan | Super Admin |
| :-- | :-: | :-: | :-: | :-: |
| Melihat dashboard Prodi | ◐ Prodi sendiri | ✔ | ✔ | ✔ |
| Melihat dashboard lintas Prodi | ✖ | ✔ | ✔ | ✔ |
| Melihat daftar dan detail dokumen | ◐ Prodi sendiri | ✔ | ✔ | ✔ |
| Pratinjau berkas | ◐ Prodi sendiri | ✔ | ✔ | ✔ |
| Unggah dokumen pertama (`BELUM_DIUNGGAH`) | ✔ | ✖ | ✖ | ✖ |
| Unggah versi baru | ✔ | ✖ | ✖ | ✖ |
| Tambah catatan (Wadek) | ✖ | ✔ | ✔ | ✖ |
| Balas catatan revisi | ✔ | ✖ | ✖ | ✖ |
| Setujui / Minta revisi / Cabut persetujuan | ✖ | ✖ | ✔ | ✖ |
| Export laporan | ◐ Prodi sendiri | ✔ | ✔ | ✔ |
| Kelola pengguna dan Prodi | ✖ | ✖ | ✖ | ✔ |
| Melihat AuditLog | ✖ | ✖ | ◐ baca | ✔ |

## Menu per role
| Menu | Operator | Wadek | Dekan | Super Admin |
| :-- | :-: | :-: | :-: | :-: |
| Beranda | ✔ | ✔ | ✔ | ✔ |
| Program Studi | ✔ (sendiri) | ✔ | ✔ | ✔ |
| Dokumen Saya | ✔ | ✖ | ✖ | ✖ |
| Verifikasi LPM | ✔ hanya baca (status dan catatan) | ✔ catatan | ✔ keputusan | ✔ hanya baca |
| Export / Rekap | ✔ | ✔ | ✔ | ✔ |
| Pengaturan | profil | profil | profil | penuh |

Bottom navigation mobile (`Beranda`, `Dokumen`, `Verifikasi`, `Rekap`) memakai aturan yang sama. `Dokumen` untuk non-Operator membuka Daftar Dokumen.

## Autentikasi
- **Produksi:** Masuk dengan Google (Auth.js). Hanya email yang ada di tab `Users` dengan `aktif = TRUE` yang boleh masuk; selainnya mendapat halaman "Akun belum terdaftar". Batasi domain email institusi bila tersedia. Role dan `prodi_id` dibaca dari `Users`, bukan dari token yang bisa diubah klien.
- **Prototipe (Tahap 1–3):** login palsu dengan `RoleSwitcher` (Dekan, Wadek, Operator TI, Admin). Hanya aktif jika `DEMO_MODE=true`. Aplikasi **menolak start** pada `NODE_ENV=production` bila `DEMO_MODE=true` dan `DATA_SOURCE=google`.
- Sesi berumur terbatas dan keluar otomatis saat tidak aktif.

## Penegakan di server
1. Satu fungsi pusat `authorize(user, aksi, sumberDaya)` di `src/lib/authz/`. Semua route handler dan server action memanggilnya **sebelum** mengakses data.
2. UI hanya menyembunyikan tombol berdasarkan hasil fungsi yang sama; bukan sebagai pengaman.
3. Cakupan Prodi diperiksa pada setiap akses dokumen (Operator tidak boleh membaca dokumen Prodi lain lewat ID).
4. Transisi status divalidasi terhadap tabel di `DATA_MODEL.md`.
5. Unggahan: validasi tipe dan ukuran di server, nama berkas dibersihkan, tidak pernah menjalankan atau merender isi berkas di server.
6. Pratinjau lewat endpoint server yang memeriksa izin terlebih dahulu (lihat `GOOGLE_INTEGRATION.md`); tautan Drive tidak dibagikan ke klien.
7. Setiap tulis (unggah, transisi, catatan, ubah pengguna) menambah baris `AuditLog` dengan nilai sebelum dan sesudah.
8. Batasi laju (rate limit) pada endpoint unggah dan aksi status; tambahkan header keamanan standar dan CSRF bawaan framework.

## Notifikasi (ringkas)
Pemicu: dokumen masuk antrean verifikasi (ke Dekan), diminta revisi (ke Operator), disetujui (ke Operator), catatan Wadek (ke Operator). Lencana lonceng = jumlah notifikasi `dibaca = FALSE`.

## Pengujian wajib
Tes unit untuk `authorize` yang mencakup setiap sel matriks di atas, dan tes e2e: Operator unggah → Dekan minta revisi (tanpa catatan ditolak) → Operator unggah versi baru → Dekan setujui.
