# Going live

Two things get served:

| | |
| --- | --- |
| `<your-domain>` and `www.` | The member app — static files from the Expo web build |
| `admin.<your-domain>` | The coach panel — a Node process behind nginx |

The coach panel cannot be static. It reads the signed-in admin's session
server-side and every query runs under that identity, which is what makes row
level security the real boundary rather than a client-side check.

---

## 1. Point the domain at the server

At your domain registrar, add two **A records**:

| Type | Host | Value |
| --- | --- | --- |
| A | `@` | your server's IP |
| A | `www` | your server's IP |
| A | `admin` | your server's IP |

DNS takes a few minutes to propagate. Check with:

```bash
nslookup your-domain.com
nslookup admin.your-domain.com
```

Do not run step 3 until both names resolve — Let's Encrypt verifies by
connecting to them, and it rate-limits failures.

## 2. Fill in the deploy settings

```bash
cp deploy/deploy.env.example deploy/deploy.env
```

Set `DOMAIN`, `SERVER_HOST`, and `SERVER_USER` (`root` on a fresh VPS).
`deploy/deploy.env` is gitignored.

## 3. Set the server up, once

Copy the repo to the server and run:

```bash
sudo bash deploy/setup-server.sh your-domain.com you@your-domain.com
```

It installs Node 22, nginx and certbot, creates a `mandigo` service account with
no login shell, opens only SSH and HTTP/HTTPS in the firewall, and issues TLS
certificates that renew themselves.

The Supabase credentials come from your laptop: put them in
`apps/backoffice/.env.local` and `deploy/deploy.sh` copies them up on every
deploy (`deploy/sync-env.sh` does it on its own if you want to push a key
without redeploying). Values move as bytes -- nothing prints them, and they are
piped over stdin rather than passed as an ssh argument, where `ps` on the server
would show them.

Only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY` are sent. `SUPABASE_DB_URL` deliberately is not: it
is the database password, and it is only needed to run migrations from your own
machine.

If you would rather edit it on the server by hand:

```bash
nano /srv/mandigo/backoffice.env
systemctl restart mandigo-backoffice
```

> Only the **anon / publishable** key. The `service_role` key bypasses every row
> level security policy — it must never reach a server that answers public
> requests.

## 4. Tell Supabase about the new URLs

Supabase rejects auth redirects to URLs it does not know, so sign-in appears to
work and then bounces. In **Authentication → URL Configuration**:

- **Site URL**: `https://your-domain.com`
- **Redirect URLs**: add both `https://your-domain.com/**` and
  `https://admin.your-domain.com/**`

## 5. Deploy

From your laptop, in the repo root:

```bash
bash deploy/deploy.sh
```

It runs the tests, builds both apps, uploads them, restarts the panel, and
checks both URLs answer. Run it again for every change.

Uploads go over `tar | ssh` rather than rsync, which Git Bash on Windows does
not ship. Each one lands in a fresh directory and is swapped in at the end, so a
half-uploaded site is never the one being served and a file deleted from the
repo does not linger on the server.

---

## When something is wrong

```bash
# What the coach panel is doing
journalctl -u mandigo-backoffice -n 100 --no-pager
systemctl status mandigo-backoffice

# Whether nginx is happy
nginx -t
tail -50 /var/log/nginx/error.log

# Certificate expiry and renewal
certbot certificates
systemctl list-timers | grep certbot
```

**The panel restarts in a loop** — almost always an empty
`/srv/mandigo/backoffice.env`. `lib/env.ts` fails fast on purpose rather than
serving a half-working app.

**Sign-in redirects back to the login page** — step 4.

**The panel loads unstyled** — the static assets did not make it. Re-run
`deploy.sh`; it copies them into the standalone bundle, which omits them by
design.
