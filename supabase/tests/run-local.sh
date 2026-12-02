#!/usr/bin/env bash
# Spins up a throwaway local PostgreSQL, applies Supabase stubs + all
# migrations, then runs the RLS / security test-suite.
# Requires PostgreSQL 15+ server binaries (initdb, pg_ctl) on this machine.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
PGBIN="${PGBIN:-$(dirname "$(command -v pg_ctl 2>/dev/null || ls -d /usr/lib/postgresql/*/bin/pg_ctl | tail -1)")}"
PORT="${PGPORT_TEST:-54329}"
DATA="$(mktemp -d)"
if [ "$(id -u)" = "0" ]; then RUNAS=(runuser -u postgres --); chown -R postgres "$DATA"; else RUNAS=(); fi
cleanup() { "${RUNAS[@]}" "$PGBIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"; }
trap cleanup EXIT
"${RUNAS[@]}" "$PGBIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
"${RUNAS[@]}" "$PGBIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp -c listen_addresses=127.0.0.1 -c wal_level=logical" -l "$DATA/log" -w start >/dev/null
export DATABASE_URL="postgresql://postgres@127.0.0.1:$PORT/postgres"
PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q)

"${PSQL[@]}" -f "$HERE/local-supabase-stubs.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "→ applying $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done
echo "→ running security tests"
node --test --test-concurrency=1 "$HERE"/*.test.mjs
