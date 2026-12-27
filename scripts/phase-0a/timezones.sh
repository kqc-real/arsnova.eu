#!/usr/bin/env bash
# T117 / T106. Always use two fresh disposable pairs. No project .env.
set -euo pipefail

check_zone() (
  set -e
  zone=$1
  pg=''
  redis=''
  cleanup() {
    if [[ -n "$redis" ]]; then docker stop "$redis" >/dev/null; fi
    if [[ -n "$pg" ]]; then docker stop "$pg" >/dev/null; fi
  }
  trap cleanup EXIT
  pg=$(docker run --rm --pull=never -d --tmpfs /var/lib/postgresql/data \
    -e POSTGRES_DB=phase0a -e POSTGRES_HOST_AUTH_METHOD=trust \
    -p 127.0.0.1::5432 postgres:16-alpine -c "timezone=$zone")
  redis=$(docker run --rm --pull=never -d --tmpfs /data \
    -p 127.0.0.1::6379 redis:7.4-alpine)
  for _ in {1..60}; do
    if docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres -d phase0a >/dev/null; then break; fi
    sleep 1
  done
  actual=$(docker exec "$pg" psql -U postgres -d phase0a -Atc 'SHOW TimeZone')
  [[ "$actual" == "$zone" ]]
  printf 'PostgreSQL TimeZone = %s\n' "$actual"
  DATABASE_URL="postgresql://postgres@$(docker port "$pg" 5432/tcp)/phase0a"
  REDIS_URL="redis://$(docker port "$redis" 6379/tcp)"
  export DATABASE_URL REDIS_URL
  npm run prisma:migrate
  node scripts/phase-0a/start.mjs
  node scripts/phase-0a/retention.mjs
  printf 'T117 und T106 bestanden mit %s\n' "$zone"
)

check_zone UTC
check_zone Europe/Berlin
