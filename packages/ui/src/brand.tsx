import type { LucideIcon, LucideProps } from "lucide-react";

import { LOGO_FULL_VIEWBOX, LOGO_MARK_PATH, LOGO_MARK_VIEWBOX, LOGO_WORD_PATH } from "./brand-logo";
import { cx } from "./cx";

/** Consistent icon stroke and size (lucide-react). */
export function Icon({ icon: I, size = 20, strokeWidth = 1.9, ...rest }: { icon: LucideIcon } & LucideProps) {
  return <I aria-hidden="true" size={size} strokeWidth={strokeWidth} {...rest} />;
}

const ratio = (vb: string) => {
  const [, , w, h] = vb.split(" ").map(Number);
  return w / h;
};

/**
 * The official Bhini Naturals logo (TASK-19). `full` = mark + "bhini NATURALS"; `mark` = the leaf-topped "h" only.
 * It takes the current text colour: ink on light surfaces, white on dark ones (never another colour).
 * `height` sets the size; the width follows the logo's proportions.
 */
export function BhiniLogo({
  variant = "full",
  height = 40,
  title = "Bhini Naturals",
  decorative = false,
  className,
}: {
  variant?: "full" | "mark";
  height?: number;
  title?: string;
  /** true when a visible text next to it already names the brand. */
  decorative?: boolean;
  className?: string;
}) {
  const vb = variant === "full" ? LOGO_FULL_VIEWBOX : LOGO_MARK_VIEWBOX;
  const d = variant === "full" ? `${LOGO_MARK_PATH} ${LOGO_WORD_PATH}` : LOGO_MARK_PATH;
  return (
    <svg
      viewBox={vb}
      height={height}
      width={Math.round(height * ratio(vb))}
      className={className}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": title })}
    >
      <path fill="currentColor" fillRule="evenodd" d={d} />
    </svg>
  );
}

/** The mark only, sized by height (kept for existing callers). */
export function BhiniMark({ size = 32, className }: { size?: number; className?: string }) {
  return <BhiniLogo variant="mark" height={size} decorative className={className} />;
}

/** Logo for app chrome: the full official logo, or the mark when `compact`. `tone="light"` = white for dark bands. */
export function Logo({ compact = false, tone = "dark", className }: { compact?: boolean; tone?: "dark" | "light"; className?: string }) {
  return (
    <span className={cx("inline-flex items-center", tone === "light" ? "text-white" : "text-ink", className)}>
      <BhiniLogo variant={compact ? "mark" : "full"} height={compact ? 32 : 40} />
    </span>
  );
}
