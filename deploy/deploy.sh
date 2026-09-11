#!/usr/bin/env bash
# Builds both apps and pushes them to the VPS.
#
#   bash deploy/deploy.sh
#
# Run from your laptop, from the repo root. Reads deploy/deploy.env for the
# server address. Safe to run as often as you like.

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

SSH="ssh ${SERVER_USER}@${SERVER_HOST}"

# Everything below assumes SERVER_USER can chown and restart services. On a
# fresh VPS that is root; otherwise use a sudo user and prefix these with sudo.

echo "==> Checking the build is sound before shipping it"
# A deploy that pushes code failing its own tests is how a broken coach panel
# reaches production on a Friday.
npm test

echo "==> Building the member app (static)"
( cd apps/mobile && npx expo export --platform web )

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

echo "==> Uploading"
# --delete so a file removed from the repo is removed from the server too;
# without it a deleted route lingers and keeps serving.
rsync -az --delete apps/mobile/dist/ "${SERVER_USER}@${SERVER_HOST}:${REMOTE_DIR}/app/"
rsync -az --delete "$STANDALONE/" "${SERVER_USER}@${SERVER_HOST}:${REMOTE_DIR}/backoffice/"

echo "==> Handing the files to the service account"
# rsync arrives as the SSH user; the app runs as `mandigo`, which has a nologin
# shell precisely so nobody can sign in as it. So ownership is fixed afterwards.
$SSH "chown -R mandigo:mandigo ${REMOTE_DIR}/app ${REMOTE_DIR}/backoffice"

echo "==> Restarting the coach panel"
$SSH "systemctl restart mandigo-backoffice"

echo "==> Health check"
sleep 2
for host in "app.${DOMAIN}" "admin.${DOMAIN}"; do
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://${host}/" || echo 000)"
  # The panel bounces anonymous visitors to /login, so a redirect is a pass.
  if [[ "$code" =~ ^(200|30[0-9])$ ]]; then
    echo "    ${host} -> ${code} OK"
  else
    echo "    ${host} -> ${code} FAILED" >&2
    echo "    journalctl -u mandigo-backoffice -n 50 --no-pager" >&2
    exit 1
  fi
done

echo
echo "Live:"
echo "  Member app   https://app.${DOMAIN}"
echo "  Coach panel  https://admin.${DOMAIN}"
