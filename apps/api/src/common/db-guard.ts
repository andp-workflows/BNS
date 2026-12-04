import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * TASK-15 close-out: scripts and tests must never write to the live database by accident.
 * The live database is `bhini_naturals`. Anything that writes outside the running API
 * (bootstrap-owner, seed, import-history, the e2e suites, the verify scripts) calls
 * `assertNotLiveDb` first. It refuses when the target is the live database, unless the
 * person running it sets BHINI_ALLOW_LIVE_DB=1 on purpose (for example the first Owner
 * on the production server; see docs/RUNBOOK.md). The e2e guard never honours the override.
 */
export const LIVE_DB_NAME = 'bhini_naturals';
export const LIVE_DB_OVERRIDE = 'BHINI_ALLOW_LIVE_DB';

type Env = Record<string, string | undefined>;

/** The database name in a postgres URL, or null when it cannot be read. */
export function databaseName(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
    return name || null;
  } catch {
    return null;
  }
}

/**
 * The URL Prisma will really use: DATABASE_URL from the environment, else the one in
 * apps/api/.env (Prisma and the API both fall back to that file).
 */
export function effectiveDatabaseUrl(
  env: Env = process.env,
  envFile = join(__dirname, '..', '..', '.env'),
): string | undefined {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  if (!existsSync(envFile)) return undefined;
  const line = readFileSync(envFile, 'utf8')
    .split(/\r?\n/)
    .find((l) => /^\s*DATABASE_URL\s*=/.test(l));
  return line
    ?.replace(/^\s*DATABASE_URL\s*=\s*/, '')
    .trim()
    .replace(/^["']|["']$/g, '');
}

/** Throws when `url` targets the live database and the override is not set to 1. */
export function assertNotLiveDb(
  what: string,
  env: Env = process.env,
  url: string | undefined = effectiveDatabaseUrl(env),
): void {
  if (databaseName(url)?.toLowerCase() !== LIVE_DB_NAME) return;
  if (env[LIVE_DB_OVERRIDE] === '1') return;
  throw new Error(
    `${what} refused: the target database is ${LIVE_DB_NAME}. ` +
      `Point DATABASE_URL at a disposable database, or set ${LIVE_DB_OVERRIDE}=1 ` +
      `if you really mean the live one.`,
  );
}
