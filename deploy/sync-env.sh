#!/usr/bin/env bash
# Copies the coach panel's environment from your laptop to the server.
#
#   bash deploy/sync-env.sh
#
# Reads apps/backoffice/.env.local, writes /srv/mandigo/backoffice.env, restarts
# the service. deploy.sh calls this for you, so you rarely run it directly.
#
# Values are moved as bytes and never printed -- not to your terminal, not into
# a shell history, not into an ssh command line where `ps` would show them.
# Only variable names and a length are ever echoed.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# shellcheck disable=SC1091
source deploy/deploy.env
: "${SERVER_HOST:?set SERVER_HOST in deploy/deploy.env}"
: "${SERVER_USER:?set SERVER_USER in deploy/deploy.env}"
REMOTE_DIR="${REMOTE_DIR:-/srv/mandigo}"

LOCAL_ENV=apps/backoffice/.env.local
if [[ ! -f "$LOCAL_ENV" ]]; then
  echo "Missing ${LOCAL_ENV}." >&2
  exit 1
fi

# Only these reach the server. Anything else in .env.local is for local work and
# has no business on a public host -- SUPABASE_DB_URL in particular, which is
# the database password and is needed only to run migrations from your laptop.
WANTED=(NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY)

payload=""
for name in "${WANTED[@]}"; do
  value="$(grep -E "^${name}=" "$LOCAL_ENV" | head -1 | cut -d= -f2- | tr -d '[:cntrl:]' | tr -d '"')"

  if [[ -z "$value" ]]; then
    echo "    ${name}: not set locally, leaving it out"
    continue
  fi
  if [[ "$value" == REPLACE_* ]]; then
    echo "    ${name}: still a placeholder, leaving it out"
    continue
  fi

  echo "    ${name}: ${#value} characters"
  payload+="${name}=${value}"$'\n'
done

if [[ -z "$payload" ]]; then
  echo "Nothing to sync." >&2
  exit 1
fi

header="# Written by deploy/sync-env.sh. Edit apps/backoffice/.env.local instead.
#
# Read by the server process only: chmod 600, owned by the service account, and
# never sent to a browser.
"

# Piped over stdin rather than passed as an argument: an argument would be
# visible in `ps` on the server for as long as the command runs.
printf '%s%s' "$header" "$payload" | ssh "${SERVER_USER}@${SERVER_HOST}" "
  set -e
  cat > '${REMOTE_DIR}/backoffice.env'
  chown mandigo:mandigo '${REMOTE_DIR}/backoffice.env'
  chmod 600 '${REMOTE_DIR}/backoffice.env'
  systemctl restart mandigo-backoffice
"

echo "    server environment updated and the panel restarted"
