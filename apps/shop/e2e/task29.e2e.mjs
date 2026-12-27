// TASK-29: a market entered from paper, the printed market kit, and the leftovers of the review, through the screens.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { day, OWNER, SHOP, STAFF, WEB } from '../../../scripts/demo/lib.mjs';
import { api, b, finish, goto, OUT, screen, signIn, step, tag, test } from './ops.mjs';
import { ctxFor } from './pw.mjs';

const o = await signIn(OWNER, 1440);
const f = await signIn(OWNER, 390);
const button = (p, n) => p.getByRole('button', { name: n, exact: typeof n === 'string' });
const products = await api('GET', '/products');
const P = ['SOAP-HALDI', 'LOOFAH'].map((s) => products.find((x) => x.sku === s));
const price = (i) => Number(P[i].sellingPrice);
const rs = (n) => `₹${n.toFixed(2)}`;

// A market of its own: one car, two pre-orders, extra stock, loaded and started.
const m = await api('POST', '/farmer-market/market-days', { marketDate: day(-1), pickupPoints: [{ name: `Paper ${tag}`, pickupTime: '8:00 am', car: 'Car 1' }] });
const url = `/farmer-market/market-days/${m.id}`;
await api('PUT', `${url}/products`, { items: P.map((p) => ({ productId: p.id, cap: null })) });
const point = (await api('GET', `${url}/board`)).pickupPoints[0];
for (const [i, name] of ['Test Paper Asha', 'Test Paper Bina'].entries())
  await api('POST', `${url}/pre-orders`, { customerName: name, customerPhone: `90000007${i}0`, pickupPointId: point.id, items: [{ productId: P[0].id, quantity: 1 }] });

await test('K1', 'Print market kit: a PDF and an Excel file from Load cars, with the date in the name', async () => {
  const plan = await api('GET', `${url}/load-plan`);
  await api('POST', `${url}/routes/${plan.routes[0].id}/load`, { orders: true, extras: [{ productId: P[0].id, quantity: 2 }, { productId: P[1].id, quantity: 3 }] });
  await api('PATCH', `${url}/status`, { status: 'LOCKED' });
  await goto(o, `/market-events/${m.id}?step=load`);
  for (const [name, magic, ext] of [['Print market kit (PDF)', '%PDF', 'pdf'], ['Market kit (Excel)', 'PK', 'xlsx']]) {
    const [d] = await Promise.all([o.waitForEvent('download'), button(o, name).click()]);
    assert.match(d.suggestedFilename(), new RegExp(`^market-kit-\\d\\d-\\d\\d-\\d{4}\\.${ext}$`));
    await d.saveAs(`${OUT}/market-kit.${ext}`);
    assert.equal(readFileSync(`${OUT}/market-kit.${ext}`).subarray(0, magic.length).toString(), magic);
  }
});

await test('K2', 'Enter results from the sheet, on a phone: nothing chosen for you, mistakes are named, totals match the paper', async () => {
  await goto(f, `/market-events/${m.id}?step=close`);
  await button(f, 'Enter results from the sheet').click();
  const s = f.getByTestId('paper-sheet');
  await s.waitFor();
  assert.equal(await s.getByLabel('What happened: Test Paper Asha').inputValue(), '', 'no result is chosen beforehand');
  await screen(f, 'paper-empty');
  await button(s, 'Save the sheet and close Car 1').click();
  await s.getByText('Choose what happened with: Test Paper Asha, Test Paper Bina.').waitFor();
  await s.getByLabel('What happened: Test Paper Asha').selectOption({ label: 'UPI received' });
  await s.getByLabel('What happened: Test Paper Bina').selectOption({ label: 'Not collected' });
  await s.getByLabel(/^Sold: .*Haldi/).first().fill('1');
  await s.getByLabel(/^Sold: .*Loofah/).first().fill('2');
  await s.getByLabel(/^Sample: .*Loofah/).first().fill('1');
  const sold = price(0) + 2 * price(1);
  assert.equal(await s.getByTestId('paper-value').innerText(), rs(sold));
  await s.getByLabel('Cash', { exact: true }).fill(String(sold + 5));
  await button(s, 'Save the sheet and close Car 1').click();
  await s.getByText(/The walk-in money is ₹5\.00 more than what was sold/).waitFor();
  await s.getByLabel('Cash', { exact: true }).fill(String(sold - 10));
  await s.getByTestId('paper-due').getByText('₹10.00 is not paid yet', { exact: false }).waitFor();
  await s.getByLabel(/^Came back: .*Loofah/).first().fill('1');
  await s.getByTestId('paper-difference').getByText(/Loofah.*1 more than expected/).waitFor();
  await s.getByLabel(/^Came back: .*Loofah/).first().fill('0');
  await s.getByTestId('paper-difference').waitFor({ state: 'detached' });
  assert.match(await s.getByTestId('paper-total').innerText(), new RegExp(`Cash\\s+${rs(sold - 10)}[\\s\\S]*UPI received\\s+${rs(price(0))}[\\s\\S]*Still to come[^₹]*${rs(10)}`));
  await screen(f, 'paper-filled');
  await button(s, 'Save the sheet and close Car 1').click();
  await f.getByText(/^The sheet of Car 1 is saved and the car is closed\. 2 items back in the store/).waitFor();
  const r = await api('GET', `${url}/report`);
  const t = r.combined;
  assert.deepEqual([t.money.cash, t.money.upi, t.money.payLater, t.totals.walkIn, t.totals.sample, t.totals.handedOver, t.totals.difference, t.preOrders.uncollected], [sold - 10, price(0), 10, 3, 1, 1, 0, 1]);
});

await test('L1', 'Search button on the market screens: closes the keyboard and shows what was found', async () => {
  const days = await api('GET', '/farmer-market/market-days');
  let plan;
  for (const d of days.filter((x) => x.status === 'DRAFT')) if ((await api('GET', `/farmer-market/market-days/${d.id}/board`)).preOrders.length > 6) plan = d.id;
  await goto(f, `/market-events/${plan ?? days.find((d) => d.status === 'DRAFT').id}?step=${plan ? 'pre-orders' : 'plan'}`);
  const form = f.locator('form[role=search]').first();
  await form.getByRole('button').click();
  assert.equal(await f.evaluate(() => document.activeElement?.tagName), 'INPUT', 'empty: the button puts you in the field');
  await form.locator('input').fill(plan ? 'Esha' : 'Loofah');
  await form.getByRole('button').click();
  assert.notEqual(await f.evaluate(() => document.activeElement?.tagName), 'INPUT', 'the keyboard closes');
  const hit = f.locator('main').getByText(plan ? /Sample Esha/ : /Loofah/).first();
  await f.waitForTimeout(600);
  const y = (await hit.boundingBox()).y;
  assert.ok(y > 0 && y < 844, `the result is on the screen (${Math.round(y)})`);
});

await test('L2', 'Activity: plain words only, in the list, the filter and the changes', async () => {
  await goto(o, '/activity');
  await o.locator('main tbody tr').first().waitFor();
  for (const d of await o.locator('main details summary, main button', { hasText: /change/i }).all()) await d.click().catch(() => {});
  const text = await o.locator('main').innerText();
  const bad = text.match(/\b[a-z]+-[a-z]+\.[a-z-]+\b|\b[a-z]+[A-Z][a-z]+[A-Za-z]*\b|\b[A-Z]{3,}_[A-Z_]+\b|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}|\{"/g) ?? [];
  assert.deepEqual([...new Set(bad)], []);
  assert.match(text, /Entered the market sheet/);
});

await test('L3', 'Dates are dd-mm-yyyy on every screen, and no code of the system is on it', async () => {
  const bad = [];
  const id = async (path) => { const d = await api('GET', path); return (d.items ?? d)[0].id; };
  for (const path of ['/', '/orders', `/orders/${await id('/orders')}`, '/customers', `/customers/${await id('/customers?pageSize=1')}`, '/market-events', '/payments', '/payments?tab=dues', '/products', '/batches', `/batches/bulk/${await id('/bulk-batches')}`, '/raw-materials', '/stock', '/stock-movements', '/packaging', '/dispatch', '/invoices', '/reports', '/activity', '/activity/summary', '/users', '/settings', '/settings#website', `/market-events/${m.id}?step=close`]) {
    await goto(o, path);
    await o.waitForFunction(() => !/Loading/.test(document.querySelector('main')?.innerText ?? ''), null, { timeout: 8000 }).catch(() => {});
    const text = await o.locator('main').evaluate((e) => { const c = e.cloneNode(true); c.querySelectorAll('textarea,input').forEach((x) => x.remove()); const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); let out = ''; while (w.nextNode()) out += ` ${w.currentNode.data}`; return out; });
    const hit = text.match(/\b20\d\d-\d\d-\d\d|\b\d{1,2}\/\d{1,2}\/20\d\d|\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* 20\d\d|\b(PENDING|CONFIRMED|DISPATCHED|DELIVERED|CANCELLED|LOCKED|DRAFT|CLOSED|WALK_IN|PRE_ORDER|FARMER_MARKET|PROVISIONAL|ADJUSTMENT|EMPLOYEE|DIRECT|WEBSITE|BANK_TRANSFER|HDFC|APPROVED|PACKED|READY)\b/g);
    if (hit) bad.push(`${path.replace(/[0-9a-f-]{36}/, ':id')}: ${[...new Set(hit)].slice(0, 4).join(', ')}`);
  }
  assert.equal(bad.join(' ; '), '');
});

await test('L4', 'Status words and dates never break in the middle (360, 390 and 1280)', async () => {
  const s = await signIn(STAFF, 360);
  const markets = await api('GET', '/farmer-market/market-days');
  const bad = [];
  const wide = await signIn(OWNER, 1280);
  for (const p of [s, f, wide])
    for (const path of ['/', '/orders', '/dispatch', '/packaging', '/invoices', '/batches', '/stock', '/stock-movements', '/payments?tab=dues', '/customers', '/market-events', '/raw-materials', ...['load', 'sell', 'close'].flatMap((x) => ['DRAFT', 'LOCKED'].map((y) => markets.find((d) => d.status === y)).filter(Boolean).map((d) => `/market-events/${d.id}?step=${x}`))]) {
      await goto(p, path);
      const broken = await p.evaluate(() => [...document.querySelectorAll('main span')].filter((e) => /^(Confirmed|Cancelled|Dispatched|Delivered|Ready|Draft|Packed|Paid|Not paid)$/.test(e.textContent.trim()) && !e.children.length && (() => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1; })()).map((e) => e.textContent).concat((() => { const out = []; const w = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) for (const m of n.data.matchAll(/\d\d-\d\d-\d{4}/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + 10); if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) out.push(m[0]); } return [...new Set(out)].slice(0, 3); })()));
      const split = await p.evaluate(() => { const out = []; const t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n; (n = t.nextNode());) for (const m of n.data.matchAll(/\d\d-\d\d-\d{4}/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + 10); if (new Set([...r.getClientRects()].map((y) => Math.round(y.top))).size > 1) out.push(m[0]); } return out; });
      broken.push(...split);
      if (broken.length) bad.push(`${p.viewportSize().width} ${path}: ${broken.join(', ')}`);
    }
  assert.equal(bad.join(' ; '), '');
});

await test('L7', 'Website on phones: the Reviews tab stays in the page margin, no date is split', async () => {
  for (const w of [360, 390]) {
    const p = await (await ctxFor(b, w)).newPage();
    for (const path of ['/', '/shop', '/p/hair-oil', '/contact']) {
      await p.goto(SHOP + path, { waitUntil: 'networkidle' });
      const x = await p.evaluate(() => { const tab = document.querySelector('.bx-reviews'); const out = []; const t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n; (n = t.nextNode());) for (const m of n.data.matchAll(/\d\d-\d\d-\d{4}/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + 10); if (new Set([...r.getClientRects()].map((y) => Math.round(y.top))).size > 1) out.push(m[0]); } return { right: tab ? tab.getBoundingClientRect().right : 0, out }; });
      assert.ok(x.right <= 16.5, `${w} ${path}: the tab reaches ${x.right} px`);
      assert.deepEqual(x.out, [], `${w} ${path}`);
    }
    await p.screenshot({ path: `${OUT}/reviews-tab-${w}.png` });
    await p.context().close();
  }
});

await test('L5', 'Users: a new password through a form, with a clear answer; mistakes in plain words', async () => {
  const mail = `test.${tag.toLowerCase()}@demo.local`;
  await api('POST', '/users', { fullName: `Test User ${tag}`, email: mail, password: 'DemoTest2026', role: 'EMPLOYEE' });
  await goto(o, '/users');
  const row = o.locator('tr', { hasText: mail });
  await button(row, /Reset password/i).click();
  const form = o.getByTestId('reset-password');
  await form.getByLabel(/^New password/).fill('DemoTest2027');
  await button(form, 'Save new password').click();
  await o.getByText(`Test User ${tag} has a new password. Tell them in person.`).waitFor();
  await o.getByLabel('Full name').fill('Again');
  await o.getByLabel('Email', { exact: true }).fill(mail);
  await o.getByLabel('Temporary password').fill('DemoTest2026');
  await o.getByRole('button', { name: /Create/ }).click();
  await o.getByText('Somebody already uses this email. Choose another email, or edit that person in the list.').waitFor();
});

await test('L6', 'A sign-in while the server is away does not blame the password', async () => {
  const p = await o.context().browser().newPage();
  await p.route('**/auth/login', (r) => r.abort());
  await p.goto(`${WEB}/login`);
  await p.fill('#email', OWNER.email);
  await p.fill('#password', 'x'.repeat(10));
  await p.click('button[type=submit]');
  await p.getByText('No connection to the server. Check the internet, then try again.').waitFor();
  await p.close();
});
await finish('task29');
