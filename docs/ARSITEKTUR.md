# Arsitektur dan operasi

## Komponen

Browser menjalankan SPA Svelte/Vite/Tailwind. Worker menyajikan aset statis dan API Hono `/api/*`. API mengelola sesi, otorisasi, validasi, perubahan status, dan query dashboard. D1 menyimpan record serta audit. Cloudflare Images binding mengode ulang gambar; R2 menyimpan hasil privat. Worker memeriksa izin pada setiap akses dan menyajikannya melalui `/api/attachments/:id`. Format non-gambar belum diimplementasikan. Tidak memakai KV untuk status pengajuan karena keputusan harus konsisten.

## Progressive Web App (PWA)

- Sediakan web app manifest berisi nama aplikasi, ikon 192/512 px, `start_url`, `display: standalone`, dan warna tema. Layani aplikasi melalui HTTPS agar dapat dipasang di Android, desktop, dan iOS yang mendukung penambahan ke layar utama.
- Gunakan service worker untuk menyimpan shell aplikasi dan aset build berversi. Setelah deploy, versi cache lama dibersihkan. Tampilkan halaman atau pesan offline saat jaringan tidak tersedia.
- Jangan cache respons `/api/*`, halaman berisi data pengajuan, lampiran privat, atau token upload di Cache Storage. Data sensitif tetap di server; keluar akun membersihkan state aplikasi di browser. Saat offline, pengguna hanya dapat membuka shell dan pesan koneksi; pengajuan, keputusan, revisi, serta upload membutuhkan koneksi.
- Tampilkan status koneksi dan kesalahan upload dengan jelas. Saat koneksi pulih, pengguna mengirim ulang secara sadar; transisi status memakai pemeriksaan versi dan realisasi dibatasi satu catatan per pengajuan. Jangan menjanjikan sinkronisasi otomatis di latar belakang karena dukungan browser iOS tidak seragam.
- Uji pemasangan, pembaruan service worker, sesi kedaluwarsa, logout, dan perilaku offline pada Chrome Android serta Safari iOS. Uji aksesibilitas navigasi dan pesan status tanpa bergantung pada ikon saja.

## Data inti

| Tabel | Kolom penting |
| --- | --- |
| `users` | id, email unik, password_hash, role, active, created_at |
| `sessions` | id, user_id, token_hash, expires_at, revoked_at |
| `entities` | id, name, type, address, pic_phone, target_year, created_at |
| `proposals` | id, name, description, status, starts_on, ends_on, created_at, updated_at |
| `applications` | id, entity_id, proposal_id, owner_user_id, proposal_received_at, officer_user_id, status, revision_no, version, created_at, updated_at |
| `follow_ups` | id, application_id, stage (1–3), occurred_at, note, actor_user_id |
| `decisions` | id, application_id, revision_no, decision, reason, actor_user_id, created_at |
| `attachments` | id, application_id, revision_no, purpose, object_key, mime_type, byte_size, uploaded_by, created_at |
| `realizations` | id, application_id, amount_idr, occurred_at, confirmed_by, created_at |
| `events` | id, application_id, actor_user_id, kind, from_status, to_status, revision_no, note, created_at |

`entities` menyimpan daftar target, termasuk yang belum menerima proposal. `proposals` adalah katalog yang dikelola admin utama. Status `scheduled` aktif otomatis dari `starts_on` sampai `ends_on` menurut zona Asia/Makassar, termasuk kedua tanggalnya. Proposal tutup atau belum buka tidak dapat dipilih untuk pengajuan baru; draf lama tetap tersimpan. `applications.proposal_id` boleh kosong untuk data lama. Indeks: `applications(owner_user_id,status)`, `applications(entity_id,proposal_received_at)`, `applications(proposal_id)`, `events(application_id,created_at)`, `follow_ups(application_id,stage)`.

## API awal

`POST /api/login`, `POST /api/logout`, `GET /api/me`; `GET/POST /api/applications`, `GET/PATCH /api/applications/:id`, `POST /api/applications/:id/submit`, `POST /api/applications/:id/decision`, `POST /api/applications/:id/resubmit`, `GET /api/applications/:id/timeline`; `POST /api/applications/:id/attachments`; `GET/POST /api/applications/:id/follow-ups`; `POST /api/applications/:id/realizations`; `GET /api/dashboard`.

Keputusan dan kirim ulang dijalankan atomik: cek peran, kepemilikan, status, dan `version`; tulis perubahan, keputusan, serta event pada satu batch D1. Respons `409` untuk versi lama. Realisasi dibatasi satu catatan per pengajuan agar retry tidak menggandakan nominal.

## Gambar dan dokumen

1. Browser mengecilkan sisi terpanjang menjadi maksimal 2.200 piksel dan mengodekan JPEG dengan kualitas yang diturunkan sampai berkas hasil maksimal **5 MB (5.000.000 byte)**. Safari iOS dapat mengonversi HEIC/HEIF bila perangkat mendukung decoding. Bila tidak, pengguna mendapat pesan kesalahan.
2. API memeriksa izin, status pengajuan, ukuran sumber 5 MB, serta signature JPEG/PNG/WebP. Cloudflare Images binding membaca dan mengode ulang ke JPEG. Server mencoba beberapa ukuran/kualitas hingga hasil maksimal 5 MB; bila gagal, unggahan ditolak. Hasil disimpan privat dalam R2, lalu metadata di D1. Bila penyimpanan metadata gagal, objek R2 yang baru dihapus. Lampiran revisi terdahulu tetap ada.
3. API menyajikan gambar hanya setelah memeriksa sesi dan akses ke pengajuan. Bukti realisasi diunggah admin utama setelah status disetujui.
4. Foto sumber yang sangat besar masih bergantung pada kemampuan memori browser untuk konversi awal. Uji foto iOS nyata dan batas layanan Images sebelum produksi. PDF/dokumen lain belum diterima.

## Keamanan dan mutu

- Hash kata sandi dengan algoritma kuat yang didukung runtime; sesi memakai cookie `HttpOnly`, `Secure`, `SameSite=Lax`, token acak, masa berlaku terbatas. Lindungi operasi mutasi dari CSRF bila memakai cookie.
- Semua endpoint memeriksa peran, kepemilikan record, dan status. Rate limit login dan unggahan. Jangan percaya nama berkas atau MIME dari browser.
- Audit append-only di aplikasi; backup dan uji restore D1/metadata serta kebijakan retensi file harus disiapkan sebelum produksi.
- Uji transisi status, konflik versi, akses lintas pengguna, retry, pembagian nol pada dashboard, serta JPEG/PNG/WebP/HEIC iOS. Gunakan migrasi dan lingkungan staging sebelum data produksi.

## Konvensi pengembangan

Struktur: `src/` frontend, `worker/` API, `migrations/` D1, `wrangler.jsonc`, `package.json`, `vite.config.ts`, manifest, ikon, dan service worker PWA. Vite membangun SPA ke `dist/`; Wrangler menjalankan Hono Worker dan menyajikan Static Assets. `make dev` menjalankan Vite/Worker lokal dengan binding D1 lokal. `make deploy-dry-run` memeriksa paket sebelum deploy. Nama resource, account, domain, dan rahasia ditetapkan saat proyek dibuat; rahasia jangan disimpan di Git.

Sumber: [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/), [Cloudflare D1](https://developers.cloudflare.com/d1/), [Cloudflare Images binding](https://developers.cloudflare.com/images/optimization/binding/), [Cloudflare R2](https://developers.cloudflare.com/r2/), [Wrangler local development](https://developers.cloudflare.com/workers/local-development/).
