# Menyiapkan lingkungan production

Production memakai konfigurasi utama `wrangler.jsonc`. Nilai `CLOUDFLARE_ENV=production` pada Makefile adalah pengaman perintah deploy, **bukan** environment Wrangler bernama `production`. Jangan membuat `.env.production` berisi rahasia: Worker production membaca secret Cloudflare dan binding.

## Persiapan akun dan resource

Jalankan dari direktori proyek setelah `make install`:

```sh
./node_modules/.bin/wrangler login
./node_modules/.bin/wrangler whoami
./node_modules/.bin/wrangler d1 create anggaran-dashboard
./node_modules/.bin/wrangler r2 bucket create anggaran-uploads
```

Salin `database_id` hasil pembuatan D1 ke `wrangler.jsonc`, mengganti `REPLACE_WITH_D1_DATABASE_ID`. Pastikan nama bucket R2 sama dengan binding `UPLOADS`. Aktifkan akses Cloudflare Images pada akun yang sama agar binding `IMAGES` dapat memproses gambar. Resource harus berada pada akun yang dipilih Wrangler.

## Migrasi dan deploy

```sh
make test
make check
make db-remote CLOUDFLARE_ENV=production
make deploy-dry-run
make deploy CLOUDFLARE_ENV=production
```

`db-remote` mengubah database production. Pastikan ID D1 benar sebelum menjalankannya. Dry run hanya memeriksa paket Worker dan binding yang dideklarasikan; tidak membuktikan akses ke resource nyata.

## Secret dan admin pertama

Setelah Worker pertama kali terpasang, simpan setup key lewat prompt interaktif Wrangler:

```sh
./node_modules/.bin/wrangler secret put ADMIN_SETUP_KEY
```

Masukkan nilai acak panjang pada prompt; jangan taruh nilai di argumen shell, repo, atau `.env`. Perintah `secret put` menerbitkan versi Worker baru. Siapkan admin pertama dengan URL Worker production:

```sh
APP_URL=https://alamat-worker-anda make admin-init
```

Skrip meminta email (default `admin@anggaran.local`), kata sandi pilihan Anda, dan setup key secara tersembunyi. Kata sandi minimal 8 karakter berisi huruf, angka, serta simbol. Setelah admin ada, endpoint setup menolak pembuatan admin tambahan. Untuk mengganti kata sandi nanti:

```sh
APP_URL=https://alamat-worker-anda make admin-password
```

Sebelum membuka aplikasi untuk pengguna nyata, ikuti temuan pada [audit keamanan](AUDIT-KEAMANAN.md), terutama WAF/rate limiting edge, backup D1/R2, dan pengujian gambar iOS asli.
