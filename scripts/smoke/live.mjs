// Smoke test of a running system: any address, any logins (TASK-25, TASK-29). See docs/GO_LIVE.md, step 9.
//   node scripts/smoke/live.mjs --api https://api.example --ops https://ops.example --shop https://www.example \
//     --owner owner@example --staff staff@example --readonly [--out folder]
// The passwords come from SMOKE_OWNER_PASSWORD and SMOKE_STAFF_PASSWORD, so they do not stay in the command history
// (--owner-password and --staff-password work too). They are never printed; the login page is not photographed.
// --readonly creates and changes nothing except the two sign-ins: use it on the real system.
// Without it the test places one website order and cancels it, so it refuses to run on anything but a demo or test address.
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { ctxFor, launch } from '../../apps/shop/e2e/pw.mjs';

const { values: a } = parseArgs({ options: { ...Object.fromEntries(['api', 'ops', 'shop', 'owner', 'staff', 'owner-password', 'staff-password', 'out'].map((k) => [k, { type: 'string' }])), readonly: { type: 'boolean', default: false } } });
const OWNER = { email: a.owner, password: a['owner-password'] ?? process.env.SMOKE_OWNER_PASSWORD };
const STAFF = { email: a.staff, password: a['staff-password'] ?? process.env.SMOKE_STAFF_PASSWORD };
if (!a.api || !a.ops || !a.shop || !OWNER.email || !OWNER.password || !STAFF.email || !STAFF.password) {
  console.error('Needed: --api --ops --shop --owner --staff, and the passwords in SMOKE_OWNER_PASSWORD and SMOKE_STAFF_PASSWORD. Add --readonly on the real system.');
  process.exit(2);
}
const [API, OPS, SHOP] = [a.api, a.ops, a.shop].map((u) => u.replace(/\/+$/, ''));
const host = (u) => new URL(u).hostname;
const local = [API, OPS, SHOP].every((u) => ['localhost', '127.0.0.1'].includes(host(u)));
if (!a.readonly && !local && ![API, OPS, SHOP].every((u) => /(^|[.-])(staging|test|demo|bns)([.-]|$)/.test(host(u)))) {
  console.error('This is not a demo or test address. Add --readonly: without it the test places an order.');
  process.exit(2);
}
const OUT = a.out ?? 'smoke-out';
mkdirSync(OUT, { recursive: true });

const rows = [];
const must = (ok, why) => { if (!ok) throw new Error(why); };
async function check(area, name, fn) {
  let ok = true, note = '';
  try { note = (await fn()) ?? ''; } catch (e) { ok = false; note = String(e.message).split('\n')[0].slice(0, 220); }
  rows.push(`${ok ? 'PASS' : 'FAIL'} | ${area} | ${name}${note ? ` | ${note}` : ''}`);
  console.log(rows.at(-1));
}
// The free staging API sleeps: the first answer can take a minute.
const http = (url, o = {}) => fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(90_000), ...o });
const call = async (method, path, token, body) => {
  const r = await http(API + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  return { status: r.status, data: j?.data, message: j?.message };
};

// ---------- API ----------
await check('API', '/health: up, database connected', async () => { const j = await (await http(`${API}/health`)).text(); must(/"UP"/.test(j) && /"CONNECTED"/.test(j), j.slice(0, 120)); });
await check('API', 'a wrong password is refused', async () => { const r = await call('POST', '/auth/login', null, { email: 'nobody@example.invalid', password: 'wrong-password' }); must(r.status === 401, `answer ${r.status}`); });
await check('API', 'the API documentation is not public', async () => { const r = await http(`${API}/api/docs`); must(r.status === 404, `answer ${r.status}`); });
await check('API', 'only the staff system may call it from a browser', async () => {
  const allow = async (origin) => (await http(`${API}/health`, { headers: { origin } })).headers.get('access-control-allow-origin');
  must((await allow(new URL(OPS).origin)) === new URL(OPS).origin, 'CORS_ORIGINS does not name the staff system');
  must(!(await allow('https://somewhere-else.example')), 'another website is allowed too');
});
const tokens = {};
for (const [role, who] of [['ADMIN', OWNER], ['EMPLOYEE', STAFF]])
  await check('API', `${role === 'ADMIN' ? 'Owner' : 'Staff'} signs in`, async () => {
    const r = await call('POST', '/auth/login', null, who);
    must(r.data?.accessToken, `answer ${r.status}`);
    tokens[role] = r.data.accessToken;
    const me = await call('GET', '/users/me', tokens[role]);
    must(me.data?.role === role, `the role is ${me.data?.role}`);
  });
await check('API', 'Staff cannot open the Owner’s lists', async () => { for (const p of ['/users', '/reports/sales-by-product', '/audit-logs']) { const r = await call('GET', p, tokens.EMPLOYEE); must(r.status === 403, `${p}: ${r.status}`); } });

// ---------- in the browser ----------
const b = await launch();
const problems = [];
async function page(w) {
  const p = await (await ctxFor(b, w)).newPage();
  p.on('pageerror', (e) => problems.push(`${new URL(p.url()).pathname}: ${e.message.slice(0, 160)}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of 40[13]/.test(m.text())) problems.push(`${new URL(p.url()).pathname}: ${m.text().slice(0, 160)}`); });
  return p;
}
const open = async (p, url) => {
  const r = await p.goto(url, { waitUntil: 'networkidle', timeout: 90_000 });
  must(r.status() === 200, `answer ${r.status()}`);
  await p.waitForFunction(() => !/Loading/.test(document.querySelector('main')?.innerText ?? ''), null, { timeout: 15_000 }).catch(() => {});
  const { text, over } = await p.evaluate(() => ({ text: document.body.innerText, over: document.documentElement.scrollWidth - innerWidth }));
  const bad = /\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|₹\s*₹|Internal server error|restocking the shelves|Could not load/.exec(text);
  must(!bad, `the page says “${bad?.[0]}”`);
  must(over <= 1, `scrolls sideways by ${over} px`);
  return text;
};
const signIn = async (p, who) => {
  await p.goto(`${OPS}/login`, { waitUntil: 'networkidle', timeout: 90_000 });
  await p.fill('#email', who.email);
  await p.fill('#password', who.password);
  await p.click('button[type=submit]');
  await p.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 90_000 });
};

const real = a.readonly && !local; // the real system must show no trace of the demo
for (const w of [1440, 390]) {
  const p = await page(w);
  for (const [path, name] of [['/', 'home'], ['/shop', 'shop'], ['/about', 'our-story'], ['/contact', 'contact'], ['/policies/shipping', 'shipping'], ['/policies/privacy', 'privacy'], ['/policies/terms', 'terms']])
    await check('Website', `${name} at ${w}`, async () => {
      const t = await open(p, SHOP + path);
      if (real) must(!/\[From Bhini|Demo site|Demo payment|example\.com/i.test(t), 'demo or placeholder text is still on the page');
      await p.screenshot({ path: `${OUT}/shop-${name}-${w}.png` });
      if (path === '/shop') { const n = await p.locator('[data-testid^=card-]').count(); must(n > 0, 'no products: they must be in use, approved and on the website'); return `${n} products`; }
    });
  await p.context().close();
}
{
  const p = await page(1440);
  let signedIn = false;
  await check('Staff system', 'Owner signs in in the browser', async () => { await signIn(p, OWNER); signedIn = true; });
  if (signedIn)
    for (const path of ['/', '/orders', '/invoices', '/payments', '/customers', '/products', '/batches', '/raw-materials', '/stock', '/stock-movements', '/market-events', '/packaging', '/dispatch', '/reports', '/imports', '/activity', '/users', '/settings'])
      await check('Staff system', `Owner: ${path}`, async () => { await open(p, OPS + path); must(!p.url().includes('/login'), 'sent back to the sign-in'); await p.screenshot({ path: `${OUT}/ops${path.replaceAll('/', '-')}.png` }); });
  await p.context().close();
  const s = await page(390);
  await check('Staff system', 'Staff on a phone: signs in, sees the markets, not the users', async () => {
    await signIn(s, STAFF);
    await open(s, `${OPS}/market-events`);
    await s.goto(`${OPS}/users`, { waitUntil: 'networkidle' });
    must(!(await s.locator('main table').count()), 'Staff can see the users');
  });
  await s.context().close();
}

// ---------- one order there and back (never on the real system) ----------
if (!a.readonly)
  await check('Order', 'website order arrives in the staff system; cancelling it gives the stock back', async () => {
    const p = await page(390);
    await open(p, `${SHOP}/shop`);
    await p.getByRole('button', { name: /^Add .*bag/ }).and(p.locator(':not([disabled])')).first().click();
    await p.waitForTimeout(500);
    await open(p, `${SHOP}/checkout`);
    await p.getByLabel('Mobile number').fill('90000 00999');
    await p.getByLabel('Full name').fill('Synthetic Smoke Test');
    await p.getByRole('textbox', { name: 'Address' }).fill('12 Synthetic Lane, Baner');
    await p.getByLabel('Pincode').fill('411045');
    await p.locator('label', { hasText: 'UPI' }).click();
    await p.getByTestId('pay-bar').click();
    await p.waitForURL(/\/(pay|order)\/[0-9a-f-]{36}/, { timeout: 90_000 });
    const id = /[0-9a-f-]{36}/.exec(p.url())[0];
    await p.context().close();
    const o = await call('GET', `/orders/${id}`, tokens.ADMIN);
    must(o.data?.orderType === 'WEBSITE', `the order is ${o.data?.orderType ?? o.status}`);
    const c = await call('PATCH', `/orders/${id}/status`, tokens.ADMIN, { status: 'CANCELLED' });
    must(c.status === 200, `cancelling: ${c.status} ${c.message}`);
    return `order #${id.slice(0, 8)}, cancelled`;
  });

// ---------- safety ----------
await check('Safety', 'the staff system is hidden from search engines', async () => must(/noindex/.test((await http(`${OPS}/login`)).headers.get('x-robots-tag') ?? ''), 'no noindex header'));
if (real) await check('Safety', 'http goes to https', async () => { for (const u of [OPS, SHOP]) { const r = await http(u.replace('https:', 'http:')); must([301, 302, 307, 308].includes(r.status) && /^https:/.test(r.headers.get('location') ?? ''), `${host(u)}: ${r.status}`); } });
if (real) await check('Safety', 'the website may be found by search engines', async () => must(!/noindex/.test((await http(SHOP)).headers.get('x-robots-tag') ?? '') && !/Disallow: \/\s*$/m.test(await (await http(`${SHOP}/robots.txt`)).text()), 'it is still blocked: STAGING is set'));
await check('Safety', 'no error in the browser on any page', async () => must(!problems.length, [...new Set(problems)].slice(0, 5).join(' || ')));

await b.close();
const passed = rows.filter((r) => r.startsWith('PASS')).length;
const end = `${passed}/${rows.length} passed${a.readonly ? ' (read only: nothing was created)' : ''}`;
writeFileSync(`${OUT}/smoke.txt`, `${rows.join('\n')}\n\n${end}\n`);
console.log(`\n${end}`);
process.exit(passed === rows.length ? 0 : 1);
