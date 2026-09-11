// Applies every migration to an in-memory Postgres (PGlite) and asserts the
// access rules hold. No Docker, no cloud project, no credentials needed.
//
//   npm run db:test
//
// The whole admin/member split rests on these policies, so run this after any
// change to supabase/migrations.

import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const db = await new PGlite();

// Stand-in for the auth schema Supabase manages for us.
await db.exec(`
  create schema if not exists auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb default '{}'::jsonb
  );
  create or replace function auth.uid() returns uuid
    language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`);

for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
  try {
    await db.exec(readFileSync(join(migrationsDir, file), 'utf8'));
  } catch (err) {
    console.error(`Migration ${file} failed:\n  ${err.message}`);
    process.exit(1);
  }
}

// Applied twice: seeding must stay safe to re-run against an existing project.
const seedDir = join(migrationsDir, '..', 'seed');
const seedSql = readdirSync(seedDir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(seedDir, f), 'utf8'))
  .join('\n');
let seedOk = true;
let seedError = '';
try {
  await db.exec(seedSql);
  await db.exec(seedSql);
} catch (err) {
  seedOk = false;
  seedError = err.message;
}

// Supabase serves the API as a non-superuser, which is what makes RLS apply.
await db.exec(`
  create role authenticated nologin;
  grant usage on schema public to authenticated;
  grant all on all tables in schema public to authenticated;
  grant execute on all functions in schema public to authenticated;
`);

const ADMIN = '00000000-0000-0000-0000-0000000000a1';
const ALICE = '00000000-0000-0000-0000-0000000000b1';
const BOB = '00000000-0000-0000-0000-0000000000b2';
// Promoted to admin by the "admin can promote a member" check below, so any
// later "a member cannot see X" assertion has to use CARL instead.
const CARL = '00000000-0000-0000-0000-0000000000b3';

await db.exec(`
  insert into auth.users (id, email) values
    ('${ADMIN}','admin@mandigo.app'), ('${ALICE}','alice@example.com'),
    ('${BOB}','bob@example.com'), ('${CARL}','carl@example.com');
  update public.profiles set role='admin' where id='${ADMIN}';
  insert into public.tasks (user_id, title) values
    ('${ALICE}','Alice private task'), ('${BOB}','Bob private task');
`);

// SET LOCAL only applies inside a transaction, so the statement must run in one.
async function as(uid, sql) {
  try {
    await db.exec(`begin; set local role authenticated; set local request.jwt.claim.sub = '${uid}';`);
    const rows = (await db.query(sql)).rows;
    await db.exec('commit;');
    return { ok: true, rows };
  } catch (e) {
    await db.exec('rollback;').catch(() => {});
    return { ok: false, error: e.message };
  }
}

const results = [];
const check = (name, pass, detail = '') => results.push({ name, pass, detail });

let r = await as(ALICE, 'select title from public.tasks');
check('member sees only their own tasks',
  r.ok && r.rows.length === 1 && r.rows[0].title === 'Alice private task',
  r.ok ? `saw ${r.rows.length}` : r.error);

r = await as(ADMIN, 'select title from public.tasks');
check('admin sees all tasks (backoffice)', r.ok && r.rows.length === 2, r.ok ? `saw ${r.rows.length}` : r.error);

r = await as(ALICE, `update public.tasks set title='hacked' where user_id='${BOB}' returning id`);
check("member cannot edit another member's task", r.ok && r.rows.length === 0,
  r.ok ? `modified ${r.rows.length} rows` : r.error);

r = await as(ALICE, `update public.profiles set role='admin' where id='${ALICE}' returning role`);
check('member cannot self-promote to admin', !r.ok, r.ok ? 'ESCALATED' : 'blocked');

r = await as(ALICE, `update public.profiles set full_name='Alice A' where id='${ALICE}' returning full_name`);
check('member can still edit their own name', r.ok && r.rows.length === 1, r.ok ? 'ok' : r.error);

r = await as(ADMIN, `update public.profiles set role='admin' where id='${BOB}' returning role`);
check('admin can promote a member', r.ok && r.rows[0]?.role === 'admin', r.ok ? 'ok' : r.error);

r = await as(ALICE, 'select email from public.profiles');
check('member cannot read other profiles', r.ok && r.rows.length === 1, r.ok ? `saw ${r.rows.length}` : r.error);

await db.exec(`insert into public.tasks (user_id,title) values ('${ALICE}','completion test')`);
r = await as(ALICE, `update public.tasks set status='completed' where title='completion test' returning completed_at`);
check('completed_at is set automatically', r.ok && r.rows[0]?.completed_at != null, r.ok ? 'ok' : r.error);

r = await as(ALICE, `update public.tasks set status='not_started' where title='completion test' returning completed_at`);
check('completed_at clears when reopened', r.ok && r.rows[0]?.completed_at === null, r.ok ? 'ok' : r.error);

check('seed.sql applies and is re-runnable', seedOk, seedError);

const { rows: pushDay } = await db.query(`
  select e.name from public.workout_exercises we
  join public.exercises e on e.id = we.exercise_id
  join public.workouts w on w.id = we.workout_id
  where w.name = 'Push Day Workout' order by we.position
`);
check('seeded Push Day has its 4 exercises exactly once', pushDay.length === 4,
  `got ${pushDay.length}: ${pushDay.map((x) => x.name).join(', ')}`);

// A coach can prescribe the same movement twice in one session (heavy first,
// burnout last). 0008 dropped the index that used to forbid it, so this guards
// against it coming back.
const { rows: prog } = await db.query(`
  insert into public.workouts (name, is_template) values ('Repeat check', false) returning id
`);
let repeatOk = true;
let repeatDetail = '';
try {
  await db.exec(`
    insert into public.workout_exercises (workout_id, exercise_id, position, sets, reps)
    select '${prog[0].id}', e.id, p.n, 3, '8'
    from public.exercises e, (values (1), (2)) as p(n)
    where e.is_global and e.name = 'Squat';
  `);
} catch (err) {
  repeatOk = false;
  repeatDetail = err.message;
}
check('an exercise can be prescribed twice in one programme', repeatOk, repeatDetail);

// The coach builds programmes by picking from this list, so a thin library is a
// product bug, not just missing data.
const { rows: libSize } = await db.query(
  `select count(*)::int as n from public.exercises where is_global`,
);
check('exercise library is stocked', libSize[0].n >= 150, `only ${libSize[0].n} global exercises`);

const { rows: libGroups } = await db.query(
  `select count(distinct muscle_group)::int as n from public.exercises where is_global`,
);
check('library covers the whole body', libGroups[0].n >= 15, `only ${libGroups[0].n} muscle groups`);

// A member must see the programmes prescribed for them and nothing else --
// not another member's, and not the coach's template drafts.
await db.exec(`
  insert into public.workouts (name, user_id, is_template, day_of_week) values
    ('Alice Monday Push', '${ALICE}', false, 1),
    ('Alice Thursday Legs', '${ALICE}', false, 4),
    ('Bob Monday Push', '${BOB}', false, 1);
`);

r = await as(ALICE, `select name from public.workouts order by name`);
check('member sees only their own programmes',
  r.ok && r.rows.length === 2 && r.rows.every((x) => x.name.startsWith('Alice')),
  r.ok ? `saw ${r.rows.length}: ${r.rows.map((x) => x.name).join(', ')}` : r.error);

r = await as(ALICE, `select name from public.workouts where is_template`);
check('member cannot browse the coach template library', r.ok && r.rows.length === 0,
  r.ok ? `saw ${r.rows.length} templates` : r.error);

r = await as(ADMIN, `select name from public.workouts where is_template`);
check('coach still sees the template library', r.ok && r.rows.length > 0,
  r.ok ? `saw ${r.rows.length}` : r.error);

// The weekly view groups by this column, so an out-of-range day would put a
// programme on a day that does not exist.
let dayOk = false;
try {
  await db.exec(`insert into public.workouts (name, user_id, day_of_week) values ('Bad day', '${ALICE}', 8)`);
} catch {
  dayOk = true;
}
check('day_of_week is constrained to a real weekday', dayOk, 'accepted day 8');

// A programme is scheduled one way or the other, never both, or the week view
// has two contradictory answers for where it belongs.
let bothOk = false;
try {
  await db.exec(`
    insert into public.workouts (name, user_id, day_of_week, scheduled_date)
    values ('Confused schedule', '${ALICE}', 1, '2026-11-14')
  `);
} catch {
  bothOk = true;
}
check('a programme cannot be both weekly and dated', bothOk, 'accepted both at once');

await db.exec(`
  insert into public.workouts (name, user_id, scheduled_date)
  values ('Alice deload', '${ALICE}', '2026-11-14');
`);
r = await as(ALICE, `select name from public.workouts where scheduled_date = '2026-11-14'`);
check('a dated programme is readable by its member',
  r.ok && r.rows.length === 1 && r.rows[0].name === 'Alice deload',
  r.ok ? `saw ${r.rows.length}` : r.error);

r = await as(CARL, `select name from public.workouts where scheduled_date = '2026-11-14'`);
check('a dated programme stays hidden from other members', r.ok && r.rows.length === 0,
  r.ok ? `saw ${r.rows.length}` : r.error);

// Training progress. The coach's view of "did they do it" is the session
// status, and it is derived from the sets rather than set by the app.
const { rows: sess } = await db.query(`
  insert into public.workouts (name, user_id, day_of_week) values ('Alice Push', '${ALICE}', 2)
  returning id
`);
const workoutId = sess[0].id;
await db.exec(`
  insert into public.workout_exercises (workout_id, exercise_id, position, sets, reps)
  select '${workoutId}', e.id, row_number() over (order by e.name), 3, '10'
  from public.exercises e where e.is_global and e.name in ('Bench Press', 'Lat Pulldown');
`);
const { rows: sRow } = await db.query(`
  insert into public.workout_sessions (user_id, workout_id, scheduled_for)
  values ('${ALICE}', '${workoutId}', current_date) returning id, status
`);
const sessionId = sRow[0].id;
check('a fresh session starts not_started', sRow[0].status === 'not_started', sRow[0].status);

// Finish one of the two exercises: 3 of 6 prescribed sets.
await db.exec(`
  insert into public.workout_session_sets (session_id, workout_exercise_id, set_number, is_completed)
  select '${sessionId}', we.id, g.n, true
  from public.workout_exercises we, generate_series(1, 3) as g(n)
  where we.workout_id = '${workoutId}' and we.position = 1;
`);
let { rows: mid } = await db.query(`select status from public.workout_sessions where id = '${sessionId}'`);
check('half-finished reads as in_progress', mid[0].status === 'in_progress', mid[0].status);

// Finish the second exercise too.
await db.exec(`
  insert into public.workout_session_sets (session_id, workout_exercise_id, set_number, is_completed)
  select '${sessionId}', we.id, g.n, true
  from public.workout_exercises we, generate_series(1, 3) as g(n)
  where we.workout_id = '${workoutId}' and we.position = 2;
`);
let { rows: done } = await db.query(
  `select status, completed_at, started_at from public.workout_sessions where id = '${sessionId}'`,
);
check('every set done flips the session to completed',
  done[0].status === 'completed' && done[0].completed_at != null && done[0].started_at != null,
  `${done[0].status}, completed_at=${done[0].completed_at}`);

// Unticking has to walk it back, including the timestamp.
await db.exec(`
  delete from public.workout_session_sets
  where session_id = '${sessionId}'
    and workout_exercise_id in (
      select id from public.workout_exercises where workout_id = '${workoutId}' and position = 2
    );
`);
({ rows: mid } = await db.query(
  `select status, completed_at from public.workout_sessions where id = '${sessionId}'`,
));
check('reopening clears the completion stamp',
  mid[0].status === 'in_progress' && mid[0].completed_at === null,
  `${mid[0].status}, completed_at=${mid[0].completed_at}`);

r = await as(ADMIN, `select status from public.workout_sessions where id = '${sessionId}'`);
check('the coach can see a member progress', r.ok && r.rows.length === 1,
  r.ok ? `saw ${r.rows.length}` : r.error);

r = await as(CARL, `select status from public.workout_sessions where id = '${sessionId}'`);
check('another member cannot see that progress', r.ok && r.rows.length === 0,
  r.ok ? `saw ${r.rows.length}` : r.error);

// Diet plans: written by a coach, readable only by the member they are for.
await db.exec(`
  insert into public.diet_plans (user_id, created_by, title, body) values
    ('${ALICE}', '${ADMIN}', 'Alice cut phase', 'High protein, 2200 kcal.'),
    ('${BOB}', '${ADMIN}', 'Bob bulk phase', 'Surplus, 3200 kcal.');
`);

r = await as(ALICE, 'select title from public.diet_plans');
check('member sees only their own diet plan',
  r.ok && r.rows.length === 1 && r.rows[0].title === 'Alice cut phase',
  r.ok ? `saw ${r.rows.length}` : r.error);

r = await as(ALICE, `update public.diet_plans set body='hacked' where user_id='${BOB}' returning id`);
check("member cannot rewrite another member's diet plan", r.ok && r.rows.length === 0,
  r.ok ? `modified ${r.rows.length} rows` : r.error);

// Assigning a new plan must retire the old one, or the member sees two
// contradictory programmes at once.
await db.exec(`
  insert into public.diet_plans (user_id, created_by, title, body)
  values ('${ALICE}', '${ADMIN}', 'Alice maintenance', 'Back to 2800 kcal.');
`);
const { rows: active } = await db.query(
  `select title from public.diet_plans where user_id='${ALICE}' and is_active`,
);
check('assigning a diet plan retires the previous one',
  active.length === 1 && active[0].title === 'Alice maintenance',
  `${active.length} active: ${active.map((x) => x.title).join(', ')}`);

// setup.sql is generated, so it can silently go stale. This is the guard: it must
// still build the same schema on a database that has never seen a migration.
const fresh = await new PGlite();
await fresh.exec(`
  create schema if not exists auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb default '{}'::jsonb
  );
  create or replace function auth.uid() returns uuid
    language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`);
let bundleOk = true;
let bundleDetail = '';
try {
  // Applied twice on purpose. `npm run db:deploy` sends the whole bundle every
  // time and relies on replay-safety instead of a migration ledger, so a second
  // run has to be a no-op rather than an error.
  //
  // Wrapped in a transaction to match deploy.mjs: some statements behave
  // differently inside one, and a test that proves the loose case would not
  // prove the case that actually ships.
  const setupSql = readFileSync(join(migrationsDir, '..', 'setup.sql'), 'utf8');
  for (const pass of [1, 2]) {
    void pass;
    await fresh.exec('begin');
    await fresh.exec(setupSql);
    await fresh.exec('commit');
  }
  const { rows } = await fresh.query(`
    select count(*)::int as n from pg_class c
    join pg_namespace ns on ns.oid = c.relnamespace
    where ns.nspname = 'public' and c.relkind = 'r'
  `);
  const { rows: mine } = await db.query(`
    select count(*)::int as n from pg_class c
    join pg_namespace ns on ns.oid = c.relnamespace
    where ns.nspname = 'public' and c.relkind = 'r'
  `);
  bundleOk = rows[0].n === mine[0].n;
  bundleDetail = `setup.sql built ${rows[0].n} tables, migrations built ${mine[0].n} -- run npm run db:bundle`;
} catch (err) {
  bundleOk = false;
  bundleDetail = `${err.message} -- run npm run db:bundle`;
}
check('setup.sql builds the same schema, and is safe to re-run', bundleOk, bundleDetail);

const { rows: unprotected } = await db.query(`
  select c.relname from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname='public' and c.relkind='r' and c.relrowsecurity=false
`);
check('every table has RLS enabled', unprotected.length === 0, unprotected.map((x) => x.relname).join(', '));

for (const { name, pass, detail } of results) {
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass ? '' : `  <-- ${detail}`}`);
}
const failed = results.filter((x) => !x.pass).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
