# Sistem Request Pengiriman — Printhink

Prototipe alur request pengiriman: **Sales → Finance → Admin Out**, dengan data bersama dan sinkronisasi otomatis antar pengguna.

- Live: https://printhink-request-pengiriman.vercel.app
- Stack: Vite + React (frontend), Vercel Serverless Functions (`api/`), penyimpanan Vercel Blob.

## Menjalankan lokal

```bash
npm install
npm run build
```

## Untuk Tim IT

Panduan menyambungkan data NS asli Printhink dan penyimpanan/database internal ada di **[INTEGRASI_IT.md](./INTEGRASI_IT.md)**. Cukup isi `PRINTHINK_NS_API_URL` (dan `PRINTHINK_NS_API_TOKEN` bila perlu), lalu redeploy.

Daftar environment variable: [.env.example](./.env.example).
