// TASK-17 shop end-to-end tests on a fresh disposable database (run through e2e/run.mjs, never by hand on bhini_demo).
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { call, DB, login, OWNER, SHOP, sleep, STAFF, start, stop } from '../../../scripts/demo/lib.mjs';
import { checkFonts, STALE } from './fonts.mjs';
import { AxeBuilder, ctxFor, launch, swipeLeft } from './pw.mjs';

if (!/^bhini_t17_/.test(DB)) throw new Error('the shop e2e runs only on bhini_t17_* databases');
const OUT = process.env.OUT ?? 'e2e-out';
const SHOTS = `${OUT}/screens`;
mkdirSync(SHOTS, { recursive: true });
const only = process.env.ONLY?.split(',');

const results = [];
let ip = 10;
async function test(id, title, fn) {
  if (only && !only.includes(id)) return;
  const t0 = Date.now();
  try {
    const note = await fn();
    results.push({ id, title, ok: true, ms: Date.now() - t0, note: note ?? '' });
    console.log(`PASS ${id} ${title}${note ? ` (${note})` : ''}`);
  } catch (e) {
    results.push({ id, title, ok: false, ms: Date.now() - t0, note: String(e.message).split('\n').slice(0, 6).join(' ') });
    console.log(`FAIL ${id} ${title}: ${String(e.stack).split('\n').slice(0, 10).join('\n')}`);
    for (const c of b.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}/fail-${id}.png` }).catch(() => {});
  } finally {
    for (const c of b.contexts()) await c.close();
  }
}

const b = await launch();
/** A fresh visitor. Each gets its own address, so limits count separate people. */
const visitor = async (w = 1440, more = {}) => {
  const ctx = await ctxFor(b, w, { extraHTTPHeaders: { 'X-Forwarded-For': `10.9.0.${++ip}` }, ...more });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  return p;
};
const go = (p, path) => p.goto(SHOP + path, { waitUntil: 'networkidle' });
const owner = await login(OWNER.email, OWNER.password);
const ops = async (path) => (await call('GET', path, { token: owner })).data;
const products = await ops('/products?active=true&website=true');
const bySku = (sku) => products.find((x) => x.sku === sku);
const avail = async (sku) => (await ops(`/orders/availability?productIds=${bySku(sku).id}`))[0].available;
const addCard = async (p, path, name) => { await go(p, path); await p.getByRole('button', { name: new RegExp(`^Add ${name}`) }).first().click(); };
const fillCheckout = async (p, o = {}) => {
  await p.getByLabel('Mobile number').fill(o.phone ?? '9000000901');
  await p.getByLabel('Full name').fill(o.name ?? 'Synthetic Tara');
  await p.getByRole('textbox', { name: 'Address' }).fill(o.address ?? '12 Synthetic Lane, Baner');
  await p.getByLabel('Pincode').fill(o.pincode ?? '411045');
  await p.locator('label', { hasText: o.method ?? 'UPI' }).click();
};
const payNow = (p) => p.locator('[data-testid=pay]:visible, [data-testid=pay-bar]:visible').first().click();
const orderIdOf = (p) => p.url().match(/([0-9a-f-]{36})$/)[1];
// ---------- customer ----------
await test('E01', 'Home shows live products, categories and the story tile (no market information, TASK-21)', async () => {
  const p = await visitor();
  await go(p, '/');
  assert.equal(await p.locator('[data-testid^=card-]').count(), 8);
  assert.equal(await p.locator('[data-testid^=cat-]').count(), 6);
  const soaps = new Set(products.filter((x) => x.category === 'Soaps').map((x) => x.productName)).size;
  assert.match(await p.getByTestId('cat-soaps').innerText(), new RegExp(`${soaps} bars`));
  assert.equal(await p.getByTestId('market-row').count(), 0);
  assert.equal(await p.getByTestId('next-market').count(), 0);
  assert.equal(await p.getByTestId('story-tile').getAttribute('href'), '/about#founders'); // TASK-23: two demo founders
  assert.match(await p.getByTestId('featured').innerText(), /Hair Oil · from ₹145\s+Best before \d\d-08-2027/);
  for (const x of await p.locator('[data-testid^=card-]').all()) {
    const price = Number((await x.locator('b').last().innerText()).replace(/[^\d.]/g, ''));
    const name = await x.locator('h3').innerText();
    assert.ok(products.some((q) => q.productName === name && Number(q.sellingPrice) === price), `${name} ₹${price} is an OPS price`);
  }
  assert.deepEqual(p.errors, []);
});

await test('E02', 'Filters, sort, search, wishlist and the empty state work (desktop)', async () => {
  const p = await visitor();
  await go(p, '/shop');
  const groups = new Set(products.map((x) => x.productName)).size;
  assert.equal(await p.getByTestId('count').innerText(), `${groups} products`);
  const n = () => p.locator('[data-testid=grid] article').count();
  await p.getByRole('group', { name: 'Category' }).first().getByRole('button', { name: 'Soaps' }).click();
  assert.equal(await n(), 6);
  assert.ok(p.url().endsWith('/shop?cat=soaps'));
  await p.getByLabel('In stock only').first().check();
  assert.equal(await n(), 5);
  await p.getByRole('button', { name: 'Remove filter In stock' }).click();
  await p.getByLabel('Under ₹150').first().check();
  assert.equal(await n(), 3);
  await p.getByRole('button', { name: 'Clear all' }).first().click();
  assert.equal(await n(), groups);
  await p.getByRole('complementary', { name: 'Filters' }).getByRole('button', { name: '100 g', exact: true }).click();
  const sizes = await p.locator('[data-testid=grid] article').evaluateAll((l) => l.map((x) => x.innerText));
  assert.ok(sizes.length >= 4 && sizes.every((t) => t.includes('100 g')), 'every card shows the 100 g size');
  await p.getByRole('button', { name: 'Clear all' }).first().click();
  await p.getByLabel('Sort by').selectOption('low');
  const prices = async () => p.locator('[data-testid=grid] article').evaluateAll((l) => l.map((x) => Number(x.querySelector('div > div > b').innerText.replace(/[^\d.]/g, ''))));
  let list = await prices();
  assert.deepEqual(list, [...list].sort((x, y) => x - y));
  await p.getByLabel('Sort by').selectOption('high');
  list = await prices();
  assert.deepEqual(list, [...list].sort((x, y) => y - x));
  await p.getByLabel('Search products').fill('henna');
  await p.getByRole('button', { name: 'Search' }).click();
  await p.waitForURL('**/shop?q=henna');
  await p.getByTestId('card-henna-with-herbs').waitFor();
  assert.equal(await n(), 1);
  await p.getByRole('button', { name: 'Save Henna with herbs to wishlist' }).click();
  await p.getByRole('link', { name: /^Wishlist/ }).click();
  await p.waitForURL('**/shop?wish=1');
  await p.getByRole('heading', { name: 'Wishlist' }).waitFor();
  assert.equal(await n(), 1);
  await go(p, '/shop?q=zzzz');
  assert.match(await p.getByTestId('empty').innerText(), /Nothing matches these filters\./);
  await p.getByRole('button', { name: 'Clear filters' }).click();
  assert.equal(await n(), groups);
  await go(p, '/shop?cat=soaps&stock=1&sort=low'); // a shared link
  assert.equal(await n(), 5);
  await go(p, '/shop?routine=natural-hair-colour');
  assert.equal(await n(), 2);
  assert.deepEqual(p.errors, []);
});

await test('E03', 'Phone: Filter and Sort open bottom sheets that really filter', async () => {
  const p = await visitor(390);
  await go(p, '/shop');
  await p.getByRole('button', { name: 'Filter · 0' }).click();
  const sheet = p.getByRole('dialog', { name: 'Filters' });
  await sheet.getByLabel('Hair Dye').check();
  await sheet.getByLabel('In stock only').check();
  await p.screenshot({ path: `${SHOTS}/sheet-filter-390.png` });
  await sheet.getByRole('button', { name: /^Show 2 products/ }).click();
  assert.equal(await p.locator('[data-testid=grid] article').count(), 2);
  await p.getByRole('button', { name: 'Filter · 2' }).waitFor();
  await p.getByRole('button', { name: 'Sort: Featured' }).click();
  await p.screenshot({ path: `${SHOTS}/sheet-sort-390.png` });
  await p.getByRole('dialog', { name: 'Sort' }).getByLabel('Price: low to high').check();
  await p.getByRole('button', { name: 'Sort: Price ↑' }).waitFor();
});

await test('E04', 'Product page: the size changes the price; the stepper stops at what is available', async () => {
  const p = await visitor();
  await go(p, '/p/hair-oil');
  for (const [sku, price] of [['HAIR-OIL-45', '₹145'], ['HAIR-OIL-90', '₹235'], ['HAIR-OIL-180', '₹410']]) {
    await p.getByTestId(`size-${sku}`).click();
    assert.equal(await p.getByTestId('pdp-price').innerText(), price);
    assert.ok((await p.getByTestId('add-to-bag').first().innerText()).endsWith(price));
  }
  await go(p, '/p/henna-with-herbs?size=DYE-HENNA-100');
  assert.match(await p.getByTestId('stock-line').innerText(), /Only 3 left\s+Best before \d\d-02-2027/);
  const more = p.getByRole('button', { name: 'Increase quantity' }).first();
  await more.click();
  await more.click();
  assert.equal(await p.getByTestId('pdp-qty').first().innerText(), '3');
  assert.ok(await more.isDisabled());
  assert.ok((await p.getByTestId('add-to-bag').first().innerText()).includes('₹1,080'));
  await p.getByTestId('add-to-bag').first().click();
  assert.match(await p.getByTestId('bag-live').innerText(), /3 in bag/);
  await p.getByTestId('size-DYE-HENNA-25').click();
  await p.getByTestId('size-DYE-HENNA-100').click();
  assert.equal(await p.getByTestId('add-to-bag').first().innerText(), 'All in your bag');
  await p.getByLabel('Delivery pincode').fill('411045');
  await p.getByRole('button', { name: 'Check' }).click();
  assert.match(await p.getByTestId('pin-result').innerText(), /We deliver to 411045/);
  await p.getByLabel('Delivery pincode').fill('560001');
  await p.getByRole('button', { name: 'Check' }).click();
  assert.match(await p.getByTestId('pin-result').innerText(), /Error:.*don't deliver/);
  await p.getByRole('button', { name: 'Tap to zoom' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  assert.ok(await p.getByTestId('you-may-like').locator('[data-testid^=slide-]').count() >= 4);
  const ld = JSON.parse(await p.locator('script[type="application/ld+json"]').textContent());
  assert.equal(ld.offers.length, 3);
  assert.ok(!JSON.stringify(ld).includes('ating'), 'no ratings');
  await go(p, '/');
  await p.getByRole('heading', { name: 'Recently viewed' }).waitFor();
  assert.deepEqual(p.errors, []);
});

await test('E05', 'Sold out cannot be added; "Only N left" shows; the bag stops at what is available', async () => {
  const p = await visitor();
  await go(p, '/shop?cat=soaps');
  const mint = p.getByTestId('card-minty-salt-bar');
  assert.equal(await mint.getByRole('button', { name: /Add/ }).count(), 0);
  assert.equal((await mint.innerText()).match(/Sold out/g).length, 2);
  const coco = p.getByTestId('card-coconut-delight');
  assert.match(await coco.innerText(), new RegExp(`Only ${await avail('SOAP-COCO')} left`));
  await coco.getByRole('button', { name: /^Add/ }).click();
  const plus = coco.getByRole('button', { name: 'Add one Coconut Delight' });
  for (let i = 0; i < 9 && (await plus.isEnabled()); i++) await plus.click();
  assert.equal(await coco.getByTestId('card-qty').innerText(), String(await avail('SOAP-COCO')));
  await go(p, '/p/minty-salt-bar');
  assert.ok(await p.getByTestId('add-to-bag').first().isDisabled());
  assert.match(await p.getByTestId('stock-line').innerText(), /Sold out/);
  // and at the bridge, without the screen
  const r = await p.request.post(`${SHOP}/api/checkout`, { data: { bag: [{ productId: bySku('SOAP-MINT').id, quantity: 1 }], form: { phone: '9000000992', name: 'Synthetic Nobody', address: '12 Synthetic Lane', pincode: '411045', city: 'Pune', method: 'UPI' } } });
  assert.equal(r.status(), 409);
  assert.equal((await ops('/customers?q=9000000992')).items.length, 0, 'nothing was created');
});

await test('E06', 'Checkout errors use the no-red pattern, stay on the form and take focus', async () => {
  const p = await visitor();
  await addCard(p, '/shop?cat=soaps', 'Haldi Chandan');
  await go(p, '/checkout');
  await payNow(p);
  const errs = await p.getByTestId('error').all();
  assert.equal(errs.length, 5);
  assert.equal(await p.locator('input[name=method]:checked').count(), 0, 'no payment method is chosen for you');
  for (const e of errs) {
    assert.match(await e.innerText(), /^Error: /);
    const st = await e.evaluate((x) => { const s = getComputedStyle(x); return [s.backgroundColor, s.borderLeftColor, s.color].join(' '); });
    assert.equal(st, 'rgb(243, 232, 211) rgb(122, 91, 46) rgb(31, 29, 26)');
  }
  assert.equal(await p.evaluate(() => document.activeElement.name), 'phone');
  await fillCheckout(p, { phone: '12345', pincode: '560001' });
  await payNow(p);
  assert.equal(await p.getByTestId('error').count(), 2);
  await p.screenshot({ path: `${SHOTS}/checkout-errors-1440.png`, fullPage: true });
  assert.ok(p.url().endsWith('/checkout'));
  const red = await p.evaluate(() => [...document.querySelectorAll('*')].filter((x) => { const s = getComputedStyle(x); return [s.color, s.backgroundColor, s.borderTopColor].some((v) => { const m = v.match(/\d+/g)?.map(Number); return m && (m[3] ?? 1) > 0 && m[0] > 150 && m[1] < 90 && m[2] < 90; }); }).length);
  assert.equal(red, 0);
});

let paidOrder;
await test('E07', 'Happy path (phone width, demo payment) → OPS order WEBSITE + PAID at Product Master prices', async () => {
  const p = await visitor(390);
  await addCard(p, '/shop?cat=hair-care', 'Conditioner Bar');
  await go(p, '/p/hair-oil?size=HAIR-OIL-90');
  await p.getByTestId('pdp-bar').getByRole('button', { name: 'Increase quantity' }).click();
  await p.getByTestId('pdp-bar').getByTestId('add-to-bag').click();
  await p.getByTestId('pdp-bar').getByRole('button', { name: /View bag/ }).click();
  await p.waitForURL('**/checkout');
  await p.getByTestId('summary').waitFor();
  assert.equal(await p.getByTestId('total').innerText(), '₹580');
  await fillCheckout(p, { phone: '90000 00901' });
  const before = await avail('HAIR-OIL-90');
  await payNow(p);
  await p.waitForURL('**/pay/*');
  assert.match(await p.getByTestId('demo-banner').innerText(), /Demo payment, no money moves/);
  assert.equal(await p.getByTestId('demo-total').innerText(), '₹580');
  await p.screenshot({ path: `${SHOTS}/demo-pay-390.png` });
  await p.getByRole('button', { name: /^Pay ₹580/ }).click();
  await p.waitForURL('**/order/*');
  paidOrder = orderIdOf(p);
  assert.equal(await p.getByTestId('pay-status').innerText(), '✓ Paid');
  await p.screenshot({ path: `${SHOTS}/order-paid-390.png`, fullPage: true });
  const o = await ops(`/orders/${paidOrder}`);
  assert.equal(o.orderType, 'WEBSITE');
  assert.equal(o.paymentStatus, 'PAID');
  assert.equal(o.payment.mode, 'UPI');
  assert.equal(Number(o.total), 580);
  for (const i of o.items) assert.equal(Number(i.unitPrice), Number(products.find((x) => x.id === i.productId).sellingPrice));
  assert.match(o.notes, /Deliver to: Synthetic Tara, 12 Synthetic Lane, Baner, Pune 411045/);
  assert.equal(await avail('HAIR-OIL-90'), before - 2);
  assert.equal(await p.getByTestId('bag-pill').innerText(), '0');
  return `order ${paidOrder.slice(0, 8).toUpperCase()}`;
});

await test('E08', 'A price from the browser is ignored (tampered request)', async () => {
  const p = await visitor();
  const r = await p.request.post(`${SHOP}/api/checkout`, { data: { total: 1, bag: [{ productId: bySku('HAIR-OIL-180').id, quantity: 1, price: 1, unitPrice: 1 }], form: { phone: '9000000903', name: 'Synthetic Mallory', address: '12 Synthetic Lane', pincode: '411045', city: 'Pune', method: 'CARD', total: 1 } } });
  assert.equal(r.status(), 200);
  const id = (await r.json()).next.split('/').pop();
  const pay = await p.request.post(`${SHOP}/api/pay/${id}`, { data: { result: 'pay', amount: 1, total: 1 } });
  assert.deepEqual(await pay.json(), { outcome: 'paid' });
  const o = await ops(`/orders/${id}`);
  assert.equal(Number(o.total), 410);
  assert.equal(Number(o.payment.amount), 410);
  assert.equal(o.payment.mode, 'HDFC', 'card → HDFC (D67)');
});

await test('E09', 'A failed payment leaves the order UNPAID; retrying pays the same order', async () => {
  const p = await visitor();
  await addCard(p, '/shop?cat=bamboo', 'Natural Loofah');
  await go(p, '/checkout');
  await fillCheckout(p, { phone: '9000000904', name: 'Synthetic Fail', method: 'Netbanking' });
  await payNow(p);
  await p.waitForURL('**/pay/*');
  const id = orderIdOf(p);
  await p.getByRole('button', { name: /^Fail/ }).click();
  assert.match(await p.getByTestId('error').innerText(), /Error: The payment didn't go through/);
  await p.screenshot({ path: `${SHOTS}/demo-fail-1440.png` });
  assert.equal((await ops(`/orders/${id}`)).paymentStatus, 'UNPAID');
  await go(p, `/order/${id}`);
  assert.equal(await p.getByTestId('pay-status').innerText(), 'Payment pending');
  await p.getByRole('link', { name: 'Pay now' }).click();
  await p.getByRole('button', { name: /^Pay ₹65/ }).click();
  await p.waitForURL('**/order/*');
  assert.equal((await ops(`/orders/${id}`)).paymentStatus, 'PAID');
  assert.equal((await ops('/customers?q=9000000904')).items.length, 1);
});

await test('E10', 'Two bags race for the last units: one wins, the other gets a friendly message and an updated bag', async () => {
  const left = await avail('LIPSTICK-NUDE');
  const pages = await Promise.all([visitor(), visitor(390)]);
  for (const [i, p] of pages.entries()) {
    await addCard(p, '/shop?cat=lips', 'Lipstick – Nude');
    const plus = p.getByTestId('card-lipstick-nude').getByRole('button', { name: /^Add one/ });
    while (await plus.isEnabled()) await plus.click();
    await go(p, '/checkout');
    await p.getByTestId('summary').waitFor();
    await fillCheckout(p, { phone: `900000020${i}`, name: `Synthetic Racer ${i}` });
  }
  await Promise.all(pages.map(payNow));
  const won = (p) => p.waitForURL('**/pay/*', { timeout: 15000 }).then(() => true, () => false);
  const lost = (p) => p.getByText('Someone just bought the last of these').waitFor({ timeout: 15000 }).then(() => true, () => false);
  const outcome = await Promise.all(pages.map(async (p) => {
    const [w, l] = await Promise.all([won(p), lost(p)]);
    return w ? 'won' : l ? 'lost' : 'neither';
  }));
  assert.deepEqual([...outcome].sort(), ['lost', 'won']);
  const loser = pages[outcome.indexOf('lost')];
  assert.match(await loser.getByRole('heading', { level: 1 }).innerText(), /Your bag is empty/);
  await loser.screenshot({ path: `${SHOTS}/race-lost.png` });
  assert.equal(await avail('LIPSTICK-NUDE'), 0);
  const sold = (await ops('/orders?source=WEBSITE')).filter((o) => o.items.some((i) => i.productId === bySku('LIPSTICK-NUDE').id));
  assert.equal(sold.length, 1);
  assert.equal(Number(sold[0].items[0].quantity), left);
  const p = await visitor();
  await go(p, '/p/lipstick-nude');
  assert.match(await p.getByTestId('stock-line').innerText(), /Sold out/);
});

await test('E11', 'A known phone reuses the customer, a new phone creates one, a double tap places one order', async () => {
  const p = await visitor();
  const form = { phone: '9000000001', name: 'Synthetic Asha', address: '12 Synthetic Lane', pincode: '411045', city: 'Pune', method: 'UPI' };
  const bag = [{ productId: bySku('BAMBOO-KIDS').id, quantity: 1 }];
  const asha = (await ops('/customers?q=9000000001')).items;
  assert.equal(asha.length, 1);
  const r1 = await (await p.request.post(`${SHOP}/api/checkout`, { data: { bag, form } })).json();
  const id1 = r1.next.split('/').pop();
  assert.equal((await ops(`/orders/${id1}`)).customerId, asha[0].id);
  assert.equal((await ops('/customers?q=9000000001')).items.length, 1);
  const key = 'k'.repeat(20);
  const same = await Promise.all([1, 2, 3].map(() => p.request.post(`${SHOP}/api/checkout`, { data: { key, bag, form: { ...form, phone: '9000000905', name: 'Synthetic New' } } }).then((r) => r.json())));
  assert.equal(new Set(same.map((s) => s.next)).size, 1);
  const made = (await ops('/customers?q=9000000905')).items;
  assert.equal(made.length, 1);
  assert.equal((await ops(`/orders?customerId=${made[0].id}`)).length, 1);
});

await test('E12', 'Track order: the right pair shows the status; any wrong pair shows nothing', async () => {
  const p = await visitor(390);
  await go(p, '/account');
  const track = async (phone, number) => {
    await p.getByLabel('Mobile number').fill(phone);
    await p.getByLabel('Order number').fill(number);
    await p.getByRole('button', { name: 'Track my order' }).click();
  };
  const num = paidOrder.slice(0, 8).toUpperCase();
  await track('9000000901', num);
  await p.getByTestId('order').waitFor();
  assert.equal(await p.getByTestId('order-number').innerText(), num);
  const text = await p.getByTestId('order').innerText();
  for (const s of ['Synthetic Tara', '9000000901', 'Synthetic Lane']) assert.ok(!text.includes(s));
  await p.screenshot({ path: `${SHOTS}/track-390.png`, fullPage: true });
  for (const [ph, n] of [['9000000001', num], ['9000000901', 'AAAAAAAA']]) {
    await track(ph, n);
    await p.getByText("We couldn't find an order").waitFor();
    assert.equal(await p.getByTestId('order').count(), 0);
  }
  await track('123', 'x');
  assert.equal(await p.getByTestId('error').count(), 2);
  // another device cannot open the order by its address
  const other = await visitor();
  await go(other, `/order/${paidOrder}`);
  assert.ok(other.url().endsWith('/account'));
  await go(other, `/pay/${paidOrder}`);
  assert.ok(other.url().endsWith('/account'));
});

await test('E13', 'Packing in OPS takes the stock out, and the shop shows it', async () => {
  const token = await login(STAFF.email, STAFF.password);
  const p = await visitor();
  const r = await (await p.request.post(`${SHOP}/api/checkout`, { data: { bag: [{ productId: bySku('HAIR-PACK-100').id, quantity: 3 }], form: { phone: '9000000906', name: 'Synthetic Pack', address: '12 Synthetic Lane', pincode: '411045', city: 'Pune', method: 'UPI' } } })).json();
  const id = r.next.split('/').pop();
  await p.request.post(`${SHOP}/api/pay/${id}`, { data: { result: 'pay' } });
  await call('PATCH', `/orders/${id}/status`, { token, body: { status: 'CONFIRMED' } });
  const pk = (await call('POST', '/packagings', { token, body: { orderId: id } })).data;
  const lot = (await ops('/batches')).find((x) => x.batchNumber === 'HP-2609');
  await call('PATCH', `/packagings/${pk.id}/status`, { token, body: { status: 'PACKED', lines: [{ productId: bySku('HAIR-PACK-100').id, batchId: lot.id, quantity: 3 }] } });
  const after = (await ops('/batches')).find((x) => x.batchNumber === 'HP-2609');
  assert.equal(Number(after.currentQuantity), Number(lot.currentQuantity) - 3);
  await go(p, '/p/hair-pack-powder?size=HAIR-PACK-100');
  assert.match(await p.getByTestId('stock-line').innerText(), /Only 5 left/);
  await go(p, `/order/${id}`);
  assert.equal(await p.locator('[aria-label="Order status"] li[data-done=true]').count(), 3);
});

// ---------- tokens ----------
await test('E18', 'Pages and bridge answers hold no OPS token; the order cookie is sealed', async () => {
  const p = await visitor();
  const seen = [];
  p.on('response', async (r) => { seen.push([r.url(), (await r.text().catch(() => '')) + JSON.stringify(await r.allHeaders().catch(() => ({})))]); });
  await addCard(p, '/shop?cat=bamboo', 'Natural Loofah');
  await go(p, '/checkout');
  await fillCheckout(p, { phone: '9000000911', name: 'Synthetic Token' });
  await payNow(p);
  await p.waitForURL('**/pay/*');
  await go(p, '/account');
  await p.waitForTimeout(500);
  const jwt = /eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/;
  for (const [u, t] of seen) { assert.ok(!jwt.test(t), `JWT in ${u}`); assert.ok(!/accessToken|refreshToken/.test(t) || /_next\/static/.test(u), `token field in ${u}`); }
  assert.ok(seen.length > 5);
  assert.ok(!jwt.test(await p.content()));
  assert.equal(await p.evaluate(() => document.cookie), '');
  assert.ok(!jwt.test(await p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))));
  const ck = (await p.context().cookies()).find((x) => x.name === 'bhini_orders');
  assert.ok(ck.httpOnly && ck.secure && ck.sameSite === 'Lax' && !jwt.test(ck.value));
  assert.equal((await p.context().cookies()).some((x) => x.name === 'bhini_staff'), false, 'no staff cookie any more');
  const hosts = new Set(seen.map(([u]) => new URL(u).host).filter(Boolean));
  assert.deepEqual([...hosts], [new URL(SHOP).host], 'the browser talks only to the shop');
});

const axeBad = async (p, where) => {
  await p.waitForTimeout(450); // let the entry animations end
  const r = await new AxeBuilder({ page: p }).analyze();
  return r.violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((v) => `${where} ${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} ${(n.any[0]?.message ?? n.failureSummary ?? '').slice(0, 110)}`).join(' | ')}`);
};

await test('E30', 'axe: checkout errors, payment, order, account and the contact dialog at 390, 834 and 1440', async () => {
  const bad = [];
  let runs = 0;
  const look = async (p, where) => { runs++; bad.push(...(await axeBad(p, where))); };
  for (const w of [390, 834, 1440]) {
    const c = await visitor(w);
    await go(c, '/contact');
    await c.getByTestId('contact-button').click();
    await c.getByTestId('contact-dialog').waitFor();
    await look(c, `contact dialog@${w}`);
    await c.keyboard.press('Escape');
    await addCard(c, '/shop?cat=bamboo', 'Natural Loofah');
    await go(c, '/checkout');
    await payNow(c);
    await look(c, `checkout errors@${w}`);
    await fillCheckout(c, { phone: '9000000910', name: 'Synthetic Axe' });
    await payNow(c);
    await c.waitForURL('**/pay/*');
    await look(c, `demo pay@${w}`);
    await c.getByRole('button', { name: /^Fail/ }).click();
    await c.getByTestId('error').waitFor();
    await look(c, `demo fail@${w}`);
    await c.getByRole('button', { name: /^Pay ₹65/ }).click();
    await c.waitForURL('**/order/*');
    await look(c, `order@${w}`);
    await go(c, '/account');
    await look(c, `account with orders@${w}`);
  }
  assert.deepEqual(bad, []);
  return `${runs} screens`;
});

await test('E21', 'Bridge guards: other sites, bad bodies, limits and headers', async () => {
  const p = await visitor();
  const post = (path, data, headers = {}) => p.request.post(SHOP + path, { data, headers });
  assert.equal((await post('/api/checkout', {}, { Origin: 'https://evil.example' })).status(), 403);
  assert.equal((await post('/api/checkout', 'nope', { 'Content-Type': 'application/json' })).status(), 400);
  assert.equal((await post('/api/checkout', { bag: [{ productId: "x' OR 1=1", quantity: 1 }] })).status(), 400);
  assert.equal((await post('/api/track', { phone: '9000000901', number: '%%%%%%%%' })).status(), 404);
  assert.equal((await post('/api/checkout', { x: 'y'.repeat(30000) })).status(), 413);
  let last;
  for (let i = 0; i < 12; i++) last = await post('/api/track', { phone: '9000000999', number: 'BN-0000' }, { 'X-Forwarded-For': '10.21.0.9' });
  assert.equal(last.status(), 429);
  const h = (await p.request.get(`${SHOP}/`)).headers();
  assert.match(h['content-security-policy'], /default-src 'self'.*frame-ancestors 'none'/);
  assert.equal(h['x-content-type-options'], 'nosniff');
  assert.equal(h['x-powered-by'], undefined);
  const html = await (await p.request.get(`${SHOP}/`)).text();
  assert.ok(!/localhost:41\d\d|SHOP_OPS|website@demo/.test(html), 'no OPS address or account in the page');
  const sm = await (await p.request.get(`${SHOP}/sitemap.xml`)).text();
  assert.ok(sm.includes('/p/hair-oil') && sm.includes('/shop?cat=soaps'));
  assert.ok((await (await p.request.get(`${SHOP}/robots.txt`)).text()).includes('Disallow: /checkout'));
  const m = await (await p.request.get(`${SHOP}/manifest.webmanifest`)).json();
  assert.deepEqual([m.name, m.theme_color, m.background_color, m.display], ['Bhini Naturals', '#4E5E3E', '#F6F1E7', 'standalone']);
  assert.equal((await p.request.get(`${SHOP}/og.png`)).status(), 200);
  assert.equal((await p.request.get(`${SHOP}/policies/nothing`)).status(), 404);
});

const PAGES = ['/', '/shop', '/shop?cat=soaps&stock=1', '/shop?q=zzzz', '/p/hair-oil', '/p/minty-salt-bar', '/checkout', '/account', '/policies/shipping', '/policies/privacy', '/policies/terms', '/policies/refund', '/policies/faqs', '/policies/testimonials', '/about', '/contact', '/nothing-here'];
const withBag = async (p) => { await addCard(p, '/shop?cat=soaps', 'Haldi Chandan'); await addCard(p, '/shop?cat=hair-care', 'Conditioner Bar'); };

await test('E22', 'Responsive: no sideways scroll at 320–1440; tiers switch at 600/601 and 1024/1025; bars sit right', async () => {
  for (const w of [320, 390, 834, 1440]) {
    const p = await visitor(w);
    await withBag(p);
    for (const path of PAGES) {
      await go(p, path);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 0, `${path} at ${w}: ${over}px sideways`);
    }
    await p.context().close();
  }
  const cols = (p) => p.locator('.bx-grid').first().evaluate((g) => getComputedStyle(g).gridTemplateColumns.split(' ').length);
  const seen = {};
  for (const w of [600, 601, 1024, 1025]) {
    const p = await visitor(w, { isMobile: false });
    await withBag(p);
    await go(p, '/');
    seen[w] = [await cols(p), await p.locator('.bx-tabbar').isVisible(), await p.locator('nav[aria-label=Main]').isVisible(), await p.getByTestId('bag-bar').isVisible()];
    if (w <= 1024) {
      const bar = await p.getByTestId('bag-bar').boundingBox();
      const tab = await p.locator('.bx-tabbar').boundingBox();
      assert.ok(bar.y + bar.height <= tab.y + 1, `bag bar above the tab bar at ${w}`);
      assert.ok(Math.abs(tab.y + tab.height - 900) <= 1, 'tab bar at the bottom');
    }
    await go(p, '/shop');
    seen[w].push(await p.locator('.bx-filters').isVisible(), await p.getByRole('button', { name: /^Filter · / }).isVisible());
    await p.context().close();
  }
  assert.deepEqual(seen, {
    600: [2, true, false, true, false, true],
    601: [3, true, false, true, true, false],
    1024: [3, true, false, true, true, false],
    1025: [4, false, true, false, true, false],
  });
});

await test('E23', 'Installed app: no promo strip, no footer, tab bar always; safe areas respected', async () => {
  const p = await visitor(390);
  // Chrome cannot switch display-mode in a normal tab, so the installed-app rules are applied as if it matched.
  await p.route('**/*.css', async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace(/\(display-mode:\s*standalone\)/g, 'all') }); });
  await withBag(p);
  await go(p, '/');
  assert.equal(await p.getByTestId('promo').isVisible(), false);
  assert.equal(await p.locator('footer').isVisible(), false);
  assert.equal(await p.locator('.bx-tabbar').isVisible(), true);
  await p.screenshot({ path: `${SHOTS}/installed-home-390.png` });
  for (const [path, name] of [['/shop', 'shop'], ['/p/hair-oil', 'product'], ['/checkout', 'checkout'], ['/account', 'account']]) {
    await go(p, path);
    assert.equal(await p.locator('.bx-tabbar').isVisible(), true, `${path} has the tab bar`);
    const bar = await p.locator('.bx-sticky-bar').boundingBox().catch(() => null);
    if (bar) { const tab = await p.locator('.bx-tabbar').boundingBox(); assert.ok(bar.y + bar.height <= tab.y + 2, `${path}: the sticky button is above the tabs (${bar.y + bar.height} vs ${tab.y})`); }
    await p.screenshot({ path: `${SHOTS}/installed-${name}-390.png` });
  }
  const css = await p.evaluate(() => [...document.styleSheets].flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join('\n'));
  for (const sel of ['.bx-tabbar', '.bx-sticky-bar', '.bl-bottom']) assert.ok(new RegExp(`${sel.replace('.', '\\.')}\\s*{[^}]*safe-area-inset-bottom`).test(css), `${sel} respects the home bar`);
});

await test('E24', 'axe: no serious or critical issue on any page, at 390, 834 and 1440', async () => {
  const bad = [];
  let runs = 0;
  for (const w of [390, 834, 1440]) {
    const p = await visitor(w);
    await withBag(p);
    for (const path of PAGES) {
      await go(p, path);
      runs++;
      bad.push(...(await axeBad(p, `${path}@${w}`)));
    }
    await p.context().close();
  }
  assert.deepEqual(bad, []);
  return `${runs} pages`;
});

await test('E25', 'Keyboard only: search, add to bag, check out and pay', async () => {
  const p = await visitor();
  await go(p, '/shop?cat=bamboo');
  const tabTo = async (match, max = 90) => {
    for (let i = 0; i < max; i++) {
      await p.keyboard.press('Tab');
      const t = await p.evaluate(() => { const e = document.activeElement; return `${e.getAttribute('aria-label') ?? ''}|${e.textContent.trim().slice(0, 60)}|${e.name ?? ''}|${e.id}`; });
      if (match.test(t)) {
        const ring = await p.evaluate(() => { const e = document.activeElement; const f = e.closest('.bx-field'); const s = getComputedStyle(f ?? e); return `${s.outlineStyle} ${s.outlineColor}`; });
        assert.match(ring, /solid rgb\(78, 94, 62\)|solid rgb\(255, 255, 255\)/, `focus ring on ${t}: ${ring}`);
        return;
      }
    }
    throw new Error(`Tab never reached ${match}`);
  };
  await tabTo(/^Add Bamboo Toothbrush/);
  await p.keyboard.press('Enter');
  await go(p, '/checkout');
  await p.getByTestId('summary').waitFor();
  await tabTo(/\|phone\|/);
  await p.keyboard.type('9000000908');
  await tabTo(/\|name\|/);
  await p.keyboard.type('Synthetic Keys');
  await tabTo(/\|address\|/);
  await p.keyboard.type('12 Synthetic Lane');
  await tabTo(/\|pincode\|/);
  await p.keyboard.type('411045');
  await tabTo(/\|method\|/);
  await p.keyboard.press('ArrowDown');
  await tabTo(/Pay ₹70 with Card/);
  await p.keyboard.press('Enter');
  await p.waitForURL('**/pay/*');
  await tabTo(/^\|Pay ₹70 \(demo\)/);
  await p.keyboard.press('Enter');
  await p.waitForURL('**/order/*');
  assert.equal(await p.getByTestId('pay-status').innerText(), '✓ Paid');
  // skip link
  await go(p, '/');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Skip to content');
});

await test('E26', 'Reduced motion switches the animations off; touch screens get no hover lift; 44 px targets', async () => {
  const p = await visitor(390, { reducedMotion: 'reduce' });
  await withBag(p);
  await go(p, '/');
  const moving = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
  assert.equal(moving, 0);
  await p.context().close();
  const q = await visitor(390);
  await withBag(q);
  const small = [];
  for (const path of ['/', '/shop', '/p/hair-oil', '/checkout', '/account']) {
    await go(q, path);
    small.push(...(await q.evaluate((path) => {
      const out = [];
      for (const e of document.querySelectorAll('button, a[href], select, input:not(.bx-sr):not([type=checkbox]):not([type=radio])')) {
        const r = e.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden' || e.closest('dialog:not([open])') || e.classList.contains('bx-skip')) continue;
        if (e.matches('h3 a, p a, p button, span > a')) continue; // inline links in a sentence, and a card's second link
        const a = getComputedStyle(e, '::after');
        const hit = a.content !== 'none' && a.position === 'absolute' ? Math.max(r.height, parseFloat(a.height) || 0) : r.height;
        const box = e.closest('.bx-field')?.getBoundingClientRect().height ?? hit;
        if (Math.max(hit, box) < 43.5) out.push(`${path} ${e.tagName} "${(e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 30)}" ${Math.round(hit)}px`);
      }
      return out;
    }, path)));
  }
  assert.deepEqual(small, []);
});

await test('E27', 'Phone keyboard open: the field and the main button stay visible', async () => {
  const p = await visitor(390);
  await withBag(p);
  await go(p, '/checkout');
  await p.setViewportSize({ width: 390, height: 430 }); // the keyboard takes the rest (interactive-widget=resizes-content)
  for (const f of ['Mobile number', 'Pincode', 'City']) {
    await p.getByLabel(f).focus();
    await p.getByLabel(f).scrollIntoViewIfNeeded();
    const box = await p.getByLabel(f).boundingBox();
    const bar = await p.getByTestId('pay-bar').boundingBox();
    assert.ok(bar.y + bar.height <= 431, 'button visible');
    assert.ok(box.y >= 0 && box.y + box.height <= bar.y + 2, `${f} is not behind the button (${box.y + box.height} vs ${bar.y})`);
  }
});

await test('E28', 'Payment provider "none": the order is placed UNPAID and the page says so', async () => {
  await stop('shop');
  process.env.DEMO_PAYMENT = 'none';
  await start('shop');
  const p = await visitor();
  await addCard(p, '/shop?cat=bamboo', 'Natural Loofah');
  await go(p, '/checkout');
  await fillCheckout(p, { phone: '9000000909', name: 'Synthetic None' });
  await payNow(p);
  await p.waitForURL('**/order/*');
  await p.getByRole('heading', { name: 'Order received' }).waitFor();
  await p.getByText("We'll confirm payment with you before packing.").waitFor();
  assert.equal(await p.getByRole('link', { name: 'Pay now' }).count(), 0);
  assert.equal((await ops(`/orders/${orderIdOf(p)}`)).paymentStatus, 'UNPAID');
  const r = await p.request.post(`${SHOP}/api/pay/${orderIdOf(p)}`, { data: { result: 'pay' } });
  assert.deepEqual(await r.json(), { outcome: 'unpaid' });
  await p.screenshot({ path: `${SHOTS}/order-none-1440.png`, fullPage: true });
  delete process.env.DEMO_PAYMENT;
  await stop('shop');
  await start('shop');
});

await test('E29', 'OPS unreachable: a friendly page, never a raw error; it recovers by itself', async () => {
  const p = await visitor();
  await stop('api');
  await stop('shop');
  await start('shop'); // empty cache
  for (const path of ['/', '/shop', '/p/hair-oil']) {
    await go(p, path);
    assert.match(await p.getByTestId('restocking').innerText(), /We're restocking the shelves, try again in a minute/);
    assert.ok(!/ECONN|stack|Error:|undefined/.test(await p.locator('body').innerText()));
  }
  await p.screenshot({ path: `${SHOTS}/restocking-1440.png` });
  const r = await p.request.post(`${SHOP}/api/track`, { data: { phone: '9000000901', number: 'ABCDEF12' } });
  assert.equal(r.status(), 503);
  await start('api');
  await go(p, '/');
  await p.getByTestId('featured').waitFor();
  await sleep(200);
});

// ---------- TASK-19: Amrita's sketch ----------
await test('E31', 'Header: logo centred, search left, Login and bag right, menu Home · Shop · Our Story · Contact', async () => {
  const p = await visitor(1440);
  await go(p, '/');
  const logo = await p.locator('header .bx-hd-logo').boundingBox();
  assert.ok(Math.abs(logo.x + logo.width / 2 - 720) < 24, `logo centred (${Math.round(logo.x + logo.width / 2)})`);
  assert.equal(await p.locator('header svg[aria-label="Bhini Naturals"]').count(), 1, 'the official logo');
  const search = await p.getByRole('search').boundingBox();
  const bag = await p.getByTestId('bag-pill').boundingBox();
  const login = await p.getByTestId('login-link').boundingBox();
  assert.ok(search.x < 400 && bag.x > 1000 && login.x > 1000, 'search left; Login and bag right');
  assert.deepEqual(await p.getByRole('navigation', { name: 'Main' }).getByRole('link').allInnerTexts(), ['Home', 'Shop', 'Our Story', 'Contact']);
  assert.equal(await p.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' }).getAttribute('aria-current'), 'page');
  await p.getByTestId('login-link').click();
  await p.waitForURL('**/account');
  assert.equal(await p.getByText(/Staff sign in/).count(), 0, 'no staff sign-in on the website (TASK-21)');
  const q = await visitor(390);
  await go(q, '/about');
  assert.deepEqual((await q.locator('.bx-tabbar a').allInnerTexts()).map((t) => t.trim()), ['Home', 'Shop', 'Our Story', 'Contact']);
  assert.equal(await q.locator('.bx-tabbar a[aria-current=page]').innerText(), 'Our Story');
  assert.ok(await q.getByTestId('bag-pill').isVisible() && await q.getByTestId('login-link').isVisible(), 'bag and Login in the top bar on phones');
  const s = await q.getByRole('search').boundingBox();
  const l = await q.locator('header .bx-hd-logo').boundingBox();
  assert.ok(s.y > l.y + l.height - 2, 'search has its own row on phones');
});

await test('E32', 'Fixed dock: Reviews, Instagram, Facebook and Chat stay put, never overlap, and are not on checkout', async () => {
  const p = await visitor(1440);
  await go(p, '/');
  for (const k of ['instagram', 'facebook']) {
    const a = p.getByTestId('dock-social').getByTestId(`social-${k}`);
    assert.equal(await a.getAttribute('target'), '_blank');
    assert.match(await a.getAttribute('rel'), /noopener/);
  }
  assert.equal(await p.getByTestId('chat').getAttribute('href'), 'https://wa.me/919000000000');
  const before = await p.getByTestId('chat').boundingBox();
  await p.mouse.wheel(0, 2400);
  await p.waitForTimeout(400);
  assert.deepEqual(await p.getByTestId('chat').boundingBox(), before, 'Chat stays in place while scrolling');
  await p.getByTestId('reviews-tab').click();
  await p.getByTestId('reviews-panel').waitFor(); // TASK-23: the tab opens the Reviews panel
  await p.keyboard.press('Escape');
  // overlap: every width, bag shown and hidden
  const boxes = async (q) => q.evaluate(() => [...document.querySelectorAll('.bx-reviews, .bx-social a, .bx-chat, .bx-tabbar, .bx-bagbar, .bx-sticky-bar')].map((e) => { const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return st.display === 'none' || !r.width ? null : { k: e.className.split(' ')[0], r: [r.left, r.top, r.right, r.bottom] }; }).filter(Boolean));
  const hits = (list) => { const out = []; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const [a, b2] = [list[i], list[j]]; if (a.k !== b2.k && a.r[0] < b2.r[2] - 1 && b2.r[0] < a.r[2] - 1 && a.r[1] < b2.r[3] - 1 && b2.r[1] < a.r[3] - 1) out.push(`${a.k}×${b2.k}`); } return out; };
  let checked = 0;
  for (const w of [390, 834, 1440]) {
    const q = await visitor(w);
    for (const bag of [false, true]) {
      if (bag) await addCard(q, '/shop?cat=soaps', 'Haldi Chandan');
      for (const path of ['/', '/shop', '/p/hair-oil', '/about', '/contact', '/policies/faqs', '/account']) {
        await go(q, path);
        assert.deepEqual(hits(await boxes(q)), [], `${path} at ${w}${bag ? ' with a bag' : ''}`);
        checked++;
      }
    }
    for (const path of ['/checkout']) { await go(q, path); assert.equal(await q.getByTestId('dock').count(), 0, `no dock on ${path}`); }
    await q.context().close();
  }
  return `${checked} page views without overlap`;
});

await test('E33', 'Our Story, Contact, FAQs, Testimonials, Terms and Refund pages; footer quick links in the sketch order', async () => {
  const p = await visitor(1440);
  await go(p, '/about');
  await p.getByRole('heading', { level: 1, name: 'Our Story' }).waitFor();
  await p.getByTestId('founder').getByRole('heading', { level: 2 }).waitFor();
  await go(p, '/contact');
  assert.equal(await p.getByTestId('market-row').count(), 0, 'no market days on the website (TASK-21)');
  assert.match(await p.getByTestId('map-link').getAttribute('href'), /^https:\/\/maps\.example\.com/);
  await go(p, '/policies/faqs');
  const first = p.getByTestId('faqs').locator('details').first();
  await first.locator('summary').click();
  assert.equal(await first.getAttribute('open'), '');
  await go(p, '/policies/testimonials');
  // TASK-23: reviews come from OPS; the demo has synthetic ones only, never invented real quotes.
  const names = await p.getByTestId('testimonials').locator('figcaption b').allInnerTexts();
  assert.ok(names.length >= 3 && names.every((n) => n.startsWith('Synthetic ')), names.join());
  for (const [slug, title] of [['terms', 'Terms & Conditions'], ['refund', 'Refund Policy'], ['privacy', 'Privacy Policy'], ['shipping', 'Shipping & Returns']]) {
    await go(p, `/policies/${slug}`);
    await p.getByRole('heading', { level: 1, name: title }).waitFor();
  }
  const quick = (await p.getByRole('navigation', { name: 'Quick links' }).getByRole('link').allInnerTexts()).map((t) => t.replace(' ↗', ''));
  assert.deepEqual(quick, ['Track my order', 'Shipping & Returns', 'Privacy Policy', 'Terms & Conditions', 'Refund Policy', 'Testimonials', 'Review Us', 'FAQs']);
  assert.equal(await p.locator('footer svg[aria-label="Bhini Naturals"]').count(), 1, 'the logo in the footer (white on ink)');
  assert.equal(await p.locator('footer').getByText(/Staff sign in/).count(), 0);
  assert.equal(await p.locator('footer').getByTestId('contact-button').count(), 1);
  const sm = await (await p.request.get(`${SHOP}/sitemap.xml`)).text();
  assert.ok(sm.includes('/about') && sm.includes('/contact') && sm.includes('/policies/faqs'));
});

// ---------- TASK-21 WP-B ----------
const SHOP_ROUTES = [...PAGES.filter((x) => x !== '/nothing-here'), '/policies/returns', '/shop?cat=bamboo'];
await test('E34', 'No market words anywhere on the website: visible text and page source of every route', async () => {
  const p = await visitor(1440);
  await withBag(p);
  const words = /\b(farmers?'?|market|markets|stall|stalls|venue|venues)\b/i;
  const around = (t) => t.match(new RegExp(`.{0,40}${words.source}.{0,40}`, 'i'))?.[0];
  const bad = [];
  for (const path of SHOP_ROUTES) {
    await go(p, path);
    const text = await p.evaluate(() => document.body.innerText);
    if (words.test(text)) bad.push(`${path} text: ${around(text)}`);
    const html = (await p.content()).replace(/<script[\s\S]*?<\/script>/g, '');
    if (words.test(html)) bad.push(`${path} html: ${around(html)}`);
  }
  assert.deepEqual(bad, []);
  return `${SHOP_ROUTES.length} routes clean`;
});

await test('E35', 'Our Story: one page with the founders section; Home and footer link to it', async () => {
  const p = await visitor(1440);
  await go(p, '/');
  // TASK-23: the demo has two founders → "Meet the founders", /about#founders (#founder still works).
  assert.equal(await p.getByTestId('story-tile').getAttribute('href'), '/about#founders');
  assert.equal(await p.locator('footer').getByRole('link', { name: 'Meet the founders →' }).getAttribute('href'), '/about#founders');
  await p.getByTestId('story-tile').click();
  await p.waitForURL('**/about#founders');
  await p.waitForTimeout(300);
  const top = await p.getByTestId('founder').evaluate((e) => e.getBoundingClientRect().top);
  assert.ok(top < 200, `the founder section is in view (${Math.round(top)})`);
  for (const t of ['Synthetic Founder A', 'Synthetic Founder B', 'Founder (demo)', 'Demo quote: small batches']) await p.getByText(t, { exact: false }).first().waitFor();
  assert.equal(await p.getByRole('img', { name: 'Portrait of Synthetic Founder A' }).count(), 1);
  assert.equal(await p.locator('input[type=email]').count(), 0, 'no subscription form');
});

await test('E36', 'Contact dialog: opens from the footer, copies, Map link, Esc and backdrop close, bottom sheet on phones', async () => {
  for (const w of [390, 1440]) {
    const p = await visitor(w);
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: SHOP });
    await go(p, '/');
    const btn = p.locator('footer').getByTestId('contact-button');
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    const d = p.getByTestId('contact-dialog');
    await d.waitFor();
    await p.waitForTimeout(350);
    assert.equal(await d.evaluate((e) => e.open), true);
    assert.equal(await d.getAttribute('aria-labelledby'), 'contact-dialog-h');
    assert.match(await p.getByTestId('contact-email').innerText(), /\[From Bhini: email\]/);
    assert.match(await p.getByTestId('contact-phone').innerText(), /\[From Bhini: phone\]/);
    assert.equal(await d.getByRole('link', { name: 'Map: address' }).getAttribute('href'), 'https://maps.example.com/?q=Bhini+Naturals+Pune');
    assert.equal(await d.locator('a[href^="mailto:"], a[href^="tel:"]').count(), 0, 'no mailto:/tel: on placeholders');
    await d.getByRole('button', { name: 'Copy address' }).click();
    await d.getByRole('status').filter({ hasText: 'Address copied' }).waitFor();
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '[From Bhini: address]');
    const box = await d.boundingBox();
    const vh = p.viewportSize().height;
    if (w === 390) assert.ok(Math.abs(box.y + box.height - vh) < 2 && box.width >= 388, `bottom sheet on phones (${JSON.stringify(box)})`);
    else assert.ok(box.y > 20 && box.y + box.height < vh - 20, `centred dialog on desktop (${JSON.stringify(box)})`);
    await p.keyboard.press('Escape');
    assert.equal(await d.evaluate((e) => e.open), false);
    assert.equal(await p.evaluate(() => document.activeElement?.dataset.testid), 'contact-button', 'focus returns to the button');
    await btn.click();
    await p.waitForTimeout(350);
    await p.mouse.click(5, 5);
    assert.equal(await d.evaluate((e) => e.open), false, 'backdrop click closes');
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
});

// ---------- TASK-23: website content from OPS ----------
const site = async () => (await call('GET', '/website', { token: owner })).data;
const opsPut = (path, body) => call('PUT', path, { token: owner, body });
const opsPatch = (path, body) => call('PATCH', path, { token: owner, body });
const settle = () => sleep(1600); // the shop keeps content SHOP_CONTENT_TTL_MS (1 s in this run)

await test('E38', 'Content edits in OPS show on the website; empty links are hidden (dock, footer, contact dialog, quick links)', async () => {
  const before = await site();
  try {
    await opsPut('/website/band', { speed: 'fast', messages: [{ text: 'Synthetic band message one', visible: true }, { text: 'Synthetic hidden message', visible: false }] });
    await opsPut('/website/social', { instagram: '', facebook: 'https://facebook.com/example', googleReviews: '', youtube: '@synthetic' });
    await opsPut('/website/brand', { ...before.brand, phone: '', whatsapp: '', email: 'hello@example.com' });
    await settle();
    const p = await visitor(1440);
    await go(p, '/');
    const band = p.getByTestId('promo');
    assert.equal(await band.getAttribute('data-speed'), 'fast');
    assert.equal(await band.locator('.bx-marquee').evaluate((e) => getComputedStyle(e).animationDuration), '18s');
    assert.match(await band.innerText(), /Synthetic band message one/);
    assert.ok(!(await band.innerText()).includes('Synthetic hidden message'), 'a hidden message is not shown');
    assert.equal(await p.getByTestId('dock-social').getByTestId('social-instagram').count(), 0, 'empty Instagram hidden');
    assert.equal(await p.getByTestId('dock-social').getByTestId('social-facebook').count(), 1);
    assert.equal(await p.getByTestId('chat').count(), 0, 'no WhatsApp number → no Chat');
    assert.equal(await p.locator('footer').getByTestId('social-youtube').getAttribute('href'), 'https://youtube.com/@synthetic');
    const quick = await p.getByRole('navigation', { name: 'Quick links' }).getByRole('link').allInnerTexts();
    assert.ok(!quick.some((q) => q.includes('Review Us')), 'no Google link → no Review Us');
    await p.locator('footer').getByTestId('contact-button').click();
    const d = p.getByTestId('contact-dialog');
    await d.waitFor();
    assert.equal(await p.getByTestId('contact-phone').count(), 0, 'empty phone row hidden');
    assert.equal(await d.locator('a[href="mailto:hello@example.com"]').count(), 1, 'a real email gets a mailto: link');
    await go(p, '/contact');
    assert.equal(await p.getByTestId('contact-phone').count(), 0);
  } finally {
    await opsPut('/website/band', before.band);
    await opsPut('/website/social', before.social);
    await opsPut('/website/brand', before.brand);
  }
});

await test('E39', 'Our Story: 1 founder alone, 3 founders side by side (stacked on phones), #founder and #founders, gallery from OPS through /media', async () => {
  const s = await site();
  const [a, b2] = s.people;
  const extra = [];
  try {
    const p = await visitor(1440);
    await go(p, '/about');
    assert.equal(await p.getByTestId('founder').getAttribute('data-count'), '2');
    await p.getByRole('heading', { level: 2, name: 'Meet the founders' }).waitFor();
    const imgs = p.getByTestId('gallery').locator('img');
    assert.equal(await imgs.count(), 3);
    for (const alt of await imgs.evaluateAll((l) => l.map((i) => i.alt))) assert.ok(alt.length > 5, 'every picture has alt text');
    assert.ok(await imgs.first().evaluate((i) => i.complete && i.naturalWidth > 0), 'the picture loads through /media');
    // one founder
    await opsPatch(`/website/founders/${b2.id}`, { name: b2.name, role: b2.role, bio: b2.bio, quote: b2.quote, photoId: b2.photoId, visible: false });
    await settle();
    await go(p, '/');
    await go(p, '/about#founder');
    assert.equal(await p.getByTestId('founder').getAttribute('data-count'), '1');
    await p.getByRole('heading', { level: 2, name: 'Meet the founder' }).waitFor();
    assert.equal(await p.locator('footer').getByRole('link', { name: 'Meet the founder →' }).getAttribute('href'), '/about#founder');
    // three founders
    await opsPatch(`/website/founders/${b2.id}`, { name: b2.name, role: b2.role, bio: b2.bio, quote: b2.quote, photoId: b2.photoId, visible: true });
    extra.push((await call('POST', '/website/founders', { token: owner, body: { name: 'Synthetic Founder C', role: 'Partner (demo)', bio: 'Synthetic bio for the third demo person.', quote: '', photoId: null, visible: true } })).data.data);
    await settle();
    await go(p, '/');
    await go(p, '/about#founders');
    const cards = p.getByTestId('founder-card');
    assert.equal(await cards.count(), 3);
    const tops = await cards.evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().top)));
    assert.ok(Math.max(...tops) - Math.min(...tops) < 4, `side by side on desktop (${tops})`);
    const q = await visitor(390);
    await go(q, '/about#founders');
    const ys = await q.getByTestId('founder-card').evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().top)));
    assert.ok(ys[0] < ys[1] && ys[1] < ys[2], `stacked on phones (${ys})`);
    await q.getByRole('img', { name: 'Photo of Synthetic Founder C, coming soon' }).waitFor();
    // media headers
    const id = s.pictures[0].mediaId;
    const r1 = await p.request.get(`${SHOP}/media/${id}`);
    assert.equal(r1.status(), 200);
    assert.match(r1.headers()['cache-control'], /max-age=31536000.*immutable/);
    assert.match(r1.headers()['content-type'], /^image\/png/);
    const r2 = await p.request.get(`${SHOP}/media/${id}`, { headers: { 'If-None-Match': r1.headers().etag } });
    assert.equal(r2.status(), 304);
    assert.equal((await p.request.get(`${SHOP}/media/not-a-picture`)).status(), 404);
    assert.equal((await p.request.get(`${SHOP}/media/00000000-0000-4000-8000-000000000000`)).status(), 404);
  } finally {
    for (const x of extra) if (x?.id) await call('DELETE', `/website/founders/${x.id}`, { token: owner, ok: false });
    await opsPatch(`/website/founders/${b2.id}`, { name: b2.name, role: b2.role, bio: b2.bio, quote: b2.quote, photoId: b2.photoId, visible: true });
    assert.ok(a);
  }
});

await test('E40', 'Reviews panel: from the Reviews tab, focus inside, Esc closes and focus returns; side panel on desktop, bottom sheet on phones', async () => {
  for (const w of [1440, 390]) {
    const p = await visitor(w);
    await go(p, '/shop');
    const tab = p.getByTestId('reviews-tab');
    await tab.click();
    const d = p.getByTestId('reviews-panel');
    await d.waitFor();
    await d.getByTestId('review').first().waitFor();
    await p.waitForTimeout(300);
    assert.equal(await d.evaluate((e) => e.open && e.contains(document.activeElement)), true, 'focus is inside the panel');
    assert.equal(await d.getAttribute('aria-labelledby'), 'reviews-panel-h');
    assert.match(await d.getByTestId('rating').innerText(), /out of 5\s*· 9 reviews/);
    assert.equal(await d.getByTestId('review').count(), 9);
    assert.equal(await d.getByTestId('write-review').getAttribute('href'), 'https://g.page/r/example/review');
    assert.equal(await d.getByTestId('write-review').getAttribute('target'), '_blank');
    for (let i = 0; i < 8; i++) await p.keyboard.press('Tab');
    assert.equal(await d.evaluate((e) => e.contains(document.activeElement)), true, 'Tab stays inside the panel');
    const box = await d.boundingBox();
    const vh = p.viewportSize().height;
    if (w === 390) assert.ok(Math.abs(box.y + box.height - vh) < 2 && box.width >= 388, `bottom sheet (${JSON.stringify(box)})`);
    else assert.ok(box.x < 2 && box.height >= vh - 2 && box.width <= 442, `side panel on the left (${JSON.stringify(box)})`);
    await p.keyboard.press('Escape');
    await d.waitFor({ state: 'detached', timeout: 2000 }); // Esc closes
    assert.equal(await p.evaluate(() => document.activeElement?.dataset.testid), 'reviews-tab', 'focus returns to the tab');
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
  const p = await visitor(1440);
  await go(p, '/?reviews=1');
  await p.getByTestId('reviews-panel').waitFor();
});

await test('E41', 'Home: What customers say and the workshop strip; product reviews with the average; stars say "N out of 5"; FAQs and policies from OPS', async () => {
  const p = await visitor(1440);
  await go(p, '/');
  const home = p.getByTestId('home-reviews');
  assert.equal(await home.getByTestId('review').count(), 4, 'four featured');
  for (const l of await home.getByRole('img').evaluateAll((x) => x.map((e) => e.getAttribute('aria-label')))) assert.match(l, /^[1-5](\.\d)? out of 5 stars$/);
  assert.equal(await p.getByTestId('home-workshop').locator('img').count(), 3);
  await go(p, '/p/hair-oil');
  const pdp = p.getByTestId('pdp-reviews');
  assert.match(await pdp.getByTestId('rating').innerText(), /4\.5 out of 5\s*· 2 reviews/);
  assert.equal(await pdp.getByTestId('review').count(), 2);
  const before = await site();
  try {
    await opsPut('/website/policies/refund', { title: 'Refund Policy', body: 'Synthetic refund text with **bold words**.\n\nSecond paragraph.', updatedOn: '2026-12-01' });
    await call('POST', '/website/faqs', { token: owner, body: { question: 'Synthetic question?', answer: 'Synthetic *answer*.', visible: true } });
    await settle();
    await go(p, '/policies/refund');
    assert.equal(await p.getByTestId('policy-body').locator('strong').innerText(), 'bold words');
    assert.equal(await p.getByTestId('policy-body').locator('p').count(), 2);
    assert.match(await p.getByTestId('updated-on').innerText(), /Last updated 01-12-2026/);
    await go(p, '/policies/faqs');
    await p.getByTestId('faqs').getByText('Synthetic question?').waitFor();
  } finally {
    await opsPut('/website/policies/refund', before.policies.refund);
    for (const f of (await site()).faqs) if (f.question === 'Synthetic question?') await call('DELETE', `/website/faqs/${f.id}`, { token: owner });
  }
});

await test('E43', 'axe: Our Story with founders and gallery, Home strips, the Reviews panel and a policy at 390 and 1440', async () => {
  const bad = [];
  for (const w of [390, 1440]) {
    const p = await visitor(w);
    for (const path of ['/about', '/', '/policies/refund', '/policies/testimonials', '/p/hair-oil']) { await go(p, path); bad.push(...(await axeBad(p, `${path}@${w}`))); }
    await p.getByTestId('reviews-tab').click();
    await p.getByTestId('reviews-panel').getByTestId('review').first().waitFor();
    bad.push(...(await axeBad(p, `reviews panel@${w}`)));
    await p.context().close();
  }
  assert.deepEqual(bad, []);
});

await test('E37', 'Billing is gone from the website: /staff goes to the OPS sign-in, the staff API is 404', async () => {
  const p = await visitor();
  const opsWeb = (process.env.SHOP_OPS_WEB_URL ?? '').replace(/\/+$/, '');
  for (const path of ['/staff', '/staff/login', '/staff/anything']) {
    const r = await p.request.get(SHOP + path, { maxRedirects: 0 });
    assert.equal(r.status(), 307, path);
    const to = r.headers().location;
    // The shop server's SHOP_OPS_WEB_URL decides: the OPS sign-in when set, home when not.
    if (opsWeb) assert.equal(to, `${opsWeb}/login`, path);
    else assert.ok(to === `${SHOP}/` || /^https?:\/\/[^/]+\/login$/.test(to), `${path} → ${to}`);
  }
  for (const path of ['/api/staff/login', '/api/staff/logout', '/api/staff/market', '/api/staff/market/x/walk-in']) {
    assert.equal((await p.request.post(SHOP + path, { data: {} })).status(), 404, path);
  }
  assert.ok(!(await (await p.request.get(`${SHOP}/robots.txt`)).text()).includes('/staff'));
});

await test('E52', 'Green band: directly above the hero, at least 44 px, white on dark green; scrolls without a seam; stops for the mouse, the keyboard and the pause button', async () => {
  const notes = [];
  for (const w of [390, 834, 1440]) {
    const p = await visitor(w);
    await go(p, '/');
    const m = await p.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const band = document.querySelector('[data-testid=promo]'), track = band.querySelector('.bx-marquee');
      const s = getComputedStyle(band);
      const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((n) => { const x = n / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const [a, b] = [lum(s.color), lum(s.backgroundColor)].sort((x, y) => y - x);
      // One round: how far the track moves, against where the same message comes again.
      const anim = track.getAnimations()[0], sets = [...track.children];
      anim.pause(); anim.currentTime = 0; const x0 = sets[0].getBoundingClientRect().left;
      const ms = anim.effect.getComputedTiming().duration; anim.currentTime = ms - 0.001; const moved = x0 - sets[0].getBoundingClientRect().left;
      const end = track.getBoundingClientRect().right; anim.play();
      const width = sets[1].offsetLeft - sets[0].offsetLeft;
      return { h: band.offsetHeight, top: box('[data-testid=promo]').top, bottom: box('[data-testid=promo]').bottom, header: box('header').bottom, hero: box('.bx-bento').top, contrast: (a + 0.05) / (b + 0.05), moved, off: Math.abs(moved / width - Math.round(moved / width)) * width, end, view: innerWidth, ms, font: s.fontFamily };
    });
    assert.ok(m.h >= 44, `${m.h} px high`);
    assert.ok(m.top >= m.header - 1 && m.bottom <= m.hero, `between menu and hero at ${w}: ${JSON.stringify(m)}`);
    assert.ok(m.contrast >= 4.5, `contrast ${m.contrast}`);
    assert.ok(m.moved > 500 && m.off < 0.6, `seam of ${m.off} px at ${w}`);
    assert.ok(m.end >= Math.max(m.view, 2560), `no gap at the end of a round, also on a wide screen (${m.end})`);
    assert.equal(m.ms, 30_000);
    assert.match(m.font, /^["']?Merriweather Sans/);
    notes.push(`${w}: ${m.h} px, contrast ${m.contrast.toFixed(1)}, seam ${m.off.toFixed(2)} px`);
    if (w !== 1440) continue;
    await go(p, '/'); // the script above took the animation over
    const x = () => p.getByTestId('promo-track').evaluate((e) => e.getBoundingClientRect().left);
    const moves = async () => { const a = await x(); await p.waitForTimeout(350); return Math.abs((await x()) - a) > 5; };
    assert.equal(await moves(), true, 'it scrolls');
    await p.getByTestId('promo').hover({ position: { x: 300, y: 20 } });
    assert.equal(await moves(), false, 'stops under the mouse');
    await p.mouse.move(700, 600);
    assert.equal(await moves(), true, 'goes on after the mouse');
    const btn = p.getByTestId('promo-pause');
    for (let i = 0; i < 30 && !(await btn.evaluate((e) => e === document.activeElement)); i++) await p.keyboard.press('Tab');
    assert.equal(await moves(), false, 'stops when the keyboard is in it');
    await p.keyboard.press('Enter');
    assert.equal(await btn.getAttribute('aria-label'), 'Play the announcements');
    await p.keyboard.press('Enter');
    assert.equal(await moves(), true, 'Play works while the button still has the focus');
    await btn.click();
    await p.mouse.move(700, 600);
    assert.equal(await moves(), false, 'stays paused');
  }
  return notes.join('; ');
});

await test('E53', 'Green band with reduced motion: nothing scrolls, one whole message at a time, every 4 s; all messages for screen readers', async () => {
  const p = await visitor(390, { reducedMotion: 'reduce' });
  await go(p, '/');
  assert.equal(await p.getByTestId('promo-track').isVisible(), false);
  const list = await p.getByTestId('promo').locator('li').allInnerTexts();
  const one = p.getByTestId('promo-one');
  const seen = new Set();
  for (const t0 = Date.now(); seen.size < list.length && Date.now() - t0 < list.length * 4000 + 1500; await p.waitForTimeout(200)) seen.add(await one.innerText());
  assert.deepEqual([...seen].sort(), [...list].sort());
  assert.ok(await one.evaluate((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.parentElement.clientHeight), 'not cut');
  return `${seen.size} messages`;
});

const carAt = (p, id = 'our-products') => p.getByTestId(`${id}-row`).evaluate((e) => Math.round(e.scrollLeft / (e.children[1].offsetLeft - e.children[0].offsetLeft)));
await test('E54', 'Carousel on Home: live products under the hero, 1.2 / 2.5 / 4 cards, moves by itself, stops for mouse, keyboard, pause button and a hidden tab', async () => {
  for (const [w, n] of [[390, 1.2], [834, 2.5], [1440, 4]]) {
    const p = await visitor(w);
    await go(p, '/');
    const car = p.getByTestId('our-products');
    const m = await car.evaluate((e) => { const row = e.querySelector('.bx-car-row'), s = [...row.children], gap = s[1].offsetLeft - s[0].offsetLeft - s[0].offsetWidth; return { n: (row.clientWidth + gap) / (s[0].offsetWidth + gap), top: e.getBoundingClientRect().top, hero: document.querySelector('.bx-bento').getBoundingClientRect().bottom, heights: new Set(s.map((x) => x.firstElementChild.offsetHeight)).size, labels: s.map((x) => x.getAttribute('aria-label')) }; });
    assert.ok(Math.abs(m.n - n) < 0.15, `${m.n.toFixed(2)} cards at ${w}`);
    assert.ok(m.top >= m.hero && m.top - m.hero < 80, 'directly below the hero');
    assert.equal(m.heights, 1, 'one card height');
    assert.equal(m.labels[2], `3 of ${m.labels.length}`);
    assert.equal(m.labels.length, new Set(products.filter((x) => Number(x.sellingPrice) > 0).map((x) => x.productName)).size);
    assert.equal(await car.locator('.bx-car-arrow').first().isVisible(), w > 600);
    if (w !== 1440) { await p.context().close(); continue; }
    for (const x of await car.locator('[data-testid^=slide-]').all()) {
      const [name, price] = [await x.locator('h3').textContent(), Number((await x.locator('b').last().textContent()).replace(/[^\d.]/g, ''))];
      assert.ok(products.some((q) => q.productName === name && Number(q.sellingPrice) === price), `${name} ₹${price} is an OPS price`);
    }
    await p.waitForFunction(() => document.querySelector('[data-testid=our-products-row]').scrollLeft > 100, null, { timeout: 6500 });
    await p.waitForTimeout(700);
    assert.equal(await carAt(p), 1, 'one card at a time');
    const run = () => car.getAttribute('data-running');
    await car.locator('h2').hover();
    assert.equal(await run(), 'false', 'mouse');
    await p.waitForTimeout(5000);
    assert.equal(await carAt(p), 1, 'stands still under the mouse');
    await p.mouse.move(5, 5);
    assert.equal(await run(), 'true');
    await p.getByTestId('cat-soaps').focus();
    await p.keyboard.press('Shift+Tab');
    await p.keyboard.press('Shift+Tab');
    assert.equal(await car.evaluate((e) => e.contains(document.activeElement)), true);
    assert.equal(await run(), 'false', 'keyboard');
    await p.evaluate(() => document.activeElement.blur());
    assert.equal(await run(), 'true');
    await p.getByTestId('our-products-pause').click();
    await p.mouse.move(5, 5);
    assert.equal(await run(), 'false', 'paused');
    await car.getByRole('button', { name: 'Our products: next products' }).click();
    await car.getByRole('button', { name: 'Our products: next products' }).click();
    await p.waitForTimeout(900);
    assert.equal(await carAt(p), 3, 'two quick taps are two cards');
    await car.locator('.bx-car-dot').last().click();
    await p.waitForTimeout(1200);
    assert.ok(await p.getByTestId('our-products-row').evaluate((e) => e.scrollLeft >= e.scrollWidth - e.clientWidth - 4), 'the last dot is the end');
    await car.getByRole('button', { name: 'Our products: next products' }).click();
    await p.waitForTimeout(1200);
    assert.equal(await carAt(p), 0, 'after the last comes the first');
    await p.getByTestId('our-products-pause').click();
    await p.mouse.move(5, 5);
    await p.evaluate(() => Object.defineProperty(document, 'hidden', { get: () => true }));
    await p.waitForTimeout(5000);
    assert.equal(await carAt(p), 0, 'waits while the tab is hidden');
    await p.context().close();
  }
});

await test('E55', 'Carousel on the phone: swipe, add to bag in one tap, sold out cannot be added; no layout shift', async () => {
  const p = await visitor(390);
  await p.addInitScript(() => { window.shift = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.shift += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
  await go(p, '/');
  const row = p.getByTestId('our-products-row');
  await row.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const box = await row.boundingBox();
  const was = await carAt(p);
  await swipeLeft(p, Math.round(box.y + 90));
  assert.equal(await carAt(p), was + 1, 'a swipe moves it one card');
  assert.equal(await p.getByTestId('our-products').getAttribute('data-running'), 'false', 'a finger stops it');
  const sold = row.getByRole('button', { name: /^Sold out: / });
  assert.ok((await sold.count()) >= 1);
  for (const x of await sold.all()) assert.equal(await x.isDisabled(), true);
  const name = await row.locator('[data-testid^=slide-]').nth(await carAt(p)).locator('h3').innerText();
  await row.getByRole('button', { name: new RegExp(`^Add to bag: ${name}`) }).tap();
  await p.waitForTimeout(300);
  assert.deepEqual(Object.values(await p.evaluate(() => JSON.parse(localStorage.getItem('bhini.bag')))), [1]);
  assert.match(await p.getByTestId('bag-live').innerText(), new RegExp(`${name}, 1 in bag`));
  assert.ok((await p.evaluate(() => window.shift)) < 0.02, `layout shift ${await p.evaluate(() => window.shift)}`);
});

await test('E56', 'Carousel with reduced motion: never by itself, no pause button, arrows still work', async () => {
  const p = await visitor(1440, { reducedMotion: 'reduce' });
  await go(p, '/');
  await p.waitForTimeout(5000);
  assert.equal(await carAt(p), 0);
  assert.equal(await p.getByTestId('our-products-pause').count(), 0);
  await p.getByRole('button', { name: 'Our products: next products' }).click();
  await p.waitForTimeout(200);
  assert.equal(await carAt(p), 1);
});

await test('E57', 'You may also like: same category first, never the product itself, View opens it', async () => {
  const p = await visitor(1440);
  await go(p, '/p/haldi-chandan');
  const car = p.getByTestId('you-may-like');
  const names = await car.locator('h3').allTextContents();
  assert.ok(!names.includes('Haldi Chandan'));
  const cat = (n) => products.find((x) => x.productName === n).category;
  assert.equal(cat(names[0]), 'Soaps');
  assert.ok(names.length <= 10);
  await car.getByRole('link', { name: `View ${names[0]}` }).click();
  await p.waitForURL((u) => u.pathname.startsWith('/p/') && !u.pathname.includes('haldi'));
  assert.equal(await p.locator('h1').innerText(), names[0]);
  // Leaving the page must not break the row that is still being measured.
  await p.getByRole('button', { name: 'Search' }).first().click();
  await p.waitForURL('**/shop**');
  await p.waitForTimeout(500);
  assert.deepEqual(p.errors, []);
});

await test('E58', 'Home has the featured reviews and opens the panel; with none featured the three placeholders stay (D138)', async () => {
  const p = await visitor(390);
  await go(p, '/');
  const s = p.getByTestId('home-reviews');
  assert.equal(await s.getByTestId('review').count(), 4);
  await s.getByRole('button', { name: 'Read all reviews' }).click();
  await p.getByTestId('reviews-panel').getByTestId('review').first().waitFor();
  const list = (await site()).reviews.filter((r) => r.featured);
  const save = (r, featured) => opsPatch(`/website/reviews/${r.id}`, { name: r.name, productId: r.productId, stars: r.stars, text: r.text, reviewedOn: r.reviewedOn.slice(0, 10), source: r.source, visible: r.visible, featured });
  try {
    for (const r of list) await save(r, false);
    await settle();
    await go(p, '/');
    assert.equal(await s.locator('figure').count(), 3);
    assert.match(await s.innerText(), /From Bhini|Sample text/);
    assert.equal(await s.getByRole('link', { name: 'All reviews →' }).getAttribute('href'), '/policies/testimonials');
  } finally {
    for (const r of list) await save(r, true);
    await settle();
  }
});

await test('E51', 'No market data reaches the website: pages with their scripts, every answer to the browser, sitemap, robots, own API (TASK-27)', async () => {
  const post = async (path, body) => (await call('POST', path, { token: owner, body })).data;
  const day = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10);
  const m = await post('/farmer-market/market-days', { marketDate: day, pickupPoints: [{ name: 'Zzpickup51', car: 'Zzcar51' }] });
  const product = products.find((x) => x.sku === 'SOAP-HALDI');
  await call('PUT', `/farmer-market/market-days/${m.id}/products`, { token: owner, body: { items: [{ productId: product.id, cap: 7 }] } });
  const order = await post(`/farmer-market/market-days/${m.id}/pre-orders`, { customerName: 'Zzcustomer51', customerPhone: '9000005151', items: [{ productId: product.id, quantity: 1 }], note: 'Zznote51' });
  const secret = [m.id, order.id, 'Zzpickup51', 'Zzcar51', 'Zzcustomer51', '9000005151', 'Zznote51'];
  // Names of market fields in the OPS API: none may be in anything the website sends.
  const fields = /"?\\?"(marketDay\w*|marketStock\w*|marketProduct\w*|marketPrice\w*|pickupPoint\w*|preOrder\w*|routeId|venue|reserved)\\?"?\s*:/i;
  const bad = [];
  let answers = 0;
  const look = (where, text) => {
    answers++;
    for (const x of secret) if (text.includes(x)) bad.push(`${where}: ${x}`);
    const f = fields.exec(text);
    if (f) bad.push(`${where}: field ${f[1]}`);
  };
  const p = await visitor(1440);
  const reads = [];
  p.on('response', (r) => {
    if (!r.url().startsWith(SHOP) || /\/_next\/static|\.(png|jpe?g|webp|avif|svg|ico|woff2?)/.test(r.url())) return;
    reads.push(r.text().then((t) => look(r.url().slice(SHOP.length), t), () => {}));
  });
  await withBag(p);
  for (const path of SHOP_ROUTES) await go(p, path);
  for (const path of ['/sitemap.xml', '/robots.txt', '/api/bag', '/api/track?order=1&phone=9000005151']) look(path, await (await p.request.get(SHOP + path)).text());
  look('/api/bag (post)', await (await p.request.post(`${SHOP}/api/bag`, { data: { items: [{ sku: 'SOAP-HALDI', qty: 1 }] } })).text());
  await Promise.all(reads);
  await call('POST', `/farmer-market/pre-orders/${order.id}/cancel`, { token: owner, body: {} });
  assert.deepEqual([...new Set(bad)], []);
  assert.ok(answers > SHOP_ROUTES.length, `${answers} answers read`);
  return `${answers} answers clean`;
});

await test('E50', 'One font everywhere: the built CSS has no old font; pages, sheets and dialogs are Merriweather Sans, nothing cut', async () => {
  const dir = fileURLToPath(new URL('../.next/static', import.meta.url));
  const css = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.css'));
  assert.ok(css.length, 'the build has CSS');
  for (const f of css) assert.doesNotMatch(readFileSync(`${dir}/${f}`, 'utf8'), STALE, f);
  return checkFonts(visitor, SHOP, `${OUT}/font-fix`);
});

await test('E44', 'OPS down: pages keep the last good content; a shop started while OPS is down shows the config defaults; reviews say they are not available', async () => {
  await stop('api');
  try {
    await sleep(1600);
    const p = await visitor(1440);
    for (const path of ['/about', '/contact', '/policies/faqs', '/policies/refund']) assert.equal((await p.goto(SHOP + path, { waitUntil: 'domcontentloaded' })).status(), 200, path);
    await p.goto(`${SHOP}/about`, { waitUntil: 'domcontentloaded' });
    await p.getByText('Synthetic Founder A').first().waitFor(); // the last good copy
    // the last good page if the shop had one, otherwise "not available right now"
    const rv = await p.request.get(`${SHOP}/api/reviews?page=1`);
    assert.ok(rv.status() === 503 || (rv.status() === 200 && (await rv.json()).items.length > 0), `reviews while OPS is down: ${rv.status()}`);
    assert.equal((await p.request.get(`${SHOP}/api/reviews?page=77`)).status(), 503, 'a page never seen: not available');
    // a fresh shop process never saw OPS: the config file defaults
    await stop('shop');
    await start('shop');
    await go(p, '/about');
    await p.getByText('[From Bhini: founder name]').first().waitFor();
    await go(p, '/policies/faqs');
    await p.getByTestId('faqs').getByText('[From Bhini: question]').waitFor();
  } finally {
    await start('api');
  }
});

await b.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
writeFileSync(`${OUT}/summary.txt`, [...results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.id} ${r.title}${r.note ? ` — ${r.note}` : ''}`), '', `${results.length - failed.length}/${results.length} passed`].join('\n'));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
