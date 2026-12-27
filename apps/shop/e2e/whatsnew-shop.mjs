// TASK-30: the same website pictures before and after the merge. Reads pages and fills only the browser's own bag; places no order.
//   BASE=https://… OUT=… node e2e/whatsnew-shop.mjs
import { mkdirSync } from 'node:fs';
import { ctxFor, launch } from './pw.mjs';
const { BASE, OUT } = process.env; mkdirSync(OUT, { recursive: true });
const b = await launch();
await Promise.all((process.env.W ?? '1440,390').split(',').map(Number).map(async (w) => {
  const p = await (await ctxFor(b, w)).newPage(); p.setDefaultTimeout(60_000);
  const shot = async (n) => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/shop-${n}-${w}.png` }); console.log(n, w); };
  const go = async (path) => { await p.goto(BASE + path, { waitUntil: 'load' }); await p.waitForFunction(() => [...document.querySelectorAll('h1, h2')].some((e) => e.offsetWidth) && document.querySelector('footer, header')); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(1200); };
  const only = process.env.ONLY?.split(',');
  const step = async (n, f) => { if (only && !only.includes(n)) return; try { await f(); await shot(n); } catch (e) { console.log('MISSED', n, w, String(e.message).split('\n')[0]); } };
  const h = p.viewportSize().height;
  await step('home-top', () => go('/'));
  await step('home-middle', () => p.evaluate((y) => scrollTo(0, y), h * 0.9));
  await step('home-reviews', () => p.evaluate(() => (document.querySelector('[data-testid=home-reviews]') ?? document.querySelector('[aria-labelledby=fresh]') ?? document.body).scrollIntoView({ block: 'start' })).then(() => p.evaluate(() => scrollBy(0, -120))));
  await step('footer', () => p.evaluate(() => scrollTo(0, document.body.scrollHeight)));
  await step('product', () => go('/p/hair-oil'));
  await step('product-bottom', async () => { await go('/p/hair-oil'); await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); });
  await step('our-story', () => go('/about'));
  await step('our-story-founder', () => p.evaluate(() => (document.querySelector('[data-testid=founder]') ?? document.body).scrollIntoView({ block: 'start' })));
  await step('reviews-tab', async () => { await go('/'); await p.locator('.bx-reviews').click(); await p.waitForTimeout(2500); });
  await step('checkout', async () => { await go('/p/hair-oil'); await p.getByRole('button', { name: /add to bag/i }).first().click(); await p.waitForTimeout(500); await go('/checkout'); });
}));
await b.close();
