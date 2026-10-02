# Rencana produk

## 1. Executive Summary

**Masalah.** Spreadsheet memisahkan identitas perusahaan, bukti proposal, tiga follow up, serta realisasi dalam satu baris. Status keputusan, revisi berkas, dan jejak tindakan belum tercatat jelas.

**Solusi.** Aplikasi web dengan akun admin utama dan admin user, pencatatan proposal/pengajuan, keputusan beralasan, revisi berkas berversi, timeline, serta dashboard berbasis data yang sama.

**Kriteria keberhasilan MVP.** (1) Setiap perubahan status memiliki aktor, waktu, dan alasan yang dapat dilihat; (2) revisi tidak menghapus berkas lama; (3) angka dashboard sama dengan hasil query daftar pada filter yang sama; (4) hanya peran berwenang dapat memutuskan; (5) unggahan gambar yang diterima menghasilkan versi tampilan terkompresi.

## 2. User Experience & Functionality

### Persona dan akses

| Peran | Hak utama |
| --- | --- |
| Admin utama | Kelola akun/peran, lihat seluruh data dan dashboard, putuskan pengajuan, catat realisasi, lihat audit. |
| Admin user | Masuk, buat dan kirim pengajuan/proposal, unggah bukti, lihat timeline miliknya, kirim revisi. |

Semua operasi dibatasi server. Dashboard admin user hanya menampilkan data miliknya. Akun dinonaktifkan tanpa menghapus riwayat.

### Alur pengajuan dan revisi

1. Admin user menyimpan draf; sistem memvalidasi identitas, tanggal, nilai, dan lampiran wajib saat dikirim.
2. Kirim mengubah `draft` menjadi `submitted`; sistem mencatat peristiwa timeline.
3. Admin utama memilih `approved`, `rejected`, atau `revision_requested`. Keputusan menyimpan catatan; alasan wajib untuk penolakan/revisi.
4. Pada `revision_requested`, admin user melihat catatan, mengunggah berkas pengganti, lalu mengirim ulang. Status menjadi `submitted` dengan nomor revisi bertambah.
5. Riwayat keputusan dan lampiran versi lama tetap terbaca oleh pihak berwenang. Keputusan setelah revisi berlaku untuk versi pengajuan terbaru.

Status valid: `draft`, `submitted`, `revision_requested`, `approved`, `rejected`. `approved` dan `rejected` final; pembukaan ulang kelak membutuhkan tindakan eksplisit dan audit. Transisi ditolak bila status saat ini sudah berubah sejak halaman dibuka.

### Proposal eksternal sesuai spreadsheet

Satu record memuat nama perusahaan/instansi/individu, alamat, nomor PIC, tanggal proposal masuk, foto bukti, petugas pengaju proposal, hingga tiga catatan follow up bertanggal, nominal realisasi sumbangan, dan bukti realisasi. Follow up disimpan sebagai catatan berurutan dengan nomor 1–3 agar waktu, petugas, dan keterangannya terjaga. Bukti realisasi dapat berupa gambar atau dokumen sesuai kebijakan format yang akan disepakati. Nominal memakai satuan rupiah bulat non-negatif.

### Dashboard admin utama

- Jumlah sumbangan terkumpul: total nominal realisasi yang telah dikonfirmasi.
- Daftar perusahaan penyumbang: entitas dengan realisasi terkonfirmasi lebih dari nol.
- Daftar perusahaan proposal sudah masuk: entitas dengan tanggal proposal masuk.
- Daftar perusahaan proposal belum masuk: hanya dapat dihitung dari daftar target entitas yang didaftarkan sebelumnya; tanpa daftar target, tampilkan `Data target belum tersedia`.
- Daftar follow up 1, 2, 3: entitas yang memiliki catatan tahap tersebut.
- Persentase penyumbang terhadap proposal masuk dan persentase tiap tahap follow up terhadap proposal masuk: jumlah entitas unik di pembilang / jumlah entitas unik dengan proposal masuk × 100. Jika penyebut nol, tampilkan `—`.
- Semua kartu dan daftar berbagi filter periode dan status; periode ditentukan dari tanggal proposal masuk kecuali metrik realisasi yang menggunakan tanggal realisasi. Definisi ini harus terlihat pada UI.

### Cerita pengguna dan penerimaan

| Cerita | Syarat selesai |
| --- | --- |
| Sebagai admin user, saya mengajukan proposal agar bisa ditinjau. | Validasi server berjalan; draf dapat diedit; kirim menghasilkan nomor dan timestamp. |
| Sebagai admin utama, saya memutuskan pengajuan agar pemohon tahu hasilnya. | Hanya admin utama; keputusan dan alasan tersimpan; timeline bertambah satu kali. |
| Sebagai admin user, saya memperbaiki berkas agar pengajuan dapat ditinjau ulang. | Hanya status revisi; versi lama tetap ada; kirim ulang menambah revisi. |
| Sebagai admin utama, saya melihat follow up dan sumbangan. | Daftar dan persentase konsisten dengan filter; tidak ada pembagian nol. |
| Sebagai petugas berwenang, saya mengunggah foto dari iPhone. | JPEG/PNG/WebP dan HEIC/HEIF yang valid diterima melalui alur konversi; ukuran gambar terkirim maksimum 5 MB; pratinjau tampil; kegagalan konversi/kompresi memberi pesan dan tidak membuat record palsu. |

### Di luar MVP

Pembayaran otomatis, OCR, notifikasi eksternal, persetujuan bertingkat, dan impor massal spreadsheet. Impor dapat ditambah setelah aturan deduplikasi serta kualitas data disepakati.

## 3. Technical Specifications

Lihat [ARSITEKTUR.md](ARSITEKTUR.md). Frontend Svelte + Vite + Tailwind sebagai PWA yang dapat dipasang; API Hono pada Cloudflare Workers; Bun untuk dependency dan skrip; Wrangler untuk runtime dan deploy; D1 untuk data; Cloudflare Images untuk pengodean ulang dan kompresi di server; R2 untuk hasil gambar privat. Saat offline, hanya shell aplikasi tersedia; tindakan dan data privat memerlukan koneksi.

## 4. Risks & Roadmap

| Tahap | Hasil |
| --- | --- |
| Fondasi | Proyek, lingkungan, migrasi D1, login, peran, audit dasar. |
| MVP | Pengajuan dan revisi, lampiran, timeline, proposal eksternal, follow up, realisasi, dashboard. |
| Setelah MVP | Impor spreadsheet, pemberitahuan, ekspor, laporan mendalam. |

Risiko utama: dua makna pengajuan belum diputuskan; ukuran gambar tidak bisa tanpa batas; HEIC/HEIF perlu konversi yang diuji pada berkas iOS asli; angka `proposal belum masuk` perlu daftar target; dokumen non-gambar belum didukung oleh alur upload saat ini.

## 5. Keputusan yang masih diperlukan

1. Apakah aplikasi utama mengelola permintaan anggaran internal, proposal sumbangan eksternal seperti spreadsheet, atau keduanya?
2. Apakah admin utama satu-satunya pengambil keputusan? Siapa mencatat follow up serta realisasi?
3. Jika ada anggaran internal, apa entitas pemilik, mata anggaran, nilai pengajuan, pagu, dan aturan persetujuannya?
4. Jenis dokumen wajib, batas unggahan, masa simpan, akses bukti, dan kebutuhan ekspor laporan.
