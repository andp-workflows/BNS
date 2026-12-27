// TASK-28: three tasks on the website, each with its tap budget. Works on any running demo.
//   DEMO_DB=bhini_t17_… DEMO_SHOP_PORT=… OUT=… node e2e/ux28.e2e.mjs
import assert from 'node:assert/strict';
import { SHOP } from '../../../scripts/demo/lib.mjs';
import { b, finish, OUT, test } from './ops.mjs';
import { ctxFor, swipeLeft } from './pw.mjs';

const visit = async (more) => { const p = await (await ctxFor(b, 390, more)).newPage(); await p.goto(SHOP, { waitUntil: 'networkidle' }); return p; };

await test('UX12', 'Find a product in the carousel and add it to the bag (phone, 3)', async () => {
  const p = await visit();
  const row = p.getByTestId('our-products-row');
  await row.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const y = Math.round((await row.boundingBox()).y + 90);
  let n = 0;
  const at = () => row.evaluate((e) => Math.round(e.scrollLeft / (e.children[1].offsetLeft - e.children[0].offsetLeft)));
  const start = await at();
  for (; n < 2; n++) await swipeLeft(p, y);
  const i = await at();
  assert.equal(i, start + 2, 'each swipe moves one card');
  n++;
  await row.locator('.bx-car-slide').nth(i).getByRole('button', { name: /^Add / }).tap();
  await p.waitForTimeout(300);
  assert.equal(Object.keys(await p.evaluate(() => JSON.parse(localStorage.getItem('bhini.bag')))).length, 1);
  await p.screenshot({ path: `${OUT}/ux12-added.png` });
  assert.ok(n <= 3);
  return `${n} of 3 (two swipes and a tap)`;
});
await test('UX13', 'Pause the band (1)', async () => {
  const p = await visit();
  await p.getByTestId('promo-pause').tap();
  const x = () => p.getByTestId('promo-track').evaluate((e) => e.getBoundingClientRect().left);
  const a = await x();
  await p.waitForTimeout(3600); // longer than the pause after a touch
  assert.equal(await x(), a);
  return '1 of 1';
});
await test('UX14', 'Read every band message with reduced motion (0)', async () => {
  const p = await visit({ reducedMotion: 'reduce' });
  const all = await p.getByTestId('promo').locator('li').allInnerTexts(), seen = new Set();
  for (let i = 0; seen.size < all.length && i < 80; i++) { seen.add(await p.getByTestId('promo-one').innerText()); await p.waitForTimeout(200); }
  assert.deepEqual([...seen].sort(), [...all].sort());
  return `0 taps, ${seen.size} messages`;
});
await finish('ux28');
