// The docs/DEMO.md walkthrough as a recorded rehearsal on the running demo stack (bhini_demo).
//   OUT=verification/TASK-17/demo node e2e/walkthrough.mjs     → walkthrough.webm + numbered screenshots
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { call, DB, login, OWNER, SHOP, WEB } from '../../../scripts/demo/lib.mjs';
import { launch, SIZES } from './pw.mjs';

const OUT = process.env.OUT ?? 'demo-out';
mkdirSync(OUT, { recursive: true });
const log = [];
const b = await launch({ slowMo: 250 });
const size = { width: 1280, height: 800 };
// One recorded window: it is phone-sized for the shop parts and wide for OPS (a single video of everything).
const ctx = await b.newContext({ viewport: size, recordVideo: { dir: `${OUT}/raw`, size } });
const p = await ctx.newPage();
const errors = [];
// K1: OPS answers 401 once on a full reload while the token refreshes (known, harmless).
p.on('console', (m) => { if (m.type() === 'error' && !(/status of 401/.test(m.text()) && p.url().startsWith(WEB))) errors.push(m.text().slice(0, 160)); });
p.on('pageerror', (e) => errors.push(e.message));
const video = p.video();
let n = 0;
const shot = async (name) => p.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png` });
const step = async (title, fn) => {
  const t0 = Date.now();
  await fn();
  await p.waitForTimeout(900);
  assert.deepEqual(errors, [], `no console errors in step ${title}`);
  log.push(`PASS ${title} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  console.log(log.at(-1));
};
const phone = () => p.setViewportSize(SIZES[390]);
const wide = () => p.setViewportSize(size);
const go = (url) => p.goto(url, { waitUntil: 'networkidle' });
const opsLogin = async () => {
  await go(`${WEB}/login`);
  await p.fill('#email', OWNER.email);
  await p.fill('#password', OWNER.password);
  await p.click('button[type=submit]');
  await p.waitForURL((u) => !u.pathname.startsWith('/login'));
};
const token = await login(OWNER.email, OWNER.password);
const ops = async (path) => (await call('GET', path, { token })).data;
let order;
try {
  await phone();
  await step('1 Shop on a phone width', async () => { await go(SHOP); await shot('home-phone'); await p.mouse.wheel(0, 900); await p.waitForTimeout(700); await shot('home-phone-scrolled'); });
  await step('2 Browse and filter', async () => {
    await p.locator('.bx-tabbar').getByRole('link', { name: 'Shop' }).click();
    await p.waitForURL('**/shop');
    await p.getByRole('button', { name: 'Filter · 0' }).click();
    const s = p.getByRole('dialog', { name: 'Filters' });
    await s.getByLabel('Hair Care').check();
    await s.getByLabel('In stock only').check();
    await shot('filter-sheet');
    await s.getByRole('button', { name: /^Show/ }).click();
    await p.getByRole('button', { name: /^Sort/ }).click();
    await p.getByRole('dialog', { name: 'Sort' }).getByLabel('Price: low to high').check();
    await shot('filtered');
  });
  await step('3 Product page', async () => {
    await p.getByTestId('card-hair-oil').getByRole('link', { name: 'Hair Oil' }).click();
    await p.waitForURL('**/p/hair-oil*');
    for (const k of ['HAIR-OIL-180', 'HAIR-OIL-90']) await p.getByTestId(`size-${k}`).click();
    await p.getByLabel('Delivery pincode').fill('411045');
    await p.getByRole('button', { name: 'Check' }).click();
    await shot('product-phone');
    await p.getByTestId('pdp-bar').getByTestId('add-to-bag').click();
  });
  await step('4 Add to bag, stopped at what is in stock', async () => {
    await go(`${SHOP}/shop?cat=soaps`);
    const card = p.getByTestId('card-coconut-delight');
    await card.getByRole('button', { name: /^Add/ }).click();
    const plus = card.getByRole('button', { name: /^Add one/ });
    while (await plus.isEnabled()) await plus.click();
    await shot('capped-at-6');
    for (let i = 0; i < 4; i++) await card.getByRole('button', { name: /^Remove one/ }).click();
    await shot('bag-bar');
  });
  await step('5 Checkout and demo payment', async () => {
    await p.getByTestId('bag-bar').getByRole('link').click();
    await p.waitForURL('**/checkout');
    await p.getByLabel('Mobile number').fill('90000 00010');
    await p.getByLabel('Full name').fill('Synthetic Demo');
    await p.getByRole('textbox', { name: 'Address' }).fill('12 Synthetic Lane, Baner');
    await p.getByLabel('Pincode').fill('411045');
    assert.equal(await p.getByTestId('total').innerText(), '₹535');
    await shot('checkout-phone');
    await p.getByTestId('pay-bar').click();
    await p.waitForURL('**/pay/*');
    await shot('demo-payment');
    await p.getByRole('button', { name: /^Pay ₹535/ }).click();
    await p.waitForURL('**/order/*');
    order = p.url().split('/').pop();
    assert.equal(await p.getByTestId('pay-status').innerText(), '✓ Paid');
    await shot('order-placed');
  });
  await wide();
  await step('6 OPS shows the order as WEBSITE, PAID', async () => {
    await opsLogin();
    await go(`${WEB}/orders`);
    const row = p.locator('tr', { hasText: `#${order.slice(0, 8)}` });
    await row.first().waitFor();
    await row.first().scrollIntoViewIfNeeded();
    await shot('ops-order-list');
    await row.first().getByRole('button', { name: 'View' }).click();
    await p.getByText('Order Details').waitFor();
    await p.getByText('Order Details').scrollIntoViewIfNeeded();
    const o = await ops(`/orders/${order}`);
    assert.deepEqual([o.orderType, o.paymentStatus, Number(o.total)], ['WEBSITE', 'PAID', 535]);
    await shot('ops-order');
  });
  await step('7 Pack it: the stock leaves the batch and the shop shows Only 4 left', async () => {
    const before = (await ops('/batches')).find((x) => x.batchNumber === 'CD-2610');
    // Everything by hand in OPS: confirm on the order, create the packaging, choose the batches, save.
    await p.locator('select', { has: p.locator('option', { hasText: 'CONFIRMED' }) }).last().selectOption('CONFIRMED');
    await p.getByText('Order status updated successfully.').waitFor();
    await go(`${WEB}/packaging`);
    await p.locator('#order').selectOption(order);
    await p.getByRole('button', { name: 'Create Packaging' }).click();
    const row = p.locator('tr', { hasText: `#${order.slice(0, 8)}` }).first();
    await row.waitFor();
    await shot('ops-packaging');
    await row.getByRole('button', { name: 'View' }).click();
    await p.getByRole('button', { name: 'Mark packed' }).click();
    for (const [name, code, q] of [['Hair Oil 90 g', 'HO-2611', '1'], ['Coconut Delight 80 g', 'CD-2610', '2']]) {
      const pick = p.getByLabel(`Batch for ${name}`);
      await pick.waitFor();
      await pick.selectOption(await pick.locator('option', { hasText: code }).getAttribute('value'));
      await p.getByLabel(`Quantity for ${name}`).fill(q);
    }
    await p.getByRole('button', { name: 'Save as packed' }).scrollIntoViewIfNeeded();
    await shot('ops-pack-batches');
    await p.getByRole('button', { name: 'Save as packed' }).click();
    await p.getByTestId('pack-panel').waitFor({ state: 'detached' });
    const after = (await ops('/batches')).find((x) => x.batchNumber === 'CD-2610');
    assert.equal(Number(after.currentQuantity), Number(before.currentQuantity) - 2);
    await go(`${WEB}/stock`);
    await shot('ops-stock');
    await phone();
    await go(`${SHOP}/p/coconut-delight`);
    assert.match(await p.getByTestId('stock-line').innerText(), /Only 4 left/);
    await shot('shop-only-4-left');
    await go(`${SHOP}/order/${order}`);
    await shot('order-packed');
  });
  await step('8 Farmers Market in OPS: 3-tap cash sale on the billing pad → stall stock goes down', async () => {
    // TASK-21 (D86): billing is in OPS only; the website has no staff pages any more.
    const day = (await ops('/farmer-market/market-days')).find((d) => d.status === 'LOCKED');
    const left = async () => (await ops(`/farmer-market/market-days/${day.id}/stock-lines`)).find((l) => l.batchNumber === 'HC-2609').remaining;
    const x = await left();
    await go(`${WEB}/market-events`);
    const row = p.locator('tr', { hasText: day.venue }).first();
    await row.waitFor();
    await row.getByRole('button', { name: 'View' }).click();
    const pad = p.getByTestId('billing-pad');
    await pad.scrollIntoViewIfNeeded();
    await pad.getByTestId('tile-HC-2609').waitFor();
    await shot('ops-billing');
    await pad.getByTestId('tile-HC-2609').click();
    await pad.getByRole('button', { name: /Charge ₹115/ }).filter({ visible: true }).first().click();
    await shot('ops-billing-pay');
    await pad.getByRole('button', { name: 'Cash', exact: true }).click();
    await p.getByText('Sale saved').waitFor();
    assert.equal(await left(), x - 1);
    await shot('ops-billing-done');
  });
  await step('9 Owner dashboard', async () => { await go(`${WEB}/`); await p.waitForTimeout(800); await shot('ops-dashboard'); });
  await step('10 The same screens on tablet and desktop', async () => {
    for (const [w, h] of [[834, 1112], [1280, 800]])
      for (const [path, name] of [['/', 'home'], ['/shop', 'shop'], ['/p/hair-oil', 'product']]) {
        await p.setViewportSize({ width: w, height: h });
        await go(SHOP + path);
        await shot(`${name}-${w}`);
      }
  });
  log.push(`\nAll 10 steps passed on ${DB}; order ${order.slice(0, 8).toUpperCase()}`);
} catch (e) {
  log.push(`FAIL ${e.message}`);
  await p.screenshot({ path: `${OUT}/fail.png` }).catch(() => {});
  process.exitCode = 1;
}
await ctx.close();
copyFileSync(await video.path(), `${OUT}/walkthrough.webm`);
rmSync(`${OUT}/raw`, { recursive: true, force: true });
await b.close();
writeFileSync(`${OUT}/walkthrough.txt`, log.join('\n'));
console.log(log.at(-1));
