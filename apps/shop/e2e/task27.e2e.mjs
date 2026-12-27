// TASK-27: the parts of the 25 Dec review that the tap-budget tasks (ux) and the market day (market) do not cover,
// through the OPS screens on a disposable stack. Test names as in verification/TASK-27/CHANGE_MAP.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { day, OWNER } from '../../../scripts/demo/lib.mjs';
import { api, finish, goto, screen, signIn, step, tag, test } from './ops.mjs';

const products = await api('GET', '/products');
const sku = (s) => products.find((x) => x.sku === s);
const phone = (n) => `9${String(Date.now()).slice(-8)}${n}`;
const o = await signIn(OWNER, 1440);
const button = (p, n) => p.getByRole('button', { name: n, exact: typeof n === 'string' });
const order = (customerId, more = {}) => api('POST', '/orders', { customerId, orderType: 'DIRECT', confirm: true, items: [{ productId: sku('SOAP-HALDI').id, quantity: 1 }], ...more });
const cents = (x) => Number(x);

await test('O1', 'Orders and Invoices say in one line what an order is and what an invoice is', async () => {
  for (const path of ['/orders', '/invoices']) {
    await goto(o, path);
    await o.getByText('Order = what the customer asked for. Invoice = the bill you send them.').first().waitFor();
  }
});

await test('O3', 'Shipping typed on the new order is in the total, on the invoice screen and in Dues', async () => {
  const c = await api('POST', '/customers', { customerName: `Test Ship ${tag}`, phone: phone(1) });
  await goto(o, '/orders');
  await o.locator('#customer').selectOption(c.id);
  await o.locator('#product-0').selectOption(sku('SOAP-HALDI').id);
  await o.locator('#shipping').fill('50');
  await o.getByText('₹165.00').first().waitFor();
  await button(o, 'Save as draft').click();
  await o.waitForURL('**/orders/*');
  await button(o, 'Confirm order').click();
  await button(o, 'Create invoice').click();
  await button(o, 'Send invoice (PDF)').waitFor();
  assert.match(await o.getByTestId('order-money').innerText(), /Shipping[\s\S]*50\.00[\s\S]*165\.00/);
  await goto(o, '/payments?tab=dues');
  assert.match(await o.getByTestId('dues-panel').innerText(), new RegExp(`Test Ship ${tag}[\\s\\S]*165`));
});

await test('O4', 'Shipping added inside Record payment: total and invoice follow, a part payment leaves the rest due', async () => {
  const c = await api('POST', '/customers', { customerName: `Test Part ${tag}`, phone: phone(2) });
  const x = await order(c.id);
  await goto(o, `/orders/${x.id}`);
  await button(o, 'Create invoice').click();
  await button(o, 'Record payment').first().click();
  const f = o.getByTestId('record-payment');
  const how = f.getByRole('radiogroup', { name: 'How it was paid' }).getByRole('radio');
  assert.deepEqual((await how.allInnerTexts()).slice(0, 2), ['UPI', 'Bank transfer'], 'UPI first, never cash');
  assert.equal(await how.and(f.locator('[aria-checked=true]')).count(), 0, 'nothing is chosen for you');
  await button(f, 'Add shipping charge').click();
  await f.getByLabel('Shipping charge').fill('40');
  await f.getByLabel('Amount received').fill('100');
  await button(f, 'Save payment').click();
  await f.getByText('Choose how it was paid.').waitFor();
  await f.getByRole('radio', { name: 'Bank transfer' }).click();
  await button(f, 'Save payment').click();
  await button(f, 'Update the invoice').click();
  await o.getByText('₹100.00 received by Bank transfer.').waitFor();
  const saved = await api('GET', `/orders/${x.id}`);
  assert.deepEqual([cents(saved.total), cents(saved.collected), cents(saved.due)], [155, 100, 55]);
  assert.match(await o.getByTestId('balance-due').innerText(), /55\.00/);
});

await test('O5', 'A customer who pays after delivery: ticked once, said on the order, own group in Dues', async () => {
  await goto(o, '/customers');
  await o.getByRole('button', { name: /Add customer|New customer/ }).first().click();
  const name = `Test Later ${tag}`;
  await o.getByLabel(/^(Customer )?name/i).first().fill(name);
  await o.getByLabel(/^(Phone|Mobile)/i).first().fill(`+91 ${phone(3)}`);
  await o.getByText(/Pays after delivery/).first().click();
  await o.getByRole('button', { name: /^(Save|Create|Add) customer$/i }).last().click();
  await o.getByText('Customer added.').waitFor();
  const found = await api('GET', `/customers?q=${encodeURIComponent(name)}`);
  const c = (found.items ?? found).find((x) => x.customerName === name);
  assert.equal(c.paysAfterDelivery, true);
  const x = await order(c.id);
  await goto(o, `/orders/${x.id}`);
  await o.getByText('Payment due after delivery').waitFor();
  await goto(o, '/payments?tab=dues');
  await o.getByRole('rowheader', { name: /Pays after delivery/ }).or(o.locator('th', { hasText: 'Pays after delivery' })).first().waitFor();
});

const code = `P27-${tag}`;
await test('P1', '3 kg into 25 g × 20, 50 g × 20 and 100 g × 10 in one go; too many is refused with what is left', async () => {
  const bulk = await api('POST', '/bulk-batches', { code, formulationName: 'Indigo', unit: 'G', manufacturedQuantity: 3000, manufacturedAt: day(0), expiryDate: '2028-10-31' });
  await goto(o, `/batches/bulk/${bulk.id}`);
  if (!sku('DYE-INDIGO-100')) {
    await button(o, 'Add packet size').click();
    const f = o.getByTestId('add-size');
    await f.getByLabel(/^Weight or volume/).fill('100');
    await f.getByLabel(/Selling price/).fill('200');
    await button(f, 'Save packet size').click();
    await o.getByText('Indigo 100 g added.').waitFor();
  }
  const size = async (i, grams, n) => {
    const s = o.getByLabel(`Size ${i}`);
    if (!(await s.count())) await button(o, 'Pack another size').click();
    await s.selectOption({ label: `Indigo ${grams} g` });
    await o.getByLabel(`Number of packets ${i}`).fill(String(n));
  };
  await size(1, 25, 200);
  await o.locator('#pack').getByText('This needs 5 kg, but only 3 kg is left to pack. Type fewer packets.').waitFor();
  assert.ok(await button(o, 'Pack').isDisabled());
  await size(1, 25, 20);
  await o.getByText('20 packets × 25 g = 500 g of 3 kg').waitFor();
  await size(2, 50, 20);
  await size(3, 100, 10);
  await o.getByText('Uses 2.5 kg · 500 g left after packing').waitFor();
  await button(o, 'Pack').click();
  const done = await o.getByTestId('pack-result').innerText();
  for (const t of [/20 × Indigo 25 g, batch P27.*expiry 31-10-2028/, /20 × Indigo 50 g/, /10 × Indigo 100 g/]) assert.match(done, t);
});

await test('P2', 'View in Stock opens the three new packs with size, batch and expiry', async () => {
  await o.getByTestId('pack-result').getByRole('link', { name: 'View in Stock' }).click();
  await o.waitForURL('**/stock?*');
  await o.getByText(`${code}/`).first().waitFor();
  const text = await o.locator('main').innerText();
  for (const t of ['25 g', '50 g', '100 g']) assert.ok(text.includes(t), t);
  await screen(o, 'p2-stock');
});

await test('P3', 'The labels: product code, size name, packet weight, batch code with a suggestion that can be changed', async () => {
  await goto(o, '/products');
  await o.getByRole('button', { name: /Add product|New product|Create product/i }).first().click();
  for (const t of ['Product code (SKU), the same for every batch of this product, e.g. AN', 'Size name (optional), e.g. Small / Medium / Large']) await o.getByText(t, { exact: false }).first().waitFor();
  await o.getByText(/^Weight or volume of one packet/).first().waitFor();
  await goto(o, '/batches');
  await button(o, 'New bulk batch').click();
  await o.locator('#bulk-formulation').fill('Indigo');
  await o.locator('#bulk-formulation').blur();
  await o.waitForFunction(() => /-\d{2}$/.test(document.querySelector('#bulk-code').value));
  const suggested = await o.locator('#bulk-code').inputValue();
  await o.locator('#bulk-code').fill('AN2-26');
  assert.equal(await o.locator('#bulk-code').inputValue(), 'AN2-26');
  return `suggested ${suggested}`;
});

await test('P5', 'Newest first: Stock, Stock movements, Batches, Orders', async () => {
  await goto(o, '/stock');
  assert.match(await o.locator('main tbody tr').first().innerText(), new RegExp(code));
  await goto(o, '/stock-movements');
  assert.match(await o.locator('main tbody tr').first().innerText(), /Indigo|P27/);
  await goto(o, '/batches');
  assert.match(await o.locator('main tbody tr').first().innerText(), new RegExp(code));
  const c = await api('POST', '/customers', { customerName: `Test Newest ${tag}`, phone: phone(4) });
  await order(c.id);
  await goto(o, '/orders');
  assert.match(await o.locator('main tbody tr').first().innerText(), new RegExp(`Test Newest ${tag}`));
});

let id;
await test('K2', 'Product list of a market: a limit, and the list for the Google Form', async () => {
  id = (await api('POST', '/farmer-market/market-days', { marketDate: day(12), pickupPoints: [{ name: `East ${tag}`, car: 'Car 1' }] })).id;
  await goto(o, `/market-events/${id}`);
  await o.getByPlaceholder('Search a product to add').fill('Indigo 100');
  await o.getByTestId('offered').getByRole('button', { name: /Indigo 100 g/ }).first().click();
  await o.getByTestId('offered-list').waitFor();
  const limit = o.getByLabel('Limit for Indigo 100 g');
  await limit.fill('3');
  await o.getByTestId('offered-list').getByRole('button', { name: /^Save/ }).click();
  await o.waitForTimeout(600);
  assert.equal(Number((await api('GET', `/farmer-market/market-days/${id}/board`)).products[0].cap), 3);
  const [x] = await Promise.all([o.waitForEvent('download'), button(o, 'Download for Google Form').click()]);
  assert.match(readFileSync(await x.path()).toString('latin1').slice(0, 400), /PK|Indigo/);
  await screen(o, 'k2-plan');
});

await test('K3', 'A number with +91 is taken; over the limit cannot be typed; running low is said; an order can be cancelled', async () => {
  await step(o, 'Pre-orders').click();
  await button(o, 'Add pre-order').click();
  const f = o.getByTestId('pre-order-form');
  await f.getByLabel('Mobile').fill('+91 90000 00977');
  await f.getByLabel('Customer name').fill('Test Plus');
  const point = f.getByRole('radio', { name: new RegExp(`East ${tag}`) });
  if (await point.count()) await point.first().click();
  const plus = f.getByRole('button', { name: 'Increase Indigo 100 g' });
  for (let i = 0; i < 3; i++) await plus.click();
  assert.ok(await plus.isDisabled(), 'three is the limit');
  await button(f, 'Save pre-order').click();
  await o.getByTestId('pre-order-list').getByText('9000000977').waitFor();
  await o.getByText(/Sold out/).first().waitFor();
  await screen(o, 'k3-sold-out');
  await o.getByRole('tab', { name: 'By product' }).click();
  assert.match(await o.getByTestId('by-product').innerText(), /Indigo 100 g[\s\S]*3/);
  await o.getByRole('tab', { name: 'By customer' }).click();
  await button(o, 'Change Test Plus').click();
  await button(f, 'Cancel order…').click();
  await screen(o, 'k3-cancel');
  await f.getByLabel('Why? (optional)').fill('Test reason');
  await button(f, /^Cancel (this|the) (pre-)?order$/).click();
  await o.getByText('No pre-orders yet', { exact: true }).waitFor();
});

await test('K4', 'Check & share: the list to send for checking and the A4 packing list', async () => {
  await api('POST', `/farmer-market/market-days/${id}/pre-orders`, { pickupPointId: (await api('GET', `/farmer-market/market-days/${id}/board`)).pickupPoints[0].id, customerName: 'Test Share', customerPhone: '9000000978', items: [{ productId: (await api('GET', '/products')).find((x) => x.productName === 'Indigo' && Number(x.packWeightValue) === 100).id, quantity: 1 }] });
  await goto(o, `/market-events/${id}?step=check`);
  await o.getByTestId('stock-warnings').getByText('Indigo 100 g, 2 left after pre-orders').waitFor();
  await screen(o, 'k4-check');
  const [x] = await Promise.all([o.waitForEvent('download'), o.locator('main button.bg-sand-500').first().click()]);
  assert.match(x.suggestedFilename(), /pre-orders-to-check.*\.xlsx$/);
  const [sheet] = await Promise.all([o.context().waitForEvent('page'), o.getByRole('button', { name: /packing list/i }).click()]);
  await sheet.waitForLoadState();
  assert.match(await sheet.locator('body').innerText(), /Car 1[\s\S]*Test Share/);
  assert.deepEqual(o.errors, []);
});
await finish('task27');
