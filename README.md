# Prototipe Sistem Request Pengiriman — Printhink

Aplikasi ini adalah prototipe sistem Request Pengiriman untuk Printhink. Prototipe mencakup alur Sales, Finance, dan Admin untuk membuat permintaan pengiriman, menandai status, dan mencatat surat jalan.

Situs yang sudah di-deploy: [https://printhink-request-pengiriman.vercel.app](https://printhink-request-pengiriman.vercel.app)

## Menjalankan secara lokal

Gunakan Node.js 24 dan PostgreSQL. Simpan konfigurasi lokal di `.env.local` yang diabaikan Git.

```dotenv
DATABASE_URL=postgresql://pt_request_pengiriman:PASSWORD@127.0.0.1:5432/pt_request_pengiriman
HOST=127.0.0.1
PORT=5173
```

```bash
npm ci
npm run build
# Jika ada data lama, jalankan sekali sebelum start pertama
# npm run import:state -- .data/state.json
npm start
```

Buka [http://localhost:5173](http://localhost:5173). Untuk iframe gunakan `npm start`. Untuk pengembangan langsung di Vite, hentikan server tersebut lalu jalankan `npm run dev`. Keduanya memakai PostgreSQL, tabel `request_pengiriman_versions` (JSONB).

Impor menerima satu berkas versi lengkap `{ data: { ns, reqs, nextReq }, updatedAt, version }` ke tabel kosong. Tanpa impor, GET pertama menyiapkan data simulasi. Lihat [panduan deploy VPS](deploy/README.md) untuk rilis Docker dari branch `live` dan konfigurasi iframe Sistem Printhink.

## Penyimpanan data dan sinkronisasi

Endpoint Vercel lama memakai Vercel Blob melalui API `/api/requests` dan tidak tersinkron dengan VPS. Perubahan pada server yang sama muncul otomatis dalam beberapa detik.

Di Vercel, hubungkan Blob store ke project ini agar environment variable `BLOB_READ_WRITE_TOKEN` tersedia. Tanpa token itu, API tidak bisa membaca atau menulis data bersama.
