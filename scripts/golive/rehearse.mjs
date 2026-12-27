// Go-live dry run (TASK-29): docs/GO_LIVE.md from an empty database to a closed market day and a smoke test, timed.
// Only on the throw-away database bhini_golive_rehearsal, with made-up products and people. Stop the demo first.
//   DEMO_DB=bhini_golive_rehearsal DEMO_PAYMENT=none node scripts/golive/rehearse.mjs [out folder]
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { launch, SIZES } from '../../apps/shop/e2e/pw.mjs';
import { API, call, DB, day, dbUrl, login, pnpm, recreateDb, ROOT, secrets, SERVICE, SHOP, start, stop, WEB } from '../demo/lib.mjs';

if (DB !== 'bhini_golive_rehearsal' || process.env.DEMO_PAYMENT !== 'none') throw new Error('set DEMO_DB=bhini_golive_rehearsal and DEMO_PAYMENT=none');
const ExcelJS = createRequire(join(ROOT, 'apps/api/package.json'))('exceljs');
const OUT = process.argv[2] ?? 'golive-out';
mkdirSync(OUT, { recursive: true });
const rows = [];
async function step(name, fn) {
  const t = Date.now();
  const note = (await fn()) ?? '';
  rows.push([name, ((Date.now() - t) / 1000).toFixed(1), note]);
  console.log(`${rows.at(-1)[1].padStart(6)} s  ${name}${note ? `: ${note}` : ''}`);
}
const must = (ok, why) => { if (!ok) throw new Error(why); };
const pw = () => `Rh-${randomBytes(9).toString('base64url')}1`;
const OWNER = { name: 'Rehearsal Owner', email: 'owner@rehearsal.invalid', password: pw() };
const STAFF = ['Asha', 'Bina', 'Chetan', 'Devi'].map((n) => ({ name: `Rehearsal ${n}`, email: `${n.toLowerCase()}@rehearsal.invalid`, password: pw() }));

// ---------- the two files Amrita would send: 60 products (20 names, 3 sizes) and one count per product ----------
const NAMES = ['Soap', 'Face Pack', 'Hair Oil', 'Lotion', 'Scrub', 'Balm', 'Shampoo Bar', 'Henna', 'Indigo', 'Rose Water', 'Ubtan', 'Toner', 'Serum', 'Hand Cream', 'Foot Cream', 'Bath Salt', 'Body Butter', 'Clay', 'Hair Mask', 'Perfume'];
const PRODUCTS = NAMES.flatMap((n, i) => [25, 50, 100].map((g, j) => ({ name: `Test ${n}`, sku: `T${String(i + 1).padStart(2, '0')}-${g}`, g, price: 60 + i * 10 + j * 70, qty: 12 + ((i * 7 + j * 5) % 30) })));
async function files() {
  const m = new ExcelJS.Workbook();
  await m.xlsx.readFile(join(ROOT, 'docs/templates/product-master.xlsx'));
  const ws = m.worksheets[0];
  const col = {};
  ws.getRow(1).eachCell((c, k) => { col[String(c.value).replace(' *', '')] = k; });
  PRODUCTS.forEach((p, i) => {
    const r = ws.getRow(2 + i);
    r.values = [];
    for (const [k, v] of Object.entries({ 'Product name': p.name, 'SKU / short name': p.sku, 'Size name': `${p.g} g`, 'Pack weight': p.g, 'Pack unit': 'G', 'Regular price': p.price, Category: 'Test', 'Approval': 'APPROVED', 'On website': 'Yes' })) { must(col[k], `the template has no column “${k}”`); r.getCell(col[k]).value = v; }
  });
  await m.xlsx.writeFile(`${OUT}/product-master.xlsx`);
}

const b = await launch();
const p = await (await b.newContext({ viewport: SIZES[1440], acceptDownloads: true })).newPage();
p.setDefaultTimeout(15_000);
const go = (path) => p.goto(WEB + path, { waitUntil: 'networkidle' });
const button = (name) => p.getByRole('button', { name, exact: typeof name === 'string' });
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
async function excel(title, file) {
  await go('/imports');
  await p.getByRole('tab', { name: title }).click();
  await p.getByLabel(`${title} file`).setInputFiles(file);
  await button('Check file').click();
  await p.getByTestId('import-counts').waitFor();
  const n = await p.getByTestId('import-counts').innerText();
  must(/Problems\s+0/.test(n), `${title}: ${(await p.getByTestId('import-result').innerText()).slice(0, 400)}`);
  await shot(`import-${title.toLowerCase().replace(' ', '-')}`);
  await button(/^Import \d+ rows?$/).click();
  await p.getByText('· imported').waitFor();
  return n.replace(/\s+/g, ' ');
}

try {
  await step('1. Database: created, all migrations', async () => recreateDb());
  await step('1. API started', async () => { await start('api'); must((await (await fetch(`${API}/health`)).text()).includes('CONNECTED'), 'no database'); });
  await step('3. Owner created', async () => {
    const env = { DATABASE_URL: dbUrl(), BOOTSTRAP_OWNER_NAME: `"${OWNER.name}"`.replaceAll('"', ''), BOOTSTRAP_OWNER_EMAIL: OWNER.email, BOOTSTRAP_OWNER_PASSWORD: OWNER.password };
    pnpm(['--filter', 'api', 'bootstrap:owner'], env);
    let again = '';
    try { pnpm(['--filter', 'api', 'bootstrap:owner'], env); } catch (e) { again = e.message; }
    must(/already exists/.test(again), 'a second Owner was not refused');
    return 'a second one is refused';
  });
  await step('5. Staff system: built and started', async () => { pnpm(['--filter', 'web', 'build'], { NEXT_PUBLIC_API_URL: API, NEXT_PUBLIC_SHOP_URL: SHOP }); await start('web'); });
  await step('Owner signs in', async () => {
    await go('/login');
    await p.fill('#email', OWNER.email); await p.fill('#password', OWNER.password);
    await p.click('button[type=submit]');
    await p.waitForURL((u) => !u.pathname.startsWith('/login'));
  });
  const addUser = async (u) => {
    await p.getByLabel('Full name').fill(u.name); await p.getByLabel('Email', { exact: true }).fill(u.email); await p.getByLabel('Temporary password').fill(u.password);
    await button('Create Staff').click();
    await p.getByText(`${u.name} can sign in now`).waitFor();
  };
  await step('4. The user "Website"', async () => { await go('/users'); await addUser({ name: SERVICE.name, email: SERVICE.email, password: secrets(true).servicePassword }); });
  await step('5. Website: built and started', async () => { pnpm(['--filter', 'shop', 'build'], { SHOP_PUBLIC_URL: SHOP }); await start('shop'); });
  await step('8. Settings', async () => { await go('/settings'); await p.getByLabel('Business name').fill('Rehearsal Naturals'); await p.getByLabel('Address').fill('1 Test Road, Pune 411045'); await button(/^Save/).first().click(); await p.getByText('Settings saved.').waitFor(); });

  await step('Data 1. Products from the product master', async () => { await files(); return excel('Products', `${OUT}/product-master.xlsx`); });
  await step('Data 2. Opening stock from the count', async () => {
    await go('/imports');
    await p.getByRole('tab', { name: 'Opening stock' }).click();
    const [d] = await Promise.all([p.waitForEvent('download'), button(/^Download opening stock template/).click()]);
    await d.saveAs(`${OUT}/opening-stock.xlsx`);
    const w = new ExcelJS.Workbook();
    await w.xlsx.readFile(`${OUT}/opening-stock.xlsx`);
    PRODUCTS.forEach((x, i) => { w.worksheets[0].getRow(3 + i).values = [x.sku, `B${x.sku}`, `2028-0${1 + (i % 9)}-28`, x.qty, 'First count']; });
    await w.xlsx.writeFile(`${OUT}/opening-stock.xlsx`);
    const n = await excel('Opening stock', `${OUT}/opening-stock.xlsx`);
    const t = await login(OWNER.email, OWNER.password);
    const sum = (await call('GET', '/batches', { token: t })).data.reduce((a, x) => a + Number(x.currentQuantity), 0);
    const want = PRODUCTS.reduce((a, x) => a + x.qty, 0);
    must(sum === want, `stock is ${sum}, the count is ${want}`);
    return `${n}; ${sum} packets, as counted`;
  });
  await step('Data 3. Four staff users by hand', async () => { await go('/users'); for (const u of STAFF) await addUser(u); await shot('users'); });

  const token = await login(OWNER.email, OWNER.password);
  const api = async (m, path, body) => (await call(m, path, { token, body })).data;
  await step('Data 5. First market day: planned, pre-ordered, loaded, sold, closed', async () => {
    const products = await api('GET', '/products');
    const id = (sku) => products.find((x) => x.sku === sku).id;
    const m = await api('POST', '/farmer-market/market-days', { marketDate: day(1), pickupPoints: [{ name: 'Test Aundh', pickupTime: '8:00 am', car: 'Car 1' }, { name: 'Test Baner', pickupTime: '9:00 am', car: 'Car 2' }] });
    const url = `/farmer-market/market-days/${m.id}`;
    await api('PUT', `${url}/products`, { items: ['T01-25', 'T02-50', 'T03-100'].map((s) => ({ productId: id(s), cap: null })) });
    const points = (await api('GET', `${url}/board`)).pickupPoints;
    for (let i = 0; i < 6; i++) await api('POST', `${url}/pre-orders`, { customerName: `Test Customer ${i + 1}`, customerPhone: `900000080${i}`, pickupPointId: points[i % 2].id, items: [{ productId: id(['T01-25', 'T02-50', 'T03-100'][i % 3]), quantity: 1 + (i % 2) }] });
    await go(`/market-events/${m.id}?step=load`);
    for (const car of ['Car 1', 'Car 2']) { await p.getByTestId(`load-${car}`).getByRole('button', { name: new RegExp(`^Load ${car}`) }).click(); await p.getByText(new RegExp(`^${car} is loaded`)).waitFor(); }
    await button('Start market').click();
    await p.getByTestId('stop-picker').waitFor();
    const board = await api('GET', `${url}/board`);
    for (const o of board.preOrders) await api('POST', `/farmer-market/pre-orders/${o.id}/hand-over`, { payment: 'CASH' });
    await go(`/market-events/${m.id}?step=close`);
    for (const car of ['Car 1', 'Car 2']) { await p.getByRole('radio', { name: car }).or(p.getByRole('tab', { name: car })).click().catch(() => {}); await button(`Close ${car}`).click(); await p.getByText(new RegExp(`^${car} is closed`)).waitFor(); }
    const whole = button('Close the whole day');
    if (await whole.count()) await whole.click();
    await button('Download day report (Excel)').waitFor();
    await shot('day-report');
    const r = await api('GET', `${url}/report`);
    must(r.combined.totals.handedOver === 9 && r.combined.totals.difference === 0, JSON.stringify(r.combined.totals));
    return `6 pre-orders, ₹${r.combined.money.cash} cash, no difference`;
  });
  await step('9. Smoke test, read only', async () => {
    const r = spawnSync(process.execPath, ['scripts/smoke/live.mjs', '--readonly', '--api', API, '--ops', WEB, '--shop', SHOP, '--owner', OWNER.email, '--staff', STAFF[0].email, '--out', `${OUT}/smoke`], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, SMOKE_OWNER_PASSWORD: OWNER.password, SMOKE_STAFF_PASSWORD: STAFF[0].password } });
    const bad = r.stdout.split('\n').filter((l) => l.startsWith('FAIL'));
    must(r.status === 0, bad.join(' ## ') || r.stderr.slice(-400));
    return r.stdout.trim().split('\n').at(-1);
  });
} catch (e) {
  await shot('stopped-here').catch(() => {});
  console.log(`STOPPED: ${e.message}`);
  process.exitCode = 1;
} finally {
  await b.close();
  for (const n of ['shop', 'web', 'api']) await stop(n);
  writeFileSync(`${OUT}/times.txt`, rows.map((r) => r.join(' | ')).join('\n') + '\n');
}
