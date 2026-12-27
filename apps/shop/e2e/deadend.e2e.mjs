// TASK-29: no dead end on any staff-system screen. Every list the screen asks for is made to fail (server error, too many
// tries, no internet) or to be empty; the screen must say in plain words what happened and what to do, never a code.
//   OUT=... node e2e/deadend.e2e.mjs
import { OWNER, PORTS, STAFF, WEB } from '../../../scripts/demo/lib.mjs';
import { api, finish, OUT, signIn, test } from './ops.mjs';

const id = async (path) => { const d = await api('GET', path); return (d.items ?? d)[0].id; };
const days = await api('GET', '/farmer-market/market-days');
const by = (s) => days.find((d) => d.status === s).id;
const LISTS = ['/', '/orders', '/customers', '/market-events', '/payments', '/payments?tab=dues', '/products', '/batches', '/raw-materials', '/stock', '/stock-movements', '/packaging', '/dispatch', '/invoices', '/reports', '/activity', '/activity/summary', '/users', '/settings', '/settings#website', '/stock/import', '/imports'];
const DETAILS = [`/orders/${await id('/orders')}`, `/customers/${await id('/customers?pageSize=1')}`, `/batches/bulk/${await id('/bulk-batches')}`,
  ...['plan', 'pre-orders', 'check', 'load'].map((s) => `/market-events/${by('DRAFT')}?step=${s}`), ...['load', 'sell', 'close'].map((s) => `/market-events/${by('LOCKED')}?step=${s}`), `/market-events/${by('CLOSED')}?step=close`];
const OWNER_ONLY = /^\/(reports|activity|users|settings|imports|stock\/import)/;
const RAW = /ThrottlerException|Internal server error|status code|Request failed|AxiosError|Network Error|Bad Request|Forbidden resource|Unauthorized|Cannot (GET|POST)|\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|\b(429|500|502|503)\b(?! [gm])/;
const NEXT = /again|refresh|check the internet|wait a minute/i;
const cors = { 'access-control-allow-origin': WEB, 'access-control-allow-credentials': 'true' };
const ANSWER = {
  500: (r) => r.fulfill({ status: 500, headers: cors, json: { success: false, message: 'Internal server error' } }),
  429: (r) => r.fulfill({ status: 429, headers: cors, json: { success: false, message: 'ThrottlerException: Too Many Requests' } }),
  who: (r) => r.fulfill({ status: 429, headers: cors, json: { success: false, message: 'ThrottlerException: Too Many Requests' } }), // only the question who is signed in fails
  offline: (r) => r.abort('internetdisconnected'),
  empty: async (r) => {
    const res = await r.fetch();
    const j = await res.json().catch(() => null);
    if (Array.isArray(j?.data)) j.data = [];
    else if (Array.isArray(j?.data?.items)) Object.assign(j.data, { items: [], total: 0 });
    return j ? r.fulfill({ response: res, json: j }) : r.fulfill({ response: res });
  },
};

for (const wave of [['500', '429', 'who'], ['offline', 'empty']]) await Promise.all(wave.flatMap((mode) => [[OWNER, 1440], [STAFF, 390]].map(async ([who, w]) => {
  const role = who === OWNER ? 'owner' : 'staff';
  const p = await signIn(who, w);
  await p.route((u) => u.port === String(PORTS.api) && !(mode === 'who' ? u.pathname !== '/users/me' : /^\/(auth|users\/me)/.test(u.pathname)), (r) => (r.request().method() === 'GET' ? ANSWER[mode](r) : r.fallback()).catch(() => {}));
  await test(`D-${mode}-${role}`, 'every screen says what happened and what to do', async () => {
    const bad = [];
    const routes = [...LISTS, ...(mode === 'empty' ? [] : DETAILS)].filter((r) => role === 'owner' || !OWNER_ONLY.test(r));
    for (const path of routes) {
      p.errors.length = 0;
      await p.goto(WEB + path, { waitUntil: 'networkidle' });
      await p.waitForFunction(() => !/Loading/.test(document.querySelector('main')?.innerText ?? 'Loading'), null, { timeout: 6000 }).catch(() => {});
      await p.waitForTimeout(200);
      const text = await p.locator('main').innerText();
      const why = [];
      if (RAW.test(text)) why.push(`raw: ${RAW.exec(text)[0]}`);
      if (/Loading/.test(text)) why.push('still loading');
      if (role === 'owner' && /^(Not permitted|Owner only)/.test(text.trim())) why.push('tells the Owner it is not allowed');
      const asks = !['/imports', '/stock/import'].includes(path); // these two ask the server for nothing until a file is chosen
      if (mode !== 'empty' && (asks || mode === 'who') && !NEXT.test(text)) why.push(`no way on: ${text.replace(/\s+/g, ' ').slice(-90)}`);
      if (!(await p.locator('main').locator('button, a').count()) && !NEXT.test(text) && !/Ask the Owner/.test(text)) why.push('nothing to tap');
      why.push(...p.errors);
      if (why.length) { bad.push(`${path.replace(/[0-9a-f-]{36}/, ':id')} [${[...new Set(why)].join('; ')}]`); await p.screenshot({ path: `${OUT}/${mode}-${role}${path.replace(/[0-9a-f-]{36}/, 'id').replace(/[^a-z0-9]+/gi, '_')}.png` }); }
    }
    if (bad.length) throw new Error(bad.join('  ||  '));
    return `${routes.length} screens`;
  });
})));
await finish('deadend');
