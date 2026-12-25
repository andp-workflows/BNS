// TASK-26: Amrita's messages of 25 Dec 2026, repeated through the OPS screens as Owner on a disposable stack.
//   DEMO_DB=bhini_t17_… DEMO_API_PORT=… DEMO_WEB_PORT=… DEMO_SHOP_PORT=… OUT=… node e2e/client-issues.e2e.mjs
// Invoice: the screen says what is missing and links to it. Bulk batch → two packet sizes → sold at the market.
// Raw materials: add, receive, on hand after a batch used some, filter, Excel out and in.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { call, day, DB, login, OWNER, STAFF, WEB } from '../../../scripts/demo/lib.mjs';
import { ctxFor, launch } from './pw.mjs';

if (!/^bhini_t1[789]_/.test(DB)) throw new Error('this e2e runs only on disposable databases');
const OUT = process.env.OUT ?? 'e2e-out';
mkdirSync(OUT, { recursive: true });
const results = [];
const b = await launch();
const owner = await login(OWNER.email, OWNER.password);
const api = async (method, path, body) => (await call(method, path, { token: owner, body })).data;
const tag = Date.now().toString(36).slice(-4).toUpperCase();
const products = await api('GET', '/products');
const sku = (s) => products.find((p) => p.sku === s);

const open = async (who = OWNER, w = 1440) => {
  const p = await (await ctxFor(b, w)).newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
  await p.fill('#email', who.email);
  await p.fill('#password', who.password);
  await p.click('button[type=submit]');
  await p.waitForURL((u) => !u.pathname.startsWith('/login'));
  return p;
};
const p = await open();
async function test(id, title, fn) {
  try {
    const note = await fn();
    results.push(`PASS ${id} ${title}${note ? ` — ${note}` : ''}`);
  } catch (e) {
    results.push(`FAIL ${id} ${title}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`);
    await p.screenshot({ path: `${OUT}/fail-${id}.png`, fullPage: true }).catch(() => {});
  }
  console.log(results.at(-1));
}

const customer = await api('POST', '/customers', { customerName: `Synthetic Direct ${tag}`, phone: `90000${String(Date.now()).slice(-5)}` });
const order = await api('POST', '/orders', { customerId: customer.id, orderType: 'DIRECT', items: [{ productId: sku('SOAP-HALDI').id, quantity: 2 }] });
const button = () => p.getByRole('button', { name: 'Create Invoice' });
const blocker = () => p.locator('#invoice-blocker');

await test('C1', 'Invoice: a new order is listed as not ready; the screen says to confirm it and links to the order', async () => {
  await p.goto(`${WEB}/invoices`, { waitUntil: 'networkidle' });
  assert.match(await p.locator('#invoice-order optgroup[label="Not ready yet"]').innerText(), new RegExp(`${tag}.*confirm the order first`));
  await p.locator('#invoice-order').selectOption(order.id);
  assert.match(await blocker().innerText(), /Confirm this order before creating its invoice/);
  assert.equal(await button().isDisabled(), true);
  await p.screenshot({ path: `${OUT}/c1-confirm-first.png`, fullPage: true });
  await blocker().getByRole('link', { name: 'Open the order' }).click();
  await p.getByTestId('invoice-step').waitFor();
  assert.match(await p.getByTestId('invoice-step').innerText(), /change Status \(above\) to CONFIRMED/);
});

await test('C2', 'Order detail: confirm there; the next step is a payment, with a link that has the order chosen', async () => {
  await p.locator('section', { hasText: 'Order Details' }).last().locator('select').selectOption('CONFIRMED');
  const pay = p.getByTestId('invoice-step').getByRole('link', { name: 'Record a payment' });
  await pay.waitFor();
  await p.screenshot({ path: `${OUT}/c2-order-next-step.png`, fullPage: true });
  await pay.click();
  await p.waitForFunction((id) => document.querySelector('#payment-order')?.value === id, order.id);
});

await test('C3', 'Payments: PENDING saves (nothing collected); the invoice still waits for a payment', async () => {
  await p.locator('#payment-mode').selectOption('PENDING');
  await p.getByRole('button', { name: 'Create Payment' }).click();
  await p.getByText('Payment created successfully.').waitFor();
  assert.equal((await api('GET', `/orders/${order.id}`)).paymentStatus, 'UNPAID');
  await p.goto(`${WEB}/invoices?order=${order.id}`, { waitUntil: 'networkidle' });
  assert.match(await blocker().innerText(), /Record a payment for this order/);
  await p.screenshot({ path: `${OUT}/c3-payment-first.png`, fullPage: true });
  await blocker().getByRole('link', { name: 'Record a payment' }).click();
});

await test('C4', 'The same payment record opens; UPI is saved; the order says "Create invoice" and the invoice is made (not packed yet)', async () => {
  await p.getByRole('heading', { name: 'Edit Payment' }).waitFor();
  await p.getByPlaceholder('Enter amount').fill('230');
  await p.getByRole('button', { name: 'Update Payment' }).click();
  await p.getByText('Payment updated successfully.').waitFor();
  await p.goto(`${WEB}/orders?order=${order.id}`, { waitUntil: 'networkidle' });
  await p.getByTestId('invoice-step').getByRole('link', { name: 'Create invoice' }).click();
  await p.waitForFunction((id) => document.querySelector('#invoice-order')?.value === id, order.id);
  assert.equal(await blocker().count(), 0);
  await button().click();
  await p.getByText('Invoice created successfully.').waitFor();
  const inv = (await api('GET', '/invoices')).find((i) => i.orderId === order.id);
  assert.match(inv.invoiceNumber, /^INV-\d{4}-\d{4}$/);
  const [pdf] = await Promise.all([p.waitForEvent('download'), p.locator('tr', { hasText: inv.invoiceNumber }).getByRole('button', { name: 'PDF' }).click()]);
  assert.equal(pdf.suggestedFilename(), `invoice-${inv.invoiceNumber}.pdf`);
  await p.screenshot({ path: `${OUT}/c4-invoice-made.png`, fullPage: true });
  return inv.invoiceNumber;
});

await test('C5', 'A paid website order can be invoiced the same way', async () => {
  const web = await api('POST', '/orders', { customerId: customer.id, orderType: 'WEBSITE', items: [{ productId: sku('SOAP-HALDI').id, quantity: 1 }] });
  await api('PATCH', `/orders/${web.id}/status`, { status: 'CONFIRMED' });
  await api('POST', '/payments', { orderId: web.id, mode: 'UPI', amount: 115 });
  await p.goto(`${WEB}/invoices?order=${web.id}`, { waitUntil: 'networkidle' });
  await button().click();
  await p.getByText('Invoice created successfully.').waitFor();
});

const bulkPage = async (code) => {
  await p.goto(`${WEB}/batches`, { waitUntil: 'networkidle' });
  await p.getByRole('link', { name: code, exact: true }).click();
  await p.getByText('Pack now').waitFor();
};
const newBulk = async (code, name, unit) => {
  await p.goto(`${WEB}/batches`, { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: 'New bulk batch' }).click();
  await p.fill('#bulk-code', code);
  await p.fill('#bulk-formulation', name);
  await p.fill('#bulk-qty', '5000');
  if (unit) await p.selectOption('#bulk-unit', unit);
  await p.fill('#bulk-expiry', '2027-12-31');
};

await test('C6', 'Demo data: the seeded bulk batch offers its three sizes', async () => {
  await bulkPage('BULK-HO-26');
  const options = await p.locator('select[aria-label="Product 1"] option').allInnerTexts();
  assert.equal(options.length, 4, options.join(', '));
});

await test('C7', 'New bulk batch: product names are suggested, and a name that matches nothing is explained at once', async () => {
  await newBulk(`T26A-${tag}`, 'Hair oil batch 3');
  assert.match(await p.getByTestId('bulk-formulation-help').innerText(), /No active product with this name/);
  assert.ok((await p.locator('#bulk-products option').count()) > 5);
  await p.screenshot({ path: `${OUT}/c7-name-help.png`, fullPage: true });
  await p.getByRole('button', { name: 'Create bulk batch' }).click();
  await p.getByRole('link', { name: `T26A-${tag}` }).waitFor();
});

await test('C8', 'That batch says why nothing can be packed; the Owner corrects the product and the sizes appear', async () => {
  await bulkPage(`T26A-${tag}`);
  const box = p.getByTestId('no-sizes');
  assert.match(await box.innerText(), /No packet sizes are set up for this batch[\s\S]*no active product has that name/);
  assert.equal(await box.getByRole('link', { name: 'Open Products' }).first().getAttribute('href'), '/products');
  await p.screenshot({ path: `${OUT}/c8-why-empty.png`, fullPage: true });
  const value = await box.locator('option', { hasText: /^Hair Oil \(/ }).getAttribute('value');
  await box.locator('select').selectOption(value);
  await box.getByRole('button', { name: 'Use this product' }).click();
  await p.locator('select[aria-label="Product 1"]').waitFor();
});

await test('C9', 'Pack 10 × 45 g and 5 × 90 g on screen: two stock lots with the batch expiry, 900 g used', async () => {
  await p.locator('select[aria-label="Product 1"]').selectOption(sku('HAIR-OIL-45').id);
  await p.getByLabel('Units 1').fill('10');
  await p.getByRole('button', { name: '+ Add size' }).click();
  await p.locator('select[aria-label="Product 2"]').selectOption(sku('HAIR-OIL-90').id);
  await p.getByLabel('Units 2').fill('5');
  await p.getByRole('button', { name: 'Pack into stock' }).click();
  await p.getByText('Packed 900 g into stock.').waitFor();
  await p.screenshot({ path: `${OUT}/c9-packed.png`, fullPage: true });
  const lots = (await api('GET', '/batches')).filter((x) => x.batchNumber.startsWith(`T26A-${tag}/`));
  assert.deepEqual(lots.map((l) => [l.batchNumber.split('/')[1], Number(l.currentQuantity), l.expiryDate.slice(0, 10)]).sort(), [['HAIR-OIL-45', 10, '2027-12-31'], ['HAIR-OIL-90', 5, '2027-12-31']]);
  await p.goto(`${WEB}/stock`, { waitUntil: 'networkidle' });
  await p.getByText(`T26A-${tag}/HAIR-OIL-45`).first().waitFor();
});

await test('C10', 'One packed packet sells at the market and leaves stock', async () => {
  const lot = (await api('GET', '/batches')).find((x) => x.batchNumber === `T26A-${tag}/HAIR-OIL-45`);
  const line = { productId: lot.productId, batchId: lot.id };
  const m = await api('POST', '/farmer-market/market-days', { marketDate: day(0), venue: `Synthetic Market ${tag}` });
  await api('POST', '/farmer-market/market-stocks', { marketDayId: m.id, ...line, quantitySent: 2 });
  await api('PATCH', `/farmer-market/market-days/${m.id}/status`, { status: 'LOCKED' });
  await api('POST', `/farmer-market/market-days/${m.id}/walk-in`, { lines: [{ ...line, quantity: 1 }], payment: { status: 'PAID', mode: 'CASH' } });
  const [l] = (await api('GET', `/farmer-market/market-days/${m.id}/stock-lines`)).filter((x) => x.batchNumber === lot.batchNumber);
  assert.deepEqual([l.sent, l.sold], [2, 1]);
});

await test('C11', 'Wrong unit: the batch in ml is explained while typing and on its page', async () => {
  await newBulk(`T26B-${tag}`, 'Hair Oil', 'ML');
  assert.match(await p.getByTestId('bulk-formulation-help').innerText(), /sizes are in g\. Choose the same unit/);
  await p.getByRole('button', { name: 'Create bulk batch' }).click();
  await p.getByRole('link', { name: `T26B-${tag}` }).waitFor();
  await bulkPage(`T26B-${tag}`);
  assert.match(await p.getByTestId('no-sizes').innerText(), /sizes are in g, but this batch is recorded in ml/);
});

await test('C12', 'Staff see the reason too, without the Owner-only correction', async () => {
  const s = await open(STAFF, 390);
  await s.goto(`${WEB}/batches`, { waitUntil: 'networkidle' });
  await s.getByRole('link', { name: `T26B-${tag}`, exact: true }).click();
  const box = s.getByTestId('no-sizes');
  await box.waitFor();
  assert.match(await box.innerText(), /ask the Owner/);
  assert.equal(await box.locator('select').count(), 0);
  assert.ok(await s.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no sideways scroll at 390');
  await s.screenshot({ path: `${OUT}/c12-staff-390.png`, fullPage: true });
  assert.equal(await s.getByRole('button', { name: 'Add packet size' }).count(), 0);
  assert.deepEqual([...p.errors, ...s.errors], []);
  await s.context().close();
});

await test('C13', 'Add packet size on the pack screen: a new product line gets two sizes there and packs into stock', async () => {
  const name = `Test Balm ${tag}`;
  await newBulk(`T26C-${tag}`, name, 'G');
  await p.getByRole('button', { name: 'Create bulk batch' }).click();
  await p.getByRole('link', { name: `T26C-${tag}` }).waitFor();
  await bulkPage(`T26C-${tag}`);
  await p.getByTestId('no-sizes').waitFor();
  for (const [i, weight, price] of [[1, 20, 90], [2, 50, 190]]) {
    if (i > 1) await p.getByRole('button', { name: '+ Add size' }).click();
    await p.getByRole('button', { name: 'Add packet size' }).click();
    const f = p.getByTestId('add-size');
    await f.getByLabel(/Weight in one packet/).fill(String(weight));
    await f.getByLabel(/Selling price/).fill(String(price));
    assert.equal(await f.getByLabel(/SKU/).inputValue(), `TEST-BALM-${tag}-${weight}`);
    if (i === 1) await p.screenshot({ path: `${OUT}/c13-add-size.png`, fullPage: true });
    await f.getByRole('button', { name: 'Save packet size' }).click();
    await p.getByText(`${name} ${weight} g added.`).waitFor();
    assert.match(await p.locator(`select[aria-label="Product ${i}"] option:checked`).innerText(), new RegExp(`${weight} g`));
    await p.getByLabel(`Units ${i}`).fill('4');
  }
  await p.getByRole('button', { name: 'Pack into stock' }).click();
  await p.getByText('Packed 280 g into stock.').waitFor();
  const lots = (await api('GET', '/batches')).filter((x) => x.batchNumber.startsWith(`T26C-${tag}/`));
  assert.deepEqual(lots.map((l) => Number(l.currentQuantity)), [4, 4]);
});

const wax = `Test Wax ${tag}`;
const row = (page, name) => page.getByTestId('materials').locator('tbody tr', { hasText: name });
await test('C14', 'Raw Materials is in the Make menu; seeded materials show what is on hand', async () => {
  await p.goto(`${WEB}/`, { waitUntil: 'networkidle' });
  await p.getByRole('link', { name: 'Raw Materials' }).first().click();
  await p.waitForURL('**/raw-materials');
  await row(p, 'Coconut oil').waitFor();
  assert.match(await row(p, 'Coconut oil').innerText(), /20\.5 kg[\s\S]*25 kg[\s\S]*4\.5 kg/);
  assert.match(await row(p, 'Beeswax').innerText(), /2\.75 kg/);
  await p.screenshot({ path: `${OUT}/c14-raw-materials-1440.png`, fullPage: true });
});

await test('C15', 'Add material, then Receive it from its row; the receipt is listed', async () => {
  await p.getByRole('button', { name: 'Add material' }).click();
  await p.getByLabel('Name', { exact: true }).fill(wax);
  await p.getByRole('button', { name: 'Save material' }).click();
  await p.getByText(`${wax} is on the list.`).waitFor();
  await p.getByRole('button', { name: `Receive ${wax}` }).click();
  const f = p.getByTestId('receive-form');
  assert.deepEqual(await f.locator('#rm-unit option').allInnerTexts(), ['kg', 'g']);
  await f.getByLabel('Quantity').fill('2');
  await f.getByLabel('Supplier (optional)').fill('Synthetic Supplier');
  await p.screenshot({ path: `${OUT}/c15-receive.png`, fullPage: true });
  await f.getByRole('button', { name: 'Save arrival' }).click();
  await p.getByText(`Recorded 2 kg of ${wax}. On hand: 2 kg.`).waitFor();
  await p.getByTestId('receipts').locator('tbody tr', { hasText: wax }).filter({ hasText: '2 kg' }).filter({ hasText: 'Synthetic Supplier' }).waitFor();
});

await test('C16', 'A batch that uses material lowers on hand; using more than is there warns but saves', async () => {
  await bulkPage(`T26C-${tag}`);
  const s = p.getByTestId('raw-materials');
  const use = async (n, unit) => {
    await s.getByLabel('Material', { exact: true }).fill(wax);
    // Typed before the list has loaded, the unit still fills in.
    await p.waitForFunction(() => document.querySelector('[aria-label="Material unit"]').value === 'kg');
    await s.getByLabel('Material quantity').fill(String(n));
    await s.getByLabel('Material unit').fill(unit);
    await s.getByRole('button', { name: 'Add', exact: true }).click();
    await s.getByText(`Recorded ${wax}.`).waitFor();
  };
  await use(500, 'g');
  assert.equal(await p.getByTestId('material-warning').count(), 0);
  assert.equal((await api('GET', `/raw-materials?search=${encodeURIComponent(wax)}`))[0].onHand, 1.5);
  await use(2, 'kg');
  await p.getByTestId('material-warning').waitFor();
  assert.match(await p.getByTestId('material-warning').innerText(), /more .* than is on hand: now -0\.5 kg/);
  await p.screenshot({ path: `${OUT}/c16-warning.png`, fullPage: true });
  await p.goto(`${WEB}/raw-materials`, { waitUntil: 'networkidle' });
  assert.match(await row(p, wax).innerText(), /-0\.5 kg[\s\S]*More used than received/);
});

await test('C17', 'Receipts: filter by material and download Excel; then import a filled template', async () => {
  await p.locator('section', { hasText: 'Receipts' }).last().getByLabel('Material').selectOption({ label: wax });
  await p.waitForFunction(() => document.querySelectorAll('[data-testid=receipts] tbody tr').length === 1);
  const [x] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download Excel' }).click()]);
  assert.equal(x.suggestedFilename(), 'raw-material-receipts.xlsx');
  await p.getByRole('link', { name: 'Import from Excel' }).click();
  await p.getByRole('tab', { name: 'Raw materials', selected: true }).waitFor();
  const [t] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Download raw materials template/ }).click()]);
  assert.equal(t.suggestedFilename(), 'raw-materials-template.xlsx');
  const csv = `Material,Quantity,Unit,Date received,Supplier,Note\n${wax},3,kg,${day(-1)},Synthetic Supplier,import\n${wax},1,L,${day(-1)},,\n`;
  await p.getByLabel('Raw materials file').setInputFiles({ name: 'raw.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await p.getByRole('button', { name: 'Check file' }).click();
  await p.getByRole('button', { name: 'Import 1 row' }).waitFor();
  assert.match(await p.getByTestId('import-problems').innerText(), /cannot be converted/);
  await p.getByRole('button', { name: 'Import 1 row' }).click();
  await p.getByTestId('imported-count').waitFor();
  assert.equal((await api('GET', `/raw-materials?search=${encodeURIComponent(wax)}`))[0].onHand, 2.5);
});

await test('C18', 'Staff on a phone: receive a new material inline; no sideways scroll at 390 or 834; Activity shows it to the Owner', async () => {
  const s = await open(STAFF, 390);
  await s.goto(`${WEB}/raw-materials`, { waitUntil: 'networkidle' });
  await s.getByRole('button', { name: 'Receive', exact: true }).first().click();
  const f = s.getByTestId('receive-form');
  await f.locator('#rm-material').selectOption('new');
  await f.getByLabel('Name of the new material').fill(`Test Clay ${tag}`);
  await f.getByLabel('Quantity').fill('1.5');
  await s.screenshot({ path: `${OUT}/c18-receive-390.png`, fullPage: true });
  await f.getByRole('button', { name: 'Save arrival' }).click();
  await s.getByText(`On hand: 1.5 kg.`).waitFor();
  for (const w of [390, 834]) {
    await s.setViewportSize({ width: w, height: 900 });
    await s.waitForTimeout(300);
    assert.ok(await s.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `no sideways scroll at ${w}`);
    await s.screenshot({ path: `${OUT}/c18-raw-materials-${w}.png`, fullPage: true });
  }
  await p.goto(`${WEB}/activity`, { waitUntil: 'networkidle' });
  await p.getByText('Received raw material').first().waitFor();
  assert.deepEqual([...p.errors, ...s.errors], []);
});

await b.close();
const passed = results.filter((r) => r.startsWith('PASS')).length;
writeFileSync(`${OUT}/client-issues-summary.txt`, `${results.join('\n')}\n\n${passed}/${results.length} passed\n`);
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
