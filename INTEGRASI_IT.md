# Integrasi IT — Sistem Request Pengiriman Printhink

Dokumen ini untuk Tim IT Printhink. Tujuannya: aplikasi langsung memakai data NS asli Printhink hanya dengan mengisi environment variable, tanpa mengubah kode UI.

## Langkah Cepat (5 menit)

1. Buka project di Vercel → **Settings → Environment Variables** (atau isi file `.env` jika dijalankan di server sendiri).
2. Isi:
   - `PRINTHINK_NS_API_URL` = URL endpoint NS Printhink, contoh `https://sistem.printhink.id/api/sales/ns`
   - `PRINTHINK_NS_API_TOKEN` = token/API key jika endpoint membutuhkan autentikasi (opsional)
   - `PRINTHINK_NS_API_HEADER` = nama header token jika bukan `Authorization` (opsional)
3. **Redeploy** aplikasi (environment variable baru berlaku setelah deploy ulang).
4. Selesai. UI Sales langsung menampilkan dan mencari NS dari data asli Printhink.

Tanpa `PRINTHINK_NS_API_URL`, atau jika endpoint tidak bisa diakses, aplikasi tetap berjalan memakai daftar NS bawaan dan menandai `nsSource: "default-fallback"`.

## Format JSON Endpoint NS yang Didukung

Endpoint cukup mengembalikan JSON. Kedua bentuk berikut didukung:

Array langsung:

```json
[
  { "no_ns": "NS152799", "customer": "tom", "produk": "lembbaran nails", "qty": 1000, "sales": "Devi Utami", "status": "Proses" },
  { "no_ns": "NS152798", "customer": "N ardianto", "produk": "NON PE-075 Catering Box Two Pieces 18x18 Tutup 7,5 cm (IV 300)", "qty": 1000, "sales": "Deva Utami", "status": "Proses Pengemasan" }
]
```

Dibungkus objek:

```json
{
  "data": [
    { "nomor_ns": "NS152795", "nama_customer": "Dr Tyas", "nama_produk": "Lunch Box L Custom Bahan - Full Laminasi Dalam", "jumlah": 1000, "nama_sales": "Aqila Zahra", "status": "Proses Pengemasan" }
  ]
}
```

Pembungkus yang dikenali: `data`, `items`, `ns`, `results`, `rows`.

Nama field yang dikenali (huruf besar/kecil tidak berpengaruh):

| Data | Nama field yang diterima |
|---|---|
| Nomor NS | `no_ns`, `nomor_ns`, `noNs`, `ns`, `nomorNS`, `kode_ns`, `no` |
| Customer | `customer`, `nama_customer`, `customer_name`, `pelanggan` |
| Produk | `produk`, `nama_produk`, `item`, `product`, `nama_item`, `model` |
| Qty | `qty`, `jumlah`, `total_qty`, `qty_spk`, `qtySpk`, `jumlah_pesanan` |
| Sales | `sales`, `nama_sales`, `sales_name` |
| Status | `status`, `status_ns`, `statusNs` |

Aturan otomatis:
- Spasi pada Nomor NS dibuang dan kode diubah ke huruf besar.
- Kode NS sample yang mengandung **SM** (contoh `NS152795SM01`) otomatis **tidak ditampilkan** dan tidak bisa diajukan.
- Baris dengan status mengandung `CANCEL` / `BATAL` tidak ditampilkan.
- Nomor NS memakai format Printhink tanpa strip, contoh `NS152799`.
- Daftar NS di-cache di memori server selama 30 detik (`PRINTHINK_NS_CACHE_TTL_MS`).

## Cara Test Endpoint NS

```bash
curl -s https://printhink-request-pengiriman.vercel.app/api/ns
```

Hasil yang diharapkan setelah tersambung:

```json
{ "ns": [ { "noNs": "NS152799", "customer": "tom", "produk": "lembbaran nails", "qtySpk": 1000 } ], "nsSource": "printhink-api", "count": 1 }
```

- `nsSource: "printhink-api"` → data NS asli Printhink berhasil diambil.
- `nsSource: "default-fallback"` → memakai daftar bawaan; lihat `nsSourceDetail` untuk penyebabnya (URL belum diisi atau endpoint gagal diakses).

## Menyambungkan Penyimpanan / Database Printhink

Saat ini data request disimpan di **Vercel Blob** (env `BLOB_READ_WRITE_TOKEN`).

Jika ingin memakai database/API internal Printhink (MySQL, PostgreSQL, API Laravel), cukup ganti isi **satu file: `api/storage.ts`**. File lain tidak perlu diubah. Implementasi baru harus menyediakan:

- `loadState(): Promise<Stored | null>` — state terakhir, atau `null` jika belum ada data.
- `saveState(next, previous): Promise<void>` — simpan `next`; jika `previous` tidak null, hanya boleh berhasil bila state belum diubah penulis lain. Jika bentrok, lempar error dengan pesan mengandung `conflict`, `exist`, atau `precondition` (akan dicoba ulang otomatis).
- `pruneOldVersions(): Promise<void>` — opsional, boleh kosong.

```ts
interface Stored {
  data: Data;        // { ns: NS[]; reqs: Request[]; nextReq: number }
  updatedAt: string; // ISO timestamp
  version: number;   // naik 1 setiap perubahan
}
```

### Kontrak API

**`GET /api/requests`** → `{ requests, ns, nextReq, updatedAt, version, nsSource, nsSourceDetail }` (header `Cache-Control: no-store`).

**`GET /api/ns`** → `{ ns, nsSource, nsSourceDetail, fetchedAt, count }`.

**`POST /api/requests`** dengan body JSON berisi `action`:

| action | Body | Keterangan |
|---|---|---|
| `create` | `{ action: "create", lines: [{ noNs, qty, parsialKe? }], metode, ekspedisi?, bayar?, alamat?, isUrgent?, urgentNote?, subsidi?, nominalSubsidi? }` | Sales mengajukan request. `metode`: `Driver Kantor`, `Pick Up`, `Ekspedisi`, `Lalamove`. Kode SM ditolak. |
| `approve` | `{ action: "approve", noReq, noSj }` | Finance approve dan mengisi Nomor SJ (wajib, tidak boleh duplikat). |
| `ship` | `{ action: "ship", noReq }` | Admin Out menandai terkirim (hanya jika sudah di-approve Finance). |
| `delete` | `{ action: "delete", requestId }` | Menghapus request. |

Respons POST sukses: `{ ok: true, action, requests, ns, nextReq, updatedAt, version, ... }`. Jika validasi gagal: HTTP 400/404/409 dengan `{ error: "pesan" }`.

## Environment Variable

Lihat `.env.example` untuk daftar lengkap.
