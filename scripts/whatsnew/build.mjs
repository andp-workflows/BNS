// TASK-30 §6b: "What's new for you" as PDF (A4 landscape), WHATS_NEW.md and WHATS_NEW_SHORT.md.
//   node scripts/whatsnew/build.mjs [where to put the PDF]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from '../../apps/shop/e2e/pw.mjs';
import { GROUPS, ITEMS } from './items.mjs';
import { PICS } from './pics.mjs';

const DIR = fileURLToPath(new URL('../../verification/TASK-30/', import.meta.url));
const OUT = process.argv[2] ?? `${DIR}Bhini_Whats_New.pdf`;
const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
/** One cropped picture that fits into W × H mm, with a box around what changed. */
const crop = ([file, x, y, w, h, box], W, H) => {
  const png = readFileSync(DIR + file), k = Math.min(W / w, H / h), iw = png.readUInt32BE(16), ih = png.readUInt32BE(20);
  if (x + w > iw || y + h > ih) throw new Error(`${file}: the crop is outside ${iw} × ${ih}`);
  const mm = (v) => `${(v * k).toFixed(2)}mm`;
  return `<div class="pic" style="width:${mm(w)};height:${mm(h)}"><img src="data:image/png;base64,${png.toString('base64')}" style="width:${mm(iw)};left:${mm(-x)};top:${mm(-y)}">${box ? `<i style="left:${mm(box[0] - x)};top:${mm(box[1] - y)};width:${mm(box[2])};height:${mm(box[3])}"></i>` : ''}</div>`;
};
const page = (it) => {
  const { b = [], a, stack } = PICS[it.id];
  const cols = b.length ? [['Before', b], ['After', a]] : [['New', a]];
  const W = b.length ? 131 : 268, H = 122;
  return `<section><header><small>${esc(it.g)}</small><h2>${esc(it.t)}</h2></header><div class="cols">${cols.map(([l, p]) => `<figure><figcaption class="${l}">${l}</figcaption><div class="row${stack ? ' stack' : ''}">${p.map((x) => (stack ? crop(x, W, (H - 4 * (p.length - 1)) / p.length) : crop(x, (W - 5 * (p.length - 1)) / p.length, H))).join('')}</div></figure>`).join('')}</div>
<dl><dt>What changed</dt><dd>${esc(it.did)}</dd><dt>How to use it</dt><dd>${esc(it.use)}</dd></dl><p class="asked">You asked on 25 Dec: ${esc(it.asked)}${/[?.]$/.test(it.asked) ? '' : '.'}</p></section>`;
};
const CSS = `@page{size:A4 landscape;margin:0}*{box-sizing:border-box}body{margin:0;font:13pt/1.4 "Merriweather Sans","Segoe UI",sans-serif;color:#1f1d1a}
section{width:297mm;height:209.5mm;padding:11mm 14mm 9mm;break-after:page;display:flex;flex-direction:column;background:#fbf7ef;overflow:hidden}section:last-child{break-after:auto}
header small{font-size:11pt;color:#4e5e3e;font-weight:700}h2{font-size:25pt;line-height:1.15;margin:0 0 4mm;color:#1f1d1a}
.cols{display:flex;gap:6mm;min-height:0}figure{margin:0}figcaption{display:inline-block;font-weight:700;font-size:11pt;padding:.6mm 3.5mm;border-radius:4mm;margin-bottom:2mm;background:#e9d9bd}.After,.New{background:#4e5e3e;color:#fff}
.row{display:flex;gap:5mm;align-items:flex-start}.stack{flex-direction:column;gap:4mm}.pic{position:relative;overflow:hidden;border:.35mm solid #d3c5ab;border-radius:2mm;background:#fff}.pic img{position:absolute;max-width:none}.pic i{position:absolute;border:1mm solid #b88a4a;border-radius:2mm;box-shadow:0 0 0 .4mm #fff}
dl{display:grid;grid-template-columns:34mm 1fr;gap:1mm 4mm;margin:6mm 0 1.5mm}dt{font-weight:700;color:#4e5e3e}dd{margin:0}.asked{margin:0;font-size:11pt;color:#5f5a52}
.cover{justify-content:center;gap:5mm}.cover h1{font-size:46pt;line-height:1.1;margin:0;color:#4e5e3e}.cover p{margin:0;font-size:16pt}.list{columns:2;column-gap:12mm;margin:0;padding:0;list-style:none;font-size:13pt}.list li{break-inside:avoid;margin:0 0 2.2mm}.list b{display:block;color:#4e5e3e;margin-top:3mm;font-size:14pt}`;
const last = 'Plus many fixes behind the scenes so it works reliably.';
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Bhini Naturals: what's new for you</title><style>${CSS}</style><body>
<section class="cover"><h1>What’s new for you</h1><p>Bhini Naturals, December 2026</p><p>What you asked for on 25 December, before and after.<br>The people and numbers in the pictures are made up.</p></section>
${ITEMS.map(page).join('\n')}
<section><header><h2>All of it on one page</h2></header><ul class="list">${GROUPS.map((g) => `<li><b>${esc(g)}</b>${ITEMS.filter((i) => i.g === g).map((i) => `<p style="margin:0 0 2.2mm">${esc(i.short)}</p>`).join('')}</li>`).join('')}</ul><p style="margin-top:auto;font-weight:700">${last}</p></section></body></html>`;
const b = await launch(), p = await b.newPage();
await p.setContent(html, { waitUntil: 'load' });
await p.evaluate(() => document.fonts.ready);
const over = await p.evaluate(() => [...document.querySelectorAll('section')].filter((s) => s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1).map((s) => s.querySelector('h1,h2').textContent));
if (over.length) { console.log('TOO FULL:', over.join('; ')); process.exitCode = 1; }
await p.pdf({ path: OUT, printBackground: true, preferCSSPageSize: true, tagged: true });
await b.close();
const pic = (x) => `![${x[0]}](${x[0]})`;
writeFileSync(`${DIR}WHATS_NEW.md`, `# What's new for you\n\nMade by \`scripts/whatsnew/build.mjs\`. The PDF shows the same pictures cropped, with the change marked.\n\n${GROUPS.map((g) => `## ${g}\n\n${ITEMS.filter((i) => i.g === g).map((i) => { const { b: x = [], a } = PICS[i.id]; return `### ${i.t}\n${x.length ? `| Before | After |\n|---|---|\n| ${x.map(pic).join(' ')} | ${a.map(pic).join(' ')} |` : `**New**\n\n${a.map(pic).join(' ')}`}\n\n- What changed: ${i.did}\n- How to use it: ${i.use}\n- You asked on 25 Dec: ${i.asked}${/[?.]$/.test(i.asked) ? '' : '.'}\n`; }).join('\n')}`).join('\n')}\n${last}\n`);
writeFileSync(`${DIR}WHATS_NEW_SHORT.md`, `# What's new, one line each\n\n${GROUPS.map((g) => `**${g}**\n${ITEMS.filter((i) => i.g === g).map((i) => `- ${i.short}`).join('\n')}\n`).join('\n')}\n${last}\n`);
console.log(`${ITEMS.length + 2} pages: ${OUT}`);
