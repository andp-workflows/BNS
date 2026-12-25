// The website has one font: Merriweather Sans, for titles and text. Used by E50, and on the live site:
//   SHOP_PW_DIR=<dir with playwright> SHOP_URL=https://bns-shop.vercel.app OUT=<dir> node e2e/fonts.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const FONT = 'Merriweather Sans';
export const STALE = /font-geist|font-bricolage|\bgeist\b|bricolage/i;

/** Every CSS file the open page links to must be free of the old fonts. */
async function cssIsClean(p, seen) {
  for (const url of await p.evaluate(() => [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => l.href))) {
    if (seen.has(url)) continue;
    const css = await (await p.request.get(url)).text();
    assert.ok(css.includes('Merriweather Sans'), `${url} declares ${FONT}`);
    assert.doesNotMatch(css, STALE, `${url} still names an old font`);
    seen.add(url);
  }
}

/** Every element under `root` that shows text or takes typing; inside a sheet also: nothing overflows or is cut. */
async function look(p, name, root = 'body') {
  const r = await p.evaluate(async ([root, font]) => {
    await document.fonts.ready;
    const top = document.querySelector(root);
    const sheet = root !== 'body';
    const bad = [];
    let n = 0;
    const id = (e) => `<${e.localName} class="${e.getAttribute('class') ?? ''}"> ${(e.textContent || e.placeholder || '').trim().slice(0, 30)}`;
    const box = top.getBoundingClientRect();
    for (const e of [top, ...top.querySelectorAll('*')]) {
      const words = [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim());
      if (e !== top && !words && !/^(input|select|textarea|button)$/.test(e.localName)) continue;
      n++;
      const s = getComputedStyle(e);
      if (!s.fontFamily.replace(/^["']/, '').startsWith(font)) bad.push(`font ${s.fontFamily}: ${id(e)}`);
      const b = e.getBoundingClientRect();
      if (!sheet || !b.width || e.closest('.bx-sr')) continue;
      if (b.left < box.left - 1 || b.right > box.right + 1) bad.push(`outside the sheet: ${id(e)}`);
      if (s.overflowX !== 'visible' && s.display !== 'inline' && e.scrollWidth > e.clientWidth + 1) bad.push(`cut: ${id(e)}`);
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push(`page is ${document.documentElement.scrollWidth} px wide`);
    if (![...document.fonts].some((f) => f.family.replace(/["']/g, '') === font && f.status === 'loaded')) bad.push(`${font} is not loaded`);
    return { n, bad };
  }, [root, FONT]);
  assert.ok(r.n > 0, `${name}: found text`);
  assert.deepEqual(r.bad, [], name);
  return r.n;
}

const starts = async (loc, what) => assert.match(await loc.evaluate((e) => getComputedStyle(e).fontFamily), new RegExp(`^["']?${FONT}`), what);

/** Opens every page, sheet and dialog a customer can reach without ordering. `visitor(width)` gives a fresh page. */
export async function checkFonts(visitor, shop, out) {
  mkdirSync(out, { recursive: true });
  const seen = new Set();
  let texts = 0;
  for (const w of [390, 1440]) {
    const p = await visitor(w);
    const shot = (n) => p.screenshot({ path: `${out}/${n}-${w}.png` });
    const go = async (path) => { await p.goto(shop + path, { waitUntil: 'networkidle' }); await cssIsClean(p, seen); };
    const page = async (n) => { texts += await look(p, `${n} at ${w}`); await shot(n); };
    const dialog = async (n, open, sel) => {
      await open.click();
      const d = p.locator(`${sel}[open]`);
      await d.waitFor();
      await p.waitForTimeout(350);
      await starts(d, `${n} at ${w}`);
      texts += await look(p, `${n} at ${w}`, `${sel}[open]`);
      await shot(n);
      await p.keyboard.press('Escape');
      await d.waitFor({ state: 'detached' });
    };

    await go('/');
    for (const s of ['body', 'h1', 'button', '[data-testid^=card-] b']) await starts(p.locator(s).last(), `${s} at ${w}`);
    await page('home');
    await dialog('contact-dialog', p.locator('footer').getByTestId('contact-button'), '.bx-cdialog');

    await go('/shop');
    await page('shop');
    // Phones open Filter and Sort as sheets; wider screens show the filters and a sort menu on the page.
    if (w === 390) {
      await dialog('sheet-filter', p.getByRole('button', { name: /^Filter/ }), '.bx-sheet[aria-label=Filters]');
      await dialog('sheet-sort', p.getByRole('button', { name: /^Sort:/ }), '.bx-sheet[aria-label=Sort]');
    } else {
      // Not reachable by a click at this width, so ask the element itself.
      for (const d of await p.locator('.bx-sheet').all()) await starts(d, `.bx-sheet at ${w}`);
    }

    await go('/p/hair-oil');
    for (const d of await p.locator('details').all()) await d.evaluate((e) => { e.open = true; });
    await page('product');
    await dialog('product-zoom', p.getByRole('button', { name: /zoom/i }).first(), '.bx-zoom');
    await p.locator('[data-testid=add-to-bag]:visible').first().click();
    await p.waitForTimeout(400);
    await page('product-in-bag');
    await go('/checkout');
    await page('bag-checkout');

    for (const path of ['/about', '/contact', '/account', '/policies/faqs', '/policies/testimonials', '/policies/shipping', '/policies/privacy', '/policies/terms', '/policies/refund', '/no-such-page']) {
      await go(path);
      texts += await look(p, `${path} at ${w}`);
    }
    await p.context().close();
  }
  return `${texts} texts, ${seen.size} CSS files`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { ctxFor, launch } = await import('./pw.mjs');
  const b = await launch();
  try {
    console.log('PASS', await checkFonts(async (w) => (await ctxFor(b, w)).newPage(), process.env.SHOP_URL.replace(/\/+$/, ''), process.env.OUT ?? 'e2e-out/fonts'));
  } finally {
    await b.close();
  }
}
