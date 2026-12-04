import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { spawnSync } from 'child_process';

import {
  assertNotLiveDb,
  databaseName,
  effectiveDatabaseUrl,
  LIVE_DB_OVERRIDE,
} from './db-guard';

const LIVE = 'postgresql://u:x@localhost:5432/bhini_naturals';
const LIVE_Q = 'postgresql://u:x@localhost:5432/Bhini_Naturals?schema=public';
const DISPOSABLE = 'postgresql://u:x@localhost:5432/bhini_t15_regress';

describe('db-guard (TASK-15 close-out)', () => {
  it('reads the database name from a URL', () => {
    expect(databaseName(LIVE)).toBe('bhini_naturals');
    expect(databaseName(LIVE_Q)).toBe('Bhini_Naturals');
    expect(databaseName('not a url')).toBeNull();
    expect(databaseName(undefined)).toBeNull();
  });

  it('refuses the live database (any case, with a query string)', () => {
    expect(() => assertNotLiveDb('seed', {}, LIVE)).toThrow(
      /seed refused: the target database is bhini_naturals/,
    );
    expect(() => assertNotLiveDb('seed', {}, LIVE_Q)).toThrow(/refused/);
  });

  it('allows a disposable database, and the live one only with the override = 1', () => {
    expect(() => assertNotLiveDb('seed', {}, DISPOSABLE)).not.toThrow();
    expect(() =>
      assertNotLiveDb('seed', { [LIVE_DB_OVERRIDE]: '1' }, LIVE),
    ).not.toThrow();
    expect(() =>
      assertNotLiveDb('seed', { [LIVE_DB_OVERRIDE]: 'true' }, LIVE),
    ).toThrow(/refused/);
  });

  it('falls back to the .env file when DATABASE_URL is not set (the earlier near-miss)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dbguard-'));
    const envFile = join(dir, '.env');
    writeFileSync(envFile, `PORT=4000\nDATABASE_URL="${LIVE}"\n`);
    expect(effectiveDatabaseUrl({}, envFile)).toBe(LIVE);
    expect(effectiveDatabaseUrl({ DATABASE_URL: DISPOSABLE }, envFile)).toBe(
      DISPOSABLE,
    );
    expect(() =>
      assertNotLiveDb('bootstrap-owner', {}, effectiveDatabaseUrl({}, envFile)),
    ).toThrow(/refused/);
  });

  it('bootstrap-owner stops before touching the database when aimed at bhini_naturals', () => {
    const env = { ...process.env, DATABASE_URL: LIVE };
    delete env[LIVE_DB_OVERRIDE];
    Object.assign(env, {
      BOOTSTRAP_OWNER_NAME: 'Guard Test',
      BOOTSTRAP_OWNER_EMAIL: 'guard@example.test',
      BOOTSTRAP_OWNER_PASSWORD: 'not-used-123',
    });
    const r = spawnSync(
      process.execPath,
      [
        require.resolve('ts-node/dist/bin'),
        '--transpile-only',
        join(__dirname, '..', '..', 'prisma', 'bootstrap-owner.ts'),
      ],
      { env, encoding: 'utf8', cwd: join(__dirname, '..', '..') },
    );
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/bootstrap-owner refused/);
  }, 60000);
});
