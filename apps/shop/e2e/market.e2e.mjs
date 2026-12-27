// TASK-19 C2, rewritten in TASK-27: a whole farmers market day through the OPS screens, on a disposable stack.
//   DEMO_DB=bhini_t17_… DEMO_API_PORT=… DEMO_WEB_PORT=… DEMO_SHOP_PORT=… OUT=… node e2e/market.e2e.mjs
// One car, two pickup points → two pre-orders by hand → load → sell only after Start market → hand one over → walk-in
// → gift, damage → close with the other pre-order not collected (the bug Amrita met on 25 Dec) → the figures agree.
import assert from 'node:assert/strict';
import { call, day, login, OWNER, SHOP, STAFF } from '../../../scripts/demo/lib.mjs';
import { ctxFor } from './pw.mjs';
import { api, b, finish, goto, OUT, screen, signIn, step, tag, test } from './ops.mjs';

const charcoal = (await api('GET', '/products')).find((x) => x.sku === 'SOAP-CHARCOAL') ?? (await api('GET', '/products')).find((x) => x.productName === 'Charcoal');
const name = `${charcoal.productName} ${charcoal.variantOrSize}`;
const stock = async () => (await api('GET', '/batches')).filter((x) => x.productId === charcoal.id).reduce((n, x) => n + Number(x.currentQuantity), 0);
const before = await stock();
const freeNow = async () => Number((await api('GET', `/orders/availability?productIds=${charcoal.id}`))[0].available);
const freeBefore = await freeNow();
const board = () => api('GET', `/farmer-market/market-days/${id}/board`);
const o = await signIn(OWNER, 1440);
const s = await signIn(STAFF, 390);
const button = (p, n) => p.getByRole('button', { name: n, exact: typeof n === 'string' });
let id;

await test('M1', 'Plan: one car, two pickup points, one product at a market price', async () => {
  await goto(o, '/market-events');
  await button(o, 'Plan a market day').click();
  await o.getByLabel('Market date').fill(day(0));
  await o.getByRole('radiogroup', { name: 'Number of cars' }).getByRole('radio', { name: '1' }).click();
  await o.getByLabel('Pickup point 1', { exact: true }).fill(`North ${tag}`);
  if (!(await o.getByLabel('Pickup point 2', { exact: true }).count())) await button(o, '+ Another pickup point').click();
  await o.getByLabel('Pickup point 2', { exact: true }).fill(`South ${tag}`);
  await button(o, 'Save market day').click();
  await o.waitForURL('**/market-events/*');
  id = o.url().split('/').at(-1).split('?')[0];
  await api('PUT', `/farmer-market/market-days/${id}/products`, { items: [{ productId: charcoal.id }] });
  const x = await board();
  assert.deepEqual([x.day.status, x.routes.length, x.pickupPoints.length, x.products.length], ['DRAFT', 1, 2, 1]);
});

await test('M2', 'Two pre-orders by hand, one for each pickup point; the stock is kept for them', async () => {
  await goto(o, `/market-events/${id}?step=pre-orders`);
  for (const [who, phone, place, n] of [['Test North', '9000000901', 'North', 2], ['Test South', '9000000902', 'South', 1]]) {
    await button(o, 'Add pre-order').click();
    const f = o.getByTestId('pre-order-form');
    await f.getByLabel('Mobile').fill(phone);
    await f.getByLabel('Customer name').fill(who);
    await f.getByRole('radio', { name: new RegExp(`${place} ${tag}`) }).or(f.getByRole('button', { name: new RegExp(`${place} ${tag}`) })).first().click();
    for (let i = 0; i < n; i++) await f.getByRole('button', { name: `Increase ${name}` }).click();
    await button(f, 'Save pre-order').click();
    await f.waitFor({ state: 'detached' });
  }
  const x = await board();
  assert.deepEqual(x.preOrders.map((y) => y.items[0].quantity).sort(), [1, 2]);
  assert.equal(await freeNow(), freeBefore - 3, 'three are kept');
});

await test('M3', 'Before the start: Sell says what to tap; Staff see only Load cars, Sell and Close day', async () => {
  await goto(s, `/market-events/${id}`);
  await s.getByTestId('market-steps').waitFor();
  assert.deepEqual((await s.getByTestId('market-steps').getByRole('button').allInnerTexts()).map((t) => t.replace(/[^A-Za-z ]/g, '').trim()), ['Load cars', 'Sell', 'Close day']);
  await step(s, 'Sell').click();
  await s.getByText('Selling starts when you tap Start market').first().waitFor();
  await button(s, 'Start market').waitFor();
  await screen(s, 'm3-not-started-390');
});

await test('M4', 'Load the car (order crate and 4 extra), then Start market', async () => {
  await step(o, 'Load cars').click();
  const car = o.getByTestId('load-Car 1');
  await car.waitFor();
  const box = car.getByRole('textbox', { name: `${name}, Car 1` });
  if (!(await box.count())) await car.getByLabel('Add extra stock to Car 1').selectOption(charcoal.id);
  await box.fill('4');
  // Extra stock starts at what sold last time: this test takes only its own product.
  for (const l of await car.getByRole('textbox').all()) if ((await l.getAttribute('aria-label')) !== `${name}, Car 1`) await l.fill('0');
  await car.getByRole('button', { name: 'Load Car 1 (7 items)' }).click();
  await o.getByText(/^Car 1 is loaded/).waitFor();
  await button(o, 'Start market').click();
  await o.getByTestId('stop-picker').waitFor();
  assert.equal((await board()).day.status, 'LOCKED');
});

await test('M5', 'Staff hand over one pre-order for cash; a walk-in sale can sell only the extra stock', async () => {
  await goto(s, `/market-events/${id}`);
  await s.getByRole('button', { name: new RegExp(`North ${tag}`) }).click();
  await s.getByTestId('hand-over').getByRole('button', { name: /Test North/ }).click();
  await button(s, 'Handed over').click();
  await button(s.getByTestId('hand-over-sheet'), 'Cash').click();
  await s.getByTestId('hand-over-sheet').waitFor({ state: 'detached' });
  await s.getByRole('radio', { name: 'Walk-in sale' }).click();
  const tile = s.getByTestId('tile-CH-2609');
  await tile.waitFor();
  assert.match(await tile.innerText(), /4 left in Car 1/, 'the uncollected pre-order is not for sale');
  await tile.click();
  await s.getByRole('button', { name: /Charge/ }).last().click();
  await button(s, 'Cash').click();
  await s.getByText('Sale saved').waitFor();
  const shop = await (await ctxFor(b, 1280)).newPage();
  assert.equal((await shop.request.get(`${SHOP}/staff/login`, { maxRedirects: 0 })).status(), 307, 'the old website billing address sends staff to OPS');
});

await test('M6', 'A gift and a damaged one are recorded', async () => {
  await s.getByRole('radio', { name: 'Gift, sample, damage' }).click();
  const f = s.getByTestId('other-movement');
  for (const [what, note] of [['Gift', 'Test gift'], ['Damaged', 'Test damage']]) {
    await f.getByRole('radio', { name: what }).click();
    await f.getByLabel('Product').selectOption({ index: 1 });
    await f.getByLabel('Note (who, why)').fill(note);
    await button(f, 'Save').click();
    await s.getByText(new RegExp(`^${what}: 1 ×`)).waitFor();
  }
  await screen(s, 'm6-gift-390');
});

await test('M7', 'Close day with a pre-order nobody collected: it says so, and one tap closes the day', async () => {
  await step(s, 'Close day').click();
  await s.getByTestId('close-car').waitFor();
  assert.match(await s.getByTestId('uncollected').innerText(), /Test South/);
  await screen(s, 'm7-close-390');
  await button(s, 'Close day').last().click();
  await s.getByTestId('day-report').waitFor();
  assert.equal((await board()).day.status, 'CLOSED');
});

await test('M8', 'The report, the stock and the website agree; a closed day says it is closed', async () => {
  const r = await api('GET', `/farmer-market/market-days/${id}/report`);
  assert.ok(JSON.stringify(r).includes('Charcoal'));
  assert.equal(await stock(), before - 5, 'handed over 2 + walk-in 1 + gift 1 + damaged 1 left; 2 came back');
  assert.equal(await freeNow(), freeBefore - 5, 'nothing stays kept');
  await goto(o, `/market-events/${id}?step=sell`);
  await o.getByText('This market day is closed.').first().waitFor();
  await goto(o, `/market-events/${id}`);
  const [x] = await Promise.all([o.waitForEvent('download'), button(o, 'Download day report (Excel)').click()]);
  assert.equal(x.suggestedFilename(), `day-report-${day(0).split("-").reverse().join("-")}.xlsx`);
  await screen(o, 'm8-report-1440');
  assert.deepEqual([...o.errors, ...s.errors], []);
});

await test('M9', 'Staff cannot change the plan or see the whole report through the API', async () => {
  const staff = await login(STAFF.email, STAFF.password);
  for (const [method, path] of [['POST', `/farmer-market/market-days/${id}/routes`], ['GET', `/farmer-market/market-days/${id}/report/xlsx`]]) {
    const refused = await call(method, path, { token: staff, body: method === 'POST' ? { name: 'Car 9' } : undefined }).then(() => false, (e) => /403/.test(String(e.message)));
    assert.ok(refused, `${method} ${path}`);
  }
});
void OUT;
await finish('market');
