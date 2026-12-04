/**
 * TASK-12 P6: npm run backup:db
 * pg_dump -Fc of DATABASE_URL into BACKUP_DIR/bhini_<db>_<yyyyMMdd_HHmm>.dump,
 * then keeps the newest BACKUP_KEEP (default 14) dumps of that database.
 * The password reaches pg_dump through PGPASSWORD only: never on the command
 * line, never printed. Restore: docs/RUNBOOK.md (always into a NEW database).
 */
import { spawnSync } from 'child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'fs';
import { join, resolve } from 'path';

if (!process.env.DATABASE_URL && existsSync('.env'))
  process.loadEnvFile('.env');

function fail(message: string): never {
  console.error(`backup:db failed: ${message}`);
  process.exit(1);
}

const raw = process.env.DATABASE_URL;
if (!raw) fail('DATABASE_URL is not set');

let url: URL;
try {
  url = new URL(raw);
} catch {
  fail('DATABASE_URL is not a valid URL');
}
const db = decodeURIComponent(url.pathname.replace(/^\//, ''));
if (!db) fail('DATABASE_URL has no database name');

const keep = Number(process.env.BACKUP_KEEP ?? 14);
if (!Number.isInteger(keep) || keep < 1)
  fail('BACKUP_KEEP must be a whole number of 1 or more');

const dir = resolve(process.env.BACKUP_DIR ?? 'backups');
mkdirSync(dir, { recursive: true });

const now = new Date();
const p = (n: number) => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}_${p(now.getHours())}${p(now.getMinutes())}`;
const prefix = `bhini_${db}_`;
const file = join(dir, `${prefix}${stamp}.dump`);

const env: NodeJS.ProcessEnv = {
  ...process.env,
  PGHOST: url.hostname,
  PGPORT: url.port || '5432',
  PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password),
  PGDATABASE: db,
};
const sslmode = url.searchParams.get('sslmode');
if (sslmode) env.PGSSLMODE = sslmode;

const result = spawnSync('pg_dump', ['-Fc', '--no-owner', '-f', file], {
  env,
  stdio: ['ignore', 'inherit', 'inherit'],
});
if (result.error) fail(`could not run pg_dump (${result.error.message})`);
if (result.status !== 0) {
  rmSync(file, { force: true });
  fail(`pg_dump exited with ${result.status}`);
}
console.log(`backup:db wrote ${file} (${statSync(file).size} bytes)`);

const old = readdirSync(dir)
  .filter((f) => f.startsWith(prefix) && f.endsWith('.dump'))
  .sort()
  .reverse()
  .slice(keep);
for (const f of old) {
  rmSync(join(dir, f));
  console.log(`backup:db removed old ${f}`);
}
