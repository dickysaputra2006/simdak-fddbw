# DESIGN_SYSTEM.md — UI/UX SIMDAK FDDBW

Berkas ini menerjemahkan dua mockup dari dosen ke aturan yang bisa dikerjakan agent. Untuk soal **tata letak dan tampilan**, mockup adalah acuan utama. Untuk soal **token, status, dan perilaku**, berkas ini yang berlaku.

| Berkas acuan | Isi |
| :-- | :-- |
| `mockups/mockup-desktop-dashboard-ti.png` | Dashboard desktop Prodi TI, tab Kriteria Akreditasi, login sebagai Admin FDDBW (Super Admin) |
| `mockups/mockup-09-mobile.png` | Mockup 09 tampilan responsif: Dashboard, Detail Dokumen, Rekapitulasi |

> Agent tidak boleh meniru mockup piksel demi piksel jika ada selisih yang tercantum di bagian **Selisih Mockup**. Ikuti keputusan di sana.

---

## 1. Token Warna

### Light mode (default, sesuai mockup)
| Token | Nilai | Pemakaian |
| :-- | :-- | :-- |
| `--brand-900` | `#0B4F3A` | Sidebar (bagian bawah), teks judul, tombol utama |
| `--brand-700` | `#146C4E` | Gradien sidebar/banner (ujung terang), hover |
| `--brand-100` | `#DCF5EA` | Latar ikon kartu, item aktif lembut |
| `--accent-500` | `#EAB308` | Badge role, gelombang banner, bar Persetujuan |
| `--accent-600` | `#D97706` | Teks/ikon emas pada latar terang |
| `--bg` | `#F8FAFC` | Latar area konten |
| `--surface` | `#FFFFFF` | Kartu (`rounded-xl`, `shadow-sm`, border `#E2E8F0`) |
| `--text` | `#0F172A` | Teks utama |
| `--text-muted` | `#475569` | Teks sekunder (jangan lebih terang dari ini) |

### Dark mode (belum ada di mockup, ditetapkan di sini)
| Token | Nilai |
| :-- | :-- |
| `--bg` | `#0B1412` |
| `--surface` | `#12201C` |
| `--border` | `#1F3A32` |
| `--text` | `#E6F2EE` |
| `--text-muted` | `#9FB5AD` |
| `--brand-100` | `#16372D` |
| Sidebar | tetap hijau tua `#0B4F3A`, border kanan `#1F3A32` |

Emas `#EAB308` tetap dipakai di dark mode. Hindari hitam murni `#000`.

### Status dokumen (mengikuti mockup, dengan koreksi keterbacaan)
Status dipakai dalam tiga bentuk: **titik** (`dot`), **pill** (`badge`), dan **segmen chart**. Warna saja tidak cukup; pill selalu disertai ikon dan teks.

| Status | Enum | Dot / segmen chart | Pill (latar → teks) | Ikon Lucide |
| :-- | :-- | :-- | :-- | :-- |
| Disetujui | `DISETUJUI` | `#10B981` | `#D1FAE5` → `#065F46` | `circle-check` |
| Menunggu LPM | `MENUNGGU_VERIFIKASI` | `#F59E0B` | `#FEF3C7` → `#92400E` | `clock` |
| Perlu Revisi | `PERLU_REVISI` | `#EF4444` | `#FEE2E2` → `#991B1B` | `triangle-alert` |
| Belum Diunggah | `BELUM_DIUNGGAH` | `#94A3B8` | `#F1F5F9` → `#475569` | `file-x` |

Teks amber `#F59E0B` di atas putih tidak memenuhi kontras. Karena itu pill memakai teks yang lebih gelap, dan warna terang hanya untuk dot/segmen.

Di dark mode, pill memakai latar transparan 15% dari warna dot dan teks `#E6F2EE`.

### Dua warna progres (ikuti mockup)
Pada ringkasan dan kartu kriteria, **bar hijau = Progres Unggah** dan **bar emas = Progres Persetujuan**. Ini berbeda dari arti hijau pada status (Disetujui). Pertahankan seperti mockup, tetapi setiap bar wajib punya label teks (`Unggah`, `Setuju`) agar tidak ambigu.

---

## 2. Tipografi
- **Plus Jakarta Sans** (OFL) untuk seluruh UI, dimuat lewat `next/font/google` agar dihosting sendiri saat build. Inter hanya sebagai fallback.
- Angka dan tabel memakai `font-variant-numeric: tabular-nums`.
- Skala: judul hero `28–32px / 700`, angka ringkasan `24px / 700`, judul kartu `14–15px / 600`, teks tabel `13–14px`, caption `12px`. Tidak ada teks di bawah 12px.
- Format Indonesia lewat `Intl` dengan locale `id-ID`: `2,8 MB`, `3 Nov 2026, 10.15 WIB`, persen tanpa spasi (`62%`). Zona waktu tampilan `Asia/Jakarta`.

## 3. Ikon (Lucide, lisensi ISC)
| Tempat | Ikon |
| :-- | :-- |
| Sidebar | `house` Beranda · `graduation-cap` Program Studi · `folder-open` Dokumen Saya · `shield-check` Verifikasi LPM · `download` Export / Rekap · `settings` Pengaturan |
| Ringkasan | `layers` Kebutuhan · `cloud-upload` Terunggah · `circle-check` Disetujui · `clock` Menunggu · `triangle-alert` Revisi · `file-x` Belum |
| Tab | `layout-grid` Kriteria Akreditasi · `file-text` Daftar Dokumen · `notebook-text` Ringkasan · `history` Riwayat Perubahan |
| K1–K9 | `target` · `network` · `users` · `user-check` · `database` · `book-open` · `flask-conical` · `hand-heart` · `trophy` |
| Hero Prodi TI | `monitor` dengan `code-xml` (`< />`) di dalam kotak putih membulat |
| Header | `menu`, `search`, `bell`, `sun` / `moon` |
| Aksi dokumen | `eye` Pratinjau · `upload` Unggah Versi Baru · `pencil` Tambah Catatan · `download` Export Laporan |

Pada mockup, ikon "Unggah Versi Baru" tampak seperti panah unduh. Pakai `upload` agar maknanya benar.

---

## 4. Tata Letak Desktop (≥ 1024 px)

### 4.1 Sidebar (tetap, kiri)
- Lebar sekitar 15% dari 1280 px (`w-[200px] xl:w-[240px]`). Latar gradien `--brand-900` → `--brand-700`.
- Blok atas, rata tengah: **logo institusi**, lalu `SIMDAK FDDBW` (tebal), `Sistem Dokumen Akreditasi`, dan `Fakultas Dharma Duta dan Brahma Widya`.
- Menu: Beranda, Program Studi, Dokumen Saya, Verifikasi LPM, Export / Rekap, Pengaturan. Item aktif: latar hijau lebih terang, garis vertikal emas di tepi kiri, teks putih.
- Dekorasi ornamen di bagian bawah sidebar: pola garis-garis ukiran tradisional dengan opasitas sekitar 10%, **dibuat sendiri sebagai SVG/CSS** (spiral dan sulur geometris generik). Jangan menyalin gambar dari mockup dan jangan memakai motif bersifat sakral/religius.
- Footer: kartu profil (avatar inisial, nama, pill emas berisi role, chevron untuk menu akun). Mockup memakai foto; prototipe memakai **avatar inisial**.
- Logo: pakai berkas resmi di `public/brand/logo-fddbw.svg` jika sudah disediakan. Sebelum itu pakai monogram teks sederhana buatan sendiri. **Jangan menggambar ulang lambang institusi.**

### 4.2 Header atas
- Kiri: tombol hamburger (menciutkan sidebar), sapaan `Om Swastyastu, {nama tampilan} 👋` (tebal), subteks `Selamat datang di Sistem Dokumen Akreditasi FDDBW.`
- Tengah-kanan: kolom cari `Cari dokumen, kriteria, atau kode...` dengan badge `Ctrl + K` (membuka command palette).
- Kanan: ikon lonceng dengan lencana merah berisi **jumlah notifikasi belum dibaca** (dinamis, bukan angka tetap), dan toggle tema berbentuk pil dua segmen (matahari / bulan).
- `{nama tampilan}` diambil dari pengguna: `Admin FDDBW`, `Dekan`, `Wadek`, `Operator TI`.

### 4.3 Breadcrumb
`Beranda > Program Studi > Teknologi Informasi (TI)`, ikon rumah di depan, segmen terakhir tebal.

### 4.4 Hero Banner Prodi
- Kartu lebar bergradien hijau, tinggi sekitar 100–110 px, sudut `rounded-xl`.
- Kiri: kotak putih membulat berisi ikon monitor `< />`. Di sebelahnya, label kecil `Program Studi`, judul `Teknologi Informasi (TI)` (putih, besar), lalu dua baris info:
  - `Instrumen: Instrumen Akreditasi Program Studi (IAPS) – LAM (Simulasi)`
  - `Versi: 2.0 (2024)  |  Jumlah Kriteria: 9`
- Teks info dibaca dari data Instrumen (`DATA_MODEL.md`), jangan ditulis tetap di komponen.
- Kanan: siluet bangunan beratap tingkat dengan garis lengkung emas di bawahnya. Pakai SVG buatan sendiri atau foto milik institusi. Ini area efek 3D/parallax (lihat bagian 7).

### 4.5 Ringkasan Statistik (satu kartu, enam metrik + dua progres)
Urutan dan ikon mengikuti mockup: Kebutuhan Dokumen, Dokumen Terunggah, Dokumen Disetujui, Menunggu LPM, Perlu Revisi, Belum Diunggah. Tiap metrik: ikon dalam kotak berwarna lembut, angka besar, label dua baris. Di kanan, dipisah garis tipis:
- `Progres Unggah` · bar hijau · `195 / 250` · `78%`
- `Progres Persetujuan` · bar emas · `155 / 250` · `62%`

Semua angka dihitung dari data (lihat `SEED_DATA.md`).

### 4.6 Tab
`Kriteria Akreditasi` (aktif, garis bawah hijau), `Daftar Dokumen`, `Ringkasan`, `Riwayat Perubahan`.

### 4.7 Kartu Kriteria (grid 3 × 3, K1 → K9, urut baris)
Setiap kartu (`rounded-xl`, `shadow-sm`, seluruh kartu bisa diklik, chevron `>` di kanan atas):
1. Kiri: ikon dalam kotak `--brand-100`.
2. Baris judul: badge kode hijau tua berteks putih (`K1`) + nama kriteria.
3. Baris angka: `Kebutuhan: 25   Terunggah: 20   Disetujui: 16`.
4. Dua bar tipis bertumpuk: hijau (Unggah) di atas, emas (Setuju) di bawah. Di kanan bar: `80% | 64%` (angka pertama teks biasa, kedua emas).
5. Baris dot status: `● 16  ● 4  ● 0  ● 5` untuk Disetujui, Menunggu, Revisi, Belum. Tiap dot punya `title` / tooltip nama statusnya.

Hover: efek tilt 3D halus (bagian 7). Klik: membuka daftar subkriteria dan dokumen kriteria itu.

---

## 5. Tata Letak Mobile (< 768 px, Mockup 09)
Tablet 768–1023 px: sidebar menjadi laci (drawer) yang dibuka dari hamburger, grid kriteria 2 kolom.

**Kerangka:** header atas (hamburger · logo kecil `SIMDAK FDDBW` + `Sistem Dokumen Akreditasi` · lonceng dengan lencana · avatar) dan **bottom navigation 4 menu**: `Beranda`, `Dokumen`, `Verifikasi`, `Rekap`. Item aktif berupa kotak hijau tua membulat dengan ikon dan label putih. Menu lain (Program Studi, Export, Pengaturan) ada di laci hamburger.

### 5.1 Dashboard
- Sapaan `Om Swastyastu,` / `{nama} 👋`, subteks `Program Studi Teknologi Informasi (TI)`.
- Kartu hero ringkas: judul `Dashboard`, `Ringkasan dokumen akreditasi` / `Prodi Teknologi Informasi (TI)`, siluet bangunan di kanan. **Tanpa WebGL di mobile**, cukup SVG statis.
- Grid 2 × 2: `Kebutuhan` (250), `Disetujui` (155, 62%), `Menunggu` (30, 12%), `Perlu Revisi` (10, 4%). Latar kartu: hijau lembut, hijau lembut, amber lembut, merah lembut. Ikon: `layers`, `circle-check`, `hourglass`, `triangle-alert`.
- `Dokumen Terbaru` + tautan `Lihat Semua >`. Baris berisi ikon PDF merah, kode, nama, dan pill status. Dua baris awal sesuai mockup: `DOC-TI-001 SK Kurikulum Prodi TI 2026` (Menunggu LPM) dan `DOC-TI-002 Rencana Pembelajaran Semester` (Disetujui).

### 5.2 Detail Dokumen
- Header: tombol kembali, `Detail Dokumen`, menu titik tiga.
- Kartu atas: ikon PDF merah, `DOC-TI-003`, `Laporan Evaluasi Pembelajaran`, pill status.
- Tab: `Informasi` · `Riwayat` · `Catatan LPM`.
- Daftar metadata (ikon, label, `:`, nilai): Program Studi · Kriteria · Subkriteria · Versi · Pengunggah · Ukuran File · Deskripsi. Nilai contoh ada di `SEED_DATA.md`.
- Tombol di bawah, mengikuti role:
  - `Pratinjau Dokumen`: hijau solid, ikon `eye`. Semua role.
  - `Unggah Versi Baru`: outline hijau. Hanya Operator, dan hanya jika status `PERLU_REVISI`, `BELUM_DIUNGGAH`, atau `DISETUJUI` (lihat `AUTH_RBAC.md`).
  - `Tambah Catatan`: abu-abu terisi, ikon `pencil`. Wadek dan Dekan. Dekan juga mendapat `Setujui` dan `Minta Revisi` saat status `MENUNGGU_VERIFIKASI`.
- Di desktop, halaman ini tampil sebagai panel samping (drawer kanan) atau halaman penuh dengan isi yang sama.

### 5.3 Rekapitulasi
- Header: kembali, `Rekapitulasi`, ikon filter.
- Dropdown `Program Studi` (default `Teknologi Informasi (TI)`; Prodi lain tampil nonaktif sampai datanya ada).
- Donut interaktif dengan `250` / `Dokumen` di tengah. Legenda di kanan: `Disetujui 155 (62%)`, `Menunggu 30 (12%)`, `Revisi 10 (4%)`, `Belum 55 (22%)`. Ketuk segmen atau legenda menyorot dan menampilkan rinciannya.
- `Progres Akreditasi`: bar hijau + `62%`.
- Tombol outline `Export Laporan` (ikon `download`).

---

## 6. Selisih Mockup dan Keputusan
Mockup dibuat sebagai ilustrasi dan memuat beberapa ketidakkonsistenan. Keputusan di bawah **berlaku** dan perlu dikonfirmasi ke dosen pembimbing.

| # | Temuan di mockup | Keputusan |
| :-- | :-- | :-- |
| 1 | Rekap mobile: Menunggu 29, Revisi 24, Belum 42. Desktop: Menunggu 30, Revisi 10, Belum 55. Keduanya berjumlah 250 tetapi saling bertentangan. | Pakai angka desktop (30 / 10 / 55). Angka ini sesuai total terunggah 195 dan Progres Unggah 78%. |
| 2 | Legenda mobile menulis Belum `42 (16%)`, padahal 42/250 = 16,8%. | Persentase selalu dihitung otomatis dan dibulatkan `Math.round`. Hasil akhir: 62 + 12 + 4 + 22 = 100. |
| 3 | Kartu kriteria desktop: titik merah semuanya `0`, titik kuning berisi Menunggu + Revisi (mis. K1: 4). Padahal ringkasan menyebut 10 Revisi. | Titik kuning = hanya Menunggu, titik merah = hanya Revisi, sehingga jumlah merah seluruh kartu = 10. Total per kartu tetap sama dengan Kebutuhan. |
| 4 | Pill `Perlu Revisi` di detail mobile tampak kekuningan, sedangkan kartu `Perlu Revisi` bernuansa merah. | Perlu Revisi selalu merah di semua tempat. |
| 5 | Lencana lonceng: `1` di desktop, `3` di mobile. | Dinamis dari jumlah notifikasi belum dibaca. |
| 6 | Foto bangunan dan foto avatar pada mockup. | Ganti dengan SVG buatan sendiri / foto milik institusi, dan avatar inisial. |
| 7 | Mockup desktop memakai login `Admin FDDBW` dengan role `Super Admin`; mockup mobile memakai `Operator TI`. | Kedua role ada (lihat `AUTH_RBAC.md`). |
| 8 | Sapaan memakai nama pengguna yang berbeda di tiap layar. | Sapaan memakai nama tampilan pengguna aktif. |

---

## 7. Gerak dan 3D (halus, fungsional)
1. **Hero desktop:** kanvas React Three Fiber di sisi kanan banner. Siluet pavilion beratap tingkat dibuat **prosedural** (kotak, limas, silinder) berwarna hijau tua dan emas, dengan efek parallax kecil mengikuti kursor (rotasi maksimal sekitar ±6°). Kanvas tidak boleh menutupi teks atau menerima klik.
2. **Kartu kriteria:** tilt 3D CSS/Framer Motion (rotasi maksimal sekitar 4°, bayangan sedikit membesar, transisi 150–200 ms). Tidak ada tilt pada sentuhan.
3. **Transisi halaman dan angka:** fade/slide singkat; angka ringkasan dan bar progres menghitung naik saat pertama tampil (maksimal 800 ms).
4. **Anggaran performa:** komponen 3D dimuat dengan `dynamic(..., { ssr: false })`, hanya setelah konten utama tampil; `dpr` dibatasi `[1, 1.5]`; tanpa post-processing; render dijeda saat tab tidak terlihat atau hero keluar dari layar.
5. **Fallback wajib** (SVG statis dengan tampilan sama): `prefers-reduced-motion: reduce`, WebGL tidak tersedia, perangkat dengan `navigator.hardwareConcurrency <= 4` pada layar < 1024 px, dan semua tampilan mobile.
6. Tidak ada objek melayang, tidak ada kamera yang bergerak sendiri, tidak ada looping animasi berat di halaman tabel.

## 8. Komponen dan Keadaan
Wajib ada untuk setiap tampilan data: **loading** (skeleton, bukan spinner penuh layar), **kosong** (ilustrasi ikon Lucide + teks panduan), **galat** (pesan jelas + tombol `Coba lagi`), dan **tanpa izin** (halaman 403 dalam Bahasa Indonesia).

Komponen inti: `AppShell`, `Sidebar`, `BottomNav`, `Topbar`, `CommandPalette`, `HeroProdi`, `SummaryStrip`, `CriteriaCard`, `CriteriaGrid`, `StatusBadge`, `StatusDot`, `ProgressBar` (varian unggah/setuju), `DocumentTable`, `DocumentDetail`, `VersionTimeline`, `NotesThread`, `UploadDialog`, `VerifyDialog`, `DonutChart`, `RoleSwitcher` (hanya mode demo), `ThemeToggle`.

Tabel `Daftar Dokumen`: kolom `Kode`, `Nama Dokumen`, `Kriteria`, `Subkriteria`, `Status`, `Versi`, `Diperbarui`, `Aksi`; filter status dan kriteria; pencarian; paginasi 25 baris; urut default kode naik.

## 9. Aksesibilitas
- Kontras teks minimal WCAG AA (4,5:1) di light dan dark.
- Fokus terlihat (ring 2 px emas atau hijau terang), seluruh fitur bisa dipakai dengan keyboard; `Ctrl + K` membuka pencarian.
- Target sentuh minimal 44 × 44 px di mobile.
- Status tidak boleh hanya warna: selalu ada ikon dan teks.
- Donut punya alternatif tabel untuk pembaca layar.
- Hormati `prefers-reduced-motion` dan `prefers-color-scheme` (nilai awal toggle tema).
