"use client";

import { X } from "lucide-react";
import { ReactNode, useEffect, useId, useRef } from "react";

import { Icon } from "./brand";
import { cx } from "./cx";

/**
 * App frame. Tiers follow the available width of the shell (container queries):
 * phone ≤ 600 (top bar + bottom tabs), tablet 601–1024 (rail), desktop ≥ 1025 (sidebar).
 */
export function AppShell({
  sidebar,
  rail,
  topBar,
  bottomTabs,
  children,
  railPinned = false,
  topBarPhoneOnly = false,
}: {
  sidebar?: ReactNode;
  rail?: ReactNode;
  topBar?: ReactNode;
  bottomTabs?: ReactNode;
  children: ReactNode;
  railPinned?: boolean;
  /** Show the top bar only at phone tier (OPS: the sidebar/rail carry the brand and user above that). */
  topBarPhoneOnly?: boolean;
}) {
  return (
    <div className="bh-shell @container/shell min-h-dvh">
      <div className="flex min-h-dvh">
        {sidebar && (
          <aside
            aria-label="Main navigation"
            data-bh-noprint
            className={cx(
              "sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-line bg-white",
              railPinned ? "@tablet/shell:flex" : "@desktop/shell:flex",
            )}
          >
            {sidebar}
          </aside>
        )}
        {rail && !railPinned && (
          <aside
            aria-label="Navigation rail"
            data-bh-noprint
            className="sticky top-0 hidden h-dvh w-[72px] shrink-0 border-r border-line bg-white @tablet/shell:flex @desktop/shell:hidden"
          >
            {rail}
          </aside>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {topBar && (
            <header data-bh-noprint className={cx("bh-safe-top sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur", topBarPhoneOnly && "@tablet/shell:hidden")}>
              {topBar}
            </header>
          )}
          <main className="@container min-w-0 flex-1">{children}</main>
          {bottomTabs && (
            <nav
              aria-label="Tabs"
              data-bh-noprint
              data-bh-tabs
              className="bh-safe-bottom sticky bottom-0 z-30 border-t border-line bg-white @tablet/shell:hidden"
            >
              {bottomTabs}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}

/** Page title block. */
export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  breadcrumb,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  breadcrumb?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 @tablet:flex-row @tablet:items-end @tablet:justify-between">
      <div className="min-w-0">
        {breadcrumb && <div className="mb-1 text-sm text-grey-600">{breadcrumb}</div>}
        {eyebrow && <p className="text-sm font-semibold text-sand-700">{eyebrow}</p>}
        <h1 className="mt-0.5 font-display text-[28px] font-extrabold leading-tight tracking-[-0.025em] text-ink @tablet:text-[34px]">
          {title}
        </h1>
        {subtitle && <p className="mt-1.5 max-w-3xl text-sm text-grey-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Page content width + gutters. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  // Its own size container, so the @tablet / @desktop layouts work inside any shell.
  return (
    <div className="@container w-full">
      <div className={cx("mx-auto w-full max-w-[1280px] px-4 py-5 @tablet:px-6 @tablet:py-7", className)}>{children}</div>
    </div>
  );
}

export function Section({ title, description, actions, children, className }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("mb-6", className)}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            {title && <h2 className="font-display text-lg font-bold tracking-[-0.015em] text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-grey-600">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

const cardTone = {
  white: "bg-white border-line",
  sand: "bg-sand-100 border-sand-200",
  leaf: "bg-leaf-100 border-leaf-200",
  ink: "bg-ink border-ink text-white",
} as const;
const cardPattern = { none: "", leaf: "bh-leaf", grain: "bh-grain", tri: "bh-tri" } as const;

export function Card({
  tone = "white",
  pattern = "none",
  lift = false,
  padding = true,
  className,
  children,
  ...rest
}: {
  tone?: keyof typeof cardTone;
  pattern?: keyof typeof cardPattern;
  lift?: boolean;
  padding?: boolean;
  className?: string;
  children: ReactNode;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx(
        "rounded-[22px] border shadow-[var(--shadow-card)]",
        cardTone[tone],
        cardPattern[pattern],
        lift && "bh-lift",
        padding && "p-4 @tablet:p-5",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h3 className="text-sm font-bold text-ink">{children}</h3>
      {action}
    </div>
  );
}

/** Bento grid: 1 column on phone, 2 on tablet, 3 (or `cols`) on desktop. */
export function BentoGrid({ children, cols = 3, className }: { children: ReactNode; cols?: 2 | 3 | 4; className?: string }) {
  const desk = { 2: "@desktop:grid-cols-2", 3: "@desktop:grid-cols-3", 4: "@desktop:grid-cols-4" }[cols];
  return <div className={cx("grid grid-cols-1 gap-3 @tablet:grid-cols-2 @tablet:gap-4", desk, className)}>{children}</div>;
}

/** Row of controls that wraps on phone. */
export function Toolbar({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div role="toolbar" aria-label={label} className={cx("flex flex-wrap items-center gap-2", className)}>
      {children}
    </div>
  );
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
}

function useFocusFirst(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !ref.current) return;
    const el = ref.current.querySelector<HTMLElement>(
      "input,select,textarea,button:not([data-bh-close]),[href],[tabindex]:not([tabindex='-1'])",
    );
    (el ?? ref.current).focus();
  }, [open]);
  return ref;
}

/** Bottom sheet on phone width, side drawer from 601 px. Esc and the backdrop close it. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  width = 440,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  useEscape(open, onClose);
  const ref = useFocusFirst(open);
  const id = useId();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" data-bh-noprint>
      <button type="button" aria-label="Close" data-bh-close className="absolute inset-0 h-full w-full cursor-default bg-ink/40" onClick={onClose} tabIndex={-1} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        style={{ "--sheet-w": `${width}px` } as React.CSSProperties}
        className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] animate-[var(--animate-slide)] flex-col rounded-t-[22px] bg-white shadow-[var(--shadow-sheet)] min-[601px]:inset-y-0 min-[601px]:left-auto min-[601px]:right-0 min-[601px]:max-h-none min-[601px]:w-[min(var(--sheet-w),100vw)] min-[601px]:animate-none min-[601px]:rounded-none min-[601px]:rounded-l-[22px]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id={id} className="font-display text-lg font-bold text-ink">{title}</h2>
          <button type="button" data-bh-close onClick={onClose} aria-label="Close" className="grid size-11 place-items-center rounded-full text-ink hover:bg-paper">
            <Icon icon={X} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="bh-safe-bottom border-t border-line px-5 pt-3">{footer}</div>}
      </div>
    </div>
  );
}

/** Centered confirmation dialog. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  useEscape(open, onClose);
  const ref = useFocusFirst(open);
  const id = useId();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" data-bh-noprint>
      <button type="button" aria-label="Close" data-bh-close className="absolute inset-0 h-full w-full cursor-default bg-ink/40" onClick={onClose} tabIndex={-1} />
      <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className="relative w-full max-w-md animate-[var(--animate-up)] rounded-[22px] bg-white p-5 shadow-[var(--shadow-lift)]">
        <h2 id={id} className="font-display text-lg font-bold text-ink">{title}</h2>
        {children && <div className="mt-2 text-sm text-ink">{children}</div>}
        {actions && <div className="mt-5 flex flex-wrap justify-end gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Tabs (buttons with aria-selected); content is rendered by the caller. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line">
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.value)}
            className={cx(
              "-mb-px min-h-11 shrink-0 border-b-2 px-4 text-sm font-semibold",
              on ? "border-sand-500 text-ink" : "border-transparent text-grey-600 hover:text-ink",
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

/** Pill-shaped single choice (radio group semantics). */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-[26px] border border-line bg-white p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx(
              "rounded-full px-4 font-semibold",
              size === "sm" ? "min-h-9 text-xs" : "min-h-10 text-sm",
              on ? "bg-leaf-700 text-white" : "text-ink hover:bg-paper",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Sticky bottom action bar on phone; inline from tablet. */
export function ActionBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("bh-safe-bottom sticky bottom-0 z-20 -mx-4 mt-4 flex flex-wrap justify-end gap-2 border-t border-line bg-white px-4 pt-3 @tablet:static @tablet:mx-0 @tablet:border-0 @tablet:bg-transparent @tablet:p-0", className)}>
      {children}
    </div>
  );
}
