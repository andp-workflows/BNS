// TASK-29: builds the user manual (A4) and the quick cards (A5) from docs/manual/manual.md and docs/quick-cards/cards.md.
// It first looks for every **bold** word on the real screens (docs/manual/labels.json, written by apps/shop/e2e/manual-tour.mjs)
// and stops when one is not there.   node scripts/manual-build.mjs [--check]
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { launch } from '../apps/shop/e2e/pw.mjs';

const at = (f) => new URL(`../docs/${f}`, import.meta.url);
const text = (f) => readFileSync(at(f), 'utf8').replaceAll('\r\n', '\n');
const labels = JSON.parse(text('manual/labels.json'));
const everything = Object.values(labels).flat();
// Bold for a different reason than being on a screen.
const PROSE = new Set(['The staff system', 'The website', 'bold', 'Owner', 'same name', 'Invoice', 'Order', 'Running low:', 'UPI:', 'Somebody with a pre-order', 'Somebody without a pre-order', 'A gift, a sample, something broken:', 'The green band', 'Staff', 'Managing your website']);
const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').replace(/ \([^)]*\)$|, e\.g\..*$|, the same for.*$/, '').replace(/[*:]+$/, '').trim();
let missing = 0, checked = 0;
function check(name, body, sections) {
  const words = new Set((sections.includes('all') ? everything : sections.flatMap((x) => labels[x] ?? [])).map(norm));
  for (const [, l] of body.matchAll(/\*\*([^*]+)\*\*/g)) {
    if (PROSE.has(l)) continue;
    checked++;
    if (!words.has(norm(l))) { missing++; console.log(`NOT ON THE SCREEN  ${name}: ${l}`); }
  }
}

const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const inline = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>').replace(/`([^`]+)`/g, '<b>$1</b>');
const img = (n) => `data:image/jpeg;base64,${readFileSync(at(`manual/img/${n}.jpg`)).toString('base64')}`;
const phone = (n) => /^phone|-390$/.test(n);
function html(md) {
  const out = [];
  let list = '';
  const close = () => { if (list) out.push(`</${list}>`); list = ''; };
  const lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    let m;
    if ((m = /^(\d+\.|-) (.*)/.exec(l))) {
      const kind = m[1] === '-' ? 'ul' : 'ol';
      if (list !== kind) { close(); out.push(`<${kind}>`); list = kind; }
      out.push(`<li>${inline(m[2])}</li>`);
      continue;
    }
    close();
    if ((m = /^(#{2,3}) (.*)/.exec(l))) out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
    else if ((m = /^!\[(.*)\]\((.*)\)/.exec(l))) { const n = m[2].split(','); out.push(`<figure class="${phone(n[0]) ? 'phones' : ''} n${n.length}"><div>${n.map((x) => `<img src="${img(x)}" alt="">`).join('')}</div><figcaption>${inline(m[1])}</figcaption></figure>`); }
    else if (l.startsWith('|')) {
      const rows = [];
      for (; lines[i]?.startsWith('|'); i++) if (!/^\|[-|]+$/.test(lines[i])) rows.push(lines[i].slice(1, -1).split('|').map((c) => inline(c.trim())));
      i--;
      out.push(`<table><thead><tr>${rows[0].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    } else if (l.trim() && !l.startsWith('<!--')) out.push(`<p>${inline(l)}</p>`);
  }
  close();
  return out.join('\n');
}

// ---------- the text, checked ----------
const parts = text('manual/manual.md').split(/^(?=## )/m).filter((s) => s.trim()).map((body) => ({ title: /^## (.*)/.exec(body)[1], sections: /<!-- (.*?) -->/.exec(body)[1].split(','), body }));
for (const p of parts) check(p.title, p.body, p.sections);
parts.push({ title: 'Glossary', body: `## Glossary\n${text('GLOSSARY.md').split('\nRules for')[0].split('\n').filter((l) => l.startsWith('|')).map((l) => l.replace(/\|[^|]*\|$/, '|')).join('\n')}\n` });
const cards = text('quick-cards/cards.md').split(/^(?=## )/m).filter((s) => s.startsWith('## '));
for (const c of cards) check(`card ${/^## (.*)/.exec(c)[1]}`, c, /<!-- (.*?) -->/.exec(c)[1].split(','));
console.log(`${checked} button names and labels checked, ${missing} not found`);
if (missing) process.exit(1);
if (process.argv.includes('--check')) process.exit(0);

const CSS = `@page{size:A4;margin:16mm 16mm 18mm}*{box-sizing:border-box}body{font:11.5pt/1.5 "Merriweather Sans","Segoe UI",sans-serif;color:#1f1d1a;margin:0}
h1{font-size:30pt;line-height:1.15;margin:0}h2{font-size:21pt;line-height:1.2;margin:0 0 4mm;padding-bottom:2.5mm;border-bottom:1.5pt solid #c8a77a;color:#3d4a31}h3{font-size:14pt;margin:7mm 0 2mm;color:#4e5e3e}h2,h3{break-after:avoid}
section{break-before:page}p,ul,ol{margin:0 0 3mm}ul,ol{padding-left:7mm}li{margin:0 0 1.4mm}li::marker{font-weight:700;color:#4e5e3e}b{font-weight:700}
figure{margin:4mm 0 5mm;break-inside:avoid}figure div{display:flex;gap:5mm;justify-content:center}figure img{width:100%;border:.75pt solid #d9cfbf;border-radius:2.5mm}figure.phones img{width:52mm}figure.phones.n1 img{width:56mm}figcaption{text-align:center;font-size:9.5pt;color:#5f5a52;margin-top:1.5mm}
table{width:100%;border-collapse:collapse;margin:2mm 0 5mm;font-size:10.5pt}th{text-align:left;background:#f3e8d3}th,td{border:.75pt solid #d9cfbf;padding:2mm 2.5mm;vertical-align:top}tr{break-inside:avoid}thead{display:table-header-group}
.cover{height:255mm;display:flex;flex-direction:column;justify-content:center;gap:6mm}.cover small{font-size:12pt;color:#5f5a52}.toc{list-style:none;padding:0}.toc li{margin:0 0 .6mm}.toc a{display:flex;gap:2mm;color:inherit;text-decoration:none;padding:1mm 0;border-bottom:.5pt dotted #c9bda9}.toc a b{margin-left:auto}`;
const id = (i) => `s${i + 1}`;
const manual = (pages) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Bhini Naturals User Manual</title><style>${CSS}</style><body>
<div class="cover"><h1>Bhini Naturals<br>User Manual</h1><small>The staff system and the website, click by click.<br>Version 2, 27-12-2026. The pictures show made-up people and products.</small></div>
<section><h2>Contents</h2><ol class="toc">${parts.map((p, i) => `<li><a href="#${id(i)}">${i + 1}. ${esc(p.title)}<b>${pages[i] ?? ''}</b></a></li>`).join('')}</ol></section>
${parts.map((p, i) => `<section id="${id(i)}">${html(p.body.replace(/^## (.*)/, (_, t) => `## ${i + 1}. ${t}`))}</section>`).join('\n')}</body></html>`;

const b = await launch();
const page = await b.newPage();
async function pdf(content, file, o) {
  await page.setContent(content, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: file, printBackground: true, preferCSSPageSize: true, outline: true, tagged: true, ...o });
}
const path = (f) => decodeURIComponent(at(f).pathname).replace(/^\/(\w:)/, '$1');
const OUT = path('manual/Bhini_Naturals_User_Manual.pdf');
const foot = { displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font:8pt Segoe UI,sans-serif;width:100%;padding:0 16mm;color:#5f5a52;display:flex;justify-content:space-between"><span>Bhini Naturals User Manual</span><span class="pageNumber"></span></div>' };
await pdf(manual([]), OUT, foot);
// Second pass: the contents page gets the page numbers found in the first.
const txt = spawnSync('pdftotext', ['-layout', OUT, '-'], { encoding: 'utf8', maxBuffer: 1e8 }).stdout.split('\f');
const pages = parts.map((p, i) => { const n = txt.findLastIndex((t, k) => k > 1 && t.trimStart().startsWith(`${i + 1}. ${p.title}`)); if (n < 0) throw new Error(`no page for ${p.title}`); return n + 1; });
await pdf(manual(pages), OUT, foot);
console.log(`manual: ${txt.length - 1} pages; ${parts.map((p, i) => `${p.title} ${pages[i]}`).join(', ')}`);

// ---------- quick cards, A5 ----------
const CARD = `@page{size:A5;margin:8mm}*{box-sizing:border-box}body{font:14pt/1.3 "Merriweather Sans","Segoe UI",sans-serif;color:#1f1d1a;margin:0}
.card{break-after:page;height:192mm;display:flex;flex-direction:column}.card:last-child{break-after:auto}h2{font-size:21pt;line-height:1.1;margin:0;color:#3d4a31}small{font-size:11pt;color:#5f5a52;border-bottom:1.5pt solid #c8a77a;padding-bottom:2mm;margin-bottom:3mm}
.step{display:grid;grid-template-columns:1fr var(--w);gap:5mm;align-items:center;flex:1;min-height:0;border-bottom:.75pt solid #e4d9c6;padding:2mm 0}.step:last-child{border:0}.step p{margin:0;display:flex;gap:3mm}.step i{font-style:normal;flex:none;width:9mm;height:9mm;border-radius:9mm;background:#4e5e3e;color:#fff;font-weight:700;display:grid;place-items:center}.step .im{height:100%;max-height:57mm;min-height:0;overflow:hidden;border:.75pt solid #d9cfbf;border-radius:2.5mm}.step img{display:block;max-width:none}`;
function card(md) {
  const [, title] = /^## (.*)/.exec(md), who = /^> (.*)/m.exec(md)[1];
  const steps = [...md.matchAll(/^\d+\. (.*?)(?: \[([\w-]+) (\d+)(?: (\d+))?\])?$/gm)];
  return { title, pages: Array.from({ length: Math.ceil(steps.length / 3) }, (_, k) => `<div class="card"><h2>${esc(title)}</h2><small>${inline(who)}${steps.length > 3 ? ` · side ${k + 1} of ${Math.ceil(steps.length / 3)}` : ''}</small>${steps.slice(k * 3, k * 3 + 3).map((s, i) => `<div class="step" style="--w:${phone(s[2] ?? '') ? '46mm' : '72mm'}"><p><i>${k * 3 + i + 1}</i><span>${inline(s[1])}</span></p><div class="im">${s[2] ? `<img style="${s[4] ? `width:190%;margin:-${s[4] * 1.9}% 0 0 -${s[3] * 1.9}%` : `width:100%;margin-top:-${s[3]}%`}" src="${img(s[2])}">` : ''}</div></div>`).join('')}</div>`) };
}
const wrap = (x) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Bhini Naturals quick cards</title><style>${CARD}</style><body>${x.join('')}</body></html>`;
const all = cards.map(card);
for (const [i, c] of all.slice(0, -1).entries()) await pdf(wrap(c.pages), path(`quick-cards/${i + 1}-${c.title.toLowerCase().replace(/[^a-z]+/g, '-')}.pdf`));
await pdf(wrap(all.at(-1).pages), path('quick-cards/owner-website.pdf')); // the name TASK-30 asks for
await pdf(wrap(all.flatMap((c) => c.pages)), path('quick-cards/Bhini_Quick_Cards.pdf'));
console.log(`cards: ${all.map((c) => `${c.title} ${c.pages.length}`).join(', ')}`);
await b.close();
