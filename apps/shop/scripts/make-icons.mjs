// Draws the leaf logo to icon.svg, the app icons and the Open Graph image (run once; the output is committed).
// The logo changed since: the committed icons and og.png hold the official logo, so do not run this over them.
// Playwright is not a dependency of the repo: SHOP_PW_DIR=<folder with node_modules/playwright> node scripts/make-icons.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(`${process.env.SHOP_PW_DIR}/package.json`);
const { chromium } = require('playwright');
const out = fileURLToPath(new URL('../public', import.meta.url));

const leaf = `<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z" fill="#A3B28A" stroke="#4E5E3E" stroke-width="1.5"/><path d="M5 19L15 9" stroke="#4E5E3E" stroke-width="1.5"/>`;
const tile = (inset, rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="${rx}" fill="#F6F1E7"/><g transform="translate(${inset} ${inset}) scale(${(24 - inset * 2) / 24})">${leaf}</g></svg>`;
writeFileSync(`${out}/icon.svg`, tile(2, 5) + '\n');

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
for (const [name, size, svg] of [['icon-192', 192, tile(2, 5)], ['icon-512', 512, tile(2, 5)], ['icon-maskable-512', 512, tile(4.5, 0)], ['apple-touch-icon', 180, tile(3, 0)]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`);
  await page.screenshot({ path: `${out}/icons/${name}.png`, omitBackground: true });
}
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<link href="https://fonts.googleapis.com/css2?family=Merriweather+Sans:wght@400;700;800&display=swap" rel="stylesheet"><body style="margin:0;width:1200px;height:630px;background:#4E5E3E;display:flex;align-items:center;gap:48px;padding:0 90px;box-sizing:border-box;font-family:'Merriweather Sans',sans-serif">
<div style="width:260px;height:260px;border-radius:64px;background:#F6F1E7;display:grid;place-items:center;flex:none"><svg width="190" height="190" viewBox="0 0 24 24">${leaf}</svg></div>
<div><div style="font-size:128px;font-weight:800;letter-spacing:-.04em;color:#FFFFFF;line-height:1">bhini</div><div style="font-size:34px;font-weight:700;letter-spacing:.28em;color:#DDE4CF;text-transform:uppercase">naturals</div><div style="font-size:38px;color:#EDF0E4;margin-top:28px">Small-batch care, made fresh in Pune.</div></div></body>`);
await page.screenshot({ path: `${out}/og.png` });
await browser.close();
console.log('icons and og.png written');
