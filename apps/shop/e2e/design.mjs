// Draws an approved design screen (docs/design/shop/screens/*.dc.html) with its own sample data, for side-by-side checks.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../../docs/design/shop', import.meta.url));
const css = readFileSync(`${dir}/bhini-shop-reference.css`, 'utf8');

/** `act(state)` may change the sample state before drawing (for example the billing step). */
export async function drawDesign(page, name, { props = {}, state = {} } = {}) {
  const src = readFileSync(`${dir}/screens/${name}.dc.html`, 'utf8');
  const body = src.slice(src.indexOf('</helmet>') + 9, src.indexOf('</x-dc>'));
  const logic = src.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1];
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${css}</style><style>body{margin:0}*{box-sizing:border-box}a{color:#4E5E3E}</style></head><body><div id="tpl" hidden></div><div id="out"></div></body></html>`, { waitUntil: 'networkidle' }).catch(() => undefined);
  await page.evaluate(({ body, logic, props, state }) => {
    class DCLogic { constructor(p) { this.props = p; } setState(s) { Object.assign(this.state, s); } }
    const Component = new Function('DCLogic', `${logic}; return Component;`)(DCLogic);
    const c = new Component(props);
    Object.assign(c.state, state);
    const vals = c.renderVals();
    const get = (path, scope) => path.trim().split('.').reduce((o, k) => (o == null ? undefined : o[k]), scope);
    const fill = (s, scope) => s.replace(/\{\{([^}]+)\}\}/g, (_, p) => get(p, scope) ?? '');
    const value = (s, scope) => get(s.replace(/[{}]/g, ''), scope);
    const draw = (node, scope, into) => {
      if (node.nodeType === 3) return into.append(fill(node.data, scope));
      if (node.nodeType !== 1) return;
      const tag = node.localName;
      if (tag === 'sc-if') { if (value(node.getAttribute('value'), scope)) node.childNodes.forEach((n) => draw(n, scope, into)); return; }
      if (tag === 'sc-for') { for (const it of value(node.getAttribute('list'), scope) ?? []) node.childNodes.forEach((n) => draw(n, { ...scope, [node.getAttribute('as')]: it }, into)); return; }
      const el = document.importNode(node, false);
      for (const a of [...el.attributes]) {
        if (/^on/i.test(a.name)) el.removeAttribute(a.name);
        else if (a.name === 'checked') { if (value(a.value, scope)) el.checked = true; else el.removeAttribute('checked'); }
        else el.setAttribute(a.name, fill(a.value, scope));
      }
      node.childNodes.forEach((n) => draw(n, scope, el));
      into.append(el);
    };
    const t = document.createElement('template');
    t.innerHTML = body;
    const out = document.getElementById('out');
    out.replaceChildren();
    t.content.childNodes.forEach((n) => draw(n, vals, out));
    // The "viewing as" switch is a design aid only.
    for (const s of out.querySelectorAll('span')) if (s.textContent.startsWith('Design preview')) s.parentElement.remove();
  }, { body, logic, props, state });
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(400);
}
