// TASK-29: walks through every screen of the manual on a freshly reset demo. It takes the pictures and writes down
// every word that is on each screen (docs/manual/labels.json), so scripts/manual/build.mjs can check the button names.
//   node e2e/manual-tour.mjs        then reset the demo again
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OWNER, SHOP, STAFF } from '../../../scripts/demo/lib.mjs';
import { api, b, goto, signIn, step } from './ops.mjs';
import { ctxFor } from './pw.mjs';

const DIR = fileURLToPath(new URL('../../../docs/manual/', import.meta.url));
mkdirSync(`${DIR}img`, { recursive: true });
const words = {};
/** Everything a person can read or hear on the page now. */
const read = (p) => p.evaluate(() => {
  const out = new Set();
  const add = (t) => { const s = (t ?? '').replace(/\s+/g, ' ').trim(); if (s && s.length < 140) out.add(s); };
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('script,style')) continue;
    const r = e.getBoundingClientRect();
    if ((r.width < 1 || r.height < 1) && !/^OPT/.test(e.tagName)) continue;
    add(e.textContent); add(e.innerText);
    for (const a of ['aria-label', 'placeholder', 'title', 'label']) add(e.getAttribute(a));
    for (const c of e.childNodes) if (c.nodeType === 3) add(c.textContent);
  }
  return [...out];
});
const see = async (p, section, shot, at) => {
  await p.waitForTimeout(350);
  words[section] = [...new Set([...(words[section] ?? []), ...await read(p)])];
  if (!shot) return;
  if (at) await (typeof at === 'string' ? p.getByTestId(at) : at).first().evaluate((e) => e.scrollIntoView({ block: 'start' })).catch(() => {});
  if (at) { await p.evaluate(() => window.scrollBy(0, -90)); await p.waitForTimeout(250); }
  await p.screenshot({ path: `${DIR}img/${shot}.jpg`, type: 'jpeg', quality: 82 });
};
const button = (p, n) => p.getByRole('button', { name: n, exact: typeof n === 'string' });

let o = await signIn(OWNER, 1280);
const s = await signIn(STAFF, 390);
const f = await signIn(OWNER, 390);
const days = await api('GET', '/farmer-market/market-days');
const market = days.find((d) => /Wakad/.test(d.venue ?? ''));

// ---------- getting started ----------
{
  const p = await (await ctxFor(b, 1280)).newPage();
  await p.goto(new URL('/login', o.url()).href, { waitUntil: 'networkidle' });
  await see(p, 'start', 'login');
  await p.context().close();
}
await goto(o, '/'); await see(o, 'start'); await see(o, 'dashboard', 'dashboard');
await goto(s, '/'); await see(s, 'start', 'phone-home');
await button(s, 'More').or(s.getByRole('link', { name: 'More' })).first().click(); await see(s, 'start', 'phone-more');
await goto(f, '/'); await see(f, 'start', 'phone-owner');
{
  const p = await signIn(OWNER, 834);
  await see(p, 'start'); await p.context().close();
}

// ---------- an order from start to delivery ----------
await goto(o, '/orders'); await see(o, 'orders', 'orders-list', o.getByText('Order List'));
await o.locator('#customer').selectOption({ label: await o.locator('#customer option', { hasText: 'Synthetic Kiran' }).first().innerText() });
await o.locator('#product-0').selectOption({ label: 'Haldi Chandan 80 g' });
await o.locator('#shipping').fill('60');
await see(o, 'orders', 'order-new', o.locator('#customer'));
await button(o, 'Save as draft').click(); await o.waitForURL('**/orders/*'); await button(o, 'Confirm order').waitFor(); await see(o, 'orders');
await button(o, 'Confirm order').click(); await button(o, 'Create invoice').waitFor(); await see(o, 'orders', 'order-confirmed');
await button(o, 'Create invoice').click(); await button(o, 'Send invoice (PDF)').waitFor(); await see(o, 'orders', 'order-invoiced');
await button(o, 'Change').first().click(); await see(o, 'orders', 'order-shipping'); await button(o, 'Cancel').first().click();
await button(o, 'Record payment').first().click(); await see(o, 'orders', 'order-payment'); await see(o, 'payments');
await o.getByTestId('record-payment').getByRole('radio', { name: /Not received yet/ }).click();
await o.getByTestId('record-payment').getByRole('radio', { name: 'UPI' }).click();
await see(o, 'orders', 'order-not-received'); await see(o, 'payments');
await button(o, 'Save as not received').click(); await o.getByTestId('expected').waitFor(); await see(o, 'orders', 'order-pending');
await goto(o, '/payments?tab=dues'); await see(o, 'payments', 'dues'); await o.goBack({ waitUntil: 'networkidle' });
await button(o, 'Mark received').first().click(); await see(o, 'orders', 'order-mark-received'); await button(o, 'Save payment').click(); await o.getByText('Paid in full').waitFor(); await see(o, 'orders', 'order-paid');
await button(o, 'Pack').click(); await button(o, 'Save as packed').waitFor(); await see(o, 'orders'); await see(o, 'packaging');
for (const x of await o.locator('main select').all()) if (await x.inputValue() === '') await x.selectOption({ index: 1 });
for (const x of await o.locator('main input[type=number]').all()) if (!Number(await x.inputValue())) await x.fill('1');
await see(o, 'orders', 'order-pack', button(o, 'Save as packed').locator('xpath=ancestor::*[self::form or self::section or self::div][3]'));
await button(o, 'Save as packed').click(); await button(o, 'Dispatch').waitFor(); await see(o, 'orders', 'order-dispatch');
await button(o, 'Dispatch').click(); await button(o, 'Mark delivered').waitFor(); await see(o, 'orders'); await button(o, 'Mark delivered').click(); await o.getByText('Order delivered.').waitFor(); await see(o, 'orders');
// shipping added later, and cancelling
{
  const c = (await api('GET', '/customers?q=Synthetic%20Kiran')), list = c.items ?? c, p = (await api('GET', '/products')).find((x) => x.sku === 'SOAP-HALDI');
  const x = await api('POST', '/orders', { customerId: list[0].id, orderType: 'DIRECT', items: [{ productId: p.id, quantity: 1 }] });
  await api('PATCH', `/orders/${x.id}/status`, { status: 'CONFIRMED' }); await api('POST', '/invoices', { orderId: x.id });
  await goto(o, `/orders/${x.id}`); await see(o, 'orders'); await button(o, 'Add shipping').click(); await see(o, 'orders');
  await o.getByLabel('Shipping charge').fill('40'); await button(o, 'Save shipping').click(); await button(o, 'Update the invoice').waitFor(); await see(o, 'orders', 'order-update-invoice'); await button(o, 'Update the invoice').click(); await o.waitForTimeout(500);
  await button(o, 'Record payment').first().click(); await see(o, 'orders'); await button(o.getByTestId('record-payment'), 'Cancel').click();
  await button(o, 'Cancel order…').click(); await see(o, 'orders'); await button(o, 'Keep the order').click();
}

await goto(o, '/invoices'); await see(o, 'invoices', 'invoices'); await o.getByRole('button', { name: /^View/ }).first().click(); await see(o, 'invoices');
await goto(o, '/payments'); await see(o, 'payments', 'payments'); await goto(o, '/payments?tab=dues');
for (const n of ['History', 'Mark received']) { const x = o.getByTestId('dues-panel').getByRole('button', { name: new RegExp(`^${n}`) }).first(); if (await x.count()) { await x.click(); await see(o, 'payments'); } }

await goto(o, '/customers'); await see(o, 'customers', 'customers'); await o.getByRole('button', { name: 'Add customer' }).first().click(); await see(o, 'customers', 'customer-new');
await goto(o, '/customers'); await o.locator('main a[href^="/customers/"]').first().click(); await o.waitForURL('**/customers/*'); await o.waitForLoadState('networkidle'); await see(o, 'customers', 'customer-one');
await goto(o, '/products'); await see(o, 'products', 'products'); await o.getByRole('button', { name: 'Edit' }).first().click(); await see(o, 'products'); await goto(o, '/products');
await o.getByRole('button', { name: 'Add product' }).first().click(); await see(o, 'products', 'product-new');

// ---------- batches ----------
await goto(o, '/batches'); await see(o, 'batches', 'batches');
await button(o, 'New bulk batch').click(); await o.locator('#bulk-formulation').fill('Indigo'); await o.locator('#bulk-formulation').blur(); await o.waitForTimeout(500); await see(o, 'batches', 'batch-new');
await goto(o, '/batches');
await o.locator('tr', { hasText: 'I27-26L' }).getByRole('link', { name: 'Pack into packets' }).first().click();
await o.getByLabel('Size 1').waitFor();
await see(o, 'batches');
await o.getByLabel('Size 1').selectOption({ label: 'Indigo 25 g' }); await o.getByLabel('Number of packets 1').fill('20');
await button(o, 'Pack another size').click(); await o.getByLabel('Size 2').selectOption({ label: 'Indigo 50 g' }); await o.getByLabel('Number of packets 2').fill('20');
await see(o, 'batches', 'batch-pack', o.locator('#pack'));
await button(o, 'Add packet size').click(); await see(o, 'batches'); await o.getByTestId('add-size').getByRole('button', { name: 'Cancel' }).click().catch(() => {});
await button(o, 'Pack').click(); await o.getByTestId('pack-result').waitFor(); await see(o, 'batches', 'batch-packed', 'pack-result');
await o.getByTestId('pack-result').getByRole('link', { name: 'View in Stock' }).click(); await o.waitForURL('**/stock?*'); await o.waitForLoadState('networkidle'); await see(o, 'stock', 'stock-packed'); await see(o, 'batches');
await goto(o, '/raw-materials'); await see(o, 'raw', 'raw-materials'); await button(o, 'Receive').click(); await see(o, 'raw', 'raw-receive');
await goto(o, '/stock'); await see(o, 'stock', 'stock'); await goto(o, '/stock-movements'); await see(o, 'stock', 'stock-movements'); await goto(o, '/stock/import'); await see(o, 'imports');

// ---------- a market day ----------
await goto(o, '/market-events'); await see(o, 'market', 'market-list'); await button(o, 'Plan a market day').click(); await see(o, 'market', 'market-new');
{ const e = await api('POST', '/farmer-market/market-days', { marketDate: new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10), pickupPoints: [{ name: 'Aundh', car: 'Car 1' }] }); await goto(o, `/market-events/${e.id}`); await see(o, 'market'); }
await goto(o, `/market-events/${market.id}?step=plan`); await o.getByTestId('offered-list').waitFor(); await see(o, 'market', 'market-plan');
await step(o, 'Pre-orders').click(); await o.getByTestId('pre-order-list').waitFor(); await see(o, 'market', 'market-preorders');
await button(o, 'Import from Google Form').click(); await see(o, 'market');
await o.locator('input[type=file]').setInputFiles({ name: 'answers.csv', mimeType: 'text/csv', buffer: readFileSync(new URL('../../../docs/samples/preorder-google-form-later.csv', import.meta.url)) });
await button(o, 'Import 2 pre-orders').waitFor(); await see(o, 'market', 'market-import'); await button(o, 'Import 2 pre-orders').click(); await button(o, 'See the pre-orders').waitFor(); await see(o, 'market'); await button(o, 'See the pre-orders').click();
await o.getByTestId('stock-warnings').waitFor(); await see(o, 'market', 'market-low', 'stock-warnings');
await button(o, 'Add pre-order').click(); await see(o, 'market'); await goto(o, `/market-events/${market.id}?step=pre-orders`); await o.getByTestId('pre-order-list').waitFor();
await o.getByPlaceholder('Name, mobile or pickup point').fill('Vani'); await button(o, 'Change Sample Vani').click(); await see(o, 'market', 'market-change'); await button(o, 'Cancel order…').click(); await see(o, 'market');
await goto(o, `/market-events/${market.id}?step=check`); await o.getByTestId('stock-warnings').waitFor(); await see(o, 'market', 'market-check');
await step(o, 'Load cars').click(); await o.getByTestId('load-Car 1').waitFor(); await o.getByTestId('load-Car 1').getByLabel('Add extra stock to Car 1').selectOption({ index: 1 }); await see(o, 'market', 'market-load');
for (const c of ['Car 1', 'Car 2']) { await o.getByTestId(`load-${c}`).getByRole('button', { name: new RegExp(`^Load ${c}`) }).click(); await o.getByText(new RegExp(`^${c} is loaded`)).waitFor(); }
await see(o, 'market', 'market-loaded');
await goto(s, `/market-events/${market.id}`); await see(s, 'market'); await see(s, 'trouble');
await goto(o, `/market-events/${market.id}?step=load`); await button(o, 'Start market').click(); await o.getByTestId('stop-picker').waitFor(); await see(o, 'market');
// the phone at the pickup point
await goto(s, '/market-events'); await see(s, 'market', 'phone-markets');
await goto(s, `/market-events/${market.id}`); await see(s, 'market', 'phone-where'); await s.getByTestId('stop-picker').getByRole('button', { name: /Aundh/ }).click(); await see(s, 'market', 'phone-handover');
const give = async (name, how, shot) => {
  await s.getByTestId('hand-over').getByRole('button', { name: new RegExp(name) }).click(); await see(s, 'market', shot && 'phone-items');
  await button(s, 'Handed over').click(); await see(s, 'market', shot && 'phone-pay');
  await button(s.getByTestId('hand-over-sheet'), how).click(); await s.getByTestId('hand-over-sheet').waitFor({ state: 'detached' });
};
await give('Sample Esha', 'UPI', true);
await button(s, 'Payment received from Sample Esha').evaluate((e) => e.scrollIntoView({ block: 'center' })); await see(s, 'market', 'phone-upi');
await button(s, 'Payment received from Sample Esha').click(); await s.getByText(/received from Sample Esha/).waitFor(); await see(s, 'market');
await s.getByRole('radio', { name: 'Walk-in sale' }).click(); const tile = s.locator('[data-testid^=tile-]:not([disabled])').first(); await tile.waitFor(); await tile.click(); await see(s, 'market', 'phone-walkin');
await s.getByRole('button', { name: /Charge/ }).last().click(); await see(s, 'market', 'phone-charge'); await button(s, 'Cash').click(); await s.getByText('Sale saved').waitFor(); await see(s, 'market', 'phone-saved');
await s.getByRole('radio', { name: /Gift/ }).click(); await see(s, 'market', 'phone-gift');
await step(s, 'Close day').click(); await s.getByTestId('close-car').waitFor(); await see(s, 'market', 'phone-close');
await button(s, 'Close Car 1').evaluate((e) => e.scrollIntoView({ block: 'end' })); await see(s, 'market', 'phone-close-end'); await button(s, 'Close Car 1').click(); await s.getByText(/^Car 1 is closed/).waitFor(); await see(s, 'market');
// Car 2 ran on paper
await goto(o, `/market-events/${market.id}?step=close`); await button(o, 'Close Car 2').waitFor(); await see(o, 'market', 'market-close');
await button(o, 'Enter results from the sheet').click(); const paper = o.getByTestId('paper-sheet'); await paper.waitFor(); await see(o, 'market', 'market-paper');
for (const x of await paper.locator('select').all()) await x.selectOption({ label: 'UPI received' }); await see(o, 'market');
await paper.locator('select').first().selectOption({ label: 'Not collected' }); await see(o, 'market');
await button(o, 'Save the sheet and close Car 2').click(); await button(o, 'Close the whole day').waitFor(); await see(o, 'market', 'market-tally');
await button(o, 'Close the whole day').click(); await button(o, 'Download day report (Excel)').waitFor(); await see(o, 'market', 'market-report');

// ---------- ship, owner ---------- (a second visit: the server allows 300 calls a minute from one place)
const first = o; o = await signIn(OWNER, 1280);
{ // an order that waits for packing
  const c = await api('GET', '/customers?q=Synthetic%20Nisha'), p = (await api('GET', '/products')).find((x) => x.sku === 'SOAP-HALDI');
  const x = await api('POST', '/orders', { customerId: (c.items ?? c)[0].id, orderType: 'DIRECT', items: [{ productId: p.id, quantity: 1 }] });
  await api('PATCH', `/orders/${x.id}/status`, { status: 'CONFIRMED' }); await api('POST', '/packagings', { orderId: x.id });
}
await goto(s, '/packaging'); await see(s, 'packaging');
await goto(o, '/customers'); await o.getByRole('button', { name: 'Add customer' }).first().click(); await o.getByLabel('Name', { exact: true }).fill('Sample Twice'); await o.getByLabel('Phone', { exact: true }).fill('9000000001'); await o.getByRole('button', { name: /^(Save|Create|Add) customer$/ }).last().click(); await o.waitForTimeout(700); await see(o, 'customers');
await goto(o, '/packaging'); await see(o, 'packaging', 'packaging'); await o.getByRole('button', { name: /^View/ }).first().click(); await see(o, 'packaging');
{ const open = (await api('GET', '/packagings')).find((k) => k.status !== 'PACKED'); if (open) for (const x of await o.locator('tr').getByRole('button', { name: /^View/ }).all()) { await x.click(); await o.waitForTimeout(500); if (await button(o, 'Mark packed').count()) { await see(o, 'packaging'); await button(o, 'Mark packed').first().click(); await o.waitForTimeout(500); await see(o, 'packaging', 'packaging-pack'); break; } } }
await goto(o, '/dispatch'); await see(o, 'dispatch', 'dispatch'); await button(o, '+ Create Dispatch').click(); await see(o, 'dispatch'); await goto(o, '/dispatch'); await o.getByRole('button', { name: /View \/ Update/ }).first().click(); await o.waitForTimeout(500); await see(o, 'dispatch', 'dispatch-one');
await goto(o, '/reports'); await see(o, 'reports', 'reports'); { const v = o.getByRole('button', { name: /^View/ }); if (await v.count()) { await v.first().click(); await o.waitForTimeout(700); await see(o, 'reports'); } }
for (const k of ['products', 'opening-stock', 'customers', 'pre-orders', 'raw-materials']) { await goto(o, `/imports?kind=${k}`); await see(o, 'imports', k === 'products' && 'imports'); }
await o.goto(new URL('/imports?kind=customers', o.url()).href, { waitUntil: 'networkidle' });
await o.locator('input[type=file]').setInputFiles({ name: 'customers.csv', mimeType: 'text/csv', buffer: Buffer.from('Customer name,Phone\nSample Import One,9000000711\nSample Import Two,12\n') });
await button(o, 'Check file').click(); await o.getByTestId('import-result').waitFor(); await see(o, 'imports', 'imports-check', 'import-result');
await goto(o, '/activity'); await see(o, 'activity', 'activity'); await goto(o, '/activity/summary'); await see(o, 'activity');
await goto(o, '/users'); await see(o, 'users', 'users'); for (const n of [/^Reset password/, /^Edit/]) { await button(o, n).first().click(); await see(o, 'users'); }
await goto(o, '/settings'); await see(o, 'settings', 'settings');

// ---------- managing the website ----------
await o.getByRole('tab', { name: 'Website' }).click(); await o.getByTestId('website-settings').waitFor();
await o.getByTestId('website-photos').getByLabel('Product', { exact: true }).selectOption({ index: 1 }); await o.getByTestId('product-photos').waitFor();
for (const k of ['brand', 'social', 'band', 'hero', 'carousel', 'photos', 'headings', 'story', 'founders', 'gallery', 'reviews', 'faqs', 'footer', 'policy-shipping', 'seo']) await see(o, 'web', `web-${k === 'policy-shipping' ? 'policies' : k}`, `website-${k}`);
{ // two photos, so one can become the main one; and a change that is not saved yet
  const { png } = await import('../../../scripts/demo/website.mjs'); const c = o.getByTestId('product-photos');
  for (const k of [1, 2]) { await c.getByLabel('What the photo shows').fill(`Sample photo ${k}`); await c.locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png(640, 420, (x, y) => (Math.hypot(x - 320, y - 210) < 90 * k ? [184, 138, 74] : [221, 228, 207])) }); await c.getByTestId('product-photo').nth(k - 1).waitFor(); }
  await see(o, 'web', 'web-photos', 'website-photos');
  await o.getByTestId('website-headings').getByRole('textbox').first().fill('Changed'); await o.getByTestId('dirty-headings').waitFor(); await see(o, 'web'); await o.getByTestId('website-headings').getByRole('button', { name: 'Undo changes' }).click();
}
await o.getByTestId('founder-row').first().getByRole('button', { name: 'Edit' }).click(); await see(o, 'web'); await o.keyboard.press('Escape');

// ---------- the website ----------
for (const w of [1280, 390]) {
  const p = await (await ctxFor(b, w)).newPage();
  const go = async (path, shot, at) => { await p.goto(SHOP + path, { waitUntil: 'networkidle' }); await see(p, 'website', shot && `site-${shot}-${w}`, at); };
  await go('/', 'home'); await see(p, 'website', `site-carousel-${w}`, 'our-products-row');
  await go('/shop', w === 390 && 'shop'); await p.locator('main a[href^="/product"], main a[href*="/p/"], [data-testid^=card-] a').first().click(); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500); await see(p, 'website', w === 390 && 'site-product-390');
  await p.getByRole('button', { name: /^Add to bag/ }).first().click(); await p.waitForTimeout(400); await go('/checkout', w === 390 && 'checkout');
  await go('/account'); await go('/about'); await go('/contact');
  await p.context().close();
}
writeFileSync(`${DIR}labels.json`, JSON.stringify(words));
const errors = [...first.errors, ...o.errors, ...s.errors, ...f.errors];
console.log(`${Object.entries(words).map(([k, v]) => `${k} ${v.length}`).join(', ')}${errors.length ? `\nPAGE ERRORS ${errors.join('; ')}` : ''}`);
await b.close();
process.exit(errors.length ? 1 : 0);
