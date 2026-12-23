# Prototipe Sistem Request Pengiriman — Printhink

Aplikasi ini adalah prototipe sistem Request Pengiriman untuk Printhink. Prototipe mencakup alur Sales, Finance, dan Admin untuk membuat permintaan pengiriman, menandai status, dan mencatat surat jalan.

Situs yang sudah di-deploy: [https://printhink-request-pengiriman.vercel.app](https://printhink-request-pengiriman.vercel.app)

## Menjalankan secara lokal

```bash
npm install
npm run dev
```

Untuk membangun versi produksi:

```bash
npm run build
```

## Penyimpanan data dan sinkronisasi

Data request disimpan bersama di Vercel Blob melalui API `/api/requests`. Perubahan dari pengguna atau perangkat lain muncul otomatis dalam beberapa detik.

Di Vercel, hubungkan Blob store ke project ini agar environment variable `BLOB_READ_WRITE_TOKEN` tersedia. Tanpa token itu, API tidak bisa membaca atau menulis data bersama.
