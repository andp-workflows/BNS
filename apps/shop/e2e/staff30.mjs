// TASK-30 §6: what Staff sees, by reading only. Staging: a person signs in as Staff in the window at WINDOW. Local: LOCAL=1 signs in to the demo.
//   OPS=https://… API=https://… OUT=… node e2e/staff30.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium, launch } from './pw.mjs';
const { OPS, API, OUT, LOCAL, WINDOW = 'http://127.0.0.1:9333' } = process.env; mkdirSync(OUT, { recursive: true });
let p, token = '', bad = 0;
const watch = (q) => q.on('request', (r) => { const a = r.headers().authorization; if (a && r.url().startsWith(API)) token = a; });
if (LOCAL) {
  const { STAFF } = await import('../../../scripts/demo/lib.mjs'); p = await (await launch()).newPage(); watch(p); await p.goto(`${OPS}/login`);
  await p.getByLabel('Email').fill(STAFF.email); await p.getByLabel('Password', { exact: true }).fill(STAFF.password); await p.getByRole('button', { name: /sign in|log in/i }).click(); await p.waitForURL((u) => u.pathname !== '/login');
} else {
  for (const q of (await chromium.connectOverCDP(WINDOW)).contexts()[0].pages()) if (q.url().startsWith(OPS) && !/\/login/.test(q.url()) && !(await q.locator('a[href="/settings"]').count())) p = q;
  if (!p) { console.log('NOT SIGNED IN AS STAFF'); process.exit(1); } await p.bringToFront(); watch(p);
}
p.setDefaultTimeout(20_000);
const check = async (n, f) => { try { const x = await f(); console.log(`PASS ${n}${x ? ` — ${x}` : ''}`); } catch (e) { bad++; console.log(`FAIL ${n}: ${String(e.message).split('\n').slice(0, 5).join(' | ')}`); } };
const go = async (x) => { await p.evaluate((u) => window.next.router.push(u), x); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(1500); };
const get = async (x) => { const r = await fetch(API + x, { headers: { authorization: token } }); return { status: r.status, data: (await r.json().catch(() => ({}))).data }; };
await go('/orders'); await go('/market-events');
await check('ST1 the menu has no Owner pages', async () => { const l = await p.locator('nav a').evaluateAll((a) => a.map((x) => x.getAttribute('href'))); for (const x of ['/settings', '/users', '/reports', '/activity']) assert.ok(!l.includes(x), x); return `${new Set(l).size} pages`; });
await check('ST2 a running market day shows Load cars, Sell and Close day, not steps 1 to 3', async () => {
  const day = (await get('/farmer-market/market-days')).data.find((d) => d.status === 'LOCKED'); assert.ok(day, 'a running market day'); await go(`/market-events/${day.id}`);
  const s = (await p.getByTestId('market-steps').innerText()).replace(/\s+/g, ' '); assert.match(s, /Load cars.*Sell.*Close day/); assert.ok(!/Plan|Pre-orders|Check & share/.test(s), s); await p.screenshot({ path: `${OUT}/staff-market-day.png` }); return s;
});
await check('ST3 typing an Owner address shows nothing of it', async () => { for (const x of ['/settings', '/users', '/reports', '/activity']) { await go(x); const t = await p.locator('main').innerText().catch(() => ''); assert.ok(new URL(p.url()).pathname !== x || /owner|not allowed|no access|permission|ask/i.test(t), `${x}: ${t.slice(0, 120)}`); } await p.screenshot({ path: `${OUT}/staff-owner-page.png` }); });
await check('ST4 the server refuses too', async () => { const out = []; for (const x of ['/users', '/audit-logs', '/reports/sales']) { const { status } = await get(x); out.push(`${x} ${status}`); assert.ok([403, 404].includes(status), `${x} ${status}`); } return out.join(', '); });
console.log(`${4 - bad}/4 passed`); process.exit(bad ? 1 : 0);
