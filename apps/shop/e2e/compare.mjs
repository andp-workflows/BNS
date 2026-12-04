// Side by side: the design (left) and the shop (right), at 390 / 834 / 1440.
// Needs the shop running on seeded data: SHOP=http://localhost:5101 OUT=<dir> node e2e/compare.mjs [only]
import { mkdirSync, writeFileSync } from 'node:fs';
import { ctxFor, launch } from './pw.mjs';
import { drawDesign } from './design.mjs';

const SHOP = process.env.SHOP ?? 'http://localhost:5101';
const OUT = process.env.OUT ?? 'compare';
const only = process.argv[2];
mkdirSync(OUT, { recursive: true });
const b = await launch();
const addToBag = async (p) => {
  await p.goto(`${SHOP}/`, { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: /^Add Coconut Delight/ }).first().click();
  await p.getByRole('button', { name: 'Add one Coconut Delight' }).first().click();
};
// TASK-21 (D86): billing left the website, so the bill-* screens and the staff sign-in are gone from this compare.
const screens = [
  { id: 'home', design: ['Main'], full: true, go: async (p) => { await addToBag(p); await p.goto(`${SHOP}/`, { waitUntil: 'networkidle' }); } },
  { id: 'shop', design: ['Shop'], full: true, go: (p) => p.goto(`${SHOP}/shop`, { waitUntil: 'networkidle' }) },
  { id: 'product', design: ['Product'], full: true, go: (p) => p.goto(`${SHOP}/p/hair-oil?size=HAIR-OIL-90`, { waitUntil: 'networkidle' }) },
  { id: 'checkout', design: ['Checkout'], full: true, go: async (p) => { await addToBag(p); await p.goto(`${SHOP}/checkout`, { waitUntil: 'networkidle' }); await p.getByTestId('summary').waitFor(); await p.getByLabel('Mobile number').fill('90000 00009'); await p.getByLabel('Full name').fill('Synthetic Asha'); await p.getByRole('textbox', { name: 'Address' }).fill('Flat 4B, Synthetic Residency, Baner Road'); await p.getByLabel('Pincode').fill('411045'); } },
];

const shot = (path, after) => async (p) => { await p.goto(SHOP + path, { waitUntil: 'networkidle' }); if (after) await after(p); };
const toPay = async (p) => {
  await p.goto(`${SHOP}/shop?cat=soaps`, { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: /^Add Charcoal/ }).first().click();
  await p.goto(`${SHOP}/checkout`, { waitUntil: 'networkidle' });
  await p.getByTestId('summary').waitFor();
  await p.getByLabel('Mobile number').fill('9000000300');
  await p.getByLabel('Full name').fill('Synthetic Shots');
  await p.getByRole('textbox', { name: 'Address' }).fill('12 Synthetic Lane, Baner');
  await p.getByLabel('Pincode').fill('411045');
  await p.locator('[data-testid=pay]:visible, [data-testid=pay-bar]:visible').first().click();
  await p.waitForURL('**/pay/*');
};
// States the canvas does not draw (no design on the left).
const extra = [
  { id: 'x-product-low', full: true, go: shot('/p/henna-with-herbs?size=DYE-HENNA-100') },
  { id: 'x-product-sold-out', full: true, go: shot('/p/minty-salt-bar') },
  { id: 'x-shop-filtered', full: true, go: shot('/shop?cat=soaps&stock=1&price=u150&sort=low') },
  { id: 'x-shop-empty', full: true, go: shot('/shop?q=zzzz') },
  { id: 'x-checkout-empty', go: shot('/checkout') },
  { id: 'x-demo-pay', full: true, go: toPay },
  { id: 'x-order', full: true, go: async (p) => { await toPay(p); await p.getByRole('button', { name: /^Pay / }).click(); await p.waitForURL('**/order/*'); await p.getByTestId('order').waitFor(); } },
  { id: 'x-account', full: true, go: shot('/account') },
  { id: 'x-track', full: true, go: shot('/account', async (p) => { await p.getByLabel('Mobile number').fill('12'); await p.getByRole('button', { name: 'Track my order' }).click(); }) },
  { id: 'x-policy', full: true, go: shot('/policies/shipping') },
  { id: 'x-not-found', go: shot('/nothing-here') },
  { id: 'x-recent', full: true, go: async (p) => { for (const s of ['hair-oil', 'indigo', 'charcoal']) await p.goto(`${SHOP}/p/${s}`, { waitUntil: 'networkidle' }); await p.goto(SHOP, { waitUntil: 'networkidle' }); } },
];
for (const s of [...screens, ...extra]) {
  if (only && !only.split(',').includes(s.id)) continue;
  for (const w of [390, 834, 1440]) {
    const ctx = await ctxFor(b, w, { reducedMotion: 'reduce' });
    let left = null;
    if (s.design) {
      const d = await ctx.newPage();
      await drawDesign(d, ...s.design);
      left = await d.screenshot({ type: 'jpeg', quality: 72, fullPage: !!s.full });
    }
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await s.go(p);
    await p.waitForTimeout(500);
    const right = await p.screenshot({ type: 'jpeg', quality: 72, fullPage: !!s.full });
    writeFileSync(`${OUT}/${s.id}-${w}.jpg`, right);
    if (s.full && s.design) writeFileSync(`${OUT}/${s.id}-${w}-view.jpg`, await p.screenshot({ type: 'jpeg', quality: 72 }));
    if (!left) { console.log(s.id, w, errs.length ? `errors: ${errs.join(' | ').slice(0, 300)}` : 'ok'); await ctx.close(); continue; }
    const j = await ctx.browser().newPage({ viewport: { width: w * 2 + 60, height: 600 } });
    const img = (x) => `data:image/jpeg;base64,${x.toString('base64')}`;
    await j.setContent(`<body style="margin:0;background:#fff;font:700 18px sans-serif"><div style="display:flex;gap:20px;padding:10px 20px"><div style="width:${w}px">Design<img style="display:block;width:${w}px;border:1px solid #ccc" src="${img(left)}"></div><div style="width:${w}px">Shop<img style="display:block;width:${w}px;border:1px solid #ccc" src="${img(right)}"></div></div></body>`);
    await j.screenshot({ path: `${OUT}/cmp-${s.id}-${w}.jpg`, type: 'jpeg', quality: 72, fullPage: true });
    await j.close();
    console.log(s.id, w, errs.length ? `errors: ${errs.join(' | ').slice(0, 300)}` : 'ok');
    await ctx.close();
  }
}
await b.close();
