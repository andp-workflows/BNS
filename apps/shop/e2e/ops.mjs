// TASK-27: what the OPS screen tests share: one signed-in page per person, a tap counter, and the rules every
// screen must keep (one primary button, plain words, 44 px targets, 16 px text for Staff, axe).
import { mkdirSync, writeFileSync } from 'node:fs';
import { call, DB, login, OWNER, PORTS, WEB } from '../../../scripts/demo/lib.mjs';
import { AxeBuilder, ctxFor, launch } from './pw.mjs';

if (!/^bhini_t1[789]_/.test(DB)) throw new Error('these tests run only on disposable databases');
export const OUT = process.env.OUT ?? 'e2e-out';
mkdirSync(OUT, { recursive: true });
export const b = await launch();
export const tag = Date.now().toString(36).slice(-4).toUpperCase();
const token = await login(OWNER.email, OWNER.password);
export const api = async (method, path, body) => (await call(method, path, { token, body })).data;

const results = [];
export async function test(id, title, fn) {
  let line;
  try {
    const note = await fn();
    line = `PASS ${id} ${title}${note ? ` — ${note}` : ''}`;
  } catch (e) {
    line = `FAIL ${id} ${title}: ${String(e.message).split('\n').slice(0, 4).join(' | ')}`;
    let n = 0;
    for (const c of b.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}/fail-${id}-${n++}.png`, fullPage: true }).catch(() => {});
  }
  results.push(line);
  console.log(line);
}
export async function finish(name) {
  await b.close();
  const passed = results.filter((r) => r.startsWith('PASS')).length;
  writeFileSync(`${OUT}/${name}-summary.txt`, `${results.join('\n')}\n\n${passed}/${results.length} passed\n`);
  console.log(`\n${passed}/${results.length} passed`);
  process.exit(passed === results.length ? 0 : 1);
}

const rand = () => 1 + Math.floor(Math.random() * 250);
export async function signIn(who, w) {
  const ctx = await ctxFor(b, w);
  // Each person has their own address, as in real life: the per-address limits stay on and are not shared by all tests.
  const ip = `10.27.${rand()}.${rand()}`;
  await ctx.route((u) => u.port === String(PORTS.api), (r) => void r.continue({ headers: { ...r.request().headers(), 'x-forwarded-for': ip } }).catch(() => {}));
  const p = await ctx.newPage();
  // The share list of the computer can't be used by a test: without it the invoice downloads.
  await p.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { value: undefined }); });
  p.errors = [];
  p.staff = who.email !== OWNER.email;
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.setDefaultTimeout(8_000);
  // OPS allows 10 logins a minute per address (TASK-12): wait a burst out once.
  for (let tries = 0; ; tries++) {
    await p.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await p.fill('#email', who.email);
    await p.fill('#password', who.password);
    await p.click('button[type=submit]');
    try {
      await p.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15_000 });
      return p;
    } catch (e) {
      if (tries) throw e;
      await p.waitForTimeout(61_000);
    }
  }
}
export const goto = async (p, path) => {
  await p.goto(`${WEB}${path}`, { waitUntil: 'networkidle' });
};

/** Counts what a person does: a tap to press or to focus a field, two for a list (open, choose), one to pick a file. */
export class Taps {
  n = 0;
  constructor(p) { this.p = p; }
  async tap(l) { await l.click(); this.n++; }
  async type(l, text) { await l.click(); await l.fill(text); this.n++; }
  async pick(l, option) { await l.selectOption(option); this.n += 2; }
  async file(button, input, file) { await button.waitFor(); await input.setInputFiles(file); this.n += 2; }
  within(budget) {
    if (this.n > budget) throw new Error(`${this.n} taps, the budget is ${budget}`);
    return `${this.n} taps of ${budget}`;
  }
}

const BANNED = /\b(allocations?|venues?|LOCKED|DRAFT|events?)\b/;
const BANNED_STAFF = /\b(allocations?|venues?|locked|draft|events?|SKUs?)\b/i;

/** The rules, on what is on the screen now (a dialog when one is open, else the page). */
export async function screen(p, name) {
  await p.waitForTimeout(250);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  const bad = await p.evaluate(({ staff }) => {
    const root = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].at(-1) ?? document.querySelector('main');
    const seen = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('.sr-only,[aria-hidden=true],[data-bh-close]'); };
    const out = [];
    const name = (e) => (e.getAttribute('aria-label') || e.innerText || e.id || e.tagName).trim().slice(0, 40);
    const primary = [...root.querySelectorAll('button,a')].filter((e) => seen(e) && !e.disabled && e.className.includes?.('bg-sand-500'));
    if (primary.length > 1) out.push(`${primary.length} primary buttons: ${primary.map(name).join(', ')}`);
    for (const e of root.querySelectorAll('button,a[href],select,input:not([type=hidden]),textarea,summary')) {
      if (!seen(e) || e.disabled) continue;
      const box = (e.matches('[type=checkbox],[type=radio]') && e.closest('label')) || e;
      if (box.closest('[data-bh-noprint]') && box.getAttribute('aria-label') === 'Close') continue;
      const h = Math.round(box.getBoundingClientRect().height);
      if (h < 44) out.push(`${h}px target: ${name(e)}`);
    }
    if (staff)
      for (const e of root.querySelectorAll('*')) {
        if (![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) || !seen(e) || e.closest('svg,option')) continue;
        const px = parseFloat(getComputedStyle(e).fontSize);
        if (px < 16) out.push(`${px}px text: ${name(e)}`);
      }
    // An error or refusal must offer the way on: a button or link in it, or the form it belongs to.
    for (const e of root.querySelectorAll('[role=alert]')) if (seen(e) && !e.querySelector('button,a') && !e.closest('form')?.querySelector('button') && !e.parentElement.closest('section,[data-testid],.rounded-\\[22px\\]')?.querySelector('button,a')) out.push(`no way on: ${name(e)}`);
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) out.push('scrolls sideways');
    return { out: [...new Set(out)], text: root.innerText };
  }, { staff: p.staff });
  const word = (p.staff ? BANNED_STAFF : BANNED).exec(bad.text);
  if (word) bad.out.push(`word on screen: ${word[0]}`);
  const axe = await new AxeBuilder({ page: p }).analyze();
  for (const v of axe.violations) bad.out.push(`axe ${v.id}: ${v.nodes[0].target}`);
  if (p.errors.length) bad.out.push(`page error: ${p.errors.splice(0).join('; ')}`);
  if (bad.out.length) throw new Error(`${name}: ${bad.out.slice(0, 8).join(' ; ')}`);
}

/** The step of the market day, by its button. */
export const step = (p, name) => p.getByTestId('market-steps').getByRole('button', { name });
