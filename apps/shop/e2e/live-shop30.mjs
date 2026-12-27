// TASK-30 §6.1: the website as a visitor sees it, on any address. It places one demo order of a synthetic customer (no money).
//   SHOP=https://… OUT=… node e2e/live-shop30.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { ctxFor, launch, swipeLeft } from './pw.mjs';
const { SHOP, OUT, ORDER = '1' } = process.env;
mkdirSync(OUT, { recursive: true });
const b = await launch();
const results = [];
const test = async (n, f) => { try { const x = await f(); results.push(1); console.log(`PASS ${n}${x ? ` — ${x}` : ''}`); } catch (e) { results.push(0); console.log(`FAIL ${n}: ${String(e.message).split('\n').slice(0, 4).join(' | ')}`); } };
const visitor = async (w, more) => { const p = await (await ctxFor(b, w, more)).newPage(); p.setDefaultTimeout(30_000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); return p; };
const go = async (p, path) => { await p.goto(SHOP + path, { waitUntil: 'load' }); await p.locator('h1, h2').first().waitFor(); await p.waitForTimeout(900); };
const shot = (p, n, w) => p.screenshot({ path: `${OUT}/shop-${n}-${w}.png` });
const at = (row) => row.evaluate((e) => Math.round(e.scrollLeft / (e.children[1].offsetLeft - e.children[0].offsetLeft)));
await fetch(SHOP).catch(() => {}); // wakes the server

if (process.env.ONLY !== 'S6') await Promise.all([1440, 390].map(async (w) => {
  await test(`S1 ${w} Merriweather Sans on every text, no market words`, async () => {
    const p = await visitor(w); let n = 0;
    for (const path of ['/', '/shop', '/p/hair-oil', '/about', '/contact', '/checkout', '/account', '/policies/faqs', '/policies/testimonials']) {
      await go(p, path);
      const r = await p.evaluate(() => { let n = 0; const bad = []; for (const e of document.querySelectorAll('body *')) { if (e.closest('script,style,svg,noscript') || ![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue; n++; if (!/merriweather/i.test(getComputedStyle(e).fontFamily)) bad.push(e.textContent.trim().slice(0, 30)); } return { n, bad, loaded: [...document.fonts].some((f) => /merriweather/i.test(f.family) && f.status === 'loaded'), text: document.body.innerText }; });
      assert.deepEqual(r.bad, [], path); assert.ok(r.loaded, `font loaded on ${path}`); n += r.n;
      assert.equal(/farmers?.{0,2}market|\bstall\b|pickup point|market day/i.exec(r.text)?.[0], undefined, path);
    }
    assert.deepEqual(p.errors, []); await p.context().close(); return `${n} texts`;
  });
  await test(`S2 ${w} the band scrolls all the time and stops on pause`, async () => {
    const p = await visitor(w); await go(p, '/');
    const x = () => p.getByTestId('promo-track').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41);
    const xs = []; for (let i = 0; i < 8; i++) { xs.push(await x()); await p.waitForTimeout(500); }
    for (let i = 1; i < 8; i++) assert.notEqual(xs[i], xs[i - 1], 'moved'); await shot(p, 'home', w);
    await p.getByTestId('promo-pause').click(); await p.waitForTimeout(300); const s = await x(); await p.waitForTimeout(1200); assert.equal(await x(), s, 'paused');
    await p.context().close(); return xs.map(Math.round).join(', ');
  });
  await test(`S3 ${w} reduced motion: one message at a time, a new one every 4 s, never frozen`, async () => {
    const p = await visitor(w, { reducedMotion: 'reduce' }); await go(p, '/');
    const one = p.getByTestId('promo-one'), when = []; let last = await one.innerText(); const t0 = Date.now();
    while (Date.now() - t0 < 14_000) { const t = await one.innerText(); if (t !== last) { when.push(Date.now()); last = t; } await p.waitForTimeout(100); }
    await shot(p, 'band-reduced-motion', w); const gaps = when.slice(1).map((v, i) => (v - when[i]) / 1000);
    assert.ok(when.length >= 3 && gaps.every((g) => g > 3.4 && g < 4.8), `changes after ${gaps}`); await p.context().close(); return `changes every ${gaps.join(', ')} s`;
  });
  await test(`S4 ${w} the moving products: by themselves every 4 to 5 s, wait for mouse or touch, swipe, add to the bag`, async () => {
    const p = await visitor(w); await go(p, '/');
    const row = p.getByTestId('our-products-row'); await row.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.mouse.move(2, 2);
    const seen = []; let last = await at(row); const t0 = Date.now();
    while (Date.now() - t0 < 15_500) { const k = await at(row); if (k !== last) { seen.push(Date.now()); last = k; } await p.waitForTimeout(60); }
    const gaps = seen.slice(1).map((v, i) => (v - seen[i]) / 1000);
    assert.ok(seen.length >= 3 && gaps.every((g) => g > 3.8 && g < 5.4), `moves after ${gaps}`); await shot(p, 'carousel', w);
    if (w === 390) { const was = await at(row); await swipeLeft(p, Math.round((await row.boundingBox()).y + 90)); assert.ok(await at(row) > was, 'the swipe moves it'); const k = await at(row); await p.waitForTimeout(3500); assert.equal(await at(row), k, 'it waits after a touch'); }
    else { await row.hover(); await p.waitForTimeout(400); const k = await at(row); await p.waitForTimeout(6000); assert.equal(await at(row), k, 'it waits for the mouse'); }
    await row.locator('.bx-car-slide').nth(await at(row)).getByRole('button', { name: /^Add to bag/ }).click();
    await p.waitForFunction(() => /1 in bag/.test(document.querySelector('[data-testid=bag-live]')?.textContent ?? ''));
    assert.deepEqual(p.errors, []); await p.context().close(); return `every ${gaps.join(', ')} s`;
  });
  await test(`S5 ${w} Our Story with founders and gallery; the Reviews panel`, async () => {
    const p = await visitor(w); await go(p, '/about');
    assert.ok(await p.getByTestId('founder').count() >= 1, 'founders'); const g = p.locator('main img[src*="/media/"], main img[src*="%2Fmedia%2F"]'); assert.ok(await g.count() >= 3, 'pictures');
    for (const i of await g.all()) { await i.scrollIntoViewIfNeeded(); assert.ok(await i.evaluate((e) => (e.complete && e.naturalWidth) || new Promise((ok) => { e.onload = () => ok(1); setTimeout(() => ok(0), 8000); })), 'the picture loads'); }
    await p.getByTestId('founder').first().scrollIntoViewIfNeeded(); await shot(p, 'our-story', w);
    await p.getByTestId('reviews-tab').click(); await p.getByTestId('reviews-panel').getByTestId('review').first().waitFor(); await p.waitForTimeout(400); await shot(p, 'reviews', w);
    await p.keyboard.press('Escape'); await p.getByTestId('reviews-panel').waitFor({ state: 'detached' }); assert.deepEqual(p.errors, []); await p.context().close();
  });
}));
if (ORDER === '1') await test('S6 a demo order from the bag to the thank-you page', async () => {
  const p = await visitor(390); await go(p, '/p/haldi-chandan'); await p.locator('[data-testid=add-to-bag]:visible').first().click(); await p.waitForTimeout(500); await go(p, '/checkout'); assert.match(await p.locator('main').innerText(), /Haldi Chandan/);
  await p.getByLabel('Mobile number').fill('9000000930'); await p.getByLabel('Full name').fill('Synthetic Live Check'); await p.getByRole('textbox', { name: 'Address' }).fill('12 Synthetic Lane, Baner'); await p.getByLabel('Pincode').fill('411045');
  await p.locator('label', { hasText: 'UPI' }).click(); await shot(p, 'checkout', 390);
  await p.locator('[data-testid=pay]:visible, [data-testid=pay-bar]:visible').first().click();
  await p.waitForURL((u) => !u.pathname.startsWith('/checkout'), { timeout: 60_000 });
  const demo = p.getByRole('button', { name: /pay|succe/i }); if (!/\/order\//.test(p.url())) { await shot(p, 'demo-payment', 390); await demo.first().click(); }
  await p.waitForURL(/\/order\/[0-9a-f-]{36}/, { timeout: 60_000 }); await p.waitForTimeout(800); await shot(p, 'thank-you', 390);
  const id = /([0-9a-f-]{36})/.exec(p.url())[1]; assert.match(await p.locator('main').innerText(), /1 × Haldi Chandan/); assert.equal(await p.getByTestId('pay-status').innerText(), '✓ Paid'); assert.deepEqual(p.errors, []); return `order #${id.slice(0, 8)}`;
});
await b.close();
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
