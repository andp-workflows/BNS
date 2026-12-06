// TASK-22: (re)load the synthetic demo data into the STAGING database, through the staging API.
// Never real data. Wipes bhini_staging first. Only a database named bhini_staging is accepted.
//
//   $env:STAGING_DATABASE_URL = '<Render External Database URL>'   # must end in /bhini_staging
//   $env:STAGING_API_URL      = 'https://<api>.onrender.com'
//   node scripts/staging/seed.mjs
//
// Logins and the website service secrets are kept in apps/shop/.demo/bhini_staging*.json (gitignored) and printed.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const STATE = join(ROOT, 'apps', 'shop', '.demo');
const dbUrlRaw = process.env.STAGING_DATABASE_URL;
const apiUrl = (process.env.STAGING_API_URL ?? '').replace(/\/+$/, '');
if (!dbUrlRaw || !apiUrl) {
  console.error('Set STAGING_DATABASE_URL (Render External Database URL) and STAGING_API_URL first.');
  process.exit(2);
}
const name = decodeURIComponent(new URL(dbUrlRaw).pathname.replace(/^\//, ''));
if (name !== 'bhini_staging') {
  console.error(`Refused: STAGING_DATABASE_URL names "${name}"; only bhini_staging may be seeded.`);
  process.exit(2);
}
if (process.env.BHINI_ALLOW_LIVE_DB) {
  console.error('Refused: BHINI_ALLOW_LIVE_DB is set.');
  process.exit(2);
}
if (!/^https:\/\//.test(apiUrl) || /localhost|127\.0\.0\.1/.test(apiUrl)) {
  console.error('Refused: STAGING_API_URL must be the https staging API.');
  process.exit(2);
}

// Staging logins: generated once on this machine, reused on a reseed.
mkdirSync(STATE, { recursive: true });
const loginsFile = join(STATE, 'bhini_staging.logins.json');
const pw = () => `Stg-${randomBytes(9).toString('base64url')}`;
const logins = existsSync(loginsFile) ? JSON.parse(readFileSync(loginsFile, 'utf8')) : { owner: pw(), staff: pw() };
writeFileSync(loginsFile, JSON.stringify(logins));

// The shared demo tools read these when they load.
Object.assign(process.env, { DEMO_DB: 'bhini_staging', DEMO_API_URL: apiUrl, DEMO_OWNER_PASSWORD: logins.owner, DEMO_STAFF_PASSWORD: logins.staff });
const L = await import('../demo/lib.mjs');
const { seed } = await import('../demo/seed.mjs');
const url = L.dbUrl('bhini_staging'); // the guard again

const step = (t) => console.log(`- ${t}`);
// TASK-25: a fresh clone has no dependencies yet; install them (pnpm on PATH, or the bundled one: L.pnpmPath).
if (!existsSync(join(ROOT, 'apps', 'api', 'node_modules', 'prisma', 'build', 'index.js'))) {
  step(`installing dependencies with ${L.pnpmPath()} (once)`);
  L.pnpm(['install', '--frozen-lockfile']);
}
// The Owner bootstrap imports the generated Prisma client (UserRole); a fresh install has none yet.
step('generating the Prisma client');
L.pnpm(['--filter', 'api', 'exec', 'prisma', 'generate']);
step('waking the staging API (the free plan sleeps; up to 2 minutes)');
for (let i = 0; ; i++) {
  try {
    if ((await fetch(`${apiUrl}/health`, { signal: AbortSignal.timeout(70_000) })).ok) break;
  } catch {
    /* still waking */
  }
  if (i >= 6) throw new Error('the staging API did not answer /health');
  await L.sleep(10_000);
}

const prisma = (args, input) => {
  const r = spawnSync(process.execPath, [join(ROOT, 'apps', 'api', 'node_modules', 'prisma', 'build', 'index.js'), ...args], {
    cwd: join(ROOT, 'apps', 'api'), env: { ...process.env, DATABASE_URL: url }, input, encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`prisma ${args.slice(0, 2).join(' ')} failed:\n${L.mask(r.stdout + r.stderr)}`);
};
step('emptying bhini_staging and running the migrations');
prisma(['db', 'execute', '--url', url, '--stdin'], 'DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
prisma(['migrate', 'deploy']);

step('loading the synthetic demo data through the staging API');
const r = await seed();
step(`loaded ${r.products} products, markets, customers and website orders (all synthetic)`);

const s = L.secrets();
console.log(`
Staging logins (OPS):
  Owner  ${L.OWNER.email}  ${L.OWNER.password}
  Staff  ${L.STAFF.email}  ${L.STAFF.password}
Website service account (paste into the Vercel shop project):
  SHOP_OPS_EMAIL=${L.SERVICE.email}
  SHOP_OPS_PASSWORD=${s.servicePassword}
  SHOP_SESSION_SECRET=${s.sessionSecret}
(kept in apps/shop/.demo/bhini_staging*.json, never in git)`);
