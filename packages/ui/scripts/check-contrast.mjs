// TASK-15: fail if any text/background pair the components use is below WCAG AA
// (4.5:1, or 3:1 for large text), or if a forbidden pair is listed as used.
// Reads the pairs from src/tokens.ts (plain data, parsed without TypeScript).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "..", "src", "tokens.ts"), "utf8");
const color = Object.fromEntries(
  [...src.matchAll(/"?([a-z0-9-]+)"?:\s*"(#[0-9A-Fa-f]{6})"/g)].map((m) => [m[1], m[2]]),
);
const block = (name) => src.slice(src.indexOf(name), src.indexOf("];", src.indexOf(name)));
const pairs = (text) =>
  [...text.matchAll(/fg:\s*"([a-z0-9-]+)",\s*bg:\s*"([a-z0-9-]+)"(,\s*large:\s*true)?/g)].map((m) => ({
    fg: m[1],
    bg: m[2],
    large: Boolean(m[3]),
  }));

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

let failed = 0;
const used = pairs(block("export const textPairs"));
const forbidden = pairs(block("export const forbiddenTextPairs"));
for (const p of used) {
  if (!color[p.fg] || !color[p.bg]) {
    console.log(`FAIL unknown token ${p.fg} on ${p.bg}`);
    failed++;
    continue;
  }
  const r = ratio(color[p.fg], color[p.bg]);
  const min = p.large ? 3 : 4.5;
  const ok = r >= min;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${p.fg} on ${p.bg}: ${r.toFixed(2)} (min ${min})`);
}
for (const f of forbidden) {
  const r = ratio(color[f.fg], color[f.bg]);
  const listed = used.some((u) => u.fg === f.fg && u.bg === f.bg);
  if (listed) failed++;
  console.log(`${listed ? "FAIL" : "PASS"} forbidden ${f.fg} on ${f.bg} (${r.toFixed(2)}) ${listed ? "is used" : "not used"}`);
}
console.log(failed ? `\n${failed} contrast problem(s)` : `\nAll ${used.length} pairs pass; ${forbidden.length} forbidden pairs unused.`);
process.exit(failed ? 1 : 0);
