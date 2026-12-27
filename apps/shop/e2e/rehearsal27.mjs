// TASK-27 Phase H: verification/TASK-27/WALKTHROUGH.md, step by step on a freshly reset demo, with a picture of each step.
//   OUT=verification/TASK-27/walkthrough node e2e/rehearsal27.mjs   (afterwards reset the demo again)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OWNER, SHOP, STAFF } from '../../../scripts/demo/lib.mjs';
import { api, b, finish, goto, OUT, signIn, step, test } from './ops.mjs';
import { ctxFor, swipeLeft } from './pw.mjs';

const o = await signIn(OWNER, 1440);
const s = await signIn(STAFF, 390);
const button = (p, n) => p.getByRole('button', { name: n, exact: typeof n === 'string' });
let n = 0;
const shot = async (p, name) => { await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png` }); };
const days = await api('GET', '/farmer-market/market-days');
const market = days.find((d) => /Wakad/.test(d.venue ?? d.name ?? ''));
const board = () => api('GET', `/farmer-market/market-days/${market.id}/board`);

await test('W0', 'Website: the home page, the green band and the products that move, on the computer and on the phone', async () => {
  for (const w of [1440, 390]) {
    const p = await (await ctxFor(b, w)).newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(SHOP, { waitUntil: 'networkidle' });
    await p.screenshot({ path: `${OUT}/00-website-home-${w}.png` });
    const row = p.getByTestId('our-products-row');
    await row.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const at = () => row.evaluate((e) => Math.round(e.scrollLeft / (e.children[1].offsetLeft - e.children[0].offsetLeft)));
    if (w === 390) { const was = await at(); await swipeLeft(p, Math.round((await row.boundingBox()).y + 90)); assert.equal(await at(), was + 1); }
    else { await p.waitForTimeout(5500); assert.ok(await at() >= 1, 'it moves by itself'); }
    await row.locator('.bx-car-slide').nth(await at()).getByRole('button', { name: /^Add to bag/ }).click();
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${OUT}/00-website-carousel-${w}.png` });
    await p.getByTestId('promo-pause').click();
    assert.equal(await p.getByTestId('promo-pause').getAttribute('aria-label'), 'Play the announcements');
    assert.deepEqual(errors, []);
    await p.context().close();
  }
});
await test('W1', 'Plan: cars, pickup points, products', async () => {
  await goto(o, '/market-events');
  await shot(o, 'market-days');
  await o.getByTestId('market-days').locator(`a[href*="${market.id}"]`).first().click();
  await step(o, 'Plan').click();
  await o.getByTestId('offered-list').waitFor();
  await shot(o, 'plan');
});
await test('W2', 'Import the form again on Tuesday: only the 2 new answers are added; low stock says what to take off the form', async () => {
  await step(o, 'Pre-orders').click();
  await button(o, 'Import from Google Form').click();
  await o.locator('input[type=file]').setInputFiles({ name: 'answers.csv', mimeType: 'text/csv', buffer: readFileSync(new URL('../../../docs/samples/preorder-google-form-later.csv', import.meta.url)) });
  await button(o, 'Import 2 pre-orders').waitFor();
  await shot(o, 'import-check');
  await button(o, 'Import 2 pre-orders').click();
  await button(o, 'See the pre-orders').click();
  await o.getByTestId('stock-warnings').scrollIntoViewIfNeeded();
  await shot(o, 'running-low');
  assert.match(await o.getByTestId('stock-warnings').innerText(), /Coconut Delight 80 g, 1 left after pre-orders/);
  await o.getByPlaceholder('Name, mobile or pickup point').fill('Vani');
  await button(o, 'Change Sample Vani').click();
  await shot(o, 'correct-a-pre-order');
  await o.getByTestId('pre-order-form').getByRole('button', { name: 'Increase Indigo 25 g' }).click();
  await button(o, 'Save changes').click();
  await o.getByText('Sample Vani’s pre-order is corrected.').waitFor();
});
await test('W3', 'Check & share', async () => {
  await step(o, 'Check & share').click();
  await o.getByTestId('stock-warnings').waitFor();
  await shot(o, 'check-and-share');
});
await test('W4', 'Load both cars, start the market', async () => {
  await step(o, 'Load cars').click();
  const car = o.getByTestId('load-Car 1');
  await car.waitFor();
  await car.getByLabel('Add extra stock to Car 1').selectOption({ index: 1 });
  await shot(o, 'load-cars');
  await car.getByRole('button', { name: /^Load Car 1/ }).click();
  await o.getByText(/^Car 1 is loaded/).waitFor();
  await o.getByTestId('load-Car 2').getByRole('button', { name: /^Load Car 2/ }).click();
  await o.getByText(/^Car 2 is loaded/).waitFor();
  await button(o, 'Start market').click();
  await o.getByTestId('stop-picker').waitFor();
});
await test('W5', 'Staff phone at two stops: hand over with UPI, walk-in with cash', async () => {
  await goto(s, `/market-events/${market.id}`);
  await shot(s, 'phone-where-are-you');
  await s.getByTestId('stop-picker').getByRole('button', { name: /Aundh/ }).click();
  await shot(s, 'phone-hand-over-list');
  const give = async (name, how) => {
    await s.getByTestId('hand-over').getByRole('button', { name: new RegExp(name) }).click();
    await button(s, 'Handed over').click();
    if (how === 'UPI') await shot(s, 'phone-how-do-they-pay');
    await button(s.getByTestId('hand-over-sheet'), how).click();
    await s.getByTestId('hand-over-sheet').waitFor({ state: 'detached' });
  };
  await give('Sample Esha', 'UPI');
  await button(s, 'Payment received from Sample Esha').scrollIntoViewIfNeeded();
  await shot(s, 'phone-upi-pending');
  await button(s, 'Payment received from Sample Esha').click();
  await s.getByText(/received from Sample Esha/).waitFor();
  await button(s, 'Change').click();
  await s.getByTestId('stop-picker').getByRole('button', { name: /Baner/ }).click();
  await give('Sample Bhavna', 'Cash');
  await s.getByRole('radio', { name: 'Walk-in sale' }).click();
  const tile = s.locator('[data-testid^=tile-]:not([disabled])').first();
  await tile.waitFor();
  await tile.scrollIntoViewIfNeeded();
  await shot(s, 'phone-walk-in');
  await tile.click();
  await s.getByRole('button', { name: /Charge/ }).last().click();
  await button(s, 'Cash').click();
  await s.getByText('Sale saved').waitFor();
  await shot(s, 'phone-sale-saved');
});
await test('W6', 'Close Car 1 on the phone, Car 2 and the day as Owner; the tally and the report', async () => {
  await step(s, 'Close day').click();
  await s.getByTestId('close-car').waitFor();
  await shot(s, 'phone-count');
  await button(s, 'Close Car 1').scrollIntoViewIfNeeded();
  await shot(s, 'phone-not-collected');
  await button(s, 'Close Car 1').click();
  await s.getByText(/^Car 1 is closed/).waitFor();
  await goto(o, `/market-events/${market.id}?step=close`);
  await button(o, 'Close Car 2').click();
  await button(o, 'Close the whole day').click();
  const report = button(o, 'Download day report (Excel)');
  await report.waitFor();
  await shot(o, 'day-report');
  const [x] = await Promise.all([o.waitForEvent('download'), report.click()]);
  await x.saveAs(`${OUT}/${x.suggestedFilename()}`);
  assert.equal((await board()).day.status, 'CLOSED');
});
await test('W7', 'An order with shipping, invoiced before payment, not received yet by UPI, then received', async () => {
  await goto(o, '/orders');
  await o.locator('#customer').selectOption({ label: await o.locator('#customer option', { hasText: 'Synthetic Kiran' }).first().innerText() });
  await o.locator('#product-0').selectOption({ label: 'Haldi Chandan 80 g' });
  await o.locator('#shipping').fill('60');
  await shot(o, 'new-order');
  await button(o, 'Save and confirm').click();
  await button(o, 'Create invoice').click();
  const [pdf] = await Promise.all([o.waitForEvent('download'), button(o, 'Send invoice (PDF)').click()]);
  await pdf.saveAs(`${OUT}/${pdf.suggestedFilename()}`);
  await shot(o, 'order-invoiced');
  await button(o, 'Record payment').first().click();
  await o.getByTestId('record-payment').getByRole('radio', { name: /Not received yet/ }).click();
  await o.getByTestId('record-payment').getByRole('radio', { name: 'UPI' }).click();
  await shot(o, 'not-received-yet');
  await button(o, 'Save as not received').click();
  await o.getByTestId('expected').waitFor();
  await shot(o, 'pending-upi');
  await button(o, 'Mark received').first().click();
  await button(o, 'Save payment').click();
  await o.getByText('Paid in full').waitFor();
  await shot(o, 'paid');
  assert.deepEqual([...o.errors, ...s.errors], []);
});
await finish('walkthrough');
