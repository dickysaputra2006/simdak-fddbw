# TECH_STACK.md — Teknologi dan Struktur Proyek

> Versi paket **tidak ditulis di sini** karena cepat berubah. Saat inisialisasi, pakai versi stabil terbaru lalu kunci di lockfile. Jangan menebak versi dari ingatan.

## Teknologi
| Kebutuhan | Pilihan | Lisensi |
| :-- | :-- | :-- |
| Framework | Next.js (App Router), React, TypeScript `strict` | MIT |
| Gaya | Tailwind CSS + token CSS variable (`DESIGN_SYSTEM.md`) | MIT |
| Komponen dasar | shadcn/ui (Radix), disalin ke `src/components/ui` | MIT |
| Font | Plus Jakarta Sans lewat `next/font/google` | OFL |
| Ikon | `lucide-react` | ISC |
| Animasi | `motion` (Framer Motion) | MIT |
| 3D | `three`, `@react-three/fiber` | MIT |
| Grafik | Recharts (donut) | MIT |
| Ekspor Excel | `exceljs` (`.xlsx` terformat) | MIT |
| Pratinjau PDF seluler | `pdfjs-dist` (PDF.js, dimuat saat dialog PDF dibuka dan berjalan di peramban, paket meminta Node.js 22.13+ atau 24+) | Apache 2.0 |
| Auth | Auth.js (NextAuth) dengan provider Google & akun MySQL (`bcryptjs`) | ISC / MIT |
| Database | `mysql2` (MySQL / MariaDB XAMPP & VPS) | MIT |
| Google API | `googleapis` (Drive v3, Sheets v4) | Apache 2.0 |
| Validasi | `zod` | MIT |
| Tes | Vitest (unit), Playwright (alur utama dan tangkapan layar) | MIT |
| Kualitas | ESLint, Prettier, `tsc --noEmit` | MIT |
| Manajer paket | pnpm | MIT |

Aturan penambahan dependensi: cek lisensi, ukuran bundle, dan catat di tabel ini.

## Mode data
Satu variabel `DATA_SOURCE` memilih implementasi repository (lihat `DATA_MODEL.md`):
- `mock`: data dari `SEED_DATA.md`, disimpan di memori/berkas lokal. **Dipakai Tahap 1–3.**
- `google`: Drive + Sheets. Dipakai Tahap 4.

UI tidak boleh tahu mode mana yang aktif.

## Struktur folder
```
simdak/
├─ AGENTS.md  TASKS.md  *.md          # spesifikasi
├─ mockups/                           # gambar acuan desain
├─ public/brand/                      # logo resmi (diisi pemilik)
├─ src/
│  ├─ app/
│  │  ├─ (auth)/login/
│  │  ├─ (app)/
│  │  │  ├─ page.tsx                  # Beranda
│  │  │  ├─ program-studi/[prodiId]/  # Dashboard prodi + tab
│  │  │  ├─ dokumen/                  # Dokumen Saya / Daftar Dokumen
│  │  │  ├─ dokumen/[docId]/          # Detail dokumen
│  │  │  ├─ verifikasi/
│  │  │  ├─ rekap/
│  │  │  └─ pengaturan/
│  │  └─ api/                         # route handler (upload, preview, aksi status)
│  ├─ components/{ui,layout,dashboard,documents,charts,three}/
│  ├─ lib/
│  │  ├─ domain/                      # tipe, enum status, state machine
│  │  ├─ authz/                       # authorize(user, aksi, sumber daya)
│  │  ├─ stats.ts                     # semua hitungan dashboard
│  │  ├─ format.ts                    # Intl id-ID
│  │  ├─ data/{repository.ts,mock/,google/}
│  │  └─ strings.id.ts                # seluruh teks UI
│  └─ styles/tokens.css
├─ data/documents.seed.csv
├─ tests/
└─ .env.example
```

## Skrip `package.json` yang wajib ada
`dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:e2e`.

## Target performa
- LCP kurang dari 2,5 detik pada jaringan 4G umum; JS awal dijaga kecil karena 3D dimuat belakangan.
- Daftar Dokumen 250 baris dengan paginasi 25, tanpa jeda terasa saat menyaring.
- Seluruh akses Google dilakukan di server dengan cache (lihat `GOOGLE_INTEGRATION.md`).

## Hosting (keputusan terbuka, tidak diputuskan agent)
Vercel, server kampus (Node), atau Cloud Run. Pilihan memengaruhi batas ukuran unggahan (lihat `GOOGLE_INTEGRATION.md`) dan kebijakan data kampus. Catat keputusan di `TASKS.md`.
