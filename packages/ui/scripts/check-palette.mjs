// TASK-15: fail if any Tailwind default palette class is used (only the Bhini palette is allowed).
// Usage: node check-palette.mjs <dir> [<dir> ...]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const FAMILIES = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const bad = new RegExp(`\\b(?:[a-z-]+:)*(?:bg|text|border|ring|divide|outline|placeholder|accent|fill|stroke|decoration|from|to|via|shadow|caret)-(?:[xytrblse]-)?(?:(?:${FAMILIES})-\\d{2,3}|black)\\b`, 'g');

const hits = [];
function walk(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (n !== 'node_modules' && n !== '.next') walk(p); continue; }
    if (!/\.(tsx?|jsx?|css)$/.test(n)) continue;
    readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
      for (const m of line.matchAll(bad)) hits.push(`${relative(process.cwd(), p)}:${i + 1}: ${m[0]}`);
    });
  }
}
for (const d of process.argv.slice(2)) walk(d);
if (hits.length) {
  console.error(`Palette check failed: ${hits.length} non-palette colour class(es)\n${hits.join('\n')}`);
  process.exit(1);
}
console.log('Palette check passed: only Bhini palette colours are used.');
