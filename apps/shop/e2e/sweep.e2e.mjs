// TASK-27: every staff-system screen, Owner and Staff, at 390, 834 and 1440 px, on the demo data: opens without an error,
// nothing scrolls sideways, no serious axe problem, every control on a phone is at least 44 px high.
//   OUT=... node e2e/sweep.e2e.mjs
import { OWNER, STAFF } from '../../../scripts/demo/lib.mjs';
import { api, finish, goto, OUT, signIn, test } from './ops.mjs';
import { AxeBuilder } from './pw.mjs';

const id = async (path) => { const d = await api('GET', path); return (d.items ?? d)[0].id; };
const days = await api('GET', '/farmer-market/market-days');
const plan = days.find((d) => d.status === 'DRAFT').id, on = days.find((d) => d.status === 'LOCKED').id, shut = days.find((d) => d.status === 'CLOSED').id;
const R = ['/', '/orders', `/orders/${await id('/orders')}`, '/customers', `/customers/${await id('/customers?pageSize=1')}`, '/market-events', '/payments', '/products', '/batches', `/batches/bulk/${await id('/bulk-batches')}`, '/raw-materials', '/stock', '/stock-movements', '/stock/import', '/packaging', '/dispatch', '/invoices', '/reports', '/activity', '/activity/summary', '/users', '/settings', '/settings#website', '/settings#website',
  ...['plan', 'pre-orders', 'check', 'load', 'sell', 'close'].map((s) => `/market-events/${plan}?step=${s}`),
  ...['load', 'sell', 'close'].map((s) => `/market-events/${on}?step=${s}`), `/market-events/${shut}?step=close`];

await Promise.all([OWNER, STAFF].flatMap((who) => [390, 834, 1440].map(async (w) => {
  const role = who === OWNER ? 'owner' : 'staff';
  const p = await signIn(who, w);
  const cons = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/status of 40[13]/.test(m.text())) cons.push(m.text().slice(0, 160)); });
  await test(`S-${role}-${w}`, `${R.length} screens`, async () => {
    const bad = [];
    for (const r of R) {
      cons.length = 0; p.errors.length = 0;
      await goto(p, r);
      await p.waitForFunction(() => !/Loading…/.test(document.querySelector('main')?.innerText ?? ''), null, { timeout: 8000 }).catch(() => {});
      await p.waitForTimeout(300);
      const m = await p.evaluate((phone) => {
        const seen = (e) => { const b = e.getBoundingClientRect(); return b.width > 1 && b.height > 1 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.sr-only'); };
        return {
          over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          text: (document.querySelector('main')?.innerText.match(/undefined|NaN|\[object Object\]|Invalid Date|Too many tries|ThrottlerException|Loading…/g) ?? []).slice(0, 2),
          small: phone ? [...document.querySelectorAll('main button, main select, main input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file])')].filter((e) => seen(e) && e.getBoundingClientRect().height < 43.5).map((e) => (e.getAttribute('aria-label') || e.textContent || e.id).trim().slice(0, 24)) : [],
        };
      }, w < 601);
      const axe = (await new AxeBuilder({ page: p }).analyze()).violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id}: ${v.nodes[0].target}`);
      await p.screenshot({ path: `${OUT}/${role}-${w}-${r.replace(/[0-9a-f-]{36}/, 'id').replace(/[^a-z0-9]+/gi, '_') || 'home'}.png`, fullPage: true });
      const all = [...(m.over > 1 ? [`sideways ${m.over}`] : []), ...m.text, ...m.small.map((x) => `small: ${x}`), ...axe, ...cons, ...p.errors];
      if (all.length) bad.push(`${r.replace(/[0-9a-f-]{36}/, ':id')} [${[...new Set(all)].join('; ')}]`);
    }
    if (bad.length) throw new Error(bad.join('  ||  '));
  });
})));
await finish('sweep');
