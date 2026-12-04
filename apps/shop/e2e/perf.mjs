// First-load size and layout shift of the production build: SHOP=http://localhost:5100 node e2e/perf.mjs
import { ctxFor, launch } from './pw.mjs';

const SHOP = process.env.SHOP ?? 'http://localhost:5100';
const b = await launch();
for (const w of [390, 1440])
  for (const path of ['/', '/shop', '/p/hair-oil', '/checkout']) {
    const ctx = await ctxFor(b, w);
    const p = await ctx.newPage();
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable');
    const type = {};
    const size = {};
    cdp.on('Network.responseReceived', (e) => { type[e.requestId] = e.type; });
    cdp.on('Network.loadingFinished', (e) => { const t = type[e.requestId] ?? 'Other'; size[t] = (size[t] ?? 0) + e.encodedDataLength; });
    await p.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    const t0 = Date.now();
    await p.goto(SHOP + path, { waitUntil: 'load' });
    const load = Date.now() - t0;
    await p.waitForTimeout(1500);
    const lcp = await p.evaluate(() => new Promise((r) => { new PerformanceObserver((l) => r(Math.round(l.getEntries().at(-1).startTime))).observe({ type: 'largest-contentful-paint', buffered: true }); setTimeout(() => r(0), 500); }));
    const kb = (k) => `${Math.round((size[k] ?? 0) / 1024)} KB`;
    console.log(`${w} ${path.padEnd(12)} JS ${kb('Script')}  CSS ${kb('Stylesheet')}  fonts ${kb('Font')}  HTML ${kb('Document')}  CLS ${(await p.evaluate(() => window.__cls)).toFixed(4)}  LCP ${lcp} ms  load ${load} ms`);
    await ctx.close();
  }
await b.close();
