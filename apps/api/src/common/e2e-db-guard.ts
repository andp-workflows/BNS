import { assertNotLiveDb, effectiveDatabaseUrl } from './db-guard';

/**
 * Jest setupFilesAfterEnv: an e2e suite that is switched on (TASKxx_E2E=1), and the
 * test/ app e2e suite, refuse to start against the live database.
 * Unit tests and switched-off e2e suites never touch a database and are not affected.
 */
const testPath = expect.getState().testPath ?? '';
const e2eOn = Object.entries(process.env).some(
  ([k, v]) => /_E2E$/.test(k) && v === '1',
);
if (
  /e2e-spec\.ts$/.test(testPath) ||
  (/\.e2e\.spec\.ts$/.test(testPath) && e2eOn)
) {
  // Tests never get the BHINI_ALLOW_LIVE_DB override: an empty env is passed on purpose.
  try {
    assertNotLiveDb('e2e tests', {}, effectiveDatabaseUrl());
  } catch {
    throw new Error(
      'e2e tests refused: the target database is bhini_naturals. Point DATABASE_URL at a disposable database (tests never run against the live one).',
    );
  }
}
