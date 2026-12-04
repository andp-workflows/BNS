/** TASK-15: the palette (docs/design/reference/design-tokens.json). No other hue is allowed. */
export const color = {
  "sand-500": "#B88A4A",
  "sand-700": "#7A5B2E",
  "sand-200": "#EAD9BD",
  "sand-100": "#F3E8D3",
  "leaf-500": "#A3B28A",
  "leaf-700": "#4E5E3E",
  "leaf-200": "#DDE4CF",
  "leaf-100": "#EDF0E4",
  paper: "#F6F1E7",
  white: "#FFFFFF",
  ink: "#1F1D1A",
  "grey-700": "#5E5E5E",
  "grey-600": "#6B6B6B",
  "grey-300": "#B5B5B5",
  line: "#DED8CC",
  "line-dark": "#3A3733",
} as const;
export type ColorToken = keyof typeof color;

/**
 * Every text-on-background pair the components use (checked by
 * scripts/check-contrast.mjs; AA 4.5, or 3.0 for large text).
 */
export const textPairs: { fg: ColorToken; bg: ColorToken; large?: boolean; where: string }[] = [
  { fg: "ink", bg: "paper", where: "body text" },
  { fg: "ink", bg: "white", where: "cards, inputs" },
  { fg: "grey-600", bg: "paper", where: "secondary text on paper" },
  { fg: "grey-600", bg: "white", where: "secondary text on cards" },
  { fg: "grey-700", bg: "sand-100", where: "secondary text on sand tint" },
  { fg: "grey-700", bg: "leaf-100", where: "secondary text on leaf tint" },
  { fg: "sand-700", bg: "paper", where: "links, warnings" },
  { fg: "sand-700", bg: "white", where: "links on cards" },
  { fg: "sand-700", bg: "sand-100", where: "warning pill" },
  { fg: "leaf-700", bg: "paper", where: "success text" },
  { fg: "leaf-700", bg: "white", where: "outline button" },
  { fg: "leaf-700", bg: "leaf-200", where: "success pill, active nav" },
  { fg: "ink", bg: "sand-500", where: "primary button" },
  { fg: "ink", bg: "leaf-500", where: "success fill" },
  { fg: "ink", bg: "sand-100", where: "form error, sand cards" },
  { fg: "ink", bg: "sand-200", where: "sand cards" },
  { fg: "ink", bg: "leaf-100", where: "info banner" },
  { fg: "ink", bg: "leaf-200", where: "selected rows" },
  { fg: "white", bg: "leaf-700", where: "secondary button, dark band" },
  { fg: "white", bg: "sand-700", where: "sand dark band" },
  { fg: "white", bg: "ink", where: "error pill, toast, destructive" },
  { fg: "grey-300", bg: "ink", where: "muted text on ink" },
  { fg: "leaf-200", bg: "leaf-700", where: "secondary text on dark band" },
];

/** Pairs that must never carry text. */
export const forbiddenTextPairs: { fg: ColorToken; bg: ColorToken }[] = [
  { fg: "white", bg: "sand-500" },
  { fg: "white", bg: "leaf-500" },
  { fg: "sand-500", bg: "paper" },
  { fg: "grey-600", bg: "sand-100" },
];
