// TASK-19 C2 (TASK-21: billing in OPS only): a whole market day through the OPS screens, on a disposable stack.
//   DEMO_DB=bhini_t17_… DEMO_API_PORT=… DEMO_WEB_PORT=… DEMO_SHOP_PORT=… OUT=… node e2e/market.e2e.mjs
// Create day → pre-order → send stock → lock → billing tiles (OPS) → sell → gift + damage → return → close → figures reconcile.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { call, day, DB, login, OWNER, SHOP, STAFF, WEB } from '../../../scripts/demo/lib.mjs';
import { ctxFor, launch } from './pw.mjs';

if (!/^bhini_t1[789]_/.test(DB)) throw new Error('the market e2e runs only on disposable databases');
const OUT = process.env.OUT ?? 'e2e-out';
mkdirSync(OUT, { recursive: true });
const results = [];
const b = await launch();
const owner = await login(OWNER.email, OWNER.password);
const ops = async (path) => (await call('GET', path, { token: owner })).data;
const venue = `Synthetic Test Market ${Date.now().toString(36).slice(-4)}`;
let dayId;
async function test(id, title, fn) {
  try {
    const note = await fn();
    results.push(`PASS ${id} ${title}${note ? ` — ${note}` : ''}`);
  } catch (e) {
    results.push(`FAIL ${id} ${title}: ${String(e.message).split('\n')[0]}`);
    for (const c of b.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}/fail-${id}.png` }).catch(() => {});
  }
  console.log(results.at(-1));
}
const opsPage = async (w = 1440, who = OWNER) => {
  const ctx = await ctxFor(b, w);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  // OPS allows 10 logins a minute per address (TASK-12): if a burst of logins hits it, wait it out once.
  for (let tries = 0; ; tries++) {
    await p.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await p.fill('#email', who.email);
    await p.fill('#password', who.password);
    await p.click('button[type=submit]');
    try {
      await p.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 });
      break;
    } catch (e) {
      if (tries) throw e;
      await p.waitForTimeout(61_000);
    }
  }
  await p.goto(`${WEB}/market-events`, { waitUntil: 'networkidle' });
  return p;
};
const openDay = async (p) => {
  const row = p.locator('tr', { hasText: venue }).first();
  await row.waitFor();
  await row.getByRole('button', { name: 'View' }).click();
  await p.getByTestId('state-guide').waitFor();
};
const lines = async () => (await ops(`/farmer-market/market-days/${dayId}/stock-lines`)).filter((l) => l.batchNumber === 'CH-2609');

await test('M1', 'Create a market day for today on screen; the guide shows DRAFT', async () => {
  const p = await opsPage();
  await p.fill('#marketDate', day(0));
  await p.fill('#venue', venue);
  await p.getByRole('button', { name: 'Create Market Day' }).click();
  await openDay(p);
  assert.match(await p.getByTestId('state-guide').innerText(), /DRAFT · now/);
  dayId = (await ops('/farmer-market/market-days')).find((d) => d.venue === venue).id;
  await p.screenshot({ path: `${OUT}/m1-draft-1440.png`, fullPage: true });
  assert.deepEqual(p.errors, []);
});

await test('M2', 'Add a pre-order on screen (Staff); it counts in Preparation by product', async () => {
  const p = await opsPage(1440, STAFF);
  await openDay(p);
  const f = p.getByTestId('pre-order');
  await f.getByLabel('Customer name').fill('Synthetic Pre');
  await f.getByLabel('Product 1').selectOption({ label: 'Charcoal 80 g' });
  await f.getByLabel('Quantity 1').fill('2');
  await f.getByRole('button', { name: 'Save pre-order' }).click();
  await p.getByText('Pre-order saved for Synthetic Pre.').waitFor();
  const orders = await ops(`/farmer-market/market-days/${dayId}/orders`);
  assert.ok(orders.some((o) => o.customerName === 'Synthetic Pre' && o.orderType === 'PRE_ORDER'));
  const totals = await ops(`/farmer-market/market-days/${dayId}/product-totals`);
  assert.equal(JSON.stringify(totals).includes('"preOrdered":2'), true, 'pre-ordered 2 in the totals');
});

await test('M3', 'Send stock on screen: the batch is chosen by hand and the line appears', async () => {
  const p = await opsPage(390, STAFF);
  await openDay(p);
  const f = p.getByTestId('send-stock');
  await f.getByLabel('Product').selectOption({ label: 'Charcoal 80 g' });
  const batch = f.getByLabel('Batch');
  assert.equal(await batch.inputValue(), '', 'nothing is picked for you (D57)');
  await batch.selectOption({ index: 1 });
  await f.getByLabel('Quantity to send').fill('5');
  await f.getByRole('button', { name: 'Send to market' }).scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/m3-send-390.png` });
  await f.getByRole('button', { name: 'Send to market' }).click();
  await p.getByText(/Sent 5 × Charcoal 80 g/).waitFor();
  const [l] = await lines();
  assert.equal(l.sent, 5);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(over <= 0, `no sideways scroll at 390 (${over}px)`);
});

await test('M4', 'Lock (start market) on screen; the guide shows LOCKED and gifts are offered', async () => {
  const p = await opsPage();
  await openDay(p);
  await p.getByRole('button', { name: 'Lock (start market)' }).click();
  await p.getByTestId('market-movement').waitFor();
  assert.match(await p.getByTestId('state-guide').innerText(), /LOCKED · now/);
  assert.equal(await p.getByTestId('pre-order').count(), 0, 'pre-orders are for DRAFT days');
});

await test('M5', 'Staff sell the new line in OPS (walk-in on the billing pad); a cash sale takes it down', async () => {
  // TASK-21 (D86): billing left the website; walk-in sales happen in OPS → Farmers Market only.
  const p = await opsPage(1280, STAFF);
  await openDay(p);
  const pad = p.getByTestId('billing-pad');
  await pad.scrollIntoViewIfNeeded();
  const tile = pad.getByTestId('tile-CH-2609');
  await tile.waitFor();
  assert.match(await tile.innerText(), /5 at stall/);
  await tile.click();
  await pad.getByRole('button', { name: /Charge ₹/ }).filter({ visible: true }).first().click();
  await pad.getByRole('button', { name: 'Cash', exact: true }).click();
  await p.getByText('Sale saved').waitFor();
  const [l] = await lines();
  assert.equal(l.sold, 1);
  const shop = await (await ctxFor(b, 1280)).newPage();
  const r = await shop.request.get(`${SHOP}/staff/login`, { maxRedirects: 0 });
  assert.equal(r.status(), 307, 'the old website billing address now sends staff to OPS');
});

await test('M6', 'Record a gift and a damage on screen; then return the rest', async () => {
  const p = await opsPage(834, STAFF);
  await openDay(p);
  const f = p.getByTestId('market-movement');
  const record = async (type, qty, note) => {
    await f.getByLabel('Stock line').selectOption({ index: 1 });
    await f.getByLabel('What happened').selectOption(type);
    await f.getByLabel('Qty').fill(String(qty));
    if (note) await f.getByLabel('Note (who, why)').fill(note);
    await f.getByRole('button', { name: 'Record' }).click();
    await p.getByText(/^Recorded:/).first().waitFor();
    await p.waitForTimeout(600);
  };
  await record('GIFT', 1, 'Synthetic gift to a regular');
  await record('DAMAGED', 1, '');
  const [l] = await lines();
  assert.deepEqual([l.gift, l.damage, l.remaining], [1, 1, 2]);
  await record('RETURNED', 2, 'Back from the stall');
  const [r] = await lines();
  assert.equal(r.remaining, 0);
  await p.screenshot({ path: `${OUT}/m6-movements-834.png`, fullPage: true });
});

await test('M7', 'Close the day on screen; the figures reconcile and nothing more can change', async () => {
  const p = await opsPage();
  await openDay(p);
  await p.getByTestId('day-close-panel').getByRole('button', { name: 'Close day' }).click();
  await p.getByText('Closed days are final.').waitFor();
  assert.match(await p.getByTestId('state-guide').innerText(), /CLOSED · now/);
  assert.equal(await p.getByTestId('send-stock').count(), 0);
  const [l] = await lines();
  assert.deepEqual({ sent: l.sent, sold: l.sold, gift: l.gift, damage: l.damage, returned: l.returned, remaining: l.remaining }, { sent: 5, sold: 1, gift: 1, damage: 1, returned: 2, remaining: 0 });
  return 'sent 5 = sold 1 + gift 1 + damage 1 + returned 2';
});

await b.close();
writeFileSync(`${OUT}/market-summary.txt`, `${results.join('\n')}\n\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} passed\n`);
console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} passed`);
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
