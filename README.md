# Mandigo

A coaching platform. Members get a mobile app; coaches get a backoffice where
they build training programmes exercise by exercise and write diet plans. Both
talk to one Supabase project.

This is the self-owned replacement for the Lovable prototype. The product spec it
implements lives in `../mandigo/docs/PRD.md`.

```
mandigo-app/
  apps/mobile/       Expo (React Native) app -- iOS, Android, and web
  apps/backoffice/   Next.js coach panel
  supabase/          migrations, seed data, and RLS tests
```

## How the coaching flow works

A coach opens a member and hits **Assign a programme**, names it (`Leg Day`),
picks movements from the 187-exercise library, sets sets/reps/rest per movement,
picks a day from the calendar, and saves. Saving lands back on that member's
training week. The member sees it under **Training** in the app.

Scheduling is two mutually exclusive columns on `workouts`:

| Column | Meaning |
| --- | --- |
| `scheduled_date` | This one calendar day. |
| `day_of_week` | Every week on that weekday, indefinitely. |

The calendar picker writes one or the other, and a check constraint stops both
being set -- otherwise "Monday" and "14 November" disagree the moment the 14th
is a Tuesday.

Under the hood that is three tables, not one:

| Table | What it holds |
| --- | --- |
| `exercises` | The library. Seeded globally; coaches add their own. |
| `workouts` | One programme. `user_id` null + `is_template` = reusable template; a real `user_id` = that member's copy. |
| `workout_exercises` | The prescription: which exercise, in what order, for how many sets and reps. |

Assigning a template **copies** it, so editing one member's sets later never
rewrites the template or anybody else's copy.

When the member ticks an exercise off, the app writes one `workout_session_sets`
row per prescribed set and a trigger recomputes the parent session's status --
`not_started` → `in_progress` → `completed`, and back again if they untick
something. The status is never written by a client: an app that saved the sets
and then died would otherwise leave a finished workout showing as unfinished on
the coach's screen, with nothing to notice it by. The coach sees the same state
on the member's week the moment it changes.

Diet plans are prose rather than rows (`diet_plans`) -- the coach writes the
programme as they would on paper, and a database trigger makes sure only one
plan per member is active at a time.

## Setup

### 1. Create a Supabase project

1. Sign up at <https://supabase.com> and create a new project (the free tier is enough).
2. Pick a database password and save it somewhere safe.
3. Wait for provisioning to finish (~2 minutes).
4. Turn **off** email confirmation under Authentication → Providers → Email, or
   sign-ups will sit unconfirmed.

### 2. Run the schema

Two ways, same result.

**Automatic (after the first time):**

```bash
npm run db:deploy
```

Rebuilds `setup.sql` and applies it to the live project in one transaction.
Needs `SUPABASE_DB_URL` in a gitignored `.env.local` at the repo root -- the
command prints exactly where to find it if it is missing.

The connection is verified against `supabase/prod-ca-2021.crt`, the root
certificate the dashboard links to under **Database Settings → SSL
configuration**. Supabase signs database certificates with its own root, which
is not in Node's default trust store, so without it the connection fails as
"self-signed certificate in certificate chain". Trust that one root; never
reach for `rejectUnauthorized: false`, which keeps the encryption but verifies
nothing and would expose the database password to anyone on the path.

> That connection string contains the **database password**, which is a
> different secret from the anon key and far more powerful. It belongs only in
> `.env.local` at the repo root, never in either app's env file.

**By hand:** open **SQL Editor** in the Supabase dashboard, paste all of
`supabase/setup.sql`, and press Run.

Either way, **run it again any time.** Every migration is written to be
replay-safe, so applying the whole file after adding a feature applies only what
is missing. There is no migration ledger to keep in sync and no separate upgrade
script -- a half-finished deploy is fixed by running the command again.

`setup.sql` is generated. After changing anything in `supabase/migrations/` or
`supabase/seed/`, run `npm run db:bundle` to rebuild it -- `npm run db:test`
applies the result twice, inside a transaction like the deploy does, and fails
if it has drifted or stopped being re-runnable.

### 3. Copy your credentials

In **Project Settings → API**, copy the **Project URL** and the **anon /
publishable** key.

```bash
cp apps/mobile/.env.example apps/mobile/.env
cp apps/backoffice/.env.example apps/backoffice/.env.local
```

Fill both files in with those two values.

> The `service_role` key must never go into `apps/mobile/.env`, and never into a
> `NEXT_PUBLIC_` or `EXPO_PUBLIC_` variable anywhere: those are compiled into the
> client bundle and handed to every visitor. It bypasses every row level security
> policy.
>
> The coach panel takes it as `SUPABASE_SERVICE_ROLE_KEY` (unprefixed, optional).
> That is the one place it belongs, and only because changing another account's
> email or password goes through Supabase's admin API, which accepts nothing
> else. Everything else -- every query, every programme, every diet plan -- runs
> on the signed-in admin's own session under RLS. Leave the key unset and the
> panel still works; only the two credential forms refuse.
>
> Two things keep it honest, and both were checked rather than assumed:
> `lib/supabase/admin.ts` imports `server-only`, so pulling it into a client
> component is a build error, and `deploy/deploy.sh` greps the built client
> bundles for the key and refuses to upload if it finds it.

### 4. Install and run

```bash
npm install                                  # repo root, for the RLS tests
npm install --prefix apps/mobile
npm install --prefix apps/backoffice

npm run mobile        # Expo -- press w for web, or scan the QR code
npm run backoffice    # http://localhost:3000
```

### 5. Make yourself a coach

Sign up through the mobile app, then run this once in the Supabase SQL editor:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

Now you can sign in to the backoffice.

## Going live

`deploy/README.md` has the full walkthrough. In short: two A records, one
`setup-server.sh` on the VPS, then `bash deploy/deploy.sh` from your laptop for
every release. The member app ships as static files; the coach panel runs as a
Node service behind nginx because its auth and every query it makes are
server-side.

## Tests

```bash
npm test
```

Two suites. `npm run db:test` runs the schema and every row level security policy against an in-process Postgres
(PGlite) and asserts that members cannot read each other's data, cannot promote
themselves to admin, cannot browse the coach's template library, cannot rewrite
another member's diet plan, and that the whole bundle stays safe to re-run. No
Docker or cloud project needed.

`npm test --prefix apps/backoffice` covers the calendar arithmetic behind the
scheduler -- month and year boundaries, leap years, and the daylight saving
changes that turn a naive "add seven days" into the wrong date.

## Notes

- One codebase serves phone and desktop: the Expo app's tab bar becomes a left
  sidebar above 768px (`src/components/side-nav.tsx`), so the web build reads as
  a website rather than a stretched phone screen.
- The two apps share a palette by hand: `apps/backoffice/app/globals.css` holds
  it in oklch, `apps/mobile/src/theme/index.ts` holds the hex conversions,
  because React Native has no oklch. Change one, change the other.
- There are no npm workspaces on purpose. Expo's Metro bundler and hoisted
  `node_modules` are a recurring source of breakage, so each app installs its own.
- `apps/backoffice/lib/types.ts` is a copy of `apps/mobile/src/lib/types.ts`. Once
  the Supabase project exists, replace both with generated types:
  `npx supabase gen types typescript --project-id <id>`.
