# AGENTS.md — Aturan Wajib Agent SIMDAK FDDBW

**Proyek:** SIMDAK FDDBW (Sistem Dokumen Akreditasi, Fakultas Dharma Duta dan Brahma Widya). Aplikasi resmi kampus.
**Target saat ini:** prototipe fungsional **Prodi Teknologi Informasi (TI)**, dirancang agar mudah dikembangkan ke 5 Prodi.

Berkas ini singkat dengan sengaja. Baca seluruhnya setiap sesi, lalu baca berkas lain **sesuai tahap yang dikerjakan**.

## Urutan baca
| Berkas | Baca saat |
| :-- | :-- |
| `TASKS.md` | Selalu. Kerjakan **satu tahap per sesi**, jangan lompat. |
| `TECH_STACK.md` | Menyiapkan proyek, menambah dependensi |
| `DESIGN_SYSTEM.md` + `mockups/*.png` | Mengerjakan UI apa pun |
| `DATA_MODEL.md` + `SEED_DATA.md` | Menyentuh data, status, atau angka dashboard |
| `AUTH_RBAC.md` | Login, role, tombol aksi, verifikasi |
| `GOOGLE_INTEGRATION.md` | Tahap 4 (Google Drive / Sheets) |

## Aturan absolut
1. **Bahasa:** seluruh teks antarmuka dalam Bahasa Indonesia yang formal dan ramah (kata ganti "Anda"). Nama variabel, fungsi, dan berkas dalam bahasa Inggris. Komentar kode boleh Indonesia atau Inggris, konsisten per berkas.
2. **Tanpa Lorem ipsum atau teks palsu.** Gunakan istilah akreditasi nyata dari `SEED_DATA.md`. Jika data yang dibutuhkan belum ada, **tanyakan**, jangan mengarang.
3. **Jangan menulis angka dashboard secara manual.** Semua hitungan (kebutuhan, terunggah, disetujui, persentase) dihitung dari data lewat satu modul `src/lib/stats.ts` yang diuji.
4. **Ikuti mockup.** Jika ada selisih antara mockup dan teks, `DESIGN_SYSTEM.md` bagian "Selisih Mockup" yang menang.
5. **Desain tidak generik:** tanpa gradien ungu/biru, tanpa neon, tanpa kartu kaca (glassmorphism) berlebihan, tanpa emoji dekoratif selain 👋 pada sapaan sesuai mockup. Palet hanya hijau zamrud, emas, dan netral.
6. **3D hanya halus dan fungsional.** Lihat bagian 7 `DESIGN_SYSTEM.md`. Fallback tanpa WebGL wajib ada.
7. **Kode bersih dan modular:** TypeScript `strict`, tanpa `any`, tanpa duplikasi logika, tanpa nilai ajaib. Semua yang bergantung Prodi menerima `prodiId`; jangan menulis `"TI"` di dalam komponen.
8. **Lisensi (hanya yang di bawah ini):**
   | Jenis | Boleh dipakai |
   | :-- | :-- |
   | Font | Plus Jakarta Sans, Inter (SIL OFL, Google Fonts) |
   | Ikon | `lucide-react` (ISC), Phosphor (MIT), Material Symbols (Apache 2.0) |
   | Animasi | Framer Motion / `motion` (MIT). **Jangan pakai GSAP.** |
   | 3D | `three`, `@react-three/fiber`, `@react-three/drei` (MIT). Geometri prosedural atau aset CC0 |
   | Grafik | Recharts (MIT) |
   Tidak ada font berbayar, foto stok, atau gambar yang diambil dari internet. Tambahan dependensi baru harus dicek lisensinya dan dicatat di `TECH_STACK.md`.
9. **Logo dan lambang:** jangan menggambar ulang lambang institusi atau simbol keagamaan. Pakai berkas resmi dari `public/brand/` jika ada; jika belum, pakai monogram teks sederhana.
10. **Keamanan:** kunci Service Account hanya di server dan di variabel lingkungan; `.env*` masuk `.gitignore`; setiap aksi sensitif diperiksa role-nya **di server**, bukan hanya disembunyikan di UI; setiap perubahan status dicatat di AuditLog. Detail ada di `AUTH_RBAC.md`.
11. **Data pribadi:** dokumen akreditasi memuat data dosen dan mahasiswa. Jangan menulis isi dokumen ke log, jangan mengirim berkas ke layanan pihak ketiga.
12. **Jangan menebak:** versi paket, nama API, atau isi instrumen LAM. Cek dokumentasi resmi atau tanyakan.

## Definisi selesai (setiap tahap)
- `pnpm typecheck`, `pnpm lint`, dan `pnpm test` lulus.
- Tampilan dicek pada **1280 × 720** (desktop) dan **390 × 844** (mobile), light dan dark.
- Tidak ada `console.error`, tidak ada teks Inggris tersisa di UI, tidak ada angka yang ditulis manual.
- Ringkas perubahan di akhir sesi dan sebutkan apa yang **belum** dikerjakan.

## Gaya kerja
- Mulai dengan rencana singkat, lalu kerjakan. Tanya hanya jika keputusan tidak bisa diambil dari berkas ini.
- Jangan mengubah berkas `.md` spesifikasi tanpa diminta. Jika menemukan konflik atau celah, catat di bagian "Pertanyaan Terbuka" pada `TASKS.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
