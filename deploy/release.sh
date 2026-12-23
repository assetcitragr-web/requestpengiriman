#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
fail() { echo "$1" >&2; exit 1; }
app=requestpengiriman
mode=${1:-}
tag=${2:-}
[[ $mode == install || $mode == update || $mode == rollback ]] || fail "Gunakan install, update atau rollback diikuti tag."
[[ $tag =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$ ]] || fail "Tag tidak valid."
[[ -f .env.vps && -r .env.vps ]] || fail ".env.vps tidak terbaca."
[[ $(grep -c '^RELEASE=' .env.vps) == 1 ]] || fail "Harus ada tepat satu RELEASE= di .env.vps."
exec 9<compose.yaml
flock -n 9 || fail "Rilis lain sedang berjalan."
unset RELEASE IMAGE_REGISTRY WEB_PORT COMPOSE_PROJECT_NAME
dc() { docker compose --env-file .env.vps -f compose.yaml -f deploy/compose.registry.yaml "$@"; }
dc config --quiet
[[ $(dc config --services) == backend ]] || fail "Periksa nama service."
image=$(RELEASE="$tag" dc config --images)
[[ $image == */printhink-$app:"$tag" ]] || fail "Image tujuan tidak sesuai."
# The project has one service. Some Compose versions reject a service
# argument to ps before the first container exists.
active=$(dc ps -aq)
[[ $active != *$'\n'* ]] || fail "Ada beberapa container. Periksa docker compose ps -a sebelum rilis."
if [[ $mode == install ]]; then
  [[ -z $active ]] || fail "Container sudah ada. Gunakan update."
else
  [[ -n $active ]] || fail "Container sebelumnya tidak ditemukan. Periksa proyek Compose."
fi
echo "Tujuan $image"
RELEASE="$tag" dc pull backend
RELEASE="$tag" dc run --rm -T --no-deps backend node --env-file=/app/.env.vps --input-type=module <<'JS'
import pg from 'pg'
const url = new URL(process.env.DATABASE_URL)
if (url.hostname !== 'host.docker.internal' || url.port !== '6432' || url.pathname !== '/printhink_requestpengiriman' || url.username !== 'app_requestpengiriman')
  throw Error('Periksa DATABASE_URL untuk requestpengiriman')
const client = new pg.Client({ connectionString: url.href, connectionTimeoutMillis: 5000 })
await client.connect()
try {
  const { rows: [db] } = await client.query('SELECT current_database() AS name, current_user AS role')
  if (db.name !== 'printhink_requestpengiriman' || db.role !== 'app_requestpengiriman') throw Error('Target PostgreSQL salah')
} finally { await client.end() }
JS

if [[ $mode != install ]]; then
  net=$(dc config --format json | python3 -c 'import json,sys; print(json.load(sys.stdin)["networks"]["default"]["name"])')
  mkdir -p "/home/sistem/backups/$app"
  backup=$(mktemp -d "/home/sistem/backups/$app/$(date +%Y%m%d-%H%M%S)-XXXXXX")
  echo "Cadangan $backup"
  cp .env.vps compose.yaml deploy/compose.registry.yaml "$backup/"
  mkdir "$backup/pg"
  docker inspect -f '{{.Config.Image}}' "$active" | tee "$backup/image.txt"
  echo "Masukkan sandi asli PostgreSQL app_$app untuk pg_dump."
  docker run --rm -it --network "$net" --add-host host.docker.internal:host-gateway \
    --user "$(id -u):$(id -g)" --mount "type=bind,src=$backup/pg,dst=/dump" \
    postgres:16-alpine pg_dump -h host.docker.internal -p 6432 -U "app_$app" -W -Fc -d "printhink_$app" -f /dump/database.dump.partial
  docker run --rm --user "$(id -u):$(id -g)" --mount "type=bind,src=$backup/pg,dst=/dump,readonly" \
    postgres:16-alpine pg_restore -l /dump/database.dump.partial >/dev/null
  mv "$backup/pg/database.dump.partial" "$backup/database.dump"
  rmdir "$backup/pg"
fi
if [[ $mode != rollback ]]; then
  RELEASE="$tag" dc run --rm -T --no-deps backend npm run migrate
fi

tmp=$(mktemp .env.vps.XXXXXX)
trap 'rm -f -- "$tmp"' EXIT
sed "s/^RELEASE=.*/RELEASE=$tag/" .env.vps > "$tmp"
sudo chgrp 1000 "$tmp"
chmod 640 "$tmp"
mv -f -- "$tmp" .env.vps
trap - EXIT
[[ $(dc config --images) == "$image" ]] || fail "Tag .env.vps tidak sesuai."
dc up -d --no-build --force-recreate --wait --wait-timeout 120 backend
dc ps
[[ $(docker inspect -f '{{.Config.Image}}' "$(dc ps -q backend)") == "$image" ]] || fail "Image aktif salah."
address=$(dc port backend 3001)
[[ $address == 127.0.0.1:* ]] || fail "Periksa binding loopback."
curl -fsS --max-time 10 "http://$address/api/health"
echo
