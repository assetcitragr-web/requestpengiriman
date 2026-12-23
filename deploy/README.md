# Deploy Request Pengiriman di VPS Printhink

Gunakan branch **live**. Build di Windows dan push image bertag ke registry. VPS menjalankan image dengan Docker Compose. Untuk pembaruan rutin langsung ke [langkah 5](#5-update-dan-rollback).

| Komponen | Nilai |
| --- | --- |
| Folder VPS | `/home/sistem/requestpengiriman` |
| Image | `docker.printhink.id/printhink-requestpengiriman:TAG` |
| Service | `backend`, termasuk UI dan API, Node.js 24 |
| Port | `127.0.0.1:5173` → `3001` dalam container |
| PostgreSQL 16 di host | `host.docker.internal:6432`, database `printhink_requestpengiriman`, role `app_requestpengiriman` |
| Website Sistem | `GUDANG_REQUEST_ORIGIN=http://127.0.0.1:5173` (default) |

Hanya Sistem Printhink yang memerlukan domain dan HTTPS. Aplikasi ini tidak memakai GCS, folder upload, token Vercel atau data bisnis Sistem. Jangan buka port aplikasi ke internet. API lokal mempercayai proxy Sistem untuk autentikasi.

## 1. Build dan push dari Windows

Siapkan Docker Desktop dengan Linux containers. Jalankan di PowerShell dari repo bersih. Contoh tag harus diganti dengan tag unik setiap rilis. Pilih `-Platform linux/arm64` jika VPS memakai arsitektur ARM64. Untuk uji lokal tambahkan `-LocalOnly` agar image hanya dimuat ke Docker Desktop.

```powershell
Set-Location "$HOME\Desktop\requestpengiriman"
git switch live
git pull --ff-only origin live
git status -sb
docker login docker.printhink.id
.\deploy\publish.ps1 -Tag 2026.12.23-1
```

[publish.ps1](publish.ps1) menjalankan `docker buildx build --platform linux/amd64 --push` dengan tag dan SHA commit. Push Git dan push image merupakan dua tahap terpisah. Berhenti jika terjadi kesalahan.

## 2. Instalasi pertama

Gunakan Docker Compose v2 yang mendukung `!reset` dan `--wait` (diuji dengan 2.40.3). Siapkan Bash, Python 3, flock, curl dan akses sudo. Dari Windows, unggah berkas konfigurasi berikut setelah image berhasil diterbitkan.

```powershell
$Vps = 'sistem@IP_VPS'
$Tujuan = '/home/sistem/requestpengiriman'
ssh $Vps "mkdir -p $Tujuan/deploy && chmod 700 $Tujuan"
scp compose.yaml .env.vps.example "${Vps}:$Tujuan/"
scp deploy/compose.registry.yaml deploy/release.sh deploy/README.md "${Vps}:$Tujuan/deploy/"
ssh $Vps
```

Di VPS sesuaikan RELEASE dengan tag dari langkah 1, ganti sandi contoh dengan sandi URL-encoded, serta pastikan port masih tersedia. Jangan timpa env lama. Contoh izin mengasumsikan GID 1000 privat dan tepercaya. Container membaca file sebagai user node, UID/GID 1000.

```bash
cd /home/sistem/requestpengiriman
umask 077
test -f .env.vps || cp .env.vps.example .env.vps
nano .env.vps
sudo chgrp 1000 .env.vps
chmod 640 .env.vps
docker login docker.printhink.id
unset RELEASE IMAGE_REGISTRY WEB_PORT COMPOSE_PROJECT_NAME
dc() { docker compose --env-file .env.vps -f compose.yaml -f deploy/compose.registry.yaml "$@"; }
dc config --quiet
dc config --images
dc pull backend
dc run --rm -T --no-deps backend node --env-file=/app/.env.vps -e "require('node:dns').lookup('host.docker.internal',4,(e,ip)=>{if(e)throw e;console.log(ip)})"
docker network inspect printhink-requestpengiriman_default --format '{{range .IPAM.Config}}{{.Subnet}} {{end}}'
```

## 3. PostgreSQL dan impor opsional

Periksa `pg_lsclusters` dan `sudo ss -lntp | grep ':6432 '`. PostgreSQL harus menerima koneksi dari subnet Compose ke IP host Docker yang muncul di langkah 2. Pertahankan akses aplikasi lain. Gunakan role khusus dengan sandi yang sama seperti DATABASE_URL (masukkan sandi asli saat prompt). Jalankan hanya untuk role dan database yang belum ada.

```bash
sudo -u postgres createuser -p 6432 --login --pwprompt app_requestpengiriman
sudo -u postgres createdb -p 6432 -O app_requestpengiriman printhink_requestpengiriman
sudo -u postgres psql -p 6432 -d postgres -c 'REVOKE CONNECT ON DATABASE printhink_requestpengiriman FROM PUBLIC' -c 'SHOW hba_file' -c 'SHOW listen_addresses'
```

Cadangkan konfigurasi sebelum mengubahnya. Jika akses belum tersedia, tambahkan aturan `host printhink_requestpengiriman app_requestpengiriman SUBNET_COMPOSE scram-sha-256` di pg_hba.conf sebelum aturan umum. Ganti SUBNET_COMPOSE dengan CIDR aktual. Batasi UFW dari subnet itu ke IP host Docker port 6432 saja. Periksa `SELECT line_number,error FROM pg_hba_file_rules WHERE error IS NOT NULL` sebelum reload cluster. Jika listen_addresses perlu berubah, jadwalkan restart karena semua layanan pada cluster terdampak. Periksa kembali subnet jika jaringan dibuat ulang.

**Jika membawa data lama**, hentikan input di sumber lama dan arsipkan snapshot terakhir. Gunakan berkas lama `.data/state.json` atau Blob `printhink-request-pengiriman/versions/v*.json` dengan nomor tertinggi. Format berisi `version`, `updatedAt`, `data.ns`, `data.reqs` dan `data.nextReq`. Untuk hasil GET `/api/requests`, konversi dahulu dengan `jq '{version,updatedAt,data:{ns,reqs:.requests,nextReq}}' ekspor.json > state.json`. Tempatkan snapshot privat di `$PWD/state.json` dengan izin baca untuk grup 1000. Jalankan hanya sebelum start pertama, dalam sesi Bash yang mendefinisikan dc. Impor otomatis menyiapkan tabel dan menolak menimpa data. Tanpa impor, aplikasi memakai data simulasi bawaan.

```bash
sudo chgrp 1000 state.json
chmod 640 state.json
dc run --rm -T --no-deps -v "$PWD/state.json:/tmp/state.json:ro" backend npm run import:state -- /tmp/state.json
```

## 4. Jalankan dan verifikasi

```bash
cd /home/sistem/requestpengiriman
bash deploy/release.sh install 2026.12.23-1
curl -fsS http://127.0.0.1:5173/api/health
```

Harus terlihat `{"ok":true,"app":"requestpengiriman"}`. Cek data melalui `/api/requests` dari host. Rilis perubahan backend Sistem untuk `/gudang/app-access`, lalu website-sistem untuk `/api/gudang-app/request-pengiriman/`. Login dengan akses Gudang dan buka `/quckirim?tab=request_pengiriman`. Website yang memakai jaringan host dapat memakai default. Jika website memakai bridge, hubungkan container website ke jaringan eksternal `printhink-requestpengiriman_default` pada konfigurasi deploy website dan gunakan `GUDANG_REQUEST_ORIGIN=http://printhink-requestpengiriman:3001`. Pertahankan jaringan saat mengganti image. Periksa akses dari container website. Lihat juga `website-sistem/deploy/gudang/README.md`.

## 5. Update dan rollback

Ulangi langkah 1 dengan tag baru. Salin ulang file dari langkah 2 bila konfigurasi atau skrip berubah, sesudah mencadangkan versi sebelumnya. Jangan salin ulang .env.vps atau impor snapshot. Jalankan melalui SSH interaktif di VPS.

```bash
cd /home/sistem/requestpengiriman
bash deploy/release.sh update 2026.12.23-2
```

[release.sh](release.sh) memeriksa image dan database, menarik tag, lalu mencadangkan env, Compose, nama image aktif dan dump PostgreSQL dalam `/home/sistem/backups/requestpengiriman/`. Masukkan sandi asli `app_requestpengiriman` ketika diminta pg_dump. Backup memakai klien postgres:16-alpine pada jaringan Compose. Sesudah pemeriksaan arsip berhasil, skrip menjalankan migrasi, mengganti RELEASE, membuat ulang service dan memeriksa kesehatan. Simpan backup terenkripsi di luar host dan uji restore pada database terpisah.

Jika gagal, periksa `docker compose --env-file .env.vps -f compose.yaml -f deploy/compose.registry.yaml logs --tail=80 backend` tanpa membagikan rahasia. Periksa tag aktif dan isi RELEASE jika kegagalan terjadi setelah pergantian tag. Gunakan tag lama dari image.txt bila skema kompatibel.

```bash
cd /home/sistem/requestpengiriman
bash deploy/release.sh rollback 2026.12.23-1
```

Rollback tetap mencadangkan data dan melewati migrasi manual. Startup tetap memeriksa tabel. Jika skema tidak kompatibel, hentikan penulisan dan rekonsiliasi data terbaru sebelum memulihkan backup ke database terpisah. Jangan gunakan dump parsial.
