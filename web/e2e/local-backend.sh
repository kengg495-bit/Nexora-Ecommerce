#!/usr/bin/env bash
# Starts a small Supabase-like backend for end-to-end tests, without the Supabase CLI:
#   Postgres (yours) + Supabase Auth (GoTrue) + PostgREST in Docker + a tiny gateway on :54321.
# Needs: Docker, Node, and a Postgres 15+ superuser reachable over TCP.
# Usage:  PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres web/e2e/local-backend.sh
# It prints the two lines to put in web/.env.local. Stop with: web/e2e/local-backend.sh stop
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${E2E_DB:-verity_e2e}
STATE=${TMPDIR:-/tmp}/verity-e2e

if [[ "${1:-}" == "stop" ]]; then
  docker rm -f verity-auth verity-rest >/dev/null 2>&1 || true
  [[ -f "$STATE/gateway.pid" ]] && kill "$(cat "$STATE/gateway.pid")" 2>/dev/null || true
  echo "stopped"; exit 0
fi

mkdir -p "$STATE"
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator login noinherit password 'e2e'; end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then create role supabase_auth_admin login superuser password 'e2e'; end if;
end $$;
grant anon, authenticated, service_role to authenticator;
create schema auth authorization supabase_auth_admin;
-- As on Supabase: functions that call auth.uid() at run time need to see the schema.
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
SQL

# A throwaway JWT secret, an anon key and a service key signed with it (the service key is for
# server-only code such as the Meta webhook; it never reaches the browser).
read -r SECRET ANON SERVICE < <(node -e '
const c = require("crypto"); const s = c.randomBytes(32).toString("hex");
const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const h = b({ alg: "HS256", typ: "JWT" }), now = Math.floor(Date.now() / 1000);
const jwt = (role) => { const p = b({ role, iss: "supabase", iat: now, exp: now + 7 * 86400 }); return h + "." + p + "." + c.createHmac("sha256", s).update(h + "." + p).digest("base64url"); };
console.log(s, jwt("anon"), jwt("service_role"));')

PGADDR="${PGHOST:-127.0.0.1}:${PGPORT:-5432}"
docker rm -f verity-auth verity-rest >/dev/null 2>&1 || true
docker run -d --name verity-auth --network host \
  -e GOTRUE_API_HOST=127.0.0.1 -e PORT=9999 -e API_EXTERNAL_URL=http://localhost:54321/auth/v1 \
  -e GOTRUE_DB_DRIVER=postgres -e "GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:e2e@$PGADDR/$DB?search_path=auth" \
  -e GOTRUE_SITE_URL=http://localhost:3000 -e "GOTRUE_URI_ALLOW_LIST=http://localhost:3000/**" \
  -e GOTRUE_JWT_SECRET="$SECRET" -e GOTRUE_JWT_EXP=3600 -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_ADMIN_ROLES=service_role \
  -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true \
  -e GOTRUE_EXTERNAL_GOOGLE_ENABLED=true -e GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID=e2e -e GOTRUE_EXTERNAL_GOOGLE_SECRET=e2e \
  -e GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI=http://localhost:54321/auth/v1/callback \
  supabase/gotrue:v2.186.0 >/dev/null

# Wait for Auth to create its tables (auth.users, auth.uid()) before our migrations use them.
for i in $(seq 1 30); do curl -sf localhost:9999/health >/dev/null && break; sleep 1; done
for f in supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null; done

docker run -d --name verity-rest --network host \
  -e "PGRST_DB_URI=postgres://authenticator:e2e@$PGADDR/$DB" -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET="$SECRET" -e PGRST_SERVER_PORT=3001 -e PGRST_DB_CHANNEL_ENABLED=false \
  postgrest/postgrest:v14.1 >/dev/null

node web/e2e/gateway.mjs > "$STATE/gateway.log" 2>&1 &
echo $! > "$STATE/gateway.pid"
for i in $(seq 1 30); do curl -sf localhost:54321/rest/v1/ -o /dev/null && break; sleep 1; done

echo "Backend ready. Put these in web/.env.local, then build and start the app on port 3000:"
echo "NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321"
echo "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$ANON"
echo "SUPABASE_SECRET_KEY=$SERVICE"
