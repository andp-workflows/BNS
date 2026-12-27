// TASK-30 §6: the staff-system walkthrough on the sample market, in a window that is already signed in as the Owner.
// It works only on records this task made: the sample market, the 3 kg sample batch and one new order of a synthetic customer.
//   WINDOW=http://127.0.0.1:9333 OPS=https://… OUT=… node e2e/live30.mjs
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium, SIZES } from './pw.mjs';
const { OPS, OUT, WINDOW = 'http://127.0.0.1:9333', VENUE = 'Sample Saturday market' } = process.env;
mkdirSync(OUT, { recursive: true });
const b = await chromium.connectOverCDP(WINDOW);
const ctx = b.contexts()[0];
const p = ctx.pages().find((x) => x.url().startsWith(OPS));
if (!p || new URL(p.url()).pathname === '/login') { console.log('NOT SIGNED IN'); process.exit(1); }
p.setDefaultTimeout(30_000);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const cdp = await ctx.newCDPSession(p);
let w = 1440;
const size = async (x) => { w = x; await cdp.send('Emulation.setDeviceMetricsOverride', { ...SIZES[x], deviceScaleFactor: 1, mobile: x < 601 }); await p.waitForTimeout(300); };
const settle = async () => { await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForFunction(() => !/Loading|Connecting/.test(document.body.innerText), null, { timeout: 15_000 }).catch(() => {}); await p.waitForTimeout(400); };
const go = async (to) => {
  const push = async (x) => { await p.evaluate((y) => window.next.router.push(y), x); await p.waitForFunction((y) => location.pathname === y, x.split(/[?#]/)[0]); await settle(); };
  if (new URL(p.url()).pathname === to.split(/[?#]/)[0]) await push('/customers');
  await push(to);
};
const shot = async (n, at) => {
  await settle();
  if (at) { await at.first().evaluate((e) => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }); await p.waitForTimeout(300); }
  const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}/ops-${n}-${w}.png`, Buffer.from(r.data, 'base64'));
};
const button = (n, at = p) => at.getByRole('button', { name: n, exact: typeof n === 'string' });
const results = [];
const test = async (n, f) => {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(n.split(' ')[0])) return;
  try { await f(); results.push(1); console.log(`PASS ${n}`); } catch (e) { results.push(0); console.log(`FAIL ${n}: ${String(e.message).split('\n').slice(0, 5).join(' | ')}`); await shot(`fail-${n.split(' ')[0]}`).catch(() => {}); }
};
const file = (f) => ({ name: 'answers.csv', mimeType: 'text/csv', buffer: readFileSync(new URL(`../../../docs/samples/${f}`, import.meta.url)) });
let market;
const open = async (s) => {
  if (!market) {
    await go('/market-events');
    market = await p.locator('a[href*="/market-events/"]', { hasText: VENUE }).first().getAttribute('href').then((h) => h.split('?')[0]);
  }
  await go(`${market}?step=${s}`);
};

await size(1440);
await test('M1 the market day card, plan: cars, pickup points, products', async () => {
  await go('/market-events'); await shot('market-days');
  await open('plan'); await p.getByTestId('offered-list').waitFor(); await shot('market-plan');
  await size(390); await shot('market-plan'); await size(1440);
});
await test('M2 import from Google Form: only new answers are added; low stock', async () => {
  await open('pre-orders');
  await shot('market-preorders');
  await button('Import from Google Form').click();
  await p.locator('input[type=file]').setInputFiles(file('preorder-google-form-later.csv'));
  const add = button(/^Import \d+ pre-orders?$/); await add.waitFor(); await shot('market-import');
  await add.click(); await button('See the pre-orders').click();
  await p.getByTestId('stock-warnings').waitFor(); await shot('market-low'); await p.getByTestId('stock-warnings').evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot('market-low');
});
await test('M3 check & share, with the Excel and the packing list', async () => {
  await open('check'); await p.getByTestId('stock-warnings').waitFor(); await shot('market-check');
  const [x] = await Promise.all([p.waitForEvent('download'), button('Download verification list (Excel)').click()]);
  assert.match(x.suggestedFilename(), /\.xlsx$/); await x.cancel().catch(() => {});
});
await test('M4 load both cars, start the market', async () => {
  await open('load');
  const car = p.getByTestId('load-Car 1'); await car.waitFor();
  await car.getByLabel('Add extra stock to Car 1').selectOption({ index: 1 });
  await shot('market-load');
  for (const c of ['Car 1', 'Car 2']) { await p.getByTestId(`load-${c}`).getByRole('button', { name: new RegExp(`^Load ${c}`) }).click(); await p.getByText(new RegExp(`^${c} is loaded`)).waitFor(); }
  await button('Start market').click(); await p.getByTestId('stop-picker').waitFor();
});
await test('M5 on the phone: hand over with UPI, payment received, walk-in with cash', async () => {
  await size(390); await open('sell'); await p.getByTestId('stop-picker').waitFor(); await shot('market-where');
  await p.getByTestId('stop-picker').getByRole('button', { name: /Aundh/ }).click(); await p.getByTestId('hand-over').waitFor(); await shot('market-handover');
  const who = p.getByTestId('hand-over').getByRole('button', { name: /Sample/ }).first();
  const name = /Sample \w+/.exec(await who.innerText())[0];
  await who.click(); await button('Handed over').click(); await shot('market-pay');
  await button('UPI', p.getByTestId('hand-over-sheet')).click(); await p.getByTestId('hand-over-sheet').waitFor({ state: 'detached' });
  const paid = button(`Payment received from ${name}`); await paid.waitFor(); await paid.evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot('market-upi');
  await paid.click(); await p.getByText(new RegExp(`received from ${name}`)).first().waitFor();
  await p.getByRole('radio', { name: 'Walk-in sale' }).click();
  const tile = p.locator('[data-testid^=tile-]:not([disabled])').first(); await tile.waitFor(); await tile.click(); await shot('market-walkin');
  await p.getByRole('button', { name: /Charge/ }).last().click(); await button('Cash').click(); await p.getByText('Sale saved').waitFor(); await shot('market-sale-saved');
});
await test('M6 close day: count both cars, close the whole day, the report', async () => {
  await open('close'); await p.getByTestId('close-car').waitFor(); await shot('market-close'); await size(1440); await shot('market-close');
  for (const c of ['Car 1', 'Car 2']) { if (!await button(`Close ${c}`).count()) await p.getByRole('radio', { name: new RegExp(c) }).or(button(c)).first().click(); await button(`Close ${c}`).click(); await p.getByText(new RegExp(`${c} is closed`)).first().waitFor(); }
  await button('Close the whole day').click();
  const r = button('Download day report (Excel)'); await r.waitFor(); await shot('market-report');
  const [x] = await Promise.all([p.waitForEvent('download'), r.click()]); assert.match(x.suggestedFilename(), /\.xlsx$/); await x.cancel().catch(() => {});
});
await test('O1 an order with shipping, invoice before payment, not received yet, mark received', async () => {
  await go('/orders');
  await p.locator('#customer').selectOption({ label: await p.locator('#customer option', { hasText: /^Synthetic/ }).first().innerText() });
  await p.locator('#product-0').selectOption({ label: 'Haldi Chandan 80 g' }); await p.locator('#shipping').fill('60'); await shot('order-new', p.locator('#customer'));
  await button('Save and confirm').click(); await button('Create invoice').click(); await button('Send invoice (PDF)').waitFor(); await shot('order-page');
  await button('Record payment').first().click(); const pay = p.getByTestId('record-payment');
  await pay.getByRole('radio', { name: /Not received yet/ }).click(); await pay.getByRole('radio', { name: 'UPI' }).click(); await shot('payment-record');
  await button('Save as not received').click(); await p.getByTestId('expected').waitFor(); await shot('order-pending');
  await button('Mark received').first().click(); await button('Save payment').click(); await p.getByText('Paid in full').waitFor(); await shot('order-paid');
});
await test('B1 3 kg into 25, 50 and 100 g, then View in Stock', async () => {
  await go('/batches'); await p.locator('tr', { hasText: 'SAMPLE-3KG' }).getByRole('link', { name: 'Pack into packets' }).first().click();
  await p.getByLabel('Size 1').waitFor();
  for (const [i, [g, n]] of [[25, 40], [50, 20], [100, 10]].entries()) {
    if (i) await button('Pack another size').click();
    const s = p.getByLabel(`Size ${i + 1}`, { exact: true });
    const label = (await s.locator('option').allInnerTexts()).find((t) => new RegExp(`\\b${g} g`).test(t));
    if (!label) throw new Error(`no ${g} g size in: ${(await s.locator('option').allInnerTexts()).join('; ')}`);
    await s.selectOption({ label }); await p.getByLabel(`Number of packets ${i + 1}`).fill(String(n));
  }
  await shot('batch-pack', p.locator('#pack')); await button('Pack').click(); await p.getByTestId('pack-result').waitFor(); await shot('batch-packed', p.getByTestId('pack-result'));
  await p.getByTestId('pack-result').getByRole('link', { name: 'View in Stock' }).click(); await p.waitForURL('**/stock?*'); await shot('stock-packed');
  for (const g of [25, 50, 100]) assert.ok(await p.locator('tr', { hasText: `${g} g` }).count(), `${g} g in Stock`);
});
await test('E no page errors', async () => assert.deepEqual(errors, []));
await cdp.send('Emulation.clearDeviceMetricsOverride');
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
