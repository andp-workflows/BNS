// Synthetic demo data, created ONLY through the OPS API (so every business rule runs). Never real customers.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { API, call, day, login, OWNER, pnpm, dbUrl, ROOT, secrets, SERVICE, STAFF } from './lib.mjs';
import { seedWebsite } from './website.mjs';

// sku, name, size, OPS category, price, pack [value, unit], best before, stock kept for the shop (0 = sold out), batch code
const P = [
  ['SOAP-COCO', 'Coconut Delight', '80 g', 'Soaps', 150, [80, 'G'], '2027-06-30', 6, 'CD-2610'],
  ['SOAP-HALDI', 'Haldi Chandan', '80 g', 'Soaps', 115, [80, 'G'], '2027-05-31', 18, 'HC-2609'],
  ['SOAP-MINT', 'Minty Salt Bar', '80 g', 'Soaps', 130, [80, 'G'], '2027-03-31', 0, 'MS-2608'],
  ['SOAP-NEEM', 'Neem Oatmilk', '80 g', 'Soaps', 150, [80, 'G'], '2027-07-31', 11, 'NO-2611'],
  ['SOAP-PAPAYA', 'Papaya Ricemilk', '80 g', 'Soaps', 150, [80, 'G'], '2027-06-30', 16, 'PR-2610'],
  ['SOAP-CHARCOAL', 'Charcoal', '80 g', 'Soaps', 105, [80, 'G'], '2027-04-30', 20, 'CH-2609'],
  ['HAIR-OIL-45', 'Hair Oil', '45 g', 'Hair Care', 145, [45, 'G'], '2027-08-31', 24, 'HO-2610'],
  ['HAIR-OIL-90', 'Hair Oil', '90 g', 'Hair Care', 235, [90, 'G'], '2027-08-31', 22, 'HO-2611'],
  ['HAIR-OIL-180', 'Hair Oil', '180 g', 'Hair Care', 410, [180, 'G'], '2027-08-31', 10, 'HO-2612'],
  ['HAIR-PACK-25', 'Hair Pack Powder', '25 g', 'Hair Care', 85, [25, 'G'], '2027-01-31', 15, 'HP-2607'],
  ['HAIR-PACK-50', 'Hair Pack Powder', '50 g', 'Hair Care', 145, [50, 'G'], '2027-01-31', 9, 'HP-2608'],
  ['HAIR-PACK-100', 'Hair Pack Powder', '100 g', 'Hair Care', 265, [100, 'G'], '2027-01-31', 8, 'HP-2609'],
  ['HAIR-COND-20', 'Conditioner Bar', '20 g', 'Hair Care', 110, [20, 'G'], '2027-04-30', 12, 'CB-2608'],
  ['HAIR-COND-40', 'Conditioner Bar', '40 g', 'Hair Care', 200, [40, 'G'], '2027-04-30', 9, 'CB-2609'],
  ['DYE-HENNA-25', 'Henna with herbs', '25 g', 'Hair Dye', 110, [25, 'G'], '2027-02-28', 14, 'HN-2605'],
  ['DYE-HENNA-50', 'Henna with herbs', '50 g', 'Hair Dye', 190, [50, 'G'], '2027-02-28', 10, 'HN-2606'],
  ['DYE-HENNA-100', 'Henna with herbs', '100 g', 'Hair Dye', 360, [100, 'G'], '2027-02-28', 3, 'HN-2607'],
  ['DYE-INDIGO-25', 'Indigo', '25 g', 'Hair Dye', 60, [25, 'G'], '2027-03-31', 18, 'IN-2606'],
  ['DYE-INDIGO-50', 'Indigo', '50 g', 'Hair Dye', 110, [50, 'G'], '2027-03-31', 12, 'IN-2607'],
  ['DYE-INDIGO-100', 'Indigo', '100 g', 'Hair Dye', 200, [100, 'G'], '2027-03-31', 7, 'IN-2608'],
  ['LIP-BALM-ROSE', 'Lip Balm – Rose', 'stick', 'Lips', 130, [1, 'PCS'], '2027-09-30', 14, 'LB-2612'],
  ['LIP-BALM-GUAVA', 'Lip Balm – Guava', 'stick', 'Lips', 130, [1, 'PCS'], '2027-09-30', 16, 'LB-2613'],
  ['LIPSTICK-ROSEWOOD', 'Lipstick – Rosewood', 'stick', 'Lips', 300, [1, 'PCS'], '2027-12-31', 0, 'LS-2609'],
  ['LIPSTICK-NUDE', 'Lipstick – Nude', 'stick', 'Lips', 300, [1, 'PCS'], '2027-12-31', 5, 'LS-2610'],
  ['LOTION-25', 'Face & Body Lotion', '25 g', 'Face & Body', 100, [25, 'G'], '2027-04-30', 13, 'FL-2608'],
  ['LOTION-50', 'Face & Body Lotion', '50 g', 'Face & Body', 150, [50, 'G'], '2027-04-30', 9, 'FL-2609'],
  ['LOTION-100', 'Face & Body Lotion', '100 g', 'Face & Body', 255, [100, 'G'], '2027-04-30', 8, 'FL-2610'],
  ['ROSE-WATER-50', 'Rose Water', '50 g', 'Face & Body', 130, [50, 'G'], '2027-02-28', 12, 'RW-2608'],
  ['ROSE-WATER-100', 'Rose Water', '100 g', 'Face & Body', 180, [100, 'G'], '2027-02-28', 9, 'RW-2609'],
  ['BAMBOO-BRUSH', 'Bamboo Toothbrush', 'piece', 'Bamboo', 70, [1, 'PCS'], '2099-12-31', 40, 'BT-2601'],
  ['BAMBOO-KIDS', 'Kids Bamboo Toothbrush', 'piece', 'Bamboo', 65, [1, 'PCS'], '2099-12-31', 25, 'BK-2601'],
  ['LOOFAH', 'Natural Loofah', 'piece', 'Bamboo', 65, [1, 'PCS'], '2099-12-31', 20, 'LF-2601'],
];
// What goes to today's stall: batch code → quantity (the billing tiles).
const STALL = [['CD-2610', 6], ['HC-2609', 14], ['NO-2611', 9], ['HO-2611', 5], ['HO-2614', 6], ['HP-2608', 7], ['HN-2607', 5], ['LB-2612', 15], ['LS-2610', 4], ['FL-2609', 7], ['BT-2601', 20], ['LF-2601', 10]];

// TASK-27: the pre-orders of the Saturday market (docs/samples/preorder-google-form.csv) come on top of the
// stock kept for the shop, so the website shows the same numbers as before.
const SAMPLE = join(ROOT, 'docs', 'samples', 'preorder-google-form.csv');
const FORM_ITEMS = ['CD-2610', 'HC-2609', 'NO-2611', 'PR-2610', 'HO-2610', 'HO-2611', 'HP-2608', 'HN-2606', 'IN-2606', 'LB-2612', 'BT-2601', 'LF-2601'];
const OVER_STOCK = 30; // one answer asks for more than there is
const preOrdered = () => {
  const n = Object.fromEntries(FORM_ITEMS.map((c) => [c, 0]));
  for (const line of readFileSync(SAMPLE, 'utf8').trim().split('\n').slice(1))
    line.split(',').slice(4, 16).forEach((q, i) => { if (Number(q) < OVER_STOCK) n[FORM_ITEMS[i]] += Number(q); });
  return n;
};

const post = async (path, body, token) => (await call('POST', path, { token, body })).data;
const patch = async (path, body, token) => (await call('PATCH', path, { token, body })).data;

export async function seed() {
  const sec = secrets(true);
  pnpm(['--filter', 'api', 'bootstrap:owner'], { DATABASE_URL: dbUrl(), BOOTSTRAP_OWNER_NAME: OWNER.name, BOOTSTRAP_OWNER_EMAIL: OWNER.email, BOOTSTRAP_OWNER_PASSWORD: OWNER.password });
  const owner = await login(OWNER.email, OWNER.password);
  await post('/users', { fullName: STAFF.name, email: STAFF.email, password: STAFF.password, role: 'EMPLOYEE' }, owner);
  await post('/users', { fullName: SERVICE.name, email: SERVICE.email, password: sec.servicePassword, role: 'EMPLOYEE' }, owner);
  const staff = await login(STAFF.email, STAFF.password);
  const web = await login(SERVICE.email, sec.servicePassword);
  const me = (await call('GET', '/users/me', { token: owner })).data;

  const bySku = {};
  const batch = {};
  const lot = async (productId, code, expiry, qty) => {
    const b = await post('/batches', { productId, batchNumber: code, expiryDate: expiry, plannedQuantity: Math.max(qty, 1), batchOwnerId: me.id }, staff);
    if (qty > 0) await post('/inventory/stock-movements', { batchId: b.id, productId, movementType: 'IN', quantity: qty, note: 'Opening stock (demo data)' }, owner);
    batch[code] = { id: b.id, productId };
  };
  const onStall = Object.fromEntries(STALL);
  const forms = preOrdered();
  forms['HC-2609'] -= 1; // the correction in saturday()
  const past = { 'PR-2610': 3, 'CH-2609': 2, 'HO-2610': 2, 'RW-2608': 1, 'LB-2613': 2, 'IN-2606': 2 }; // sold in the past orders below, or at yesterday's market
  for (const [sku, productName, variantOrSize, category, sellingPrice, [packWeightValue, packWeightUnit], expiry, keep, code] of P) {
    const p = await post('/products', { sku, productName, variantOrSize, category, sellingPrice, packWeightValue, packWeightUnit, approvalStatus: 'APPROVED', isActive: true, isWebsiteAvailable: true }, owner);
    bySku[sku] = p.id;
    await lot(p.id, code, expiry, keep + (onStall[code] ?? 0) + (past[code] ?? 0) + (forms[code] ?? 0));
  }
  // A second batch of one product: two tiles on the billing pad (nothing is picked for you).
  await lot(bySku['HAIR-OIL-90'], 'HO-2614', '2027-10-31', onStall['HO-2614']);
  const bulk = await post('/bulk-batches', { code: 'BULK-HO-26', formulationName: 'Hair Oil', unit: 'G', manufacturedQuantity: 5000, manufacturedAt: day(-3), expiryDate: '2027-11-30' }, staff);

  // TASK-26: raw materials that arrived (synthetic suppliers), and what the bulk batch used.
  for (const [materialName, quantity, unit, ago, supplier, note] of [
    ['Coconut oil', 20, 'KG', 12, 'Synthetic Oils Pune', 'first drum'],
    ['Coconut oil', 5000, 'G', 4, 'Synthetic Oils Pune'],
    ['Beeswax', 3, 'KG', 9, 'Synthetic Hive Traders'],
    ['Rose water', 5, 'L', 6, 'Synthetic Botanicals'],
    ['Glass bottles 50 ml', 200, 'PCS', 6, 'Synthetic Packaging'],
  ]) await post('/raw-materials/receipts', { materialName, quantity, unit, receivedOn: day(-ago), supplier, ...(note ? { note } : {}) }, staff);
  await post('/raw-material-references', { bulkBatchId: bulk.id, materialName: 'Coconut oil', quantity: 4.5, unit: 'kg' }, staff);
  await post('/raw-material-references', { bulkBatchId: bulk.id, materialName: 'Beeswax', quantity: 250, unit: 'g' }, staff);

  // Yesterday's market, closed.
  const gone = await post('/farmer-market/market-days', { marketDate: day(-1), venue: 'Baner Market' }, owner);
  await post('/farmer-market/market-stocks', { marketDayId: gone.id, productId: batch['PR-2610'].productId, batchId: batch['PR-2610'].id, quantitySent: 3 }, owner);
  await patch(`/farmer-market/market-days/${gone.id}/status`, { status: 'LOCKED' }, staff);
  await post(`/farmer-market/market-days/${gone.id}/walk-in`, { lines: [{ productId: batch['PR-2610'].productId, batchId: batch['PR-2610'].id, quantity: 3 }], payment: { status: 'PAID', mode: 'CASH' } }, staff);
  await patch(`/farmer-market/market-days/${gone.id}/status`, { status: 'CLOSED' }, staff);

  // Upcoming markets: today (selling), then the next Saturday and Sunday.
  await openToday({ owner, staff, batch });
  const dow = new Date(`${day(0)}T00:00:00Z`).getUTCDay();
  const sat = ((6 - dow + 7) % 7) || 7;
  await saturday({ owner, date: day(sat), batch });
  // 3 kg of indigo, ready to pack into 25 g and 50 g.
  await post('/bulk-batches', { code: 'I27-26L', formulationName: 'Indigo', unit: 'G', manufacturedQuantity: 3000, manufacturedAt: day(-1), expiryDate: '2028-11-30' }, staff);
  await post('/farmer-market/market-days', { marketDate: day(sat + 1), venue: 'Aundh Sunday Market' }, owner);

  // Past website orders in different states (synthetic people, numbers starting 90000000).
  const person = (customerName, phone) => post('/customers', { customerName, phone, address: 'Synthetic address, Pune 411045' }, web);
  const order = async (c, items) => post('/orders', { customerId: c.id, orderType: 'WEBSITE', items: items.map(([sku, quantity]) => ({ productId: bySku[sku], quantity })), notes: 'Website order (demo data).' }, web);
  const pay = (o, mode) => post('/payments', { orderId: o.id, mode, amount: Number(o.total) }, web);
  const pack = async (o, lines) => {
    await patch(`/orders/${o.id}/status`, { status: 'CONFIRMED' }, staff);
    const k = await post('/packagings', { orderId: o.id }, staff);
    await patch(`/packagings/${k.id}/status`, { status: 'PACKED', lines: lines.map(([code, quantity]) => ({ productId: batch[code].productId, batchId: batch[code].id, quantity })) }, staff);
  };
  const send = async (o, to) => {
    await post('/invoices', { orderId: o.id }, staff);
    const d = await post('/dispatches', { orderId: o.id }, staff);
    for (const status of ['READY', 'DISPATCHED', ...(to === 'DELIVERED' ? ['DELIVERED'] : [])]) await patch(`/dispatches/${d.id}/status`, { status }, staff);
  };
  const asha = await person('Synthetic Asha', '9000000001');
  const ravi = await person('Synthetic Ravi', '9000000002');
  const meera = await person('Synthetic Meera', '9000000003');
  const o1 = await order(asha, [['HAIR-OIL-45', 2]]);
  await pay(o1, 'UPI'); await pack(o1, [['HO-2610', 2]]); await send(o1, 'DELIVERED');
  const o2 = await order(ravi, [['SOAP-CHARCOAL', 2], ['ROSE-WATER-50', 1]]);
  await pay(o2, 'HDFC'); await pack(o2, [['CH-2609', 2], ['RW-2608', 1]]); await send(o2, 'DISPATCHED');
  const o3 = await order(meera, [['LIP-BALM-GUAVA', 2]]);
  await pay(o3, 'UPI'); await patch(`/orders/${o3.id}/status`, { status: 'CONFIRMED' }, staff);
  const o4 = await order(asha, [['DYE-INDIGO-25', 2]]); // placed, not paid yet
  // TASK-27: an order with shipping, invoiced before the money is there; and a customer who pays after delivery.
  const nisha = await post('/customers', { customerName: 'Synthetic Nisha', phone: '9000000004', address: 'Synthetic address, Pune 411045' }, owner);
  const o5 = await post('/orders', { customerId: nisha.id, orderType: 'DIRECT', confirm: true, shippingCharge: 60, items: [{ productId: bySku['LIP-BALM-GUAVA'], quantity: 1 }] }, owner);
  await post('/invoices', { orderId: o5.id }, owner);
  await post('/payments/record', { orderId: o5.id, received: false, amount: 190, mode: 'UPI' }, owner);
  const kiran = await post('/customers', { customerName: 'Synthetic Kiran', phone: '9000000005', address: 'Synthetic address, Pune 411045' }, owner);
  await patch(`/customers/${kiran.id}`, { paysAfterDelivery: true }, owner);
  await post('/orders', { customerId: kiran.id, orderType: 'DIRECT', confirm: true, items: [{ productId: bySku['BAMBOO-KIDS'], quantity: 2 }] }, owner);
  // TASK-23: website content (founders, gallery, reviews), synthetic only.
  const website = await seedWebsite(owner, bySku);
  return { website, orders: { delivered: o1.id, dispatched: o2.id, confirmed: o3.id, unpaid: o4.id }, products: P.length, bySku, batch, owner, staff };
}

/** TASK-27: Saturday, two cars, four pickup points, twelve products, the sample form imported and one order corrected. */
async function saturday({ owner, date, batch }) {
  const m = await post('/farmer-market/market-days', { marketDate: date, pickupPoints: [
    { name: 'Aundh', pickupTime: '8:00 am', car: 'Car 1' }, { name: 'Baner', pickupTime: '9:30 am', car: 'Car 1' },
    { name: 'Kothrud', pickupTime: '8:00 am', car: 'Car 2' }, { name: 'Wakad', pickupTime: '9:30 am', car: 'Car 2' },
  ] }, owner);
  const url = `/farmer-market/market-days/${m.id}`;
  const productOf = (code) => batch[code].productId;
  const n = preOrdered();
  // Limits, so the page shows one product running low and one sold out.
  const cap = { 'CD-2610': n['CD-2610'] + 4, 'LB-2612': n['LB-2612'] };
  await call('PUT', `${url}/products`, { token: owner, body: { items: FORM_ITEMS.map((c) => ({ productId: productOf(c), cap: cap[c] ?? null })) } });
  const send = async (path, extra = {}) => {
    const f = new FormData();
    f.append('file', new Blob([readFileSync(SAMPLE)]), 'preorder-google-form.csv');
    for (const [k, v] of Object.entries(extra)) f.append(k, v);
    const r = await fetch(`${API}${url}/${path}`, { method: 'POST', headers: { authorization: `Bearer ${owner}` }, body: f });
    const j = await r.json();
    if (!r.ok) throw new Error(`${path}: ${r.status} ${JSON.stringify(j.message)}`);
    return j.data;
  };
  const p = await send('form-import/preview');
  const columns = p.columns.map((c) => ({ index: c.index, header: c.header, use: c.index >= 4 && c.index < 16 ? 'product' : c.use, productId: c.index >= 4 && c.index < 16 ? productOf(FORM_ITEMS[c.index - 4]) : null }));
  const r = await send('form-import', { confirm: 'true', mapping: JSON.stringify({ columns, pickupPoints: Object.fromEntries(p.pickupPoints.map((x) => [x.value, x.pickupPointId])), items: {} }) });
  if (r.summary.new !== 19 || r.summary.problems !== 1) throw new Error(`the sample form imported ${JSON.stringify(r.summary)}`);
  // One correction after checking on WhatsApp: Sample Anita wants one Haldi Chandan, not two.
  const board = (await call('GET', `${url}/board`, { token: owner })).data;
  const a = board.preOrders.find((o) => o.customerName === 'Sample Anita');
  await patch(`/farmer-market/pre-orders/${a.id}`, { customerName: a.customerName, customerPhone: a.customerPhone, pickupPointId: a.pickupPointId, items: a.items.map((i) => ({ productId: i.productId, quantity: Math.max(1, i.quantity - 1) })) }, owner);
  return m;
}

/** A market day today that is selling (LOCKED in OPS), stocked from the stall list. */
async function openToday({ owner, staff, batch, quantities = STALL }) {
  const m = await post('/farmer-market/market-days', { marketDate: day(0), venue: 'Aundh Market' }, owner);
  for (const [code, q] of quantities) await post('/farmer-market/market-stocks', { marketDayId: m.id, productId: batch[code].productId, batchId: batch[code].id, quantitySent: q }, owner);
  await patch(`/farmer-market/market-days/${m.id}/status`, { status: 'LOCKED' }, staff);
  return m;
}

/** demo:start on a later day: make sure some market is selling today (small quantities from what is left). */
export async function ensureToday() {
  const owner = await login(OWNER.email, OWNER.password);
  const staff = await login(STAFF.email, STAFF.password);
  const days = (await call('GET', '/farmer-market/market-days', { token: owner })).data;
  if (days.some((d) => d.marketDate.slice(0, 10) === day(0) && d.status === 'LOCKED')) return false;
  const batch = {};
  const quantities = [];
  for (const b of (await call('GET', '/batches', { token: owner })).data) {
    batch[b.batchNumber] = { id: b.id, productId: b.productId };
    const q = Math.min(4, Math.floor(Number(b.currentQuantity) / 2));
    if (q > 0 && STALL.some(([code]) => code === b.batchNumber)) quantities.push([b.batchNumber, q]);
  }
  if (days.some((d) => d.marketDate.slice(0, 10) === day(0) && d.venue === 'Aundh Market')) return false;
  await openToday({ owner, staff, batch, quantities });
  return true;
}
