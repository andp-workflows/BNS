// TASK-30: the same staff-system pictures before and after the merge, from a browser window that is already signed in.
// Read only: anything but reading is stopped before it leaves the window (signing in again is allowed).
//   OPS=https://… OUT=… node e2e/whatsnew-ops.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, SIZES } from './pw.mjs';
const { OPS, OUT } = process.env; mkdirSync(OUT, { recursive: true });
const only = process.env.ONLY?.split(',');
const b = await chromium.connectOverCDP(process.env.WINDOW ?? 'http://127.0.0.1:9333');
const ctx = b.contexts()[0];
let stopped = 0;
for (const w of (process.env.W ?? '1440,390').split(',').map(Number)) {
  const p = ctx.pages().find((x) => x.url().startsWith(OPS)); // the sign-in lives in this tab only
  if (!p || new URL(p.url()).pathname === '/login') { console.log('NOT SIGNED IN'); process.exit(1); }
  p.setDefaultTimeout(20_000);
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setDeviceMetricsOverride', { ...SIZES[w], deviceScaleFactor: 1, mobile: w < 601 });
  await p.route('**/*', (r) => (['GET', 'OPTIONS'].includes(r.request().method()) || /\/auth\/refresh/.test(r.request().url()) || !r.request().url().includes('onrender.com') ? r.fallback() : (stopped++, console.log('STOPPED', r.request().method(), r.request().url()), r.abort())));
  const settle = async () => { await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForFunction(() => !/Loading|Connecting/.test(document.body.innerText), null, { timeout: 15_000 }).catch(() => {}); await p.waitForTimeout(500); };
  // Moves inside the open page: every full reload asks for a new sign-in token, and there is a limit on those.
  const go = async (path) => {
    if (new URL(p.url()).pathname === '/login') throw new Error('signed out');
    const push = async (to) => { await p.evaluate((x) => window.next.router.push(x), to); await p.waitForFunction((x) => location.pathname === x, to.split(/[?#]/)[0]); await settle(); };
    if (new URL(p.url()).pathname === path.split(/[?#]/)[0]) await push(path.startsWith('/customers') ? '/products' : '/customers');
    await push(path);
  };
  // Real customers' names and numbers stay out of the pictures.
  const names = new Set();
  p.on('response', async (r) => { if (r.url().includes('onrender.com')) for (const m of (await r.text().catch(() => '')).matchAll(/"customerName":"([^"]+)"/g)) if (!/^(Synthetic|Sample|Demo|Walk)/i.test(m[1])) names.add(m[1]); });
  const mask = () => p.evaluate((list) => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { let t = n.data; for (const x of list) t = t.replaceAll(x, 'Customer A'); t = t.replace(/(?<!\d)(?!90000)[6-9]\d{9}(?!\d)/g, '9XXXXXXXXX'); if (t !== n.data) n.data = t; }
  }, [...names]);
  const shot = async (n) => { await mask(); const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${OUT}/ops-${n}-${w}.png`, Buffer.from(r.data, 'base64')); console.log(n, w); };
  const step = async (n, f) => { if (only && !only.includes(n)) return; try { await f(); await settle(); await shot(n); } catch (e) { console.log('MISSED', n, w, String(e.message).split('\n')[0]); } };
  const list = (await import(process.env.STEPS ?? './whatsnew-steps-before.mjs')).default;
  await list({ p, go, step, w, settle });
  await p.unrouteAll({ behavior: 'ignoreErrors' });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
}
console.log('stopped', stopped);
process.exit(0); // the window stays open
