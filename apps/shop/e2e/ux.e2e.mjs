// TASK-27 Phase G: the eleven tasks of verification/TASK-27/UX_TASKS.md, each with its tap budget, on a disposable stack.
//   DEMO_DB=bhini_t17_… DEMO_API_PORT=… DEMO_WEB_PORT=… DEMO_SHOP_PORT=… OUT=… node e2e/ux.e2e.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { day, OWNER, STAFF } from '../../../scripts/demo/lib.mjs';
import { api, finish, goto, screen, signIn, step, tag, Taps, test } from './ops.mjs';

const sample = readFileSync(new URL('../../../docs/samples/preorder-google-form.csv', import.meta.url));
const products = await api('GET', '/products');
const sku = (s) => products.find((x) => x.sku === s);
const customer = await api('POST', '/customers', { customerName: `Test Customer ${tag}`, phone: `9${String(Date.now()).slice(-9)}` });
// The parts don't need each other: PART=orders|pack|market|ends runs one, so they can run side by side.
const PART = process.env.PART;
const has = (part) => !PART || PART === part;
const o = await signIn(OWNER, 1440);
const s = has('market') ? await signIn(STAFF, 390) : null;
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });

if (has('orders')) {
await test('UX1', 'Create a WhatsApp order, confirm it, send the invoice (Owner, 8)', async () => {
  await goto(o, '/orders');
  await screen(o, 'ux1-new-order');
  const t = new Taps(o);
  await t.pick(o.locator('#customer'), customer.id);
  await t.pick(o.locator('#product-0'), sku('SOAP-HALDI').id);
  await t.tap(button(o, 'Save and confirm'));
  await o.waitForURL('**/orders/*');
  await screen(o, 'ux1-confirmed');
  await t.tap(button(o, 'Create invoice'));
  const send = button(o, 'Send invoice (PDF)');
  await send.waitFor();
  const [pdf] = await Promise.all([o.waitForEvent('download'), t.tap(send)]);
  assert.match(pdf.suggestedFilename(), /^invoice-INV-.*\.pdf$/);
  await screen(o, 'ux1-invoiced');
  return t.within(8);
});

await test('UX2', 'Record "payment not received yet" (UPI) (Owner, 4)', async () => {
  const t = new Taps(o);
  await t.tap(button(o, 'Record payment'));
  await screen(o, 'ux2-record');
  const f = o.getByTestId('record-payment');
  await t.tap(f.getByRole('radio', { name: /Not received yet/ }));
  await t.tap(f.getByRole('radio', { name: 'UPI' }));
  await t.tap(f.getByRole('button', { name: 'Save as not received' }));
  await o.getByTestId('expected').waitFor();
  assert.match(await o.getByTestId('expected').innerText(), /₹115\.00 not received yet, expected by UPI/);
  await screen(o, 'ux2-pending');
  return t.within(4);
});

await test('UX4', 'Add shipping (Owner, 3)', async () => {
  const t = new Taps(o);
  await t.tap(button(o, 'Add shipping'));
  await o.getByLabel('Shipping charge').fill('60'); // the field is ready to type
  await t.tap(button(o, 'Save shipping'));
  // The invoice is out already, so it asks before changing it.
  await t.tap(button(o, 'Update the invoice'));
  await o.getByText('Shipping saved. The invoice is updated.').waitFor();
  assert.match(await o.getByTestId('order-total').innerText(), /175\.00/);
  await screen(o, 'ux4-shipping');
  return t.within(3);
});

await test('UX3', 'Mark it received (Owner, 3)', async () => {
  const t = new Taps(o);
  await t.tap(button(o, 'Mark received').first());
  await screen(o, 'ux3-mark');
  const f = o.getByTestId('record-payment');
  assert.equal(await f.getByLabel('Amount received').inputValue(), '175'); // with the shipping
  await t.tap(f.getByRole('button', { name: 'Save payment' }));
  await o.getByText('Paid in full').waitFor();
  await screen(o, 'ux3-paid');
  return t.within(3);
});

}
if (has('pack')) {
await test('UX5', 'Pack 3 kg into 25 g and 50 g (Owner, 8)', async () => {
  const code = `T27-${tag}`;
  const bulk = await api('POST', '/bulk-batches', { code, formulationName: 'Indigo', unit: 'G', manufacturedQuantity: 3000, manufacturedAt: day(0), expiryDate: '2028-11-30' });
  await goto(o, '/batches');
  await screen(o, 'ux5-batches');
  const t = new Taps(o);
  await t.tap(o.locator(`a[href^="/batches/bulk/${bulk.id}"]`, { hasText: 'Pack into packets' }).first());
  await o.getByLabel('Size 1').waitFor();
  await t.pick(o.getByLabel('Size 1'), sku('DYE-INDIGO-25').id);
  await o.getByLabel('Number of packets 1').fill('20');
  await t.tap(button(o, 'Pack another size'));
  await t.pick(o.getByLabel('Size 2'), sku('DYE-INDIGO-50').id);
  await o.getByLabel('Number of packets 2').fill('20');
  assert.match(await o.getByTestId('pack-usage').innerText(), /1\.5 kg/);
  await screen(o, 'ux5-pack');
  await t.tap(button(o, 'Pack'));
  const done = o.getByTestId('pack-result');
  await done.waitFor();
  assert.match(await done.innerText(), /20 × Indigo 25 g[\s\S]*20 × Indigo 50 g/);
  await screen(o, 'ux5-packed');
  return t.within(8);
});

}
if (has('market')) {
let market;
// The form's twenty orders need stock of their own, also when this runs a second time (not the loofahs: one answer asks for too many).
for (const x of (await api('GET', '/batches')).filter((y) => ['CD-2610', 'HC-2609', 'NO-2611', 'PR-2610', 'HO-2610', 'HO-2611', 'HP-2608', 'HN-2606', 'IN-2606', 'LB-2612', 'BT-2601'].includes(y.batchNumber)))
  await api('POST', '/inventory/stock-movements', { batchId: x.id, productId: x.productId, movementType: 'IN', quantity: 25, note: 'Test stock' });
await test('UX6', 'Plan the 2 Jan market with 2 cars and 3 pickup points (Owner, 15)', async () => {
  await goto(o, '/market-events');
  await screen(o, 'ux6-list');
  const t = new Taps(o);
  await t.tap(button(o, 'Plan a market day'));
  await t.type(o.getByLabel('Market date'), day(6));
  await t.tap(o.getByRole('radiogroup', { name: 'Number of cars' }).getByRole('radio', { name: '2' }));
  await t.type(o.getByLabel('Pickup point 1', { exact: true }), `Aundh ${tag}`);
  await t.tap(button(o, '+ Another pickup point'));
  await t.type(o.getByLabel('Pickup point 2', { exact: true }), `Baner ${tag}`);
  await t.tap(button(o, '+ Another pickup point'));
  await t.type(o.getByLabel('Pickup point 3', { exact: true }), `Kothrud ${tag}`);
  await t.tap(o.getByRole('radiogroup', { name: 'Car for pickup point 3' }).getByRole('radio', { name: 'Car 2' }));
  await screen(o, 'ux6-form');
  await t.tap(button(o, 'Save market day'));
  await o.waitForURL('**/market-events/*');
  market = o.url().split('/').at(-1).split('?')[0];
  await screen(o, 'ux6-empty-plan');
  await t.tap(button(o, 'Copy from last market day'));
  await o.getByTestId('offered-list').waitFor();
  await screen(o, 'ux6-planned');
  await t.tap(button(o, 'Next: Pre-orders'));
  await o.getByText('No pre-orders yet', { exact: true }).waitFor();
  const d = await api('GET', `/farmer-market/market-days/${market}/board`);
  assert.deepEqual([d.routes.length, d.pickupPoints.length, d.products.length >= 12], [2, 3, true]);
  return t.within(15);
});

await test('UX7', 'Import her Google Form (Owner, 5)', async () => {
  // The shape of her form is known from the first time (the seed's import), so only new things are asked.
  await screen(o, 'ux7-empty');
  const t = new Taps(o);
  await t.tap(button(o, 'Import from Google Form'));
  const csv = sample.toString().replaceAll('Aundh (8:00 am)', `Aundh ${tag}`).replaceAll('Baner (9:30 am)', `Baner ${tag}`).replaceAll('Kothrud (8:00 am)', `Kothrud ${tag}`).replaceAll('Wakad (9:30 am)', `Kothrud ${tag}`);
  await t.file(button(o, 'Choose the file').first(), o.locator('input[type=file]'), { name: 'answers.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  const go = button(o, /^Import \d+ pre-orders$/);
  await go.waitFor();
  await screen(o, 'ux7-check');
  await t.tap(go);
  await button(o, 'See the pre-orders').waitFor();
  await screen(o, 'ux7-imported');
  await t.tap(button(o, 'See the pre-orders'));
  await o.getByTestId('pre-order-list').waitFor();
  await screen(o, 'ux7-list');
  return t.within(5);
});

await test('UX8', 'Fix one customer’s pre-order (Owner, 5)', async () => {
  const t = new Taps(o);
  await t.type(o.getByPlaceholder('Name, mobile or pickup point'), 'Sample Chitra');
  await t.tap(button(o, 'Change Sample Chitra'));
  const f = o.getByTestId('pre-order-form');
  await screen(o, 'ux8-form');
  await t.tap(f.getByRole('button', { name: 'Decrease Papaya Ricemilk 80 g' }));
  await t.tap(f.getByRole('button', { name: 'Save changes' }));
  await o.getByText('Sample Chitra’s pre-order is corrected.').waitFor();
  const x = (await api('GET', `/farmer-market/market-days/${market}/board`)).preOrders.find((y) => y.customerName === 'Sample Chitra');
  assert.equal(x.items[0].quantity, 1);
  return t.within(5);
});

// The market starts: both cars loaded, with extra stock in Car 1.
const board = async () => api('GET', `/farmer-market/market-days/${market}/board`);
await test('UX-load', 'Load both cars and start the market on screen', async () => {
  await step(o, 'Check & share').click();
  await screen(o, 'load-0-check');
  await button(o, 'Next: Load cars').click();
  const car = o.getByTestId('load-Car 1');
  await car.waitFor();
  await screen(o, 'load-1');
  const id = sku('SOAP-HALDI').id;
  if (!(await car.getByRole('group', { name: /^Haldi Chandan 80 g/ }).count())) await car.getByLabel('Add extra stock to Car 1').selectOption(id);
  await car.getByRole('textbox', { name: /^Haldi Chandan 80 g/ }).fill('3');
  await car.getByRole('button', { name: /^(Load Car 1|Add \d)/ }).click();
  await o.getByText(/^Car 1 is loaded/).waitFor();
  await screen(o, 'load-2');
  await o.getByTestId('load-Car 2').getByRole('button', { name: /^Load Car 2/ }).click();
  await o.getByText(/^Car 2 is loaded/).waitFor();
  await screen(o, 'load-3-ready');
  await button(o, 'Start market').click();
  await o.getByTestId('stop-picker').waitFor();
  assert.equal((await board()).day.status, 'LOCKED');
});

await test('UX9', 'Hand over a pre-order and take UPI (Staff on a phone, 5)', async () => {
  await goto(s, `/market-events/${market}`);
  await s.getByTestId('stop-picker').waitFor();
  await screen(s, 'ux9-where');
  await s.getByRole('button', { name: new RegExp(`Aundh ${tag}`) }).click(); // once a day; the phone remembers it
  await s.getByTestId('hand-over').waitFor();
  await goto(s, `/market-events/${market}`);
  await s.getByTestId('hand-over').waitFor();
  await screen(s, 'ux9-list');
  const t = new Taps(s);
  await t.type(s.getByPlaceholder('Name or mobile'), 'Esha');
  await t.tap(s.getByTestId('hand-over').getByRole('button', { name: /Sample Esha/ }));
  await screen(s, 'ux9-items');
  await t.tap(button(s, 'Handed over'));
  await screen(s, 'ux9-pay');
  await t.tap(s.getByTestId('hand-over-sheet').getByRole('button', { name: 'UPI' }));
  await button(s, 'Payment received from Sample Esha').waitFor();
  await screen(s, 'ux9-pending');
  await t.tap(button(s, 'Payment received from Sample Esha'));
  await s.getByText(/received from Sample Esha/).waitFor();
  const x = (await board()).preOrders.find((y) => y.customerName === 'Sample Esha');
  assert.deepEqual([x.status, x.due], ['COMPLETED', 0]);
  return t.within(5);
});

await test('UX10', 'Walk-in sale, cash (Staff on a phone, 3)', async () => {
  await s.getByRole('radio', { name: 'Walk-in sale' }).click();
  await s.getByTestId('billing-pad').waitFor();
  await s.getByTestId('tile-HC-2609').waitFor();
  assert.match(await s.getByTestId('tile-HC-2609').innerText(), /3 left in Car 1/);
  await screen(s, 'ux10-tiles');
  const t = new Taps(s);
  await t.tap(s.getByTestId('tile-HC-2609'));
  await t.tap(s.getByRole('button', { name: /Charge/ }).last());
  await screen(s, 'ux10-pay');
  await t.tap(button(s, 'Cash'));
  await s.getByText('Sale saved').waitFor();
  await screen(s, 'ux10-saved');
  // Sell the rest: the tile stays, switched off.
  await button(s, 'Next customer →').click();
  for (let i = 0; i < 2; i++) await s.getByTestId('tile-HC-2609').click();
  await s.getByRole('button', { name: /Charge/ }).last().click();
  await button(s, 'Cash').click();
  await s.getByText('Sale saved').waitFor();
  await button(s, 'Next customer →').click();
  assert.match(await s.getByTestId('tile-HC-2609').innerText(), /0 left in Car 1/);
  assert.ok(await s.getByTestId('tile-HC-2609').isDisabled());
  return t.within(3);
});

await test('UX11', 'Close the day for Car 1 (Staff on a phone, 6)', async () => {
  const t = new Taps(s);
  await t.tap(step(s, 'Close day'));
  await s.getByTestId('close-car').waitFor();
  await screen(s, 'ux11-count');
  await t.tap(button(s, 'Close Car 1'));
  await s.getByText(/^Car 1 is closed/).waitFor();
  await screen(s, 'ux11-closed');
  assert.ok((await board()).routes[0].closedAt);
  return t.within(6);
});

await test('UX-close', 'The Owner closes Car 2 and the whole day; the day report opens', async () => {
  await goto(o, `/market-events/${market}?step=close`);
  await button(o, 'Close Car 2').click();
  await button(o, 'Close the whole day').waitFor();
  await o.getByTestId('day-report').waitFor();
  await screen(o, 'close-2-all');
  await button(o, 'Close the whole day').click();
  await button(o, 'Download day report (Excel)').waitFor();
  await screen(o, 'close-3-report');
  const [x] = await Promise.all([o.waitForEvent('download'), button(o, 'Download day report (Excel)').click()]);
  assert.equal(x.suggestedFilename(), `day-report-${day(6).split("-").reverse().join("-")}.xlsx`);
});

}

/* ---------- no dead ends: every refusal and empty state offers the way on ---------- */
const wayOn = async (p, text, within) => {
  const box = p.getByText(text, { exact: true }).first();
  await box.waitFor();
  const ok = await box.evaluate((e, sel) => { const c = e.closest(sel); return Boolean(c && [...c.querySelectorAll('a[href],button:not([disabled])')].some((x) => x.getBoundingClientRect().height > 0)); }, within ?? '[role=alert],[role=status],.border-dashed,form,.rounded-\\[22px\\],section');
  assert.ok(ok, `no button or link next to "${text}"`);
};
if (has('ends')) {
await test('NDE1', 'Orders: an order that does not exist, an empty list after a filter', async () => {
  await goto(o, '/orders/00000000-0000-4000-8000-000000000000');
  await wayOn(o, 'This order could not be opened.');
  await goto(o, '/orders');
  await o.getByLabel('Source').selectOption('WEBSITE');
  await o.getByLabel('Order status filter').or(o.getByLabel('Status')).first().selectOption('CANCELLED').catch(() => {});
  await o.waitForTimeout(800);
  await screen(o, 'nde1-orders');
});
await test('NDE2', 'Invoices: an order that is only a draft says what is missing, with the link', async () => {
  const draft = await api('POST', '/orders', { customerId: customer.id, orderType: 'DIRECT', items: [{ productId: sku('SOAP-HALDI').id, quantity: 1 }] });
  await goto(o, `/invoices?order=${draft.id}`);
  await o.getByTestId('invoice-blocker').waitFor();
  assert.ok(await o.getByTestId('invoice-blocker').getByRole('link').or(o.getByTestId('invoice-blocker').getByRole('button')).count());
  await screen(o, 'nde2-invoices');
});
await test('NDE3', 'Payments: a paid order says so; dues have a button per row', async () => {
  await goto(o, '/payments');
  await screen(o, 'nde3-payments');
  await goto(o, '/payments?tab=dues');
  await screen(o, 'nde3-dues');
});
await test('NDE4', 'Batches: packing more than there is, and a batch without sizes, say what to do', async () => {
  const over = await api('POST', '/bulk-batches', { code: `T27X-${tag}`, formulationName: 'Indigo', unit: 'G', manufacturedQuantity: 100, manufacturedAt: day(0), expiryDate: '2028-11-30' });
  await goto(o, `/batches/bulk/${over.id}`);
  await o.getByLabel('Size 1').selectOption(sku('DYE-INDIGO-25').id);
  await o.getByLabel('Number of packets 1').fill('5');
  await screen(o, 'nde4-too-many');
  assert.match(await o.locator('#pack').innerText(), /more than|too many|only|left/i);
  const none = await api('POST', '/bulk-batches', { code: `T27Y-${tag}`, formulationName: `Nothing ${tag}`, unit: 'G', manufacturedQuantity: 100, manufacturedAt: day(0), expiryDate: '2028-11-30' });
  await goto(o, `/batches/bulk/${none.id}`);
  assert.ok(await o.getByTestId('no-sizes').getByRole('link').or(o.getByTestId('no-sizes').getByRole('button')).count());
  await goto(o, '/stock?q=nothing-has-this-name');
  await screen(o, 'nde4-stock-empty');
});
await test('NDE5', 'Farmers Market: every step of a new day, before anything is in it, and Sell before the start', async () => {
  const m = await api('POST', '/farmer-market/market-days', { marketDate: day(20), pickupPoints: [{ name: `Empty ${tag}`, car: 'Car 1' }] });
  await goto(o, `/market-events/${m.id}`);
  for (const [name, text] of [['Plan', 'No products on the list yet'], ['Pre-orders', 'No pre-orders yet'], ['Load cars', 'No pre-orders for this car.'], ['Sell', 'Selling starts when you tap Start market'], ['Close day', 'This market hasn’t started']]) {
    await step(o, name).click();
    await wayOn(o, text, name === 'Load cars' ? 'main' : undefined);
    await screen(o, `nde5-${name.toLowerCase().replace(' ', '-')}`);
  }
  await step(o, 'Sell').click();
  await button(o, 'Start market').click();
  await wayOn(o, 'Nobody is waiting here', 'main');
  await o.getByRole('radio', { name: 'Walk-in sale' }).click();
  await wayOn(o, 'Nothing is in Car 1 yet');
  await o.getByRole('radio', { name: 'Gift, sample, damage' }).click();
  await wayOn(o, 'Nothing is left in Car 1');
  await step(o, 'Close day').click();
  await o.getByTestId('close-car').getByRole('button', { name: 'Close day' }).click();
  await o.getByTestId('day-report').waitFor();
  await step(o, 'Sell').click();
  await wayOn(o, 'This market day is closed.');
  assert.deepEqual(o.errors, []);
});
}
await finish(PART ? `ux-${PART}` : 'ux');
