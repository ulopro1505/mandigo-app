// Concatenates every migration plus every seed file into setup.sql, so a fresh
// project can be set up with a single paste into the Supabase SQL editor.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const sqlIn = (dir) =>
  readdirSync(join(here, dir))
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => `${dir}/${f}`);

// Migrations build the schema; seeds fill it. Both are ordered by filename.
const files = [...sqlIn('migrations'), ...sqlIn('seed')];

const header = `-- Mandigo: full database setup, in one file.
--
-- GENERATED -- do not edit by hand. Regenerate after changing any migration or
-- seed file:
--   npm run db:bundle
--
-- Paste the whole file into the Supabase SQL editor and press Run. It creates
-- every table and row level security policy, then loads the starter library.
`;

const body = files
  .map((f) => {
    const rule = '-- ' + '='.repeat(75);
    return `\n\n${rule}\n-- ${f}\n${rule}\n\n${readFileSync(join(here, f), 'utf8')}`;
  })
  .join('');

writeFileSync(join(here, 'setup.sql'), header + body);
console.log(`setup.sql written from ${files.length} files`);
