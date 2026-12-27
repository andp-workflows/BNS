// Playwright is not a dependency of this repo. Point SHOP_PW_DIR at any folder whose node_modules has
// `playwright` and `@axe-core/playwright`; the installed Chrome is used (channel: 'chrome').
import { createRequire } from 'node:module';

const require = createRequire(`${process.env.SHOP_PW_DIR ?? 'C:/temp/bhini-verify'}/package.json`);
export const { chromium } = require('playwright');
const axe = require('@axe-core/playwright');
export const AxeBuilder = axe.default ?? axe;
export const launch = (o = {}) => chromium.launch({ channel: 'chrome', headless: true, ...o });

export const SIZES = { 390: { width: 390, height: 844 }, 834: { width: 834, height: 1112 }, 1440: { width: 1440, height: 900 } };
export const ctxFor = (b, w, more = {}) => b.newContext({ viewport: SIZES[w] ?? { width: w, height: 900 }, ...(w < 1025 ? { hasTouch: true, isMobile: w < 601 } : {}), ...more });
/** One finger from right to left (real touch events; Chrome's synthetic scroll gesture moves nothing here). */
export async function swipeLeft(p, y, from = 320, to = 70) {
  const cdp = await p.context().newCDPSession(p);
  const send = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await send('touchStart', from);
  for (let x = from - 10; x >= to; x -= 20) { await send('touchMove', x); await p.waitForTimeout(16); }
  await send('touchEnd');
  await p.waitForTimeout(700);
}
