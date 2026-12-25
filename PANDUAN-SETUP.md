# Memasang SIMDAK Fakultas Dharma Duta dan Brahma Widya

**Paket 0.1.0 · Mulai dari komputer Anda.** Bagian A–B membawa Anda sampai bisa masuk sebagai Super Admin. Uji lokal bisa dilakukan tanpa akun Google. Untuk menyimpan data kampus secara permanen, siapkan MySQL/MariaDB **dan** penyimpanan dokumen Google di bagian C–E. Bagian F dapat dipakai sebagai lembar penerimaan.

## A. Persiapan

1. **Ekstrak** `simdak-fddbw-v0.1.0.zip` ke folder baru. Buka folder yang berisi `package.json`. Di Windows, klik bilah alamat File Explorer, ketik `powershell`, lalu tekan Enter. Semua perintah di bawah dijalankan dari folder ini.
2. **Pasang Node.js 24 LTS** beserta npm. Versi yang dipakai untuk memeriksa paket ini adalah 24.20.0. Pilih pemasang Windows untuk jenis komputer Anda, selesai memasang lalu buka ulang terminal. Pastikan ada akses internet untuk dependensi dan font Plus Jakarta Sans saat aplikasi dibangun. [Unduh Node.js](https://nodejs.org/en/download)
3. **Pasang pnpm dan dependensi.** Ketik satu baris setiap kali. Jika Windows memblokir skrip PowerShell, buka Command Prompt di folder yang sama dan gunakan perintah berikut di sana.

   ```sh
   node --version
   npm install --global pnpm@12.18.0
   pnpm --version
   pnpm install --frozen-lockfile
   ```

   Angka pada baris pemeriksaan pnpm harus `12.18.0`. Pertahankan dependensi pengembangan saat instalasi karena proses build menggunakan TypeScript dan Tailwind.
4. **Buat konfigurasi awal.** Salin `.env.example` menjadi `.env` mengikuti D.1. Pada file baru, isi baris yang **sudah ada** seperti berikut. Ganti setiap `ISI_DISINI` dengan nilai pribadi yang berbeda. Anda dapat membuat nilai acak dengan perintah di D.2.

   ```dotenv
   DATA_SOURCE=mock
   MOCK_SEED_MODE=empty
   DEMO_MODE=false
   NEXT_PUBLIC_DEMO_MODE=false
   NEXTAUTH_URL=http://localhost:3000
   SEED_DEFAULT_PASSWORD=ISI_DISINI
   NEXTAUTH_SECRET=ISI_DISINI
   SETTINGS_ENCRYPTION_KEY=ISI_DISINI
   ```

5. **Pilih penyimpanan akun.**
   - **Hanya mencoba di komputer sendiri:** biarkan `DATABASE_URL` kosong dan langsung ke langkah 6. Akun awal tersedia otomatis. Akun, perubahan kata sandi dan pengaturan pada mode ini tersimpan di memori proses. Gunakan dokumen uji yang aman ditampilkan.
   - **Instalasi kampus:** gunakan MySQL atau MariaDB dengan InnoDB dan `utf8mb4`. Paket telah diuji pada MariaDB 10.4.32 dengan database baru, mulai dari pembuatan tabel sampai penggantian kata sandi admin. Jika memakai XAMPP yang sudah terpasang, klik **Start** pada baris **MySQL** di XAMPP Control Panel. Pada Windows baru, Anda juga dapat memasang MariaDB Server dengan pemasang MSI, memilih **Database instance**, menentukan kata sandi pengelola database dan menjalankannya sebagai layanan. [Panduan pemasang MariaDB untuk Windows](https://mariadb.com/docs/server/server-management/install-and-upgrade-mariadb/installing-mariadb/binary-packages/installing-mariadb-msi-packages-on-windows)
   - Minta pengelola database menyediakan nama host, port, pengguna dan kata sandi untuk database khusus SIMDAK. Saat inisialisasi, akun tersebut perlu dapat membuat database tujuan dan tabel, serta membaca dan menulis datanya. Isikan URL di D.3. Untuk karakter khusus pada nama pengguna atau sandi di dalam URL, gunakan bentuk URL-encoded, misalnya `@` menjadi `%40`.
   - Simpan `.env`, lalu jalankan perintah berikut sekali pada **database tujuan**. Pesan `[db:seed] OK` menampilkan jumlah prodi, kriteria, bagian dan akun. Seeder membuat delapan tabel dan 23 akun awal. Menjalankannya kembali dapat memperbarui data master dan profil awal, tetapi kata sandi akun yang sudah ada tetap berlaku.

     ```sh
     pnpm db:seed
     ```

6. **Jalankan di komputer sendiri.**

   ```sh
   pnpm dev
   ```

   Biarkan terminal ini terbuka. Buka [halaman masuk](http://localhost:3000/login) dan ikuti bagian B. Jika port 3000 terpakai, hentikan aplikasi lain yang menggunakannya atau sesuaikan URL dan alamat pengalihan dengan port yang ditampilkan. Tekan Ctrl+C untuk menghentikan server. Perubahan dokumen saat `DATA_SOURCE=mock` adalah simulasi, termasuk jika akun sudah memakai MySQL.
7. **Saat memasang di server kampus**, selesaikan B–E terlebih dahulu. Atur domain HTTPS di depan server Node, isi `NEXTAUTH_URL` dengan alamat tersebut, pertahankan kedua pengaturan demo bernilai `false`, lalu jalankan:

   ```sh
   pnpm build
   pnpm start
   ```

   Arahkan proxy HTTPS ke port aplikasi (bawaan 3000). Gunakan pengelola proses server agar aplikasi berjalan kembali setelah restart. Untuk perubahan pada `NEXT_PUBLIC_*`, lakukan build ulang.

## B. Login Admin

1. Buka `/login` pada alamat aplikasi. Di komputer sendiri alamatnya [http://localhost:3000/login](http://localhost:3000/login).
2. Pada **Email atau Username Akun**, isi `superadmin` atau `superadmin@fddbw.ac.id`. Pada **Kata Sandi**, ketik nilai pribadi `SEED_DEFAULT_PASSWORD` yang Anda tetapkan **sebelum** akun dibuat. Klik **Masuk ke Akun**.
3. Buka **Pengaturan → Akun Pengguna**, cari `superadmin`, klik **Ubah**, isi **Kata Sandi Baru (Kosongkan jika tidak diubah)** dengan sandi unik minimal 8 karakter, lalu klik **Simpan Akun**. Keluar dan masuk kembali untuk memeriksanya.
4. Seeder menggunakan satu sandi awal untuk seluruh akun baru. Tetapkan sandi masing-masing akun yang akan digunakan, sesuaikan identitasnya dengan pemilik sebenarnya, lalu nonaktifkan akun yang belum dipakai sebelum membuka akses kampus. Jika server masih menggunakan akun dalam memori, lakukan pengaturan ini kembali setelah beralih ke MySQL.

## C. Membuat kredensial Google

1. **Buat tempat menyimpan data.** Masuk dengan akun pengelola kampus, buat satu folder Drive dan satu spreadsheet Google Sheets kosong khusus instalasi ini. Dari alamat folder salin ID setelah `/folders/`. Dari alamat spreadsheet salin ID di antara `/d/` dan `/edit`. Akun yang dipakai SIMDAK perlu dapat menambah berkas ke folder dan menyunting spreadsheet.
2. **Buat proyek Google Cloud.** Buka [Google Cloud Console](https://console.cloud.google.com/). Pada pemilih proyek klik **New Project**, isi **Project name**, pilih organisasi/lokasi bila diminta, klik **Create**, lalu pilih proyek itu. Buka **APIs & Services → Library**. Cari **Google Drive API**, buka dan klik **Enable**. Ulangi untuk **Google Sheets API**. Nama menu Google di sini menggunakan antarmuka bahasa Inggris. [Buat proyek](https://developers.google.com/workspace/guides/create-project) · [Aktifkan API](https://developers.google.com/workspace/guides/enable-apis)
3. **Pilih identitas penyimpanan.** Untuk folder **My Drive** gunakan OAuth (langkah 4–6). Untuk **Shared Drive** institusi dengan akun layanan gunakan langkah 7. Login dengan username dan sandi tetap bisa digunakan di kedua pilihan. Jika ingin tombol login Google juga berfungsi, kerjakan langkah 4–5 meskipun penyimpanan memakai akun layanan.
4. **Siapkan layar persetujuan OAuth.** Buka **Google Auth platform → Branding → Get Started** jika ini proyek baru. Isi **App name** dan **User support email**. Pilih **Internal** untuk pengguna organisasi Workspace sendiri bila tersedia, atau **External** sesuai kebutuhan. Isi email kontak, selesaikan persetujuan, klik **Create**. Untuk External yang masih diuji, tambahkan akun pengelola di **Audience → Test users → Add users → Save**. Di **Data Access → Add or Remove Scopes**, atur izin sesuai pemakaian. Skrip penyimpanan meminta `https://www.googleapis.com/auth/drive` dan `https://www.googleapis.com/auth/spreadsheets`. Login Google memakai `openid`, `email`, dan `profile`. Untuk penggunaan eksternal operasional, selesaikan persyaratan publikasi/verifikasi yang ditampilkan Google. [Pengaturan persetujuan dan cakupan akses](https://developers.google.com/workspace/guides/configure-oauth-consent)
5. **Buat klien web.** Buka **Google Auth platform → Clients → Create Client**. Pilih **Web application**, beri nama, lalu di **Authorized redirect URIs** klik **Add URI** untuk setiap alamat yang dipakai:
   - Token penyimpanan dari komputer pengelola: `http://localhost:4319/oauth2callback`
   - Login Google lokal: `http://localhost:3000/api/auth/callback/google`
   - Login Google produksi: nilai `NEXTAUTH_URL` diikuti `/api/auth/callback/google`, misalnya `https://simdak.example.org/api/auth/callback/google`. Ganti domain contoh.
   
   Klik **Create**. Salin **Client ID** dan **Client secret** ke `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` dalam `.env` server. Simpan rahasia saat diterbitkan. [Petunjuk klien web Google](https://developers.google.com/workspace/guides/create-credentials)
6. **Khusus penyimpanan OAuth.** Pada komputer pengelola yang memiliki paket, dependensi dan kedua nilai klien, jalankan perintah di bawah. Buka tautan yang tampil **di komputer yang sama**, pilih akun yang dapat menyunting folder dan spreadsheet, lalu setujui izin. Skrip menyimpan mode dan token di `.env.local`. Untuk server berbeda, pindahkan kedua nilai melalui saluran rahasia ke konfigurasi server.

   ```sh
   pnpm google:auth --save
   ```

7. **Khusus penyimpanan akun layanan.** Di **IAM & Admin → Service Accounts**, klik **Create service account**, isi nama, selesaikan pembuatan, lalu buka akun itu. Pilih **Keys → Add key → Create new key → JSON → Create**. Dari JSON pribadi, salin `client_email` dan `private_key` ke variabel di D.3. Simpan kunci sebagai satu baris dengan pemisah literal `\n`, termasuk bagian awal dan akhir kuncinya. Atur `GOOGLE_DRIVE_AUTH_MODE=service_account`. Beri alamat akun layanan izin menambah berkas dalam folder Shared Drive serta **Editor** pada spreadsheet. Jika kebijakan kampus memblokir pembuatan kunci atau berbagi Drive, minta admin Workspace mengatur akses atau gunakan jalur OAuth yang disetujui. [Pembuatan akun layanan dan kunci](https://developers.google.com/workspace/guides/create-credentials)
8. **Siapkan spreadsheet baru.** Isi ID dan kredensial pilihan di konfigurasi server. Buka terminal kedua pada folder aplikasi. Untuk dokumen awal kosong jalankan berurutan:

   ```sh
   pnpm setup-sheets
   pnpm seed --empty
   pnpm google:check
   ```

   Jalankan seed hanya pada spreadsheet baru yang ditunjuk. Skrip menulis mulai sel A1 pada sepuluh tab. Mode `--empty` membuat katalog awal tanpa dokumen contoh dan tetap menulis akun contoh ke tab **Users**. Sebelum mengaktifkan login Google, periksa tab itu dan sisakan hanya akun/izin yang disetujui kampus. Jika `GOOGLE_OWNER_EMAIL` terisi, pemilik email tersebut mendapat peran Super Admin di tab ini. Pertahankan header tiap tab dan setidaknya satu baris pengguna kampus yang sah di **Users**. Jika daftar pengguna Sheets kosong, repository memakai daftar profil demo sebagai cadangan. Sesudah siap, aktifkan sumber Google di bagian E. Untuk login Google, daftarkan email asli sebagai akun aktif dan cocokkan domain jika dibatasi.

## D. Mengisi `.env`

1. Pada instalasi baru, salin templat satu kali. Pilih perintah sesuai terminal. Kemudian buka `.env` dengan penyunting teks, misalnya `notepad .env` di Windows. Simpan dengan nama persis `.env`.

   | Terminal | Perintah |
   |---|---|
   | PowerShell | `Copy-Item .env.example .env` |
   | Command Prompt | `copy .env.example .env` |
   | Linux/macOS | `cp .env.example .env` |

2. Isi nilai di sebelah kanan tanda `=`. Untuk membuat satu rahasia acak, jalankan `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` di terminal pribadi. Jalankan ulang untuk mendapatkan nilai kedua. Simpan salinan kunci enkripsi bersama cadangan privat agar kredensial tersimpan tetap bisa dibuka. Setiap `ISI_DISINI` dan domain `example.org` di panduan ini perlu diganti sebelum dipakai.
3. Gunakan tabel ini saat mengisi templat. **Wajib** mengikuti fitur yang Anda aktifkan. Variabel yang belum diperlukan boleh dibiarkan kosong.

| Variabel | Fungsi | Contoh format | Kapan diisi | Sumber |
|---|---|---|---|---|
| `DATA_SOURCE` | Memilih penyimpanan dokumen. | `mock` | Opsional, gunakan google untuk dokumen kampus. | Pilihan pengelola |
| `DATABASE_URL` | Menghubungkan akun, master, riwayat dan pengaturan ke MySQL. | `mysql://ISI_DISINI:ISI_DISINI@127.0.0.1:3306/simdak_fddbw` | Wajib untuk penyimpanan permanen. | Pengelola database |
| `SEED_DEFAULT_PASSWORD` | Menentukan kata sandi bersama bagi akun awal yang baru dibuat. | `ISI_DISINI` | Isi sebelum inisialisasi pertama, termasuk saat uji lokal. | Buat sendiri |
| `NEXTAUTH_URL` | Alamat dasar untuk login, pengalihan Google dan nama cookie. | `http://localhost:3000` | Wajib di produksi, gunakan alamat https resmi. | Alamat aplikasi |
| `NEXTAUTH_SECRET` | Menandatangani sesi masuk pengguna. | `ISI_DISINI` | Wajib di produksi, minimal 16 karakter. | Buat nilai acak |
| `SETTINGS_ENCRYPTION_KEY` | Mengenkripsi dan membuka kembali rahasia yang disimpan dari panel admin. | `ISI_DISINI` | Isi untuk produksi, simpan tetap dan cadangkan secara aman. | Buat nilai acak terpisah |
| `SESSION_SECRET` | Kunci cadangan untuk enkripsi jika SETTINGS_ENCRYPTION_KEY kosong. | `ISI_DISINI` | Opsional, kosongkan jika kunci enkripsi sudah terisi. | Pengelola server |
| `DEMO_MODE` | Mengaktifkan pengalih peran demonstrasi di server. | `false` | Opsional, gunakan false untuk operasional. | Pilihan pengelola |
| `NEXT_PUBLIC_DEMO_MODE` | Nilai false mematikan pengalih peran meskipun mode demo server aktif. | `false` | Opsional, gunakan false untuk operasional. | Pilihan pengelola |
| `MOCK_SEED_MODE` | Memilih isi awal simulasi dan mode bawaan skrip seed Sheets. | `empty` | Opsional, gunakan empty untuk mulai kosong atau demo untuk contoh. | Pilihan pengelola |
| `GOOGLE_DRIVE_AUTH_MODE` | Memilih otorisasi penyimpanan Google. | `oauth` | Pilih oauth atau service_account saat memakai Google. | Jenis Drive kampus |
| `DRIVE_ROOT_FOLDER_ID` | Menunjuk folder induk unggahan. | `ISI_DISINI` | Wajib untuk penyimpanan Google. | ID sesudah /folders/ pada alamat folder |
| `SHEETS_SPREADSHEET_ID` | Menunjuk spreadsheet metadata. | `ISI_DISINI` | Wajib untuk penyimpanan Google. | ID di antara /d/ dan /edit pada alamat spreadsheet |
| `GOOGLE_CLIENT_ID` | Mengenali aplikasi OAuth untuk Drive atau login Google. | `ISI_DISINI.apps.googleusercontent.com` | Wajib untuk Drive OAuth atau login Google. | Google Auth platform, Clients |
| `GOOGLE_CLIENT_SECRET` | Mengautentikasi aplikasi OAuth ke Google. | `ISI_DISINI` | Wajib untuk Drive OAuth atau login Google. | Rahasia klien web Google |
| `GOOGLE_OAUTH_REFRESH_TOKEN` | Memperbarui izin akses Drive dan Sheets atas nama pemilik. | `ISI_DISINI` | Wajib untuk penyimpanan OAuth. | Izin Google melalui pnpm google:auth |
| `GOOGLE_OWNER_EMAIL` | Menambahkan satu email sebagai Super Admin di tab Users saat seed Google. | `pengelola@example.org` | Opsional, khusus saat seed. | Email pengelola yang ditunjuk |
| `GOOGLE_SA_EMAIL` | Alamat akun layanan yang diberi akses ke Shared Drive dan spreadsheet. | `ISI_DISINI@ISI_DISINI.iam.gserviceaccount.com` | Wajib untuk service_account. | Kolom client_email dalam JSON kunci |
| `GOOGLE_SA_PRIVATE_KEY` | Kunci privat akun layanan dalam satu baris dengan pemisah literal \n. | `"ISI_DISINI"` | Wajib untuk service_account. | Kolom private_key dalam JSON kunci |
| `UPLOAD_MAX_MB` | Batas ukuran berkas untuk konfigurasi unggahan. | `25` | Opsional, bawaan 25 MB. | Kebijakan pengelola |
| `ALLOWED_EMAIL_DOMAIN` | Membatasi domain email untuk login Google. | `example.org` | Opsional, masukkan tanpa tanda @. | Domain kampus |
| `NEXT_PUBLIC_BRAND_LOGO_PATH` | Alamat gambar logo resmi yang disediakan kampus. | `/brand/logo.svg` | Opsional, kosong berarti memakai monogram. | Letakkan logo di public/brand/ |
| `NEXT_DIST_DIR` | Menentukan folder hasil build Next.js. | `.next` | Opsional, biasanya dikosongkan. | Pengelola server |
| `NODE_ENV` | Menandai lingkungan pengembangan atau produksi. | `production` | Dikelola otomatis oleh Next.js, biarkan kosong. | Perintah dev atau build/start |

4. Skrip perintah membaca variabel terminal lebih dahulu, kemudian `.env.local`, lalu `.env`. Nilai kosong pada file yang lebih diprioritaskan juga dapat menutupi nilai di file berikutnya. Setelah mengedit file, mulai ulang aplikasi. Nilai yang disimpan dari panel admin berlaku pada aplikasi dan mengungguli konfigurasi server untuk kolom terkait. Skrip terminal tetap membaca konfigurasi server. Samakan ID dan kredensial kedua tempat saat melakukan pemeliharaan.

## E. Pengaturan integrasi Google di halaman admin

1. Masuk sebagai Super Admin, buka **Pengaturan → Integrasi Google** atau akses [tab integrasi lokal](http://localhost:3000/pengaturan?tab=google). Cari panel **Pengaturan Integrasi Google Drive & Google Sheets**.
2. Periksa kolom berikut. Jika berasal dari `.env`, panel menandainya **Dari Pengaturan Server**. Untuk instalasi permanen pastikan MySQL sudah aktif sebelum menyimpan.

| Kolom di layar | Nilai yang dipakai |
|---|---|
| Sumber Data Aktif | Pilih **Google Drive & Google Sheets** untuk data kampus atau **Mock (Simulasi Lokal / Uji)** untuk simulasi. |
| Mode Autentikasi Google Drive | Pilih **OAuth 2.0 (Drive Pribadi / Kampus)** untuk token pemilik, atau **Service Account (Shared Drive)** untuk akun layanan. |
| ID Folder Akar Google Drive | ID folder di C.1, tanpa URL. |
| ID Spreadsheet Google Sheets | ID spreadsheet di C.1, tanpa URL. |
| Email Service Account | Nilai `client_email` dari C.7. |
| Private Key Service Account | Nilai `private_key` dari C.7. |
| OAuth Client ID | **Client ID** klien web di C.5. |
| OAuth Client Secret | **Client secret** klien web yang sama. |
| OAuth Refresh Token | Nilai `GOOGLE_OAUTH_REFRESH_TOKEN` hasil C.6. |
| Batas Ukuran Unggahan (MB) | Bilangan bulat 1–250 di panel. Nilai bawaan server 25. |
| Domain Email Diizinkan (Opsional) | Domain akun Google kampus tanpa `@`. Biarkan kosong untuk mengandalkan daftar akun aktif saja. |

3. Klik **Uji Koneksi Google** untuk menguji isian saat ini. Cocokkan nama spreadsheet dan folder yang dilaporkan, serta frasa **seluruh 10 tab siap** dan **izin unggah aktif**. Pemeriksaan ini membaca metadata dan izin folder. Untuk membuktikan akses tulis, lakukan unggahan uji pada langkah F.
4. Klik **Simpan Pengaturan**, muat ulang tab, lalu ulangi pengujian. Biarkan kolom rahasia kosong saat hanya mengubah kolom lain. Panel mempertahankan rahasia yang sudah tersimpan. Jaga `DATA_SOURCE=google` dan mode autentikasi yang sesuai juga di konfigurasi server untuk skrip pemeliharaan.

| Kendala | Cara mengatasinya |
|---|---|
| `redirect_uri_mismatch` | Cocokkan protokol, host, port dan path karakter demi karakter di C.5. Untuk otorisasi token pastikan terminal dan browser ada di komputer yang sama. |
| Akses ditolak, scope kurang atau 403 | Aktifkan kedua API pada proyek klien, tambahkan akun uji bila perlu, periksa izin folder dan spreadsheet. Untuk OAuth, ulangi C.6 dan setujui kedua izin. |
| `invalid_grant` atau token dicabut/kedaluwarsa | Jalankan lagi `pnpm google:auth --save`. Perbarui token di server dan pada panel bila sebelumnya disimpan di sana. Periksa status pengujian/publikasi klien Google. |
| File/folder tidak ditemukan atau izin tulis terbatas | Salin ulang kedua ID, cocokkan akun yang dipakai dan bagikan dengan izin tulis. Gunakan Shared Drive untuk unggahan akun layanan. |
| Nama tab belum lengkap | Pastikan skrip dan panel menunjuk spreadsheet yang sama. Jalankan `pnpm setup-sheets`, lalu uji ulang. |
| Login Google kembali ke halaman masuk | Cocokkan alamat callback, akun aktif di MySQL/tab Users, serta pembatas domain. Untuk memeriksa pengaturan, masuk dengan username Super Admin. |
| Login sandi gagal setelah seed | Periksa `DATABASE_URL` yang dipakai server dan skrip, lalu status akun. Mengganti `SEED_DEFAULT_PASSWORD` tidak mengganti sandi akun MySQL yang sudah dibuat. |
| Gagal menghubungi MySQL | Jalankan layanan database, periksa host/port dan izin pengguna database, lalu ulangi `pnpm db:seed` pada instalasi baru. |

## F. Verifikasi akhir

- [ ] Dari jendela privat, buka halaman utama dan lihat daftar program studi. Tampilan publik mengizinkan baca serta pratinjau. Pastikan dokumen yang akan dimasukkan memang boleh diakses melalui aplikasi.
- [ ] Masuk melalui `/login`, ubah kata sandi awal, lalu uji masuk kembali. Pada instalasi permanen, mulai ulang server dan pastikan perubahan akun tetap berlaku.
- [ ] Untuk data kampus, cocokkan database, nama folder Drive, nama spreadsheet, izin unggah dan kesiapan sepuluh tab. Periksa daftar akun pada **Akun Pengguna** dan tab Sheets **Users**.
- [ ] Dengan akun yang berwenang, buat kebutuhan dokumen dan unggah PDF uji tanpa data pribadi. Buka pratinjau, cocokkan berkas di Drive serta versi di Sheets. Periksa perubahan pada rekap dan riwayat admin.
- [ ] Pada server kampus, uji melalui domain HTTPS yang akan diberikan ke pengguna. Jika login Google diaktifkan, coba dengan satu akun kampus yang sudah terdaftar.
