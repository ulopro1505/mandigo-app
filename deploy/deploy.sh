#!/usr/bin/env bash
# Builds both apps and pushes them to the VPS.
#
#   bash deploy/deploy.sh
#
# Run from your laptop, from the repo root. Reads deploy/deploy.env for the
# server address. Safe to run as often as you like.
#
# Transfers use tar over ssh rather than rsync: rsync is not present in Git Bash
# on Windows, and this needs no extra install. Each upload lands in a fresh
# directory that is swapped in at the end, so a half-uploaded site is never the
# one being served, and files deleted from the repo do not linger on the server.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ ! -f deploy/deploy.env ]]; then
  echo "Missing deploy/deploy.env -- copy deploy/deploy.env.example and fill it in." >&2
  exit 1
fi

# shellcheck disable=SC1091
source deploy/deploy.env
: "${DOMAIN:?set DOMAIN in deploy/deploy.env}"
: "${SERVER_HOST:?set SERVER_HOST in deploy/deploy.env}"
: "${SERVER_USER:?set SERVER_USER in deploy/deploy.env}"
REMOTE_DIR="${REMOTE_DIR:-/srv/mandigo}"

if [[ "$SERVER_HOST" == REPLACE_* ]]; then
  echo "SERVER_HOST is still a placeholder -- put the server's IP in deploy/deploy.env." >&2
  exit 1
fi

SSH_TARGET="${SERVER_USER}@${SERVER_HOST}"
SSH="ssh ${SSH_TARGET}"

# Everything below assumes SERVER_USER can chown and restart services. On a
# fresh VPS that is root; otherwise use a sudo user and prefix these with sudo.

echo "==> Checking the build is sound before shipping it"
# A deploy that pushes code failing its own tests is how a broken coach panel
# reaches production on a Friday.
npm test

echo "==> Building the member app (static)"
# --clear because Metro will happily reuse a cached bundle built with different
# EXPO_PUBLIC_ values. That shipped a placeholder Supabase URL to production
# once; the site loaded fine and every sign-in failed with "Failed to fetch".
( cd apps/mobile && rm -rf dist && npx expo export --platform web --clear )

# EXPO_PUBLIC_ values are baked in at build time, so a wrong one is invisible
# until a user tries to sign in. Check the artefact, not the intention.
# tr strips surrounding quotes and the carriage return a Windows-edited .env
# leaves on the end of the line.
EXPECTED_URL="$(grep -E '^EXPO_PUBLIC_SUPABASE_URL=' apps/mobile/.env | cut -d= -f2- | tr -d '[:cntrl:]' | tr -d '"')"
if [[ -z "$EXPECTED_URL" ]]; then
  echo "apps/mobile/.env has no EXPO_PUBLIC_SUPABASE_URL" >&2
  exit 1
fi
if ! grep -rqF "$EXPECTED_URL" apps/mobile/dist/_expo/static/js/web/; then
  echo "The member app bundle does not contain ${EXPECTED_URL}." >&2
  echo "Its Supabase credentials did not get baked in -- sign-in would fail." >&2
  exit 1
fi
echo "    bundle points at ${EXPECTED_URL}"

echo "==> Building the coach panel (standalone)"
( cd apps/backoffice && npx next build )

# Next decides where inside .next/standalone the app lands based on where it
# thinks the workspace root is, so the path is found rather than hardcoded --
# it has already moved once between layouts.
STANDALONE="$(dirname "$(find apps/backoffice/.next/standalone -maxdepth 4 -name server.js | head -1)")"
if [[ -z "$STANDALONE" || ! -f "$STANDALONE/server.js" ]]; then
  echo "Could not find server.js under apps/backoffice/.next/standalone" >&2
  exit 1
fi
echo "    standalone bundle: $STANDALONE"

# The standalone bundle deliberately omits static assets; without this the panel
# loads with no CSS and no client JavaScript.
rm -rf "$STANDALONE/.next/static"
cp -r apps/backoffice/.next/static "$STANDALONE/.next/static"
if [[ -d apps/backoffice/public ]]; then
  rm -rf "$STANDALONE/public"
  cp -r apps/backoffice/public "$STANDALONE/public"
fi

# Streams a directory into <remote>/<name>, replacing whatever was there.
upload() {
  local src="$1" name="$2"
  local dest="${REMOTE_DIR}/${name}"
  echo "    ${name} <- ${src}"
  tar -czf - -C "$src" . | $SSH "
    set -e
    rm -rf '${dest}.new' '${dest}.old'
    mkdir -p '${dest}.new'
    tar -xzf - -C '${dest}.new'
    if [ -d '${dest}' ]; then mv '${dest}' '${dest}.old'; fi
    mv '${dest}.new' '${dest}'
    rm -rf '${dest}.old'
    chown -R mandigo:mandigo '${dest}'
  "
}

# The service_role key bypasses every row level security policy. It is supposed
# to live only in the server process, and lib/supabase/admin.ts is marked
# server-only to enforce that -- but "supposed to" is not evidence. This checks
# the files a browser actually downloads.
SERVICE_KEY="$(grep -E '^SUPABASE_SERVICE_ROLE_KEY=' apps/backoffice/.env.local 2>/dev/null | cut -d= -f2- | tr -d '[:cntrl:]' | tr -d '"')"
if [[ -n "$SERVICE_KEY" ]]; then
  for dir in "$STANDALONE/.next/static" apps/mobile/dist; do
    if [[ -d "$dir" ]] && grep -rqF "$SERVICE_KEY" "$dir"; then
      echo "STOP: the service_role key is in ${dir}, which is served to browsers." >&2
      echo "Something imported lib/supabase/admin.ts into client code." >&2
      exit 1
    fi
  done
  echo "    service_role key is not in any client bundle"
fi

echo "==> Uploading"
upload apps/mobile/dist app
upload "$STANDALONE" backoffice

# Keeps the server's environment in step with apps/backoffice/.env.local, so
# adding a key locally is the whole job -- and restarts the service, which the
# new code needs anyway.
echo "==> Syncing the panel environment"
bash deploy/sync-env.sh

echo "==> Health check"
sleep 3
failed=0
for host in "${DOMAIN}" "admin.${DOMAIN}"; do
  # --ssl-revoke-best-effort: Windows curl checks certificate revocation and
  # fails outright when the revocation server is unreachable, which reads as
  # "site down" when the site is fine. The certificate chain is still verified;
  # only an unreachable revocation server is tolerated. Other curls ignore it.
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 --ssl-revoke-best-effort "https://${host}/" || true)"
  code="${code:-000}"
  # The panel bounces anonymous visitors to /login, so a redirect is a pass.
  if [[ "$code" =~ ^(200|30[0-9])$ ]]; then
    echo "    ${host} -> ${code} OK"
  else
    echo "    ${host} -> ${code} FAILED" >&2
    failed=1
  fi
done

if [[ $failed -eq 1 ]]; then
  echo >&2
  echo "Check the server:" >&2
  echo "  ssh ${SSH_TARGET} 'journalctl -u mandigo-backoffice -n 50 --no-pager'" >&2
  exit 1
fi

echo
echo "Live:"
echo "  Member app   https://${DOMAIN}"
echo "  Coach panel  https://admin.${DOMAIN}"
