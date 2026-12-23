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
port=$(dc config --format json | python3 -c '
import json, sys
service = json.load(sys.stdin)["services"]["backend"]
env = service["environment"]
if service.get("network_mode") != "host" or env.get("HOST") != "127.0.0.1" or service.get("ports"):
    sys.exit("Gunakan compose.yaml terbaru dengan network_mode host dan HOST=127.0.0.1.")
port = int(env["PORT"])
if not 1024 <= port <= 65535 or port in (5432, 6432):
    sys.exit("WEB_PORT tidak valid.")
print(port)')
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
if (url.hostname !== '127.0.0.1' || url.port !== '5432' || url.pathname !== '/printhink_requestpengiriman' || url.username !== 'app_requestpengiriman')
  throw Error('Periksa DATABASE_URL untuk requestpengiriman. Gunakan 127.0.0.1:5432.')
const client = new pg.Client({ connectionString: url.href, connectionTimeoutMillis: 5000 })
await client.connect()
try {
  const { rows: [db] } = await client.query('SELECT current_database() AS name, current_user AS role')
  if (db.name !== 'printhink_requestpengiriman' || db.role !== 'app_requestpengiriman') throw Error('Target PostgreSQL salah')
} finally { await client.end() }
JS

if [[ $mode != install ]]; then
  mkdir -p "/home/sistem/backups/$app"
  backup=$(mktemp -d "/home/sistem/backups/$app/$(date +%Y%m%d-%H%M%S)-XXXXXX")
  echo "Cadangan $backup"
  cp .env.vps compose.yaml deploy/compose.registry.yaml "$backup/"
  mkdir "$backup/pg"
  docker inspect -f '{{.Config.Image}}' "$active" | tee "$backup/image.txt"
  # Send the decoded password over stdin, never in Docker arguments or backup logs.
  RELEASE="$tag" dc run --rm -T --no-deps backend node --env-file=/app/.env.vps -e '
    const password = decodeURIComponent(new URL(process.env.DATABASE_URL).password)
    if (!password || /[\r\n]/.test(password)) throw Error("Sandi database tidak valid")
    process.stdout.write(password + "\n")' |
  docker run --rm -i --network host \
    --user "$(id -u):$(id -g)" --mount "type=bind,src=$backup/pg,dst=/dump" \
    --entrypoint sh postgres:16-alpine -ec '
      IFS= read -r PGPASSWORD
      export PGPASSWORD
      exec pg_dump -h 127.0.0.1 -p 5432 -U "$1" -w -Fc -d "$2" -f /dump/database.dump.partial
    ' sh "app_$app" "printhink_$app"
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
dc up -d --no-build --force-recreate backend
container=$(dc ps -aq)
[[ -n $container && $container != *$'\n'* ]] || fail "Periksa container dengan docker compose ps -a."
[[ $(docker inspect -f '{{.Config.Image}}' "$container") == "$image" ]] || fail "Image aktif salah."

# Wait for the actual container even when Compose has no --wait-timeout.
deadline=$((SECONDS + 120))
while true; do
  state=$(docker inspect -f '{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{else}}missing{{end}}' "$container")
  case "$state" in
    running/healthy) break ;;
    running/starting|restarting/*|created/*) ;;
    *) dc ps -a; fail "Container $container berstatus $state. Periksa docker logs --tail 80 $container." ;;
  esac
  (( SECONDS < deadline )) || fail "Container belum sehat setelah 120 detik. Periksa docker logs --tail 80 $container."
  sleep 2
done
dc ps
curl -fsS --max-time 10 "http://127.0.0.1:$port/api/health"
echo
