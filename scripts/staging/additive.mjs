// TASK-30: adds sample data to staging WITHOUT wiping, changing or deleting anything.
// It uses the session of a signed-in browser window (no password here): WINDOW=http://127.0.0.1:9333
//   OPS=https://bns-ops.vercel.app API=https://<api> node scripts/staging/additive.mjs
// Every step looks first and skips what is there. Only GET and POST are allowed, plus: the product list of the
// market made here, the sample form import, empty business details, and the website's own empty placeholder founder.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../apps/shop/e2e/pw.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const { OPS, API, WINDOW = 'http://127.0.0.1:9333' } = process.env;
if (!OPS || !API) throw new Error('set OPS and API');
Object.assign(process.env, { DEMO_API_URL: API, DEMO_DB: 'bhini_staging' }); // the shared tools talk to the same API
const b = await chromium.connectOverCDP(WINDOW);
const page = b.contexts()[0].pages().find((p) => p.url().startsWith(OPS)) ?? (() => { throw new Error(`no window open on ${OPS}`); })();
const [req] = await Promise.all([page.waitForRequest((r) => r.url().startsWith(API) && r.headers().authorization, { timeout: 60_000 }), page.goto(`${OPS}/products`)]);
const auth = req.headers().authorization;
const headers = { authorization: auth };
const say = (t) => console.log(`- ${t}`);
const mine = new Set(); // ids made in this run
const allowed = (method, path) => method === 'GET' || method === 'POST' || (method === 'PUT' && mine.has(path.split('/')[3])) || (method === 'PATCH' && path === '/settings') || (method === 'PUT' && path.startsWith('/website/')) || (method === 'PATCH' && /^\/website\/founders\//.test(path) && mine.has(path.split('/')[3]));
async function call(method, path, { body, form } = {}) {
  if (!allowed(method, path)) throw new Error(`refused: ${method} ${path} would change something that is there`);
  const r = await fetch(API + path, { method, headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body: form ?? (body && JSON.stringify(body)) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(j?.message ?? '').slice(0, 300)}`);
  const d = j?.data;
  if (method === 'POST' && d?.id) mine.add(d.id);
  return d;
}
const get = (p) => call('GET', p), post = (p, body) => call('POST', p, { body });
const list = (d) => (Array.isArray(d) ? d : d.items ?? d.data ?? []);
const day = (n) => new Date(Date.now() + 5.5 * 3600_000 + n * 864e5).toISOString().slice(0, 10);

const products = list(await get('/products'));
const bySku = Object.fromEntries(products.map((p) => [p.sku, p.id]));
const me = await get('/users/me');

// 1. Website content (TASK-23), only when its tables are still empty.
const site = await get('/website');
if (site.reviews.length || site.pictures.length || site.people.length > 1) say('website content is there: skipped');
else {
  if (site.people[0]) mine.add(site.people[0].id); // the migration's own placeholder founder
  const { seedWebsite } = await import('../demo/website.mjs');
  const w = await seedWebsite(auth.replace(/^Bearer /, ''), bySku);
  say(`added ${w.founders} founders, ${w.pictures} gallery pictures, ${w.reviews} reviews (all synthetic)`);
}

// 2. "Sample Saturday market": 2 cars, 4 pickup points, 12 products, the sample form.
const SKUS = ['SOAP-COCO', 'SOAP-HALDI', 'SOAP-NEEM', 'SOAP-PAPAYA', 'HAIR-OIL-45', 'HAIR-OIL-90', 'HAIR-PACK-50', 'DYE-HENNA-50', 'DYE-INDIGO-25', 'LIP-BALM-ROSE', 'BAMBOO-BRUSH', 'LOOFAH'];
const missing = SKUS.filter((s) => !bySku[s]);
if (missing.length) throw new Error(`products not found: ${missing.join(', ')}`);
const VENUE = 'Sample Saturday market';
const dow = new Date(`${day(0)}T00:00:00Z`).getUTCDay();
const date = day(((6 - dow + 7) % 7) || 7);
const days = list(await get('/farmer-market/market-days'));
if (days.some((d) => (d.venue ?? '').includes(VENUE))) say(`${VENUE} is there: skipped`);
else {
  const csv = readFileSync(join(ROOT, 'docs/samples/preorder-google-form.csv'));
  const need = SKUS.map(() => 0);
  for (const line of csv.toString('utf8').trim().split('\n').slice(1)) line.split(',').slice(4, 16).forEach((q, i) => { if (Number(q) < 30) need[i] += Number(q); });
  // Own sample batches, so the pre-orders do not take stock that is there. The extra crates get a little more.
  const batches = new Set(list(await get('/batches')).map((x) => x.batchNumber));
  for (const [i, sku] of SKUS.entries()) {
    const code = `SAMPLE-${String(i + 1).padStart(2, '0')}`;
    if (batches.has(code)) continue;
    const quantity = need[i] + 8;
    const x = await post('/batches', { productId: bySku[sku], batchNumber: code, expiryDate: '2027-12-31', plannedQuantity: quantity, batchOwnerId: me.id });
    await post('/inventory/stock-movements', { batchId: x.id, productId: bySku[sku], movementType: 'IN', quantity, note: 'Sample stock for the sample market' });
  }
  const m = await post('/farmer-market/market-days', { marketDate: date, venue: VENUE, pickupPoints: [
    { name: 'Aundh', pickupTime: '8:00 am', car: 'Car 1' }, { name: 'Baner', pickupTime: '9:30 am', car: 'Car 1' },
    { name: 'Kothrud', pickupTime: '8:00 am', car: 'Car 2' }, { name: 'Wakad', pickupTime: '9:30 am', car: 'Car 2' },
  ] });
  const url = `/farmer-market/market-days/${m.id}`;
  await call('PUT', `${url}/products`, { body: { items: SKUS.map((s) => ({ productId: bySku[s], cap: s === 'SOAP-COCO' ? need[0] + 4 : null })) } });
  const send = (path, more = {}) => {
    const form = new FormData();
    form.append('file', new Blob([csv]), 'preorder-google-form.csv');
    for (const [k, v] of Object.entries(more)) form.append(k, v);
    return call('POST', `${url}/${path}`, { form });
  };
  const p = await send('form-import/preview');
  const columns = p.columns.map((c) => ({ index: c.index, header: c.header, use: c.index >= 4 && c.index < 16 ? 'product' : c.use, productId: c.index >= 4 && c.index < 16 ? bySku[SKUS[c.index - 4]] : null }));
  const r = await send('form-import', { confirm: 'true', mapping: JSON.stringify({ columns, pickupPoints: Object.fromEntries(p.pickupPoints.map((x) => [x.value, x.pickupPointId])), items: {} }) });
  say(`added ${VENUE} on ${date}: 2 cars, 4 pickup points, 12 products, ${r.summary.new} pre-orders (${r.summary.problems} row left out on purpose)`);
}

// 3. 3 kg ready to pack.
if (list(await get('/bulk-batches')).some((x) => x.code === 'SAMPLE-3KG')) say('the 3 kg sample batch is there: skipped');
else { await post('/bulk-batches', { code: 'SAMPLE-3KG', formulationName: 'Henna with herbs', unit: 'G', manufacturedQuantity: 3000, manufacturedAt: day(-1), expiryDate: '2028-11-30' }); say('added SAMPLE-3KG: 3 kg henna for 25, 50 and 100 g'); }

// 4. Raw materials.
if (list(await get('/raw-materials/receipts')).length) say('raw materials are there: skipped');
else {
  for (const [materialName, quantity, unit, ago, supplier] of [['Coconut oil', 20, 'KG', 12, 'Synthetic Oils Pune'], ['Beeswax', 3, 'KG', 9, 'Synthetic Hive Traders'], ['Rose water', 5, 'L', 6, 'Synthetic Botanicals'], ['Glass bottles 50 ml', 200, 'PCS', 6, 'Synthetic Packaging']])
    await post('/raw-materials/receipts', { materialName, quantity, unit, receivedOn: day(-ago), supplier });
  say('added 4 sample raw materials');
}

// 5. Business details: only the empty ones, never the GST number.
const s = await get('/settings');
const fill = Object.fromEntries(Object.entries({ businessAddress: 'Pune, Maharashtra (sample)', businessPhone: '+91 90000 00000', businessEmail: 'hello@example.com' }).filter(([k]) => !s[k]));
if (Object.keys(fill).length) { await call('PATCH', '/settings', { body: fill }); say(`filled empty business details: ${Object.keys(fill).join(', ')}`); } else say('business details are there: skipped');
await b.close(); // only lets go of the window
