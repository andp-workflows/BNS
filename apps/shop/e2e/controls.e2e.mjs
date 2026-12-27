// TASK-30 §1b: every control of Settings → Website, on the real screens. The Owner changes each card, the website shows it
// within 60 s, then every value is put back and the website is checked again. Synthetic values only.
//   node e2e/controls.e2e.mjs                                    (local demo, docs/DEMO.md)
//   WINDOW=http://127.0.0.1:9333 OPS=… API=… SHOP=… node e2e/controls.e2e.mjs   (staging, in the Owner's signed-in window)
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from './pw.mjs';
import { png } from '../../../scripts/demo/website.mjs';
import { API as DEMO_API, OWNER, SHOP as DEMO_SHOP, STAFF, WEB as DEMO_OPS } from '../../../scripts/demo/lib.mjs';

const { WINDOW, OUT = 'e2e/out/controls' } = process.env;
const API = process.env.API ?? DEMO_API, OPS = process.env.OPS ?? DEMO_OPS, SHOP = process.env.SHOP ?? DEMO_SHOP;
mkdirSync(OUT, { recursive: true });
const results = [];
const check = async (name, f) => {
  try { await f(); results.push([name, true]); console.log(`PASS ${name}`); } catch (e) {
    if (await p.getByRole('dialog').count().catch(() => 0)) await p.keyboard.press('Escape').catch(() => {});
    results.push([name, false]); console.log(`FAIL ${name}\n  ${String(e.message).split('\n').slice(0, 6).join('\n  ')}`); }
};

const b = WINDOW ? await chromium.connectOverCDP(WINDOW) : await chromium.launch({ channel: 'chrome' });
const ctx = WINDOW ? b.contexts()[0] : await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = WINDOW ? ctx.pages().find((x) => x.url().startsWith(OPS)) : await ctx.newPage();
p.setDefaultTimeout(20_000);
let auth = '';
p.on('request', (r) => { const a = r.headers().authorization; if (a && r.url().startsWith(API)) auth = a; });
if (!WINDOW) {
  await p.goto(`${OPS}/login`);
  await p.getByLabel('Email').fill(OWNER.email);
  await p.getByLabel('Password', { exact: true }).fill(OWNER.password);
  await p.getByRole('button', { name: /sign in|log in/i }).click();
  await p.waitForURL((u) => u.pathname !== '/login');
}
await p.waitForFunction(() => window.next?.router);
const go = async (to) => { await p.evaluate((x) => window.next.router.push(x), to); await p.waitForFunction((x) => location.pathname === x, to.split(/[?#]/)[0]); };
await go('/products');
await go('/settings');
await p.getByRole('tab', { name: 'Website' }).click();
await p.getByTestId('website-settings').waitFor();
assert.ok(auth, 'signed in');

async function call(method, path, body) {
  const r = await fetch(API + path, { method, headers: { authorization: auth, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(j?.message ?? '')}`);
  return j?.data;
}
const before = await call('GET', '/website');
// A replaced photo is removed for good, so its file is kept here to be put back.
const keep = before.people[0]?.photoId ? Buffer.from(await (await fetch(`${API}/public/media/${before.people[0].photoId}`)).arrayBuffer()) : null;
const card = (id) => p.getByTestId(`website-${id}`);
const saved = async (id, name = 'Save') => {
  const c = card(id);
  await c.getByRole('button', { name, exact: true }).click();
  await c.getByTestId(`dirty-${id}`).waitFor({ state: 'detached' });
};
const pic = (n) => ({ name: `synthetic-${n}.png`, mimeType: 'image/png', buffer: png(640, 420, (x, y) => (Math.floor((x + y * n) / 36) % 2 ? [221, 228, 207] : [184, 138, 74])) });
const stamp = String(Date.now()).slice(-5); // never the same words twice
const T = (s) => `Synthetic ${s} ${stamp}`;
const products = await call('GET', '/products?active=true&website=true');
const product = products.find((x) => x.sku === 'SOAP-NEEM') ?? products[0];
const photosBefore = (await call('GET', `/website/products/${product.id}/photos`)).length;
const madeReviews = new Set(before.reviews.map((x) => x.id));

let back;
const restore = async () => {
  if (back) return;
  const strip = (o, ...k) => Object.fromEntries(Object.entries(o).filter(([x]) => !k.includes(x)));
  for (const s of ['brand', 'social', 'band', 'story', 'hero', 'carousel', 'headings', 'footer', 'seo']) await call('PUT', `/website/${s}`, before[s]);
  for (const slug of ['shipping', 'refund', 'privacy', 'terms']) await call('PUT', `/website/policies/${slug}`, before.policies[slug]);
  await call('PUT', '/website/founders-settings', before.founders);
  await call('PUT', '/website/gallery-settings', before.gallery);
  const now = await call('GET', '/website');
  if (keep && now.people[0]?.photoId !== before.people[0].photoId) {
    const form = new FormData();
    form.append('file', new Blob([keep]), 'photo');
    const r = await (await fetch(`${API}/website/media`, { method: 'POST', headers: { authorization: auth }, body: form })).json();
    before.people[0].photoId = r.data.id;
  }
  for (const f of before.people) await call('PATCH', `/website/founders/${f.id}`, strip(f, 'id', 'sortOrder', 'photo'));
  for (const x of now.people) if (!before.people.some((y) => y.id === x.id)) await call('DELETE', `/website/founders/${x.id}`);
  for (const x of now.pictures) if (!before.pictures.some((y) => y.id === x.id)) await call('DELETE', `/website/gallery/${x.id}`);
  for (const x of now.reviews) if (!madeReviews.has(x.id)) await call('DELETE', `/website/reviews/${x.id}`);
  for (const x of now.faqs) if (!before.faqs.some((y) => y.id === x.id)) await call('DELETE', `/website/faqs/${x.id}`);
  for (const x of await call('GET', `/website/products/${product.id}/photos`)) if (x.alt.startsWith('Synthetic')) await call('DELETE', `/website/product-photos/${x.id}`);
  await call('PATCH', `/products/${product.id}`, { ingredients: product.ingredients ?? '', howToUse: product.howToUse ?? '' });
  back = true;
};

const shop = await (WINDOW ? await chromium.launch({ channel: 'chrome' }) : b).newContext({ viewport: { width: 1440, height: 900 } });
const s = await shop.newPage();
s.setDefaultTimeout(20_000);
const see = async (path) => { await s.goto(SHOP + path, { waitUntil: 'load' }); await s.waitForTimeout(400); };
/** The website keeps its copy for up to 60 s: look every 5 s until `path` shows the words. */
const until = async (path, words, max = 75_000) => {
  const t0 = Date.now();
  for (;;) {
    const html = await (await shop.request.get(SHOP + path)).text();
    if (html.includes(words)) return Math.round((Date.now() - t0) / 1000);
    if (Date.now() - t0 > max) throw new Error(`${path} does not show "${words}" after ${max / 1000} s`);
    await s.waitForTimeout(5000);
  }
};

try {
  // ---------- change every card on the screen ----------
  await check('1 brand: tagline and email saved', async () => {
    const c = card('brand');
    await c.getByLabel('Tagline').fill(T('tagline'));
    await c.getByLabel('Email').fill(`synthetic${stamp}@example.com`);
    await c.getByTestId('dirty-brand').waitFor();
    await saved('brand');
  });
  await check('2 social: a handle becomes a link', async () => {
    const c = card('social');
    await c.getByLabel('Instagram').fill(`@synthetic.${stamp}`);
    await c.getByLabel('Facebook').fill(`synthetic.fb.${stamp}`);
    await saved('social');
  });
  await check('3 band: a new message, fast', async () => {
    const c = card('band');
    await c.getByLabel('Message 1', { exact: true }).fill(T('band'));
    await c.getByRole('radio', { name: 'Fast' }).click();
    await saved('band');
  });
  await check('4 hero: words, button, picture, feature box; a picture without words is refused', async () => {
    const c = card('hero');
    await c.getByLabel('Small label', { exact: true }).fill(T('label'));
    await c.getByLabel('Headline', { exact: true }).fill(T('headline'));
    await c.getByLabel('Button 1: words').fill('Synthetic button');
    await c.getByLabel('Button 1: opens').selectOption('/contact');
    await c.getByLabel('Feature box: text').fill(T('feature'));
    assert.match(await c.getByTestId('hero-preview').innerText(), new RegExp(stamp), 'the preview follows');
    for (const n of [1, 2]) { await c.locator('input[type=file]').setInputFiles(pic(n)); await c.getByTestId('section-picture').nth(before.hero.images.length + n - 1).waitFor(); }
    await c.getByRole('button', { name: 'Save', exact: true }).click();
    await c.getByText('Describe every picture first.').waitFor();
    const n = before.hero.images.length;
    for (const i of [n, n + 1]) await c.getByTestId('section-picture').nth(i).getByRole('textbox').first().fill(T(`hero picture ${i}`));
    await saved('hero');
  });
  await check('5 moving products: title and one picked product', async () => {
    const c = card('carousel');
    await c.getByLabel('Title').fill(T('products'));
    await c.getByLabel('Which products').selectOption('featured');
    const add = c.getByLabel('Add a product');
    await add.locator('option', { hasText: product.productName }).first().waitFor({ state: 'attached' });
    await add.selectOption({ label: product.productName });
    await c.getByTestId('picked-product').filter({ hasText: product.productName }).waitFor();
    await saved('carousel');
  });
  await check('6 product photos: two added, the second made the main one; SVG refused', async () => {
    const c = card('photos');
    await c.getByLabel('Product', { exact: true }).selectOption(product.id);
    const box = c.getByTestId('product-photos');
    await box.waitFor();
    const n = await box.getByTestId('product-photo').count();
    await box.locator('input[type=file]').setInputFiles({ name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
    await box.getByText('Choose a JPG, PNG or WebP picture.').waitFor();
    for (const i of [3, 4]) {
      await box.getByLabel('What the photo shows').fill(T(`photo ${i}`));
      await box.locator('input[type=file]').setInputFiles(pic(i));
      await box.getByTestId('product-photo').nth(n + i - 3).waitFor();
    }
    await box.getByTestId('product-photo').nth(n + 1).getByRole('button', { name: 'Make this the main photo' }).click();
    await box.getByTestId('product-photo').first().getByText(T('photo 4')).waitFor();
  });
  await check('7 titles on Home', async () => { await card('headings').getByLabel('Above the fresh products', { exact: true }).fill(T('fresh')); await saved('headings'); });
  await check('8 Our Story: text, heading and a picture', async () => {
    const c = card('story');
    await c.getByLabel('The story', { exact: true }).fill(`${T('story')} with **bold words**.\n\nSecond paragraph.`);
    await c.getByLabel('Heading of the story').fill(T('story heading'));
    const n = before.story.pictures.length;
    await c.locator('input[type=file]').setInputFiles(pic(5));
    await c.getByTestId('section-picture').nth(n).getByRole('textbox').first().fill(T('story picture'));
    await saved('story');
  });
  await check('9 founders: title, bio, photo and one more photo', async () => {
    await card('founders').getByTestId('founder-row').first().getByRole('button', { name: 'Edit' }).click();
    const d = p.getByRole('dialog');
    await d.getByLabel('Role').fill(T('role'));
    await d.getByLabel('Bio', { exact: true }).fill(T('bio'));
    await d.getByLabel('Photo', { exact: true }).setInputFiles(pic(6));
    await d.getByText('Uploading…').first().waitFor({ state: 'detached' });
    assert.equal(await d.getByText('Choose').count() + await d.getByRole('alert').count(), 0, 'no error');
    await d.getByLabel('Another photo').setInputFiles(pic(7));
    await d.getByTestId('more-photo').first().waitFor();
    await d.getByRole('button', { name: 'Save' }).click();
    await d.waitFor({ state: 'detached' });
    assert.notEqual((await call('GET', '/website')).people[0].photoId, before.people[0].photoId, 'a new photo');
  });
  await check('10 gallery: a picture with a caption', async () => {
    const f = p.getByTestId('gallery-upload');
    await f.locator('input[type=file]').setInputFiles(pic(8));
    await f.getByLabel('Alt text (required)').fill(T('gallery alt'));
    await f.getByLabel('Caption (optional)').fill(T('caption'));
    await f.getByRole('button', { name: 'Add picture' }).click();
    await card('gallery').getByText(T('caption')).waitFor();
  });
  await check('11 a review', async () => {
    await card('reviews').getByRole('button', { name: 'Add a review' }).click();
    const d = p.getByRole('dialog');
    await d.getByLabel('Name as shown').fill('Synthetic R.');
    await d.getByLabel('Review', { exact: true }).fill(T('review'));
    await d.getByRole('button', { name: 'Save' }).click();
    await d.waitFor({ state: 'detached' });
  });
  await check('12 an FAQ', async () => {
    const c = card('faqs');
    await c.getByRole('button', { name: 'Add a question' }).click();
    const d = p.getByRole('dialog');
    await d.getByLabel(/Question/).fill(T('question'));
    await d.getByLabel(/Answer/).fill(T('answer'));
    await d.getByRole('button', { name: 'Save' }).click();
    await d.waitFor({ state: 'detached' });
  });
  await check('13 trust boxes and the last line', async () => {
    const c = card('footer');
    await c.getByLabel('Box 1: title').fill(T('box'));
    await c.getByLabel('Last line, on the right').fill(T('note'));
    await saved('footer');
  });
  await check('14 a policy', async () => { await card('policy-refund').getByLabel('Text', { exact: true }).fill(T('refund')); await saved('policy-refund'); });
  await check('15 Google and sharing: title and picture', async () => {
    const c = card('seo');
    await c.getByLabel('Page title').fill(T('page title'));
    await c.locator('input[type=file]').setInputFiles(pic(9));
    await c.getByTestId('section-picture').getByRole('textbox').first().fill(T('share picture'));
    await saved('seo');
  });
  await check('16 products: ingredients and how to use', async () => {
    await go('/products');
    await p.getByLabel('Search products').fill(product.sku);
    await p.getByRole('row').filter({ hasText: product.sku }).getByRole('button', { name: 'Edit' }).click();
    await p.locator('#photos').getByText(T('photo 4')).waitFor(); // the same photos as in Settings
    await p.getByLabel('Ingredients (on the website)').fill(T('ingredients'));
    await p.getByLabel('How to use (on the website)').fill(T('how to'));
    await p.getByRole('button', { name: 'Save changes' }).click();
    await p.getByText(/^Saved /).waitFor();
  });
  await p.screenshot({ path: `${OUT}/ops-after-changes.png` });

  // ---------- the website shows it ----------
  let took = 0;
  await check('W0 the website shows the change within 60 s', async () => { took = await until('/', T('page title')); console.log(`  after ${took} s`); assert.ok(took <= 65); });
  await see('/');
  const has = async (words, where = s.locator('body')) => assert.ok((await where.innerText()).includes(words), `shows "${words}"`);
  await check('W1 tagline, email, links in the footer', async () => {
    const f = s.locator('footer');
    await has(T('tagline'), f); await has(`synthetic${stamp}@example.com`, f); await has(T('note'), f);
    assert.equal(await f.getByTestId('social-instagram').getAttribute('href'), `https://instagram.com/synthetic.${stamp}`);
    assert.equal(await f.getByTestId('social-facebook').getAttribute('href'), `https://facebook.com/synthetic.fb.${stamp}`);
  });
  await check('W3 the band', async () => { assert.match(await s.getByTestId('promo').innerText(), new RegExp(T('band'))); assert.equal(await s.getByTestId('promo').getAttribute('data-speed'), 'fast'); });
  await check('W4 the hero, with pictures that fade on by themselves', async () => {
    const h = s.getByTestId('hero');
    await has(T('headline'), h); await has(T('label').toUpperCase(), h);
    assert.equal(await h.getByRole('link', { name: 'Synthetic button' }).getAttribute('href'), '/contact');
    await has(T('feature'));
    const pics = s.getByTestId('hero-pictures');
    const on = () => pics.locator('img.is-on').getAttribute('alt');
    assert.ok(await pics.locator('img.is-on').evaluate((i) => i.complete && i.naturalWidth > 0), 'the picture loads');
    await s.screenshot({ path: `${OUT}/shop-hero.png` });
    const first = await on();
    await s.waitForFunction((x) => document.querySelector('[data-testid=hero-pictures] img.is-on')?.alt !== x, first, { timeout: 9000 });
  });
  await check('W5 the moving products: her title, only the picked product, with its photo', async () => {
    const c = s.getByTestId('our-products').first();
    await has(T('products'), c);
    assert.equal(await c.getByRole('group').filter({ has: s.locator('article') }).count(), 1);
    await c.scrollIntoViewIfNeeded();
    await s.waitForFunction(() => { const i = document.querySelector('[data-testid=our-products] img.bx-photo'); return i?.complete && i.naturalWidth > 0; });
  });
  await check('W7 title on Home, trust box, gallery on its page', async () => { await has(T('fresh')); await has(T('box')); });
  await check('W15 the page title and the sharing picture', async () => {
    assert.equal(await s.title(), T('page title'));
    assert.match(await s.locator('meta[property="og:image"]').first().getAttribute('content'), /\/media\/[0-9a-f-]{36}$/);
  });
  await check('W6 the product page: main photo first with its words, ingredients, how to use', async () => {
    await see(`/shop?q=${encodeURIComponent(product.productName)}`);
    const a = s.locator('article a.bx-pimg').first();
    assert.equal(await a.locator('img.bx-photo').count(), 1, 'the card shows the photo');
    await see(await a.getAttribute('href'));
    assert.equal(await s.locator('.bx-gallery img').first().getAttribute('alt'), T('photo 4'));
    const html = await s.content();
    for (const w of [T('ingredients'), T('how to')]) assert.ok(html.includes(w), w);
    await s.screenshot({ path: `${OUT}/shop-product.png` });
  });
  await check('W8–W10 Our Story: story, founder and gallery', async () => {
    await see('/about');
    for (const w of [T('story'), T('story heading'), T('role'), T('bio'), T('caption')]) await has(w);
    assert.equal(await s.getByTestId('story-text').locator('strong').first().innerText(), 'bold words');
    assert.ok(await s.getByTestId('story-pictures').locator(`img[alt="${T('story picture')}"]`).count());
    assert.ok(await s.getByTestId('founder-more').locator('img').count());
    await s.screenshot({ path: `${OUT}/shop-story.png`, fullPage: true });
  });
  await check('W11, W12, W14 reviews, FAQs and policy', async () => {
    await see('/policies/faqs'); await has(T('question'));
    await see('/policies/refund'); await has(T('refund'));
    await s.getByTestId('reviews-tab').click();
    await s.getByTestId('reviews-panel').getByText(T('review')).waitFor({ timeout: 65_000 });
  });

  // ---------- put everything back ----------
  await check('R everything put back, in the staff system and on the website', async () => {
    await restore();
    const now = await call('GET', '/website');
    // The same words, order and number of pictures; a put-back photo has a new id.
    const plain = (v) => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !['photoId', 'photo', 'updatedAt'].includes(k)).map(([k, x]) => [k, plain(x)])) : v);
    for (const k of Object.keys(before)) assert.deepEqual(plain(now[k]), plain(before[k]), k);
    const t = before.seo.title.replaceAll('&', '&amp;');
    await until('/', `<title>${t}</title>`);
    assert.ok(!(await (await shop.request.get(`${SHOP}/`)).text()).includes(stamp), 'no synthetic words left on Home');
    assert.equal((await call('GET', `/website/products/${product.id}/photos`)).length, photosBefore, 'the product photos');
  });

  if (!WINDOW) {
    await check('band and moving products can be switched off', async () => {
      await call('PUT', '/website/band', { ...before.band, enabled: false });
      await call('PUT', '/website/carousel', { ...before.carousel, enabled: false });
      try {
        for (let i = 0; i < 16; i++) { await see('/'); if (!(await s.getByTestId('promo').count())) break; await s.waitForTimeout(4500); }
        assert.equal(await s.getByTestId('promo').count(), 0);
        assert.equal(await s.getByTestId('our-products').count(), 0);
      } finally { await call('PUT', '/website/band', before.band); await call('PUT', '/website/carousel', before.carousel); }
    });
    await check('Staff: no Settings in the menu, the page and the API refuse', async () => {
      const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
      const q = await c.newPage();
      let token = '';
      q.on('request', (r) => { const a = r.headers().authorization; if (a) token = a; });
      await q.goto(`${OPS}/login`);
      await q.getByLabel('Email').fill(STAFF.email);
      await q.getByLabel('Password', { exact: true }).fill(STAFF.password);
      await q.getByRole('button', { name: /sign in|log in/i }).click();
      await q.waitForURL((u) => u.pathname !== '/login');
      await q.waitForLoadState('networkidle');
      assert.equal(await q.getByRole('link', { name: 'Settings', exact: true }).count(), 0);
      await q.evaluate(() => window.next.router.push('/settings#website'));
      await q.waitForTimeout(2500);
      assert.equal(await q.getByTestId('website-settings').count(), 0);
      for (const [m, path] of [['GET', '/website'], ['PUT', '/website/hero'], ['GET', `/website/products/${product.id}/photos`]]) assert.equal((await fetch(API + path, { method: m, headers: { authorization: token } })).status, 403, path);
      await c.close();
    });
  }
} finally {
  await restore().catch((e) => { console.log('FAIL restore', e.message); results.push(['restore', false]); });
}
const ok = results.filter(([, x]) => x).length;
console.log(`${ok}/${results.length} passed`);
process.exit(ok === results.length ? 0 : 1);
