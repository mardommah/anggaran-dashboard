# Audit keamanan awal

Tanggal: 2026-10-02. Ruang lingkup: kode MVP lokal, bukan pentest produksi.

## Kontrol tersedia

- Kata sandi PBKDF2-SHA256 dengan salt acak dan 310.000 iterasi. Minimal 8 karakter: huruf, angka, simbol. Skrip admin meminta input tersembunyi, tidak memakai kata sandi bawaan.
- Sesi acak 256 bit, token disimpan sebagai hash di D1, cookie `HttpOnly`, `Secure`, `SameSite=Lax`. Ganti kata sandi mencabut seluruh sesi pengguna.
- API memeriksa sesi; keputusan, follow up, realisasi, daftar pengguna, dan dashboard dibatasi admin utama. Admin user hanya melihat pengajuan miliknya. Upload dan unduh lampiran mengikuti akses pengajuan.
- Mutasi memeriksa header `Origin`; unggahan memeriksa ukuran 5 MB dan signature JPEG/PNG/WebP, lalu Cloudflare Images mengode ulang hasil sebelum masuk R2 privat.
- Login dibatasi 20 percobaan/menit per IP, setup 5/menit per IP, dan unggahan 30/menit per pengguna. Kunci limit dihash di D1; data lebih dari 24 jam dibersihkan.
- Transisi status memakai versi optimistis; status, event, dan keputusan ditulis dalam D1 batch. Berkas revisi lama tetap tersimpan.

## Temuan dan pekerjaan sebelum produksi

| Prioritas | Temuan | Tindakan |
| --- | --- | --- |
| Sedang | Batas API memakai D1. Serangan terdistribusi tetap dapat membebani Worker/D1. | Tambah Cloudflare WAF/rate limiting di edge sebelum publik. |
| Sedang | Batas input piksel dan perilaku file rusak bergantung pada limit Cloudflare Images; belum diuji dengan foto iOS nyata. | Uji file besar/rusak dan perangkat nyata terhadap limit Images sebelum produksi. |
| Sedang | Bukti realisasi gambar tersedia, tetapi belum ada alur koreksi nominal setelah dicatat. | Tetapkan prosedur pembatalan dan koreksi dengan audit sebelum proses keuangan nyata. |
| Sedang | Setup key harus dikelola sebagai secret; endpoint setup tetap tersedia setelah admin dibuat, tetapi menolak bila pengguna sudah ada. | Hapus secret setelah bootstrap atau batasi endpoint lewat konfigurasi produksi. |
| Sedang | Realisasi dibatasi satu catatan per pengajuan sesuai spreadsheet; retry mendapat konflik. | Jika pembayaran bertahap dibutuhkan, tambah idempotency key dan model multi pembayaran. |
| Sedang | PWA shell disimpan offline. | Audit cache browser di perangkat bersama; API dan lampiran tetap `no-store`. |
| Sedang | Backup dan pemulihan D1/R2 belum diuji. | Tetapkan retensi, backup, dan uji restore sebelum produksi. |

Pengujian yang sudah dijalankan: unit test validasi, integrasi API dengan SQLite/R2 tiruan, pemeriksaan tipe, build frontend, dan Wrangler `deploy --dry-run`. Runtime Worker lokal serta resource Cloudflare nyata belum teruji di sandbox ini.
