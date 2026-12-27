// TASK-17 demo tooling: shared helpers. Never touches bhini_naturals; only databases named below.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const STATE = join(ROOT, 'apps', 'shop', '.demo'); // gitignored
export const DB = process.env.DEMO_DB ?? 'bhini_demo';
export const PORTS = { api: Number(process.env.DEMO_API_PORT ?? 4000), web: Number(process.env.DEMO_WEB_PORT ?? 5000), shop: Number(process.env.DEMO_SHOP_PORT ?? 5100) };
// TASK-22: the staging seed points the tools at the staging API (scripts/staging/seed.mjs).
// TASK-29: DEMO_HOST = this laptop's address in the Wi-Fi, so a phone can open the demo (scripts/demo/lan.ps1).
const HOST = process.env.DEMO_HOST || 'localhost';
export const API = (process.env.DEMO_API_URL ?? `http://${HOST}:${PORTS.api}`).replace(/\/+$/, '');
export const SHOP = `http://${HOST}:${PORTS.shop}`;
export const WEB = `http://${HOST}:${PORTS.web}`;

/** The allow list: the demo database, the staging database (TASK-22) and the shop's throw-away test databases. Everything else is refused. */
export function assertDemoDb(name) {
  if (!/^bhini_(demo|staging|golive_rehearsal|t17_[a-z0-9_]+)$/.test(name)) throw new Error(`demo scripts refused: "${name}" is not bhini_demo, bhini_staging, bhini_golive_rehearsal or bhini_t17_*`);
  if (process.env.BHINI_ALLOW_LIVE_DB) throw new Error('demo scripts refused: BHINI_ALLOW_LIVE_DB is set');
}

/** Server and login from apps/api/.env; the database name is ALWAYS replaced. */
function baseUrl() {
  const line = readFileSync(join(ROOT, 'apps', 'api', '.env'), 'utf8').split(/\r?\n/).find((l) => /^\s*DATABASE_URL\s*=/.test(l));
  if (!line) throw new Error('apps/api/.env has no DATABASE_URL');
  return new URL(line.replace(/^\s*DATABASE_URL\s*=\s*/, '').trim().replace(/^["']|["']$/g, ''));
}
export function dbUrl(name = DB) {
  assertDemoDb(name);
  // TASK-22: staging is on another server; its URL must name the same allowed database.
  const remote = process.env.STAGING_DATABASE_URL;
  if (remote) {
    const n = decodeURIComponent(new URL(remote).pathname.replace(/^\//, ''));
    if (n !== name) throw new Error(`demo scripts refused: STAGING_DATABASE_URL names "${n}", not ${name}`);
    return remote;
  }
  const u = baseUrl();
  u.pathname = `/${name}`;
  return u.toString();
}
function adminUrl() {
  const u = baseUrl();
  u.pathname = '/postgres';
  return u.toString();
}

const prismaBin = join(ROOT, 'apps', 'api', 'node_modules', 'prisma', 'build', 'index.js');
function prisma(args, { env = {}, input } = {}) {
  const r = spawnSync(process.execPath, [prismaBin, ...args], { cwd: join(ROOT, 'apps', 'api'), env: { ...process.env, ...env }, input, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`prisma ${args.slice(0, 2).join(' ')} failed:\n${mask(r.stdout + r.stderr)}`);
}
export const mask = (s) => String(s).replace(/(postgres(?:ql)?:\/\/[^:]+:)[^@]+@/g, '$1***@').replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '***');

export function recreateDb() {
  assertDemoDb(DB);
  for (const sql of [`DROP DATABASE IF EXISTS ${DB} WITH (FORCE);`, `CREATE DATABASE ${DB};`]) prisma(['db', 'execute', '--url', adminUrl(), '--stdin'], { input: sql });
  prisma(['migrate', 'deploy'], { env: { DATABASE_URL: dbUrl() } });
}
export function dropDb() {
  assertDemoDb(DB);
  prisma(['db', 'execute', '--url', adminUrl(), '--stdin'], { input: `DROP DATABASE IF EXISTS ${DB} WITH (FORCE);` });
}

/**
 * TASK-25: pnpm on PATH; else BHINI_PNPM; else a pnpm that ships next to this Node (a bundled runtime's
 * dependencies/bin/fallback/pnpm.cmd), so the scripts also run where pnpm was never installed.
 */
let pnpmCmd;
export function pnpmPath() {
  if (pnpmCmd) return pnpmCmd;
  if (spawnSync('pnpm --version', { encoding: 'utf8', shell: true }).status === 0) return (pnpmCmd = 'pnpm');
  const bin = dirname(process.execPath);
  for (const c of [process.env.BHINI_PNPM, join(bin, '..', '..', 'bin', 'fallback', 'pnpm.cmd'), join(bin, 'pnpm.cmd'), join(bin, 'pnpm')])
    if (c && existsSync(c)) return (pnpmCmd = `"${c}"`);
  throw new Error('pnpm was not found: install it (npm i -g pnpm) or set BHINI_PNPM to its full path.');
}

export function pnpm(args, env = {}) {
  // This Node first on PATH, so a bundled pnpm finds it.
  const key = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  const path = `${dirname(process.execPath)}${process.platform === 'win32' ? ';' : ':'}${process.env[key] ?? ''}`;
  const r = spawnSync(`${pnpmPath()} ${args.join(' ')}`, { cwd: ROOT, env: { ...process.env, [key]: path, ...env }, encoding: 'utf8', shell: true });
  if (r.status !== 0) throw new Error(`pnpm ${args.join(' ')} failed:\n${mask((r.stdout ?? '') + (r.stderr ?? '')).slice(-2500)}`);
  return r.stdout;
}

// ---------- demo credentials ----------
// Staging (TASK-22) passes its own generated passwords; the local demo keeps the documented ones.
export const OWNER = { name: 'Owner Demo', email: 'owner@demo.local', password: process.env.DEMO_OWNER_PASSWORD || 'DemoOwner2026' };
export const STAFF = { name: 'Priya D', email: 'staff@demo.local', password: process.env.DEMO_STAFF_PASSWORD || 'DemoStaff2026' };
export const SERVICE = { name: 'Website', email: 'website@demo.local' };
const secretsFile = () => join(STATE, `${DB}.json`);
/** The service password and cookie secret are made on this machine and never leave apps/shop/.demo. */
export function secrets(fresh = false) {
  mkdirSync(STATE, { recursive: true });
  if (!fresh && existsSync(secretsFile())) return JSON.parse(readFileSync(secretsFile(), 'utf8'));
  const s = { servicePassword: randomBytes(18).toString('base64url'), sessionSecret: randomBytes(32).toString('base64url') };
  writeFileSync(secretsFile(), JSON.stringify(s));
  return s;
}

// ---------- processes ----------
const next = (app) => join(ROOT, 'apps', app, 'node_modules', 'next', 'dist', 'bin', 'next');
const jobs = {
  api: () => ({
    cwd: join(ROOT, 'apps', 'api'), args: ['dist/main.js'],
    env: { NODE_ENV: 'production', DATABASE_URL: dbUrl(), PORT: String(PORTS.api), CORS_ORIGINS: WEB, TRUST_PROXY: 'loopback' },
  }),
  web: () => ({ cwd: join(ROOT, 'apps', 'web'), args: [next('web'), 'start', '-p', String(PORTS.web)], env: { NODE_ENV: 'production' } }),
  shop: () => {
    const s = secrets();
    return {
      cwd: join(ROOT, 'apps', 'shop'), args: [next('shop'), 'start', '-p', String(PORTS.shop)],
      env: {
        NODE_ENV: 'production', SHOP_OPS_API_URL: process.env.DEMO_HOST ? `http://localhost:${PORTS.api}` : API, SHOP_OPS_EMAIL: SERVICE.email, SHOP_OPS_PASSWORD: s.servicePassword, SHOP_SESSION_SECRET: s.sessionSecret,
        SHOP_PAYMENT_PROVIDER: process.env.DEMO_PAYMENT ?? 'demo', SHOP_DEMO: process.env.DEMO_PAYMENT === 'none' ? '' : '1', SHOP_PUBLIC_URL: SHOP, SHOP_OPS_WEB_URL: WEB, SHOP_COOKIE_SECURE: process.env.DEMO_HOST ? '0' : '1', SHOP_FORWARD_CLIENT_IP: '1',
      },
    };
  },
};

/** Process ids listening on a port (Windows and Linux). */
export function listeners(port) {
  if (process.platform === 'win32') {
    const out = spawnSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8' }).stdout ?? '';
    const v6 = spawnSync('netstat', ['-ano', '-p', 'TCPv6'], { encoding: 'utf8' }).stdout ?? '';
    return [...new Set((out + v6).split(/\r?\n/).map((l) => l.trim().split(/\s+/)).filter((c) => c[0] === 'TCP' && c[1]?.endsWith(`:${port}`) && c[3] === 'LISTENING').map((c) => Number(c[4])))];
  }
  return (spawnSync('lsof', ['-t', `-iTCP:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' }).stdout ?? '').split(/\s+/).filter(Boolean).map(Number);
}
const pidFile = (name) => join(STATE, `${DB}.${name}.pid`);

export async function start(name) {
  const port = PORTS[name];
  if (listeners(port).length) throw new Error(`port ${port} is already in use (run demo:stop, or close the other program)`);
  const j = jobs[name]();
  mkdirSync(STATE, { recursive: true });
  const log = openSync(join(STATE, `${DB}.${name}.log`), 'a');
  const env = { ...process.env, ...j.env };
  delete env.BHINI_ALLOW_LIVE_DB;
  const p = spawn(process.execPath, j.args, { cwd: j.cwd, env, detached: true, stdio: ['ignore', log, log], windowsHide: true });
  p.unref();
  closeSync(log);
  writeFileSync(pidFile(name), String(p.pid));
  const url = { api: `${API}/health`, web: `${WEB}/login`, shop: `${SHOP}/manifest.webmanifest` }[name];
  for (let i = 0; i < 90; i++) {
    await sleep(1000);
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
  }
  throw new Error(`${name} did not answer on ${url}; see apps/shop/.demo/${DB}.${name}.log`);
}

/** Stops only processes this tool started (the recorded id must still own the port). */
export async function stop(name) {
  const f = pidFile(name);
  if (!existsSync(f)) return false;
  const pid = Number(readFileSync(f, 'utf8'));
  writeFileSync(f, '');
  if (!pid || !listeners(PORTS[name]).includes(pid)) return false;
  process.kill(pid);
  for (let i = 0; i < 20 && listeners(PORTS[name]).includes(pid); i++) await sleep(250);
  return true;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- OPS API ----------
export async function call(method, path, { token, body, ok = true } = {}) {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', Connection: 'close', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 429) { await sleep(61_000); continue; }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* empty */ }
    if (ok && !res.ok) throw new Error(`${method} ${path.split('?')[0]} → ${res.status} ${JSON.stringify(json?.message ?? text).slice(0, 200)}`);
    return { status: res.status, data: json?.data ?? null, message: json?.message };
  }
  throw new Error(`${method} ${path}: OPS stayed busy`);
}
export const login = async (email, password) => (await call('POST', '/auth/login', { body: { email, password } })).data.accessToken;

/** Today in India, plus days. */
export const day = (offset = 0) => new Date(Date.now() + 5.5 * 3600_000 + offset * 864e5).toISOString().slice(0, 10);
