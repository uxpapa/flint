#!/usr/bin/env bash
# Runs the SQL test-suite against a throwaway local Postgres cluster.
#   stub (what Supabase provides) → real migration(s) → seed → tests
# Usage: supabase/tests/run.sh        (PG_BIN overrides the binaries directory)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$HERE")"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
[ -x "$PG_BIN/initdb" ] || PG_BIN="$(dirname "$(command -v initdb)")"

WORK="$(mktemp -d /tmp/pitch-pgtest.XXXXXX)"
PORT=$((20000 + RANDOM % 20000))

# Postgres refuses to run as root → run everything as the postgres OS user.
if [ "$(id -u)" = 0 ]; then
  chown postgres "$WORK"
  as_pg() { runuser -u postgres -- "$@"; }
else
  as_pg() { "$@"; }
fi

cleanup() {
  as_pg "$PG_BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

as_pg "$PG_BIN/initdb" -D "$WORK/data" -U postgres -A trust -E UTF8 --no-locale >/dev/null
as_pg "$PG_BIN/pg_ctl" -D "$WORK/data" -w -l "$WORK/pg.log" \
  -o "-p $PORT -k $WORK -c listen_addresses='' -c timezone=UTC" start >/dev/null

# Files are fed on stdin so the postgres user needs no access to the repo.
run_sql() {
  echo "── ${1#"$ROOT"/}"
  as_pg "$PG_BIN/psql" -X -q -o /dev/null -v ON_ERROR_STOP=1 -h "$WORK" -p "$PORT" -U postgres -d postgres -f - < "$1" 2>&1 \
    | sed -E -e 's/^psql:<stdin>:[0-9]+: //' -e 's/^NOTICE:  //' | tee -a "$WORK/out.log"
}

run_sql "$HERE/00_supabase_stub.sql"
for f in "$ROOT"/migrations/*.sql; do run_sql "$f"; done
run_sql "$ROOT/seed.sql"
run_sql "$ROOT/seed.sql"          # the seed must be re-runnable
for f in "$HERE"/0[1-9]_*.sql; do run_sql "$f"; done

echo
echo "ALL TESTS PASSED ($(grep -c '^PASS' "$WORK/out.log") assertions)"
