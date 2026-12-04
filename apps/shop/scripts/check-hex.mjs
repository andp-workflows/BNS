// TASK-17 palette lock: every colour in the shop (CSS, TSX, SVG, manifest) must be a Bhini palette colour.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const tokens = readFileSync(new URL('../../../packages/ui/src/tokens.ts', import.meta.url), 'utf8');
const allowed = new Set(
  [...tokens.slice(0, tokens.indexOf('as const')).matchAll(/#([0-9A-Fa-f]{6})/g)].map((m) => m[1].toLowerCase()),
);
if (allowed.size !== 16) throw new Error(`expected 16 palette colours, found ${allowed.size}`);
// The only rgba() bases allowed: ink, leaf-700, paper, white.
const rgb = new Set(['31,29,26', '78,94,62', '246,241,231', '255,255,255']);
const named = /\b(?:color|background|backgroundColor|fill|stroke|border\w*)\s*[:=]\s*["'{ ]*(?:red|crimson|tomato|firebrick|blue|green|orange|yellow|purple|black|gray|grey)\b/;
const hits = [];
let files = 0;

function walk(p) {
  if (statSync(p).isDirectory()) {
    for (const n of readdirSync(p)) if (n !== 'node_modules' && n !== '.next') walk(join(p, n));
    return;
  }
  if (!/\.(tsx?|jsx?|mjs|css|svg|webmanifest|json)$/.test(p)) return;
  files++;
  readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
    const at = `${relative(process.cwd(), p)}:${i + 1}`;
    for (const m of line.matchAll(/(?:#|%23)([0-9A-Fa-f]{8}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{3,4})(?![0-9A-Za-z_-])/g))
      if (!allowed.has(m[1].toLowerCase())) hits.push(`${at}: ${m[0]}`);
    for (const m of line.matchAll(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/g))
      if (!rgb.has(`${m[1]},${m[2]},${m[3]}`)) hits.push(`${at}: ${m[0]})`);
    if (named.test(line)) hits.push(`${at}: named colour`);
  });
}

for (const d of process.argv.slice(2)) walk(d);
if (hits.length) {
  console.error(`Palette lock failed (${hits.length}):\n${hits.join('\n')}`);
  process.exit(1);
}
console.log(`Palette lock passed: ${files} files use only the 16 Bhini colours.`);
