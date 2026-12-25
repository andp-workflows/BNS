"use client";

import { AlertTriangle, Check, Circle, Clock, Info, WifiOff, X, type LucideIcon } from "lucide-react";
import { ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

import { Icon } from "./brand";
import { cx } from "./cx";

/* ---------- status: tint + icon + word, never colour alone ---------- */

export type Tone = "success" | "warning" | "neutral" | "error" | "info";
const toneClass: Record<Tone, string> = {
  success: "bg-leaf-200 text-leaf-700 border-leaf-200",
  warning: "bg-sand-100 text-sand-700 border-sand-200",
  neutral: "bg-white text-grey-600 border-line",
  error: "bg-ink text-white border-ink",
  info: "bg-leaf-100 text-ink border-leaf-200",
};
const toneIcon: Record<Tone, LucideIcon> = { success: Check, warning: Clock, neutral: Circle, error: AlertTriangle, info: Info };

/** Maps every OPS status word to one of the five meanings (TASK-15 §2). */
export function statusTone(status: string | null | undefined): Tone {
  const s = String(status ?? "").toUpperCase().replace(/[\s-]+/g, "_");
  if (["PAID", "DELIVERED", "PACKED", "CONFIRMED", "COMPLETED", "LOCKED", "APPROVED", "ACTIVE", "IN_STOCK", "OK", "INVOICED", "YES", "SUCCESS"].includes(s)) return "success";
  if (["PENDING", "PARTIAL", "UNPAID", "READY", "LOW", "LOW_STOCK", "EXPIRING", "EXPIRING_SOON", "WARNING", "OPEN", "PROVISIONAL", "NOT_INVOICED", "UNACCOUNTED"].includes(s)) return "warning";
  if (["CANCELLED", "EXPIRED", "ERROR", "SOLD_OUT", "OUT_OF_STOCK", "BLOCKED", "INACTIVE", "REJECTED", "FAILED"].includes(s)) return "error";
  if (["DISPATCHED", "INFO", "IN_TRANSIT"].includes(s)) return "info";
  return "neutral";
}

const pretty = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export function StatusPill({ status, tone, children, size = "md", className }: { status?: string | null; tone?: Tone; children?: ReactNode; size?: "sm" | "md"; className?: string }) {
  const t = tone ?? statusTone(status);
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full border font-semibold", size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs", toneClass[t], className)}>
      <Icon icon={toneIcon[t]} size={size === "sm" ? 12 : 13} strokeWidth={2.4} />
      {children ?? (status ? pretty(String(status)) : "—")}
    </span>
  );
}

/** Big display-face number + label (+ an optional word, never a coloured arrow). */
export function StatTile({ label, value, hint, trend, tone = "white", testId, className }: { label: ReactNode; value: ReactNode; hint?: ReactNode; trend?: ReactNode; tone?: "white" | "sand" | "leaf" | "ink"; testId?: string; className?: string }) {
  const bg = { white: "bg-white border-line", sand: "bg-sand-100 border-sand-200", leaf: "bg-leaf-100 border-leaf-200", ink: "bg-ink border-ink text-white" }[tone];
  const sub = tone === "ink" ? "text-grey-300" : tone === "white" ? "text-grey-600" : "text-grey-700";
  return (
    <div className={cx("rounded-[22px] border p-4 @tablet:p-5", bg, className)}>
      <p className={cx("text-sm font-semibold", sub)}>{label}</p>
      <p data-testid={testId} className="mt-1 font-display text-[32px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{value}</p>
      {(hint || trend) && (
        <p className={cx("mt-2 text-xs", sub)}>
          {trend && <span className="mr-1 font-semibold">{trend}</span>}
          {hint}
        </p>
      )}
    </div>
  );
}

/** Label / value pairs. */
export function KeyValue({ items, columns = 2 }: { items: { label: ReactNode; value: ReactNode }[]; columns?: 1 | 2 | 3 | 4 }) {
  const cols = { 1: "", 2: "@tablet:grid-cols-2", 3: "@tablet:grid-cols-3", 4: "@tablet:grid-cols-2 @desktop:grid-cols-4" }[columns];
  return (
    <dl className={cx("grid grid-cols-1 gap-3", cols)}>
      {items.map((it, i) => (
        <div key={i} className="rounded-[14px] bg-paper px-3.5 py-2.5">
          <dt className="text-xs font-semibold text-grey-600">{it.label}</dt>
          <dd className="mt-0.5 text-sm font-semibold text-ink">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ---------- DataTable: table from tablet width, stacked cards on phone ---------- */

export interface Column<T> {
  key: string;
  header: ReactNode;
  render?: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  /** Shown as the card title on phone. */
  primary?: boolean;
  /** Hidden in the phone card. */
  hideOnPhone?: boolean;
  className?: string;
}

/** Copies each column header into its body cells' data-label (colSpan-aware); explicit labels are kept. */
function labelCells(root: HTMLElement) {
  for (const table of Array.from(root.querySelectorAll("table"))) {
    const headRows = table.tHead?.rows;
    const head = headRows && headRows.length ? headRows[headRows.length - 1] : null;
    if (!head) continue;
    const labels: string[] = [];
    for (const th of Array.from(head.cells)) {
      const text = (th.textContent ?? "").replace(/\s+/g, " ").trim();
      for (let i = 0; i < Math.max(1, th.colSpan); i++) labels.push(text);
    }
    // Body rows and footer rows (e.g. a Totals row) both get labels.
    const sections: HTMLTableSectionElement[] = [...Array.from(table.tBodies), ...(table.tFoot ? [table.tFoot] : [])];
    for (const body of sections) {
      for (const row of Array.from(body.rows)) {
        let col = 0;
        for (const cell of Array.from(row.cells)) {
          if (!cell.hasAttribute("data-label-fixed")) {
            const label = cell.colSpan > 1 ? "" : labels[col] ?? "";
            if (cell.getAttribute("data-label") !== label) cell.setAttribute("data-label", label);
          }
          col += Math.max(1, cell.colSpan);
        }
      }
    }
  }
}

/**
 * Wraps an existing <table> so it stays a table from 601 px and becomes labelled cards below
 * (CSS in theme.css). Table markup and logic stay as they are; use it in place of the table's
 * scroll wrapper (`<div className="overflow-x-auto">`).
 */
export function StackTable({ children, className, label = "Table" }: { children: ReactNode; className?: string; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // A wide table scrolls sideways inside this box; keyboard users need to reach it (WCAG 2.1.1),
    // so it becomes a focusable region only while it actually scrolls.
    const syncScroll = () => {
      const scrolls = el.scrollWidth > el.clientWidth + 1;
      if (scrolls) {
        el.tabIndex = 0;
        el.setAttribute("role", "region");
        el.setAttribute("aria-label", label);
      } else {
        el.removeAttribute("tabindex");
        el.removeAttribute("role");
        el.removeAttribute("aria-label");
      }
    };
    labelCells(el);
    syncScroll();
    // Rows come and go as data loads; only child-list changes are watched, so setting labels can't loop.
    const obs = new MutationObserver(() => {
      labelCells(el);
      syncScroll();
    });
    obs.observe(el, { childList: true, subtree: true, characterData: true });
    const ro = new ResizeObserver(syncScroll);
    ro.observe(el);
    return () => {
      obs.disconnect();
      ro.disconnect();
    };
  }, [label]);
  return (
    <div ref={ref} className={cx("bh-stack-wrap overflow-x-auto", className)}>
      {children}
    </div>
  );
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  empty,
  onRowClick,
  selectedKey,
  caption,
  minWidth = 720,
  testId,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  empty?: ReactNode;
  onRowClick?: (row: T) => void;
  selectedKey?: string | null;
  caption?: string;
  minWidth?: number;
  testId?: string;
}) {
  const cell = (c: Column<T>, r: T) => (c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? "—"));
  const align = (a?: string) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left");
  if (loading) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}
      </div>
    );
  }
  if (!rows.length) return <>{empty ?? <EmptyState title="Nothing here yet" />}</>;
  const primary = columns.find((c) => c.primary) ?? columns[0];
  return (
    <div className="@container" data-testid={testId}>
      <div className="hidden overflow-x-auto rounded-[18px] border border-line bg-white @[601px]:block">
        <table className="w-full text-left text-sm" style={{ minWidth }}>
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="sticky top-0 bg-paper">
            <tr className="border-b border-line">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cx("px-4 py-3 text-xs font-bold uppercase tracking-wide text-grey-600", align(c.align), c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const k = rowKey(r);
              return (
                <tr
                  key={k}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  className={cx("border-b border-line last:border-0", onRowClick && "cursor-pointer hover:bg-paper", selectedKey === k && "bg-leaf-100")}
                >
                  {columns.map((c) => (
                    <td key={c.key} className={cx("px-4 py-3 align-middle text-ink", align(c.align), c.className)}>
                      {cell(c, r)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="space-y-2.5 @[601px]:hidden" aria-label={caption}>
        {rows.map((r) => {
          const k = rowKey(r);
          return (
            <li
              key={k}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={cx("rounded-[18px] border border-line bg-white p-4", onRowClick && "cursor-pointer", selectedKey === k && "border-leaf-700 bg-leaf-100")}
            >
              <div className="text-sm font-bold text-ink">{cell(primary, r)}</div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
                {columns
                  .filter((c) => c !== primary && !c.hideOnPhone)
                  .map((c) => (
                    <div key={c.key} className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-grey-600">{c.header}</dt>
                      <dd className="text-sm text-ink">{cell(c, r)}</dd>
                    </div>
                  ))}
              </dl>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- small pieces ---------- */

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx("bh-skeleton rounded-[12px]", className)} />;
}

export function EmptyState({ title, description, action, icon = Circle }: { title: ReactNode; description?: ReactNode; action?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[22px] border border-dashed border-line bg-white px-6 py-10 text-center">
      <span className="bh-leaf grid size-14 place-items-center rounded-full bg-leaf-100 text-leaf-700"><Icon icon={icon} /></span>
      <p className="font-semibold text-ink">{title}</p>
      {description && <p className="max-w-md text-sm text-grey-600">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Timeline({ items }: { items: { id: string; title: ReactNode; meta?: ReactNode; body?: ReactNode }[] }) {
  return (
    <ol className="relative ml-2 border-l-2 border-line">
      {items.map((it) => (
        <li key={it.id} className="mb-4 ml-4 last:mb-0">
          <span aria-hidden="true" className="absolute -left-[7px] mt-1.5 size-3 rounded-full border-2 border-white bg-leaf-700" />
          <p className="text-sm font-semibold text-ink">{it.title}</p>
          {it.meta && <p className="text-xs text-grey-600">{it.meta}</p>}
          {it.body && <div className="mt-1 text-sm text-ink">{it.body}</div>}
        </li>
      ))}
    </ol>
  );
}

const bannerTone = {
  info: { cls: "bg-leaf-100 border-leaf-200 text-ink", icon: Info, label: "Note" },
  success: { cls: "bg-leaf-200 border-leaf-200 text-leaf-700", icon: Check, label: "Done" },
  warning: { cls: "bg-sand-100 border-sand-200 text-ink", icon: Clock, label: "Warning" },
  error: { cls: "bg-sand-100 border-sand-700 border-l-2 text-ink", icon: AlertTriangle, label: "Error" },
  offline: { cls: "bg-ink border-ink text-white", icon: WifiOff, label: "Offline" },
} as const;

/** Inline message. Errors use the form-error look (sand-100 + sand-700 bar + "Error:"). */
export function Banner({ tone = "info", title, children, action, className }: { tone?: keyof typeof bannerTone; title?: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  const t = bannerTone[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("flex items-start gap-3 rounded-[14px] border px-4 py-3 text-sm", t.cls, className)}>
      <Icon icon={t.icon} size={18} className={cx("mt-0.5 shrink-0", tone === "error" || tone === "warning" ? "text-sand-700" : "")} />
      <div className="min-w-0 flex-1">
        {(title || tone === "error") && <p className="font-semibold">{title ?? `${t.label}:`}</p>}
        {children && <div className={cx(title || tone === "error" ? "mt-0.5" : "")}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

/* ---------- Toast (ink, white text, 4 s, live region) ---------- */

type ToastMsg = { id: number; text: ReactNode };
const ToastCtx = createContext<(text: ReactNode) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastMsg[]>([]);
  const n = useRef(0);
  const push = useCallback((text: ReactNode) => {
    const id = ++n.current;
    setItems((x) => [...x, { id, text }]);
    window.setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 min-[601px]:bottom-6" data-bh-noprint>
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex max-w-md animate-[var(--animate-up)] items-center gap-3 rounded-[14px] bg-ink px-4 py-3 text-sm text-white shadow-[var(--shadow-lift)]">
            <Icon icon={Check} size={18} />
            <span className="flex-1">{t.text}</span>
            <button type="button" aria-label="Dismiss" className="text-grey-300" onClick={() => setItems((x) => x.filter((y) => y.id !== t.id))}>
              <Icon icon={X} size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

/** Shows a toast once when `message` changes to a non-empty value. */
export function Toast({ message }: { message?: ReactNode }) {
  const push = useToast();
  useEffect(() => {
    if (message) push(message);
  }, [message, push]);
  return null;
}
