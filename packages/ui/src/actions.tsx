"use client";

import { Loader2, type LucideIcon } from "lucide-react";
import { ButtonHTMLAttributes, ReactNode, forwardRef } from "react";

import { Icon } from "./brand";
import { cx } from "./cx";

const variants = {
  primary: "bg-sand-500 text-ink hover:brightness-95 border-transparent",
  secondary: "bg-leaf-700 text-white hover:brightness-110 border-transparent",
  outline: "bg-white text-leaf-700 border-leaf-700 hover:bg-leaf-100",
  ghost: "bg-transparent text-ink border-transparent hover:bg-white",
  destructive: "bg-ink text-white hover:brightness-125 border-transparent",
  quiet: "bg-white text-ink border-line hover:bg-paper",
} as const;
const sizes = {
  sm: "min-h-9 px-3 text-sm rounded-[12px] gap-1.5",
  md: "min-h-11 px-4 text-sm rounded-[14px] gap-2",
  lg: "min-h-14 px-5 text-base rounded-[16px] gap-2",
  xl: "min-h-16 px-6 text-lg rounded-[18px] gap-2.5",
} as const;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  loading?: boolean;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  block?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading = false, icon, iconRight, block, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "bh-press inline-flex items-center justify-center border font-semibold whitespace-nowrap transition-[filter,background-color] disabled:cursor-not-allowed disabled:opacity-55",
        variants[variant],
        sizes[size],
        block && "w-full",
        className,
      )}
      {...rest}
    >
      {loading ? <Icon icon={Loader2} size={18} className="animate-spin" /> : icon && <Icon icon={icon} size={18} />}
      {children}
      {iconRight && !loading && <Icon icon={iconRight} size={18} />}
    </button>
  );
});

/** Icon-only button: always needs a label. */
export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; variant?: keyof typeof variants }
>(function IconButton({ icon, label, variant = "ghost", className, type = "button", ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cx("bh-press inline-grid size-11 shrink-0 place-items-center rounded-full border disabled:opacity-55", variants[variant], className)}
      {...rest}
    >
      <Icon icon={icon} />
    </button>
  );
});

/** Floating action bar (bag / charge), sticky above the bottom tabs. */
export function Fab({ children, onClick, label, className }: { children: ReactNode; onClick?: () => void; label?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cx("bh-press flex min-h-14 w-full items-center justify-between gap-3 rounded-[18px] bg-ink px-5 font-bold text-white shadow-[var(--shadow-lift)]", className)}
    >
      {children}
    </button>
  );
}
