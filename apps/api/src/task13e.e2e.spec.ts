import { spawn } from 'child_process';
import { existsSync, mkdtempSync, promises as fs } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';

import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

/**
 * TASK-13 WP-E (P06): TRUST_PROXY. Starts the built API (dist/main.js, run
 * `nest build` first) on a disposable DATABASE_URL. Gated by TASK13E_E2E=1.
 * Synthetic data only.
 */
const describeDatabase =
  process.env.TASK13E_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

const API_DIR = resolve(__dirname, '..');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describeDatabase('TASK-13 WP-E trust proxy (e2e)', () => {
  const prisma = new PrismaClient();
  const log: string[] = [];
  const email = 'task13e-staff@example.com';

  function startBuilt(port: number, extra: Record<string, string>) {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PORT: String(port),
      NODE_ENV: 'production',
      CORS_ORIGINS: 'http://localhost:5000',
      ...extra,
    };
    if (!extra.TRUST_PROXY) delete env.TRUST_PROXY;
    const child = spawn(process.execPath, [join(API_DIR, 'dist', 'main.js')], {
      cwd: mkdtempSync(join(tmpdir(), 'bhini-t13e-')),
      env,
    });
    let out = '';
    child.stdout.on('data', (d: Buffer) => (out += d.toString()));
    child.stderr.on('data', (d: Buffer) => (out += d.toString()));
    const exited = new Promise<void>((r) => child.on('exit', () => r()));
    return { child, exited, output: () => out };
  }
  async function waitUp(port: number) {
    for (let i = 0; i < 120; i++) {
      try {
        if ((await fetch(`http://127.0.0.1:${port}/health`)).status === 200)
          return true;
      } catch {
        /* not up yet */
      }
      await sleep(250);
    }
    return false;
  }
  const wrongLogin = (port: number, ip: string) =>
    fetch(`http://127.0.0.1:${port}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
      body: JSON.stringify({ email, password: 'wrong-password-1A' }),
    }).then((r) => r.status);

  beforeAll(async () => {
    expect(existsSync(join(API_DIR, 'dist', 'main.js'))).toBe(true);
    await prisma.user.create({
      data: {
        fullName: 'Task 13E Staff',
        email,
        password: await bcrypt.hash(`Pw-${Date.now()}A1`, 10),
        role: 'EMPLOYEE',
      },
    });
  });

  afterAll(async () => {
    if (process.env.TASK13E_API_LOG) {
      await fs.writeFile(
        process.env.TASK13E_API_LOG,
        `# TASK-13 WP-E API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | check | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    await prisma.$disconnect();
  });

  it('E4a TRUST_PROXY=loopback: 10 failed logins from 10.0.0.1 → 429 for that IP; 10.0.0.2 still 401', async () => {
    const s = startBuilt(4131, { TRUST_PROXY: 'loopback' });
    try {
      expect(await waitUp(4131)).toBe(true);
      const first: number[] = [];
      for (let i = 0; i < 10; i++)
        first.push(await wrongLogin(4131, '10.0.0.1'));
      const eleventh = await wrongLogin(4131, '10.0.0.1');
      const other = await wrongLogin(4131, '10.0.0.2');
      expect(first.every((c) => c === 401)).toBe(true);
      expect([eleventh, other]).toEqual([429, 401]);
      log.push(
        `| E4a | TRUST_PROXY=loopback: 10 × wrong login from 10.0.0.1, 11th, then 10.0.0.2 | 10 × 401, 429, 401 | — | ${first.filter((c) => c === 401).length} × 401, ${eleventh}, ${other} |`,
      );
    } finally {
      s.child.kill();
      await s.exited;
    }
  });

  it('E4b TRUST_PROXY unset (default): X-Forwarded-For is ignored, so both share one limit', async () => {
    const s = startBuilt(4132, {});
    try {
      expect(await waitUp(4132)).toBe(true);
      for (let i = 0; i < 10; i++) await wrongLogin(4132, '10.0.0.1');
      const other = await wrongLogin(4132, '10.0.0.2');
      expect(other).toBe(429);
      log.push(
        `| E4b | TRUST_PROXY unset: 10 × wrong login "from" 10.0.0.1, then "from" 10.0.0.2 | 429 (header ignored, behaviour unchanged) | — | ${other} |`,
      );
    } finally {
      s.child.kill();
      await s.exited;
    }
  });

  it('E4c an invalid TRUST_PROXY value stops the API at start', async () => {
    const s = startBuilt(4133, { TRUST_PROXY: 'not a value!' });
    await Promise.race([s.exited, sleep(60_000)]);
    const code = s.child.exitCode;
    if (code === null) s.child.kill();
    expect(code).not.toBe(0);
    expect(s.output()).toContain('TRUST_PROXY');
    log.push(
      `| E4c | TRUST_PROXY="not a value!" | refuses to start | — | exit ${code}; message mentions TRUST_PROXY |`,
    );
  });
});
