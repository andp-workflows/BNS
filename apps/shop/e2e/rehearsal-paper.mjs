// TASK-29: docs/MARKET_FALLBACK.md, step by step on a freshly reset demo: a whole market day on paper.
//   OUT=verification/TASK-29/fallback node e2e/rehearsal-paper.mjs   (afterwards reset the demo again)
import assert from 'node:assert/strict';
import { OWNER } from '../../../scripts/demo/lib.mjs';
import { api, finish, goto, OUT, signIn, step, test } from './ops.mjs';

const o = await signIn(OWNER, 1280);
const button = (n, p = o) => p.getByRole('button', { name: n, exact: typeof n === 'string' });
let n = 0, extraName = '';
const shot = async (name) => { await o.waitForTimeout(350); await o.screenshot({ path: `${OUT}/${++n}-${name}.png` }); };
const save = async (name) => { const [d] = await Promise.all([o.waitForEvent('download'), button(name).click()]); await d.saveAs(`${OUT}/${d.suggestedFilename()}`); };
const market = (await api('GET', '/farmer-market/market-days')).find((d) => /Wakad/.test(d.venue ?? ''));
const board = () => api('GET', `/farmer-market/market-days/${market.id}/board`);

await test('F1', 'Before: load both cars, start the market, print the kit', async () => {
  await goto(o, `/market-events/${market.id}?step=load`);
  const add = o.getByTestId('load-Car 1').getByLabel('Add extra stock to Car 1');
  await add.waitFor();
  extraName = (await add.locator('option').nth(1).innerText()).split(/ \(|,| ·/)[0].trim();
  await add.selectOption({ index: 1 });
  for (const car of ['Car 1', 'Car 2']) { await o.getByTestId(`load-${car}`).getByRole('button', { name: new RegExp(`^Load ${car}`) }).click(); await o.getByText(new RegExp(`^${car} is loaded`)).waitFor(); }
  await button('Start market').click();
  await o.getByTestId('stop-picker').waitFor();
  await step(o, 'Load cars').click();
  await button('Print market kit (PDF)').waitFor();
  await shot('print-the-kit');
  await save('Print market kit (PDF)');
  await save('Market kit (Excel)');
});
let cash = 0;
await test('F2', 'Afterwards: enter both sheets; one person did not come, one walk-in bought, the rest paid cash or UPI', async () => {
  const orders = (await board()).preOrders.filter((x) => x.status === 'OPEN').length;
  for (const car of ['Car 1', 'Car 2']) {
    await goto(o, `/market-events/${market.id}?step=close`);
    await button(`Close ${car}`).or(o.getByRole('radio', { name: new RegExp(`^${car}`) })).or(o.getByRole('tab', { name: new RegExp(`^${car}`) })).or(button(new RegExp(`^${car}`))).first().click({ trial: true });
    if (!(await button(`Close ${car}`).count())) await o.locator('main').getByText(car, { exact: true }).first().click();
    await button('Enter results from the sheet').click();
    const s = o.getByTestId('paper-sheet');
    await s.waitFor();
    if (car === 'Car 1') await shot('empty-sheet');
    const all = await s.getByLabel(/^What happened: /).all();
    for (const [i, x] of all.entries()) await x.selectOption({ label: car === 'Car 1' && i === 0 ? 'Not collected' : i % 2 ? 'UPI received' : 'Cash' });
    if (car === 'Car 1') {
      const extra = s.getByTestId('paper-line').filter({ hasText: extraName }).last();
      await extra.getByLabel(/^Sold: /).fill('1');
      const value = Number((await s.getByTestId('paper-value').innerText()).replace(/[^\d.]/g, ''));
      await s.getByLabel('Cash', { exact: true }).fill(String(value));
      cash = value;
    }
    assert.equal(await s.getByTestId('paper-difference').count(), 0, 'the count is right');
    await s.getByTestId('paper-total').scrollIntoViewIfNeeded();
    await shot(`filled-${car.toLowerCase().replace(' ', '-')}`);
    await button(`Save the sheet and close ${car}`).click();
    await o.getByText(new RegExp(`The sheet of ${car} is saved`)).waitFor();
  }
  return `${orders} pre-orders, walk-in ₹${cash}`;
});
await test('F3', 'Close the whole day; the report has no difference and all the money', async () => {
  await button('Close the whole day').click();
  await button('Download day report (Excel)').waitFor();
  await shot('day-report');
  await save('Download day report (Excel)');
  const r = await api('GET', `/farmer-market/market-days/${market.id}/report`);
  assert.equal(r.combined.totals.difference, 0);
  assert.equal((await board()).day.status, 'CLOSED');
  assert.deepEqual(o.errors, []);
  return `cash ₹${r.combined.money.cash}, UPI ₹${r.combined.money.upi}`;
});
await finish('fallback');
