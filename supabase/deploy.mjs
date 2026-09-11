// Applies supabase/setup.sql to the live project in one command.
//
//   npm run db:deploy
//
// There is no migration ledger here on purpose. Every migration is written to be
// replay-safe (see 0001-0010), so the whole bundle is applied every time and
// converges on the same schema. That is one fewer piece of state to get out of
// sync with the database, and it means a half-finished deploy is fixed by
// running the command again rather than by hand-editing a version table.
//
// The connection string holds the database password, so it is read from the
// environment and never printed. Put it in .env.local at the repo root, which
// .gitignore already covers:
//
//   SUPABASE_DB_URL=postgresql://postgres:...@db.<ref>.supabase.co:5432/postgres

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

/** Minimal .env reader. Avoids a dependency for four lines of parsing, and
 *  leaves any variable already set in the real environment alone. */
function loadEnvFile(path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return;
  }
  for (const line of text.split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key]) continue;
    process.env[key] = rawValue.replace(/^["']|["']$/g, '');
  }
}

loadEnvFile(join(root, '.env.local'));

const url = process.env.SUPABASE_DB_URL;

if (!url) {
  console.error(`
Missing SUPABASE_DB_URL.

  1. Supabase dashboard -> Project Settings -> Database -> Connection string
  2. Pick "URI" and the DIRECT connection on port 5432.
     The transaction pooler on 6543 cannot run all the DDL in setup.sql.
  3. Replace [YOUR-PASSWORD] with your database password.
  4. Put it in ${join(root, '.env.local')} as:

     SUPABASE_DB_URL=postgresql://postgres:PASSWORD@db.<ref>.supabase.co:5432/postgres

That file is gitignored. This is the database password, not the anon key --
it is not the same secret, and it must never reach either app.
`);
  process.exit(1);
}

// The generated .env.local ships with a placeholder. Catching it here turns a
// confusing "password authentication failed" into the actual instruction.
if (url.includes('REPLACE_WITH_YOUR_DB_PASSWORD')) {
  console.error(`
SUPABASE_DB_URL still has the placeholder password in it.

  Open ${join(root, '.env.local')} and replace

    REPLACE_WITH_YOUR_DB_PASSWORD

  with your database password from
  Supabase -> Project Settings -> Database -> Connection string.
`);
  process.exit(1);
}

const sql = readFileSync(join(here, 'setup.sql'), 'utf8');

// Supabase signs database certificates with its own root, which is not in
// Node's default trust store -- so a plain connection fails with "self-signed
// certificate in certificate chain".
//
// The fix is to trust that one root, NOT to set rejectUnauthorized: false.
// Turning verification off still encrypts, but authenticates nothing: anyone
// able to intercept the connection could present their own certificate and read
// the database password out of the handshake. prod-ca-2021.crt is the file the
// dashboard links to under Database Settings -> SSL configuration, fetched over
// HTTPS from Supabase rather than from the server being verified.
const ca = readFileSync(join(here, 'prod-ca-2021.crt'), 'utf8');
const client = new pg.Client({ connectionString: url, ssl: { ca, rejectUnauthorized: true } });

// Never echo the URL itself; the password is in it.
const host = (() => {
  try {
    return new URL(url).host;
  } catch {
    return 'the configured host';
  }
})();

try {
  await client.connect();
} catch (err) {
  console.error(`Could not connect to ${host}.\n  ${err.message}`);
  if (/self-signed|certificate|unable to verify/i.test(err.message)) {
    console.error(
      '\nThat is a certificate problem, not a wrong password.\n' +
        'supabase/prod-ca-2021.crt may be out of date -- the dashboard links to\n' +
        'the current one under Database Settings -> SSL configuration.',
    );
  }
  process.exit(1);
}

console.log(`Applying setup.sql to ${host} ...`);

try {
  // One transaction: a failure halfway through leaves the schema exactly as it
  // was, rather than half-migrated with no record of how far it got.
  await client.query('begin');
  await client.query(sql);
  await client.query('commit');
  console.log('Done. Schema and seed library are up to date.');
} catch (err) {
  await client.query('rollback').catch(() => {});
  console.error(`\nFailed, and nothing was changed.\n  ${err.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
