# Mandigo

A coaching platform. Coaches build training programmes and write diet plans in
the backoffice; members see them in the app. One Supabase project behind both.

Live: <https://mandigo.fit> (members) and <https://admin.mandigo.fit> (coaches).

```
apps/mobile/       Expo / React Native -- iOS, Android, and the public web build
apps/backoffice/   Next.js coach panel
supabase/          migrations, seed data, RLS tests
deploy/            VPS setup and release scripts
```

Read `README.md` for the product and `deploy/README.md` for the server.
`apps/mobile/AGENTS.md` and `apps/backoffice/AGENTS.md` carry version warnings
for Expo 57 and Next 16 — both differ from older releases in ways that matter.

## Commands

```bash
npm test               # RLS/schema tests (PGlite) + calendar arithmetic
npm run db:deploy      # apply supabase/setup.sql to the live project
bash deploy/deploy.sh  # test, build, upload, restart, health-check
```

`deploy.sh` also syncs `apps/backoffice/.env.local` to the server, so adding a
key locally is the whole job.

## The parts that are not obvious

**Row level security is the security boundary, not the UI.** Every query the
backoffice makes runs as the signed-in admin. `requireAdmin()` is UX — it
decides which page you land on, not what you may read. Never reach for the
service_role key to "make a query work": that means a policy is wrong.

**The one exception is `lib/supabase/admin.ts`.** Changing another account's
email or password goes through Supabase's admin API, which takes the
service_role key and nothing else. It imports `server-only` so a client
component importing it fails the build, the env var is unprefixed so Next never
inlines it, and `deploy.sh` greps the built client bundles for the key and
refuses to upload if it appears. Keep all three.

**Migrations are replay-safe on purpose.** There is no migration ledger.
`setup.sql` is regenerated from `supabase/migrations/` plus `supabase/seed/` and
applied whole, every time, inside one transaction. `npm run db:test` applies it
twice and fails if that stops being safe. After editing anything under
`supabase/`, run `npm run db:bundle`.

**Session status is computed by a trigger, never by a client.** When a member
ticks an exercise off, the app writes `workout_session_sets` rows and
`sync_workout_session_status()` derives `not_started` / `in_progress` /
`completed`. An app that wrote the sets and then died would otherwise leave a
finished workout showing as unfinished on the coach's screen, with nothing to
notice it by.

**Scheduling is two mutually exclusive columns.** `workouts.scheduled_date` is
one calendar day; `workouts.day_of_week` repeats weekly. A check constraint
stops both being set, because "Monday" and "14 November" disagree the moment the
14th is a Tuesday.

**Dates are YYYY-MM-DD strings, built from local parts.**
`new Date('2026-11-14')` parses as midnight UTC and renders as the 13th for
anyone west of Greenwich. `apps/backoffice/lib/weekdays.ts` and
`apps/mobile/src/lib/dates.ts` exist for this; `weekdays.test.mts` pins the
month, year, leap-year and daylight-saving cases.

**The two apps have different looks on purpose.** The member app
(`apps/mobile/src/theme/index.ts`) is dark-only: near-black ground, one volt
accent (`#C8FF3D`) reserved for "act" and "done", Manrope throughout, big
numbers. The coach panel keeps its own light/dark purple theme in
`apps/backoffice/app/globals.css`. Volt text is unreadable on white, so do not
copy the accent into the panel's light mode without rethinking contrast.

**Phone and web are separate layouts, not one stretched.** `useLayout().wide`
(768px) switches the member app to a sidebar, multi-column `Columns` and
desktop type sizes; below it, a bottom tab bar and stacked cards. Build both
when touching a screen. `lib/schedule.ts` holds the "which programme is on
which day" logic both Today and Training read -- do not re-derive it per
screen.

**No npm workspaces.** Expo's Metro bundler and hoisted `node_modules` break
each other, so each app installs its own.

## Traps already hit here

- **Metro caches across env changes.** A build with placeholder
  `EXPO_PUBLIC_*` values shipped to production; the site loaded and every
  sign-in failed with "Failed to fetch". `deploy.sh` now clears the cache and
  greps the built bundle for the real Supabase URL before uploading.
- **`backdrop-filter` creates a containing block for `position: fixed`.** The
  mobile drawer lived inside the blurred header and opened inside the 56px bar.
  It is portalled to `<body>` — keep it there.
- **Git Bash on Windows has no `rsync`.** Uploads go over `tar | ssh`.
- **Supabase signs database certificates with its own root.** `db:deploy`
  verifies against `supabase/prod-ca-2021.crt`. Never swap that for
  `rejectUnauthorized: false` — it would keep the encryption and authenticate
  nothing, exposing the database password to anyone on the path.

## Secrets

| Where | What | Why there |
| --- | --- | --- |
| `apps/mobile/.env` | URL + publishable key | Compiled into a public bundle. Nothing else may go here. |
| `apps/backoffice/.env.local` | URL, publishable key, `SUPABASE_SERVICE_ROLE_KEY` | Unprefixed key stays server-side; synced to the VPS by `deploy.sh`. |
| `.env.local` (repo root) | `SUPABASE_DB_URL` | The database password. Used only by `db:deploy`, from a developer machine. Never sent to the server. |

All gitignored. The repo tracks only `.env.example` templates.
