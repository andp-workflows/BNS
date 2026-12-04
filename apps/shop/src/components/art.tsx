import type { Kind } from "../../content/shop.config";
import { c } from "@/lib/c";

/**
 * Illustrated product placeholders from the design (no photos in OPS yet, D70).
 * When a product gets a real photo, render <img> here instead; nothing else changes.
 */
const shapes: Record<Kind, { vb: string; w: number; h: number; body: (tone: string) => React.ReactNode }> = {
  soap: { vb: "0 0 130 90", w: 100, h: 70, body: (t) => <><rect x="8" y="14" width="114" height="62" rx="22" fill={c.white} /><rect x="20" y="24" width="90" height="42" rx="16" fill={t} /></> },
  bottle: {
    vb: "0 0 120 200", w: 66, h: 122,
    body: (t) => <><rect x="44" y="6" width="32" height="26" rx="6" fill={c.leaf7} /><path d="M30 60c0-10 10-16 30-16s30 6 30 16v120c0 8-6 14-14 14H44c-8 0-14-6-14-14z" fill={c.white} /><rect x="38" y="96" width="44" height="56" rx="6" fill={t} /></>,
  },
  jar: { vb: "0 0 120 110", w: 96, h: 88, body: (t) => <><rect x="18" y="10" width="84" height="22" rx="8" fill={c.sand7} /><rect x="12" y="30" width="96" height="72" rx="18" fill={c.white} /><rect x="26" y="50" width="68" height="30" rx="8" fill={t} /></> },
  stick: { vb: "0 0 70 140", w: 50, h: 108, body: (t) => <><path d="M22 20 L48 8 V58 H22z" fill={t} /><rect x="16" y="58" width="38" height="20" rx="3" fill={c.sand} /><rect x="12" y="76" width="46" height="58" rx="6" fill={c.ink} /></> },
  brush: { vb: "0 0 160 60", w: 128, h: 48, body: () => <><rect x="10" y="24" width="120" height="14" rx="7" fill={c.sand} /><rect x="122" y="14" width="30" height="20" rx="4" fill={c.white} /><path d="M126 14v-8M132 14v-8M138 14v-8M144 14v-8" stroke={c.ink} strokeWidth="2" /></> },
};

export function Art({ kind, name, tone, scale = 1, decorative = false }: { kind: Kind; name: string; tone: string; scale?: number; decorative?: boolean }) {
  const s = shapes[kind];
  const a11y = decorative ? { "aria-hidden": true as const } : { role: "img", "aria-label": `${name} (illustration)` };
  return (
    <svg {...a11y} width={s.w * scale} height={s.h * scale} viewBox={s.vb}>
      {s.body(tone)}
    </svg>
  );
}

/** The large labelled bottle of the hero tile and the product gallery; other kinds scale their own shape. */
export function BigArt({ kind, name, tone, height }: { kind: Kind; name: string; tone: string; height: number }) {
  const s = shapes[kind];
  const words = name.toUpperCase().split(/\s+/).slice(0, 2);
  const width = kind === "bottle" ? (height * 120) / 200 : Math.min((height * s.w) / s.h, height * 1.25);
  return (
    <svg role="img" aria-label={`${name} (illustration)`} width={width} height={kind === "bottle" ? height : (width * s.h) / s.w} viewBox={s.vb} style={{ position: "relative", maxWidth: "70%" }}>
      {s.body(tone)}
      {kind === "bottle" && (
        <>
          <rect x="50" y="30" width="20" height="16" fill={c.leaf2} />
          {words.map((w, i) => (
            <text key={w + i} x="60" y={(words.length === 1 ? 130 : 122) + i * 16} textAnchor="middle" fontSize={w.length > 6 ? 8 : 11} fontWeight="700" fill={c.ink}>{w}</text>
          ))}
        </>
      )}
    </svg>
  );
}
