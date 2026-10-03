# SmartPro

Aplikasi mobile first untuk katalog proposal dan pengajuan, dengan dashboard admin utama, admin user, revisi berkas, timeline, tiga tahap follow up, realisasi, serta PWA. Admin utama membuat proposal aktif, tutup, atau terjadwal; pengguna memilih proposal aktif saat membuat pengajuan. Berdasarkan `/home/mardommah/Downloads/Rencana Aplikasi yang Masuk.xlsx`.

## Stack

Bun, Svelte 5, Vite, Tailwind 4, Hono, Cloudflare Workers, D1, Cloudflare Images, R2, Wrangler. Browser mengubah foto iPhone HEIC/HEIF ke JPEG. Server memeriksa batas 5 MB, mengode ulang dan mengompres lewat Cloudflare Images, lalu menyimpan hasil privat di R2.

## Jalankan lokal

1. `make install`
2. Salin `.dev.vars.example` menjadi `.dev.vars`, lalu ganti `ADMIN_SETUP_KEY` dengan nilai acak panjang. File `.dev.vars` diabaikan Git. `.env.example` mendokumentasikan variabel yang dipakai Worker dan skrip admin; Wrangler lokal membaca `.dev.vars`, bukan mengandalkan `.env`.
3. `make db-local`
4. `make dev` lalu buka `http://localhost:5173`.
5. Di terminal lain, `make admin-init`. Email bawaan `admin@anggaran.local`; pilih kata sandi sendiri, minimal 8 karakter berisi huruf, angka, dan simbol. Isi `ADMIN_SETUP_KEY` yang sama. Endpoint setup hanya bekerja saat tabel pengguna kosong.
6. Masuk sebagai admin utama, buat katalog di menu Proposal dan akun admin user di menu Pengguna. Ganti kata sandi admin dengan `make admin-password`; perintah meminta sandi lama dan baru tanpa menampilkan input. Semua sesi akun itu dicabut.

Jalankan `make test` untuk unit test dan integrasi API, serta `make check` untuk pemeriksaan tipe dan build. Setelah migrasi berubah, terapkan migrasi baru pada database lokal yang sesuai sebelum mencoba login.

`APP_URL` dapat menunjuk endpoint Worker atau Pages saat menjalankan `make admin-init`, `make admin-password`, atau `make admin-email`. Untuk mengganti email login admin produksi, jalankan `APP_URL=https://my-proposal-dob.pages.dev make admin-email`; masukkan email saat ini, kata sandi, lalu email baru. Semua sesi admin dicabut setelah perubahan. Simpan setup key produksi sebagai Wrangler secret, jangan di repositori. Jangan jalankan setup pada URL yang tidak tepercaya.

Jangan beri awalan `VITE_` pada kredensial: variabel berawalan itu dapat masuk ke bundle frontend. D1, R2, dan Images memakai binding di `wrangler.jsonc`, tanpa kata sandi atau token API di `.env`.

## Cloudflare

Alamat Pages: <https://my-proposal-dob.pages.dev>. Cloudflare menambahkan akhiran `-dob` saat proyek `my-proposal` dibuat; alamat `my-proposal.pages.dev` tidak tersedia. Pages menyajikan frontend dan meneruskan `/api/*` lewat service binding ke Worker `anggaran-dashboard`, yang mengakses D1, R2, dan Images. Deploy Worker dan Pages sekaligus dengan `make deploy-all CLOUDFLARE_ENV=production`. Deploy ulang Pages saja dengan `bun run deploy:pages`; deploy API saja dengan `make deploy CLOUDFLARE_ENV=production`. Migrasi D1 tetap dijalankan terpisah dengan `make db-remote CLOUDFLARE_ENV=production` saat ada migrasi baru. Ikuti [panduan production](docs/PRODUCTION.md) untuk menyiapkan ulang resource dan admin pada akun atau lingkungan lain.

## Dokumen

- [Rencana aplikasi](docs/RENCANA-APLIKASI.md)
- [Arsitektur](docs/ARSITEKTUR.md)
- [Audit keamanan](docs/AUDIT-KEAMANAN.md)
- [Panduan production](docs/PRODUCTION.md)

## Batas MVP

Rancangan bisnis masih perlu kepastian apakah pengajuan anggaran internal dan proposal sumbangan merupakan alur yang sama. Implementasi memakai satu record pengajuan. Dukungan HEIC/HEIF bergantung pada kemampuan decoding browser/perangkat; aplikasi menampilkan kesalahan bila konversi gagal. Uji pada Safari iOS nyata diperlukan sebelum produksi.

# deploy production
make deploy-all CLOUDFLARE_ENV=production