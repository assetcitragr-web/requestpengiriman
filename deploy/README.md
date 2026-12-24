# Deploy Request Pengiriman di VPS Printhink

## Update VPS sekali tempel

Jika update sebelumnya berhenti di `unknown flag: --wait-timeout`, ikuti [pemulihan setelah migrasi](#6-pemulihan-setelah-migrasi) agar migrasi dan backup tidak diulang.

Jika beralih dari satu iframe ke tiga menu, rilis **backend Sistem → Request Pengiriman → website Sistem** sesuai [langkah 5](#5-update-dan-rollback).

Untuk **instalasi yang sudah berjalan** dengan `deploy/release.sh` terbaru dan akses registry aktif, masuk ke VPS Sistem sebagai `sistem`. Untuk rilis `2026.12.24-1`, tempel satu baris ini di terminal SSH.

```bash
cd /home/sistem/requestpengiriman && bash deploy/release.sh update 2026.12.24-1
```

Skrip menarik image, memeriksa koneksi PostgreSQL, membuat dan memeriksa backup, menjalankan migrasi, lalu mengganti container. Ketik sandi Linux jika `sudo` memintanya. Rilis berhasil jika image sesuai tag, status `healthy` dan hasil terakhir `{"ok":true,"app":"requestpengiriman"}`. Jika gagal, lihat [pemulihan](#5-update-dan-rollback). Jangan ulangi impor atau menimpa `.env.vps`.

**Untuk rilis berikutnya**, gunakan baris yang dicetak [publish.ps1](publish.ps1) setelah push berhasil di [langkah 1](#1-build-dan-push-dari-windows). Untuk instalasi pertama, ikuti langkah 1–4.

## Konfigurasi VPS

| Komponen | Nilai |
| --- | --- |
| Folder VPS | `/home/sistem/requestpengiriman` |
| Image | `docker.printhink.id/printhink-requestpengiriman:TAG` |
| Service | `backend`, termasuk UI dan API, Node.js 24 |
| Port | `127.0.0.1:5173` (jaringan host Linux) |
| PostgreSQL 16 di host | `127.0.0.1:5432`, database `printhink_requestpengiriman`, role `app_requestpengiriman` |
| Website Sistem | `GUDANG_REQUEST_ORIGIN=http://127.0.0.1:5173` (default) |

Container memakai jaringan host Linux dan hanya mendengarkan di 127.0.0.1 pada WEB_PORT. Port 5432 menuju PostgreSQL langsung. Pada VPS ini port 6432 dilayani PgBouncer. Pertahankan pengaturan PgBouncer dan firewall aplikasi lain. Jaringan host berbagi akses jaringan VPS, jadi gunakan hanya image tepercaya.

Hanya Sistem Printhink yang memerlukan domain dan HTTPS. Aplikasi ini tidak memakai GCS, folder upload, token Vercel atau data bisnis Sistem. Jangan buka port aplikasi ke internet. API lokal mempercayai proxy Sistem untuk autentikasi.

## 1. Build dan push dari Windows

Siapkan Docker Desktop dengan Linux containers. Jalankan di PowerShell dari repo bersih pada branch `live`. Gunakan tag unik setiap rilis. Pilih `-Platform linux/arm64` jika VPS memakai arsitektur ARM64. Untuk uji lokal tambahkan `-LocalOnly` agar image hanya dimuat ke Docker Desktop.

```powershell
Set-Location 'C:\Projects\requestpengiriman'
git switch live
git pull --ff-only origin live
git status -sb
docker login docker.printhink.id
$Tag = Get-Date -Format 'yyyy.MM.dd-HHmmss'
.\deploy\publish.ps1 -Tag $Tag
```

[publish.ps1](publish.ps1) menjalankan `docker buildx build --platform linux/amd64 --push` dengan tag dan SHA commit. Push Git dan push image merupakan dua tahap terpisah. Berhenti jika terjadi kesalahan.

## 2. Instalasi pertama

Gunakan Docker Compose v2 yang mendukung `!reset`. Skrip memeriksa status kesehatan container melalui Docker selama maksimal 120 detik tanpa opsi tunggu Compose. Siapkan Bash, Python 3, flock, curl dan akses sudo. Dari Windows, unggah berkas konfigurasi berikut setelah image berhasil diterbitkan.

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
dc run --rm -T --no-deps backend node --env-file=/app/.env.vps -e '
  const c = new (require("pg").Client)({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000})
  c.connect().then(()=>c.query("SELECT current_database(), current_user, inet_server_port() AS pg_port"))
    .then(r=>console.log(r.rows)).catch(e=>{console.error(e.code);process.exitCode=1}).finally(()=>c.end())'
```

Jika pemeriksaan berhasil dengan database dan role yang sesuai pada 5432, lewati pembuatan role dan database. Jika sebelumnya deploy berhenti sebelum migrasi, unggah kembali `compose.yaml` ke root aplikasi dan `deploy/release.sh` ke folder deploy. Image 2026.12.23-1 tetap kompatibel. Pada baris DATABASE_URL di .env.vps, ganti hanya `@host.docker.internal:6432/` menjadi `@127.0.0.1:5432/`. Pastikan izin file tetap 640, grup 1000. Jangan menimpa sandi atau mengulang impor.

## 3. PostgreSQL dan impor opsional

Periksa `pg_lsclusters` dan `sudo ss -lntp | grep ':5432 '`. Contoh berikut hanya untuk instalasi kosong. Jika role dan database sudah tersedia, jangan membuatnya lagi. Gunakan sandi asli untuk prompt PostgreSQL dan versi URL-encoded untuk DATABASE_URL.

```bash
sudo -u postgres createuser -p 5432 --login --pwprompt app_requestpengiriman
sudo -u postgres createdb -p 5432 -T template0 -O app_requestpengiriman printhink_requestpengiriman
sudo -u postgres psql -p 5432 -d postgres -c 'REVOKE CONNECT ON DATABASE printhink_requestpengiriman FROM PUBLIC'
```

Setelah membuat database baru ulangi pemeriksaan koneksi di langkah 2. Gunakan akses loopback PostgreSQL yang sudah tersedia. Jangan membuka port 5432 atau 6432 ke internet.

**Jika membawa data lama**, hentikan input di sumber lama dan arsipkan snapshot terakhir. Gunakan berkas lama `.data/state.json` atau Blob `printhink-request-pengiriman/versions/v*.json` dengan nomor tertinggi. Format berisi `version`, `updatedAt`, `data.ns`, `data.reqs` dan `data.nextReq`. Untuk hasil GET `/api/requests`, konversi dahulu dengan `jq '{version,updatedAt,data:{ns,reqs:.requests,nextReq}}' ekspor.json > state.json`. Tempatkan snapshot privat di `$PWD/state.json` dengan izin baca untuk grup 1000. Jalankan hanya sebelum start pertama, dalam sesi Bash yang mendefinisikan dc. Impor otomatis menyiapkan tabel dan menolak menimpa data. Tanpa impor, aplikasi memakai data simulasi bawaan.

```bash
sudo chgrp 1000 state.json
chmod 640 state.json
dc run --rm -T --no-deps -v "$PWD/state.json:/tmp/state.json:ro" backend npm run import:state -- /tmp/state.json
```

## 4. Jalankan dan verifikasi

Jika instalasi sudah mencapai migrasi lalu gagal karena `--wait-timeout`, langsung ke [langkah 6](#6-pemulihan-setelah-migrasi).

Untuk instalasi baru dengan skrip terbaru, gunakan tag yang sudah diatur di `.env.vps` pada langkah 2.

```bash
cd /home/sistem/requestpengiriman && bash deploy/release.sh install "$(sed -n 's/^RELEASE=//p' .env.vps | tr -d '\r')"
```

Harus terlihat `{"ok":true,"app":"requestpengiriman"}`. Cek data melalui `/api/requests` dari host. Rilis perubahan backend Sistem untuk `/gudang/app-access`, lalu website-sistem untuk `/api/gudang-app/request-pengiriman/`. Login dengan akses Gudang dan buka `/quckirim?tab=request_pengiriman`. Website pada host atau container Linux dengan jaringan host dapat memakai origin default. Pastikan Next.js dapat mengakses 127.0.0.1:5173 di VPS. Pada bridge, 127.0.0.1 menunjuk ke container website sendiri. Lihat juga `website-sistem/deploy/gudang/README.md`.

## 5. Update dan rollback

Untuk pembaruan dari satu iframe menjadi tiga menu, deploy backend Sistem yang mendukung `/gudang/app-access/sales` dan `/gudang/app-access/finance` terlebih dahulu. Update image ini, lalu deploy website Sistem dengan proxy baru. Gunakan database, port dan env yang sama. Tidak ada perubahan skema atau impor ulang. Untuk kembali ke satu iframe, rollback website dan image aplikasi ke versi yang saling cocok.

| Halaman di Sistem | Jalur di bawah `/api/gudang-app/request-pengiriman/` | Isi |
| --- | --- | --- |
| `/sales?tab=request_pengiriman` | `sales/index.html` | Sales — Request ke Gudang |
| `/finance?tab=approval_pengiriman` | `finance/index.html` | Finance — Approval |
| `/quckirim?tab=request_pengiriman` | `index.html` | Admin Out — List Kirim dan riwayat |

Muat ulang halaman dan periksa Live Sync di tiap menu. Semua tampilan memakai data yang sama dan tetap menyediakan Hapus. Akses langsung ke port lokal menampilkan ketiga bagian tanpa pemeriksaan role. Pertahankan akses port hanya di loopback.

Gunakan [update VPS sekali tempel](#update-vps-sekali-tempel). Bila konfigurasi atau skrip berubah, cadangkan versi sebelumnya dan salin ulang file terkait dari langkah 2 sebelum menjalankan update.

[release.sh](release.sh) memeriksa image dan database, menarik tag, lalu mencadangkan env, Compose, nama image aktif dan dump PostgreSQL dalam `/home/sistem/backups/requestpengiriman/`. Backup memakai klien postgres:16-alpine di jaringan host. Skrip mengirim sandi dari DATABASE_URL melalui stdin ke pg_dump. Prompt sudo untuk mengatur grup file tetap memakai sandi Linux jika diminta. Sesudah pemeriksaan arsip berhasil, skrip menjalankan migrasi, mengganti RELEASE, membuat ulang service dan memeriksa kesehatan. Simpan backup terenkripsi di luar host dan uji restore pada database terpisah.

Jika gagal, periksa `docker compose --env-file .env.vps -f compose.yaml -f deploy/compose.registry.yaml logs --tail=80 backend` tanpa membagikan rahasia. Periksa tag aktif dan isi RELEASE jika kegagalan terjadi setelah pergantian tag. Gunakan tag lama dari image.txt bila skema kompatibel.

Contoh untuk kembali ke `2026.12.24-1` dari rilis yang lebih baru. Jika yang gagal justru `2026.12.24-1`, gunakan tag sebelumnya dari `image.txt`, misalnya `2026.12.23-1`.

```bash
cd /home/sistem/requestpengiriman && bash deploy/release.sh rollback 2026.12.24-1
```

Rollback tetap mencadangkan data dan melewati migrasi manual. Startup tetap memeriksa tabel. Jika skema tidak kompatibel, hentikan penulisan dan rekonsiliasi data terbaru sebelum memulihkan backup ke database terpisah. Jangan gunakan dump parsial.

## 6. Pemulihan setelah migrasi

Docker Compose v2.3.3 di VPS menolak opsi `--wait-timeout` pada skrip lama. Saat error ini muncul di tahap `up`, skrip sudah mengganti `RELEASE` di `.env.vps`. Pada update, nama image setelah baris `Cadangan` menunjukkan **versi sebelumnya** di `image.txt`. Pastikan `database.dump` sudah tersedia di folder cadangan untuk update.

Salin `deploy/release.sh` terbaru dari langkah 2 jika VPS masih memakai skrip lama. Skrip terbaru memeriksa status lewat `docker inspect`. Push image saja tidak memperbarui skrip di VPS.

Untuk melanjutkan rilis `2026.12.24-1` pada port `5173` setelah error tersebut, tempel blok ini di Bash VPS. Untuk rilis lain, sesuaikan tag pada baris `image=`. Blok berhenti jika tag Compose berbeda atau image lokal belum tersedia. Setelah berhasil, lewati perintah `install` atau `update` untuk rilis ini.

```bash
(
  set -euo pipefail
  cd /home/sistem/requestpengiriman
  exec 9<compose.yaml
  flock -n 9 || { echo "Rilis lain sedang berjalan."; exit 1; }
  unset RELEASE IMAGE_REGISTRY WEB_PORT COMPOSE_PROJECT_NAME
  dc() { docker compose --env-file .env.vps -f compose.yaml -f deploy/compose.registry.yaml "$@"; }
  image=docker.printhink.id/printhink-requestpengiriman:2026.12.24-1
  [[ $(dc config --images) == "$image" ]] || { echo "Periksa RELEASE di .env.vps."; exit 1; }
  id=$(docker image inspect -f '{{.Id}}' "$image")
  dc up -d --no-build backend
  container=$(dc ps -q backend)
  [[ $(docker inspect -f '{{.Image}}' "$container") == "$id" ]]
  deadline=$((SECONDS + 120))
  until [[ $(docker inspect -f '{{.State.Health.Status}}' "$container") == healthy ]]; do
    (( SECONDS < deadline )) || { dc ps -a; exit 1; }
    sleep 2
  done
  dc ps
  curl -fsS --max-time 10 http://127.0.0.1:5173/api/health
  echo
)
```
