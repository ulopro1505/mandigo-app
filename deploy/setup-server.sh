#!/usr/bin/env bash
# One-time server setup. Run this ON THE VPS as root, once.
#
#   sudo bash deploy/setup-server.sh mandigo.fit you@mandigo.fit
#
# Serves the member app on the bare domain (and www), the coach panel on
# admin.<domain>.
#
# Installs Node, nginx and certbot, creates an unprivileged service account, and
# issues TLS certificates. It does not deploy any code -- deploy.sh does that.

set -euo pipefail

DOMAIN="${1:?usage: setup-server.sh <domain> <email>   e.g. mandigo.fit you@mandigo.fit}"
EMAIL="${2:?usage: setup-server.sh <domain> <email>   e.g. mandigo.fit you@mandigo.fit}"

APP_HOST="$DOMAIN"
WWW_HOST="www.$DOMAIN"
ADMIN_HOST="admin.$DOMAIN"

SERVICE_USER=mandigo
REMOTE_DIR=/srv/mandigo

if [[ $EUID -ne 0 ]]; then
  echo "Run this as root: sudo bash $0 $*" >&2
  exit 1
fi

echo "==> Packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl gnupg rsync nginx ufw

echo "==> Node.js"
# Next 16 needs Node 20.9 or newer. NodeSource is preferred, but Debian 13 is
# new enough that their repository may not be ready for it -- so a failure there
# falls back to Debian's own package and removes the broken apt source rather
# than leaving the machine unable to run apt-get update.
node_major() {
  if command -v node >/dev/null; then node -v | sed 's/^v//; s/\..*//'; else echo 0; fi
}

if [[ "$(node_major)" -lt 20 ]]; then
  install -d -m 0755 /etc/apt/keyrings
  if curl -fsSL --max-time 30 https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key |
       gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg 2>/dev/null; then
    echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" \
      > /etc/apt/sources.list.d/nodesource.list
    if ! (apt-get update -qq && apt-get install -y -qq nodejs); then
      echo "    NodeSource did not work here, falling back to the Debian package"
      rm -f /etc/apt/sources.list.d/nodesource.list
      apt-get update -qq
      apt-get install -y -qq nodejs
    fi
  else
    echo "    NodeSource unreachable, using the Debian package"
    apt-get install -y -qq nodejs
  fi
fi

if [[ "$(node_major)" -lt 20 ]]; then
  echo "Node 20 or newer is required, found $(node -v 2>/dev/null || echo none)." >&2
  echo "Install it manually, then re-run this script." >&2
  exit 1
fi
echo "    node $(node -v)"

echo "==> Service account"
# The app runs as this user, not root. A bug in a web app should not be able to
# touch anything outside its own directory.
if ! id -u "$SERVICE_USER" >/dev/null 2>&1; then
  adduser --system --group --home "$REMOTE_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
fi
install -d -o "$SERVICE_USER" -g "$SERVICE_USER" -m 0755 \
  "$REMOTE_DIR" "$REMOTE_DIR/backoffice" "$REMOTE_DIR/app"

echo "==> Firewall"
# Postgres and the Node port are not exposed: nginx is the only way in.
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

echo "==> nginx"
# Certbot needs a server that answers on port 80 for these names before it can
# issue anything, so write a plain HTTP config first and let certbot upgrade it.
cat > /etc/nginx/sites-available/mandigo <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name ${APP_HOST} ${WWW_HOST};
    root ${REMOTE_DIR}/app;
    index index.html;
    location / { try_files \$uri \$uri.html \$uri/ /index.html; }
}

server {
    listen 80;
    listen [::]:80;
    server_name ${ADMIN_HOST};
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
NGINX

ln -sf /etc/nginx/sites-available/mandigo /etc/nginx/sites-enabled/mandigo
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo "==> systemd unit"
cat > /etc/systemd/system/mandigo-backoffice.service <<UNIT
[Unit]
Description=Mandigo backoffice (Next.js)
After=network.target

[Service]
Type=simple
User=${SERVICE_USER}
WorkingDirectory=${REMOTE_DIR}/backoffice
EnvironmentFile=${REMOTE_DIR}/backoffice.env
Environment=NODE_ENV=production
Environment=PORT=3000
Environment=HOSTNAME=127.0.0.1
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=3

# The app needs to read its own directory and nothing else.
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=${REMOTE_DIR}
ProtectKernelTunables=true
ProtectControlGroups=true
RestrictSUIDSGID=true

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
# enable, not start: the unit cannot come up until backoffice.env has real
# credentials. Without this the panel survives a deploy but not a reboot.
systemctl enable mandigo-backoffice >/dev/null

# The app cannot start without its Supabase credentials, so leave a template
# rather than a unit that crash-loops on first boot.
if [[ ! -f "${REMOTE_DIR}/backoffice.env" ]]; then
  cat > "${REMOTE_DIR}/backoffice.env" <<ENV
# Fill these in from Supabase -> Project Settings -> API, then:
#   systemctl restart mandigo-backoffice
#
# This file is read by the server process only. It is chmod 600 and owned by the
# service account, and nothing in it is ever sent to a browser.
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# Optional. Only needed so the panel can change a member's email or password.
# Bypasses every row level security policy -- it stays on this server, in this
# file, which is chmod 600 and owned by the service account.
SUPABASE_SERVICE_ROLE_KEY=
ENV
  chown "$SERVICE_USER:$SERVICE_USER" "${REMOTE_DIR}/backoffice.env"
  chmod 600 "${REMOTE_DIR}/backoffice.env"
fi

echo "==> TLS"
apt-get install -y -qq certbot python3-certbot-nginx
# Rewrites the nginx config above to redirect HTTP to HTTPS and renews itself
# from a timer that the package installs.
# www is included so a visitor who types it is not met with a certificate error.
certbot --nginx -d "$APP_HOST" -d "$WWW_HOST" -d "$ADMIN_HOST" \
  --non-interactive --agree-tos -m "$EMAIL" --redirect

systemctl reload nginx

cat <<DONE

Server ready.

  Member app    https://${APP_HOST}
  Coach panel   https://${ADMIN_HOST}

Two things left:

  1. Fill in ${REMOTE_DIR}/backoffice.env with your Supabase URL and anon key.
  2. Run deploy.sh from your laptop to push the code.

DONE
