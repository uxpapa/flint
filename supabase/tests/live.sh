#!/usr/bin/env bash
# Contract test of the app's Supabase adapter against the real schema:
#   throwaway Postgres + PostgREST (the REST layer Supabase runs) + app/src/data/supabase.live.test.ts
# Needs a PostgREST binary: POSTGREST_BIN=/path/to/postgrest supabase/tests/live.sh
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$HERE")"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
[ -x "$PG_BIN/initdb" ] || PG_BIN="$(dirname "$(command -v initdb)")"
POSTGREST_BIN="${POSTGREST_BIN:-$(command -v postgrest || true)}"
[ -x "$POSTGREST_BIN" ] || { echo "PostgREST not found — set POSTGREST_BIN"; exit 1; }

WORK="$(mktemp -d /tmp/pitch-live.XXXXXX)"
chmod 755 "$WORK"
PG_PORT=$((20000 + RANDOM % 10000))
REST_PORT=$((PG_PORT + 1))
PROXY_PORT=$((PG_PORT + 2))
SECRET="local-contract-test-secret-0123456789abcdef"
PLAYER=11111111-1111-4111-8111-111111111111
OTHER=22222222-2222-4222-8222-222222222222
OWNER=33333333-3333-4333-8333-333333333333

if [ "$(id -u)" = 0 ]; then
  chown postgres "$WORK"
  as_pg() { runuser -u postgres -- "$@"; }
else
  as_pg() { "$@"; }
fi

cleanup() {
  kill $(jobs -p) >/dev/null 2>&1 || true
  as_pg "$PG_BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

as_pg "$PG_BIN/initdb" -D "$WORK/data" -U postgres -A trust -E UTF8 --no-locale >/dev/null
as_pg "$PG_BIN/pg_ctl" -D "$WORK/data" -w -l "$WORK/pg.log" \
  -o "-p $PG_PORT -k $WORK -c listen_addresses=127.0.0.1 -c timezone=UTC" start >/dev/null

sql() { as_pg "$PG_BIN/psql" -X -q -o /dev/null -v ON_ERROR_STOP=1 -h "$WORK" -p "$PG_PORT" -U postgres -d postgres "$@"; }
sql -f - < "$HERE/00_supabase_stub.sql"
for f in "$ROOT"/migrations/*.sql; do sql -f - < "$f"; done
sql -f - < "$ROOT/seed.sql"
sql -c "create role authenticator noinherit login; grant anon, authenticated to authenticator;
        insert into auth.users (id, phone) values ('$PLAYER','37491111111'),('$OTHER','37492222222'),('$OWNER','37493333333');"

PGRST_DB_URI="postgres://authenticator@127.0.0.1:$PG_PORT/postgres" PGRST_DB_SCHEMAS=public \
PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$SECRET" PGRST_SERVER_PORT=$REST_PORT \
  "$POSTGREST_BIN" > "$WORK/postgrest.log" 2>&1 &

# supabase-js calls <url>/rest/v1/…; PostgREST serves at the root.
node -e "
const http = require('http');
http.createServer((req, res) => {
  const up = http.request({ port: $REST_PORT, host: '127.0.0.1', method: req.method,
    path: req.url.replace(/^\/rest\/v1/, ''), headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  up.on('error', (e) => { res.writeHead(502); res.end(String(e)); });
  req.pipe(up);
}).listen($PROXY_PORT, '127.0.0.1');" &

for _ in $(seq 1 50); do
  curl -sf "http://127.0.0.1:$PROXY_PORT/rest/v1/venues?limit=1" >/dev/null 2>&1 && break
  sleep 0.2
done

cd "$ROOT/../app"
# Local addresses must not go through an outbound proxy.
NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost \
LIVE_URL="http://127.0.0.1:$PROXY_PORT" LIVE_JWT_SECRET="$SECRET" LIVE_USERS="$PLAYER,$OTHER,$OWNER" \
  npx vitest run src/data/supabase.live.test.ts || { echo; echo "── postgrest log"; tail -20 "$WORK/postgrest.log"; exit 1; }
