import { color } from "@bhini/ui/tokens";

/** Short names for the @bhini/ui palette (the only colours in the shop). */
export const c = {
  sand: color["sand-500"],
  sand7: color["sand-700"],
  sand2: color["sand-200"],
  sand1: color["sand-100"],
  leaf: color["leaf-500"],
  leaf7: color["leaf-700"],
  leaf2: color["leaf-200"],
  leaf1: color["leaf-100"],
  paper: color.paper,
  white: color.white,
  ink: color.ink,
  grey7: color["grey-700"],
  grey6: color["grey-600"],
  grey3: color["grey-300"],
  line: color.line,
  lineDark: color["line-dark"],
} as const;
export { color };

/** Repeating tints and patterns, by position in the catalogue (as in the design's sample logic). */
export const pats = ["bx-leafpat", "bx-grain", "bx-tri"] as const;
export const tones: readonly (readonly [string, string])[] = [
  [c.leaf1, c.leaf7],
  [c.sand1, c.sand7],
  [c.leaf2, c.leaf7],
  [c.sand2, c.sand7],
];
export const patOf = (i: number) => pats[i % 3];
export const toneOf = (i: number) => tones[i % 4];
/** Fill of the label on the illustrated pack. */
export const packTone = (i: number) => [c.leaf, c.sand, c.leaf7, c.sand2, c.sand7][i % 5];
