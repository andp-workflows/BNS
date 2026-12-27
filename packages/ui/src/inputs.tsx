"use client";

import { AlertTriangle, Minus, Plus, Search, Upload } from "lucide-react";
import {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
  forwardRef,
  useId,
  useRef,
  useState,
} from "react";

import { Icon } from "./brand";
import { cx } from "./cx";

export const fieldClass =
  "w-full min-h-11 rounded-[12px] border border-line bg-white px-3 text-sm text-ink placeholder:text-grey-600 outline-none transition-colors focus:border-ink disabled:bg-paper disabled:text-grey-600 aria-[invalid=true]:border-sand-700";

/** Form error: sand-100 box, 2 px sand-700 left border, alert icon, "Error:" prefix. */
export function FieldError({ children, id }: { children: ReactNode; id?: string }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-2 rounded-[10px] border-l-2 border-sand-700 bg-sand-100 px-3 py-2 text-sm text-ink">
      <Icon icon={AlertTriangle} size={16} className="mt-0.5 shrink-0 text-sand-700" />
      <span><span className="font-semibold">Error:</span> {children}</span>
    </p>
  );
}

function Field({ label, hint, error, id, children, className }: { label?: ReactNode; hint?: ReactNode; error?: ReactNode; id: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      {label && <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">{label}</label>}
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-grey-600">{hint}</p>}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

type Common = { label?: ReactNode; hint?: ReactNode; error?: ReactNode; wrapperClassName?: string };

export const TextField = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & Common>(function TextField(
  { label, hint, error, wrapperClassName, className, id, ...rest },
  ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} id={fid} className={wrapperClassName}>
      <input
        ref={ref}
        id={fid}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fid}-error` : hint ? `${fid}-hint` : undefined}
        className={cx(fieldClass, className)}
        {...rest}
      />
    </Field>
  );
});

export const DateField = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & Common>(function DateField(props, ref) {
  return <TextField ref={ref} type="date" {...props} />;
});

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & Common>(function TextArea(
  { label, hint, error, wrapperClassName, className, id, ...rest },
  ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} id={fid} className={wrapperClassName}>
      <textarea ref={ref} id={fid} aria-invalid={error ? true : undefined} className={cx(fieldClass, "min-h-24 py-2.5", className)} {...rest} />
    </Field>
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & Common>(function Select(
  { label, hint, error, wrapperClassName, className, id, children, ...rest },
  ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} id={fid} className={wrapperClassName}>
      <select ref={ref} id={fid} aria-invalid={error ? true : undefined} className={cx(fieldClass, "pr-8", className)} {...rest}>
        {children}
      </select>
    </Field>
  );
});

/** ₹-prefixed amount with tabular numbers. */
export const MoneyField = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & Common>(function MoneyField(
  { label, hint, error, wrapperClassName, className, id, ...rest },
  ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} id={fid} className={wrapperClassName}>
      <div className="relative">
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-sm font-semibold text-grey-600">₹</span>
        <input ref={ref} id={fid} type="number" inputMode="decimal" step="0.01" aria-invalid={error ? true : undefined} className={cx(fieldClass, "pl-7 tabular-nums", className)} {...rest} />
      </div>
    </Field>
  );
});

/** Search with a visible search button. */
export function SearchField({
  value,
  onChange,
  onSearch,
  placeholder = "Search",
  label = "Search",
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  onSearch?: () => void;
  placeholder?: string;
  label?: string;
  className?: string;
}) {
  return (
    <form
      role="search"
      aria-label={label}
      onSubmit={(e) => {
        e.preventDefault();
        const input = e.currentTarget.querySelector("input");
        if (onSearch) return onSearch();
        if (!value.trim()) return input?.focus();
        // The list already filters while you type: the button closes the phone's keyboard and shows the results.
        input?.blur();
        const results = e.currentTarget.nextElementSibling ?? e.currentTarget.parentElement?.nextElementSibling;
        results?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }}
      className={cx("flex min-h-11 items-center gap-1 rounded-full border border-line bg-white pl-4 pr-1", className)}
    >
      <input
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-grey-600"
      />
      <button type="submit" aria-label={label} className="grid size-9 place-items-center rounded-full bg-leaf-700 text-white">
        <Icon icon={Search} size={17} />
      </button>
    </form>
  );
}

export function Checkbox({ label, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={cx("inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink", className)}>
      <input type="checkbox" className="size-5 accent-[#4E5E3E]" {...rest} />
      {label}
    </label>
  );
}

export function Radio({ label, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={cx("inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink", className)}>
      <input type="radio" className="size-5 accent-[#4E5E3E]" {...rest} />
      {label}
    </label>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex min-h-11 items-center gap-3 text-sm text-ink disabled:opacity-55"
    >
      <span className={cx("relative inline-block h-7 w-12 shrink-0 rounded-full border transition-colors", checked ? "border-leaf-700 bg-leaf-700" : "border-line bg-white")}>
        <span className={cx("absolute left-0 top-0.5 size-[22px] rounded-full transition-transform", checked ? "translate-x-[22px] bg-white" : "translate-x-0.5 bg-grey-600")} />
      </span>
      {label}
    </button>
  );
}

/** − / + stepper with 44 px targets. */
export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max,
  label,
  step = 1,
  size = "md",
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label: string;
  step?: number;
  size?: "md" | "lg";
}) {
  const h = size === "lg" ? "h-12" : "h-11";
  return (
    <div className={cx("inline-flex w-fit shrink-0 items-center self-start overflow-hidden rounded-[12px] border border-leaf-700 bg-white", h)} role="group" aria-label={label}>
      <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, Number((value - step).toFixed(2))))} className={cx("grid w-11 place-items-center text-leaf-700 disabled:opacity-40", h)}>
        <Icon icon={Minus} size={18} />
      </button>
      <input
        aria-label={label}
        inputMode="decimal"
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.max(min, max !== undefined ? Math.min(max, n) : n));
        }}
        className="w-14 bg-transparent text-center text-base font-bold tabular-nums text-ink outline-none"
      />
      <button type="button" aria-label={`Increase ${label}`} disabled={max !== undefined && value >= max} onClick={() => onChange(max !== undefined ? Math.min(max, Number((value + step).toFixed(2))) : Number((value + step).toFixed(2)))} className={cx("grid w-11 place-items-center bg-leaf-700 text-white disabled:opacity-40", h)}>
        <Icon icon={Plus} size={18} />
      </button>
    </div>
  );
}

/** File picker with a drop zone. */
export function FileDrop({ accept, onFile, label = "Choose a file", hint }: { accept?: string; onFile: (f: File) => void; label?: string; hint?: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [name, setName] = useState("");
  const take = (f?: File) => {
    if (!f) return;
    setName(f.name);
    onFile(f);
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files?.[0]);
      }}
      className={cx("flex flex-col items-center gap-2 rounded-[16px] border-2 border-dashed px-4 py-6 text-center", over ? "border-leaf-700 bg-leaf-100" : "border-line bg-white")}
    >
      <Icon icon={Upload} className="text-leaf-700" />
      <button type="button" onClick={() => ref.current?.click()} className="min-h-11 rounded-[12px] border border-leaf-700 px-4 text-sm font-semibold text-leaf-700">
        {label}
      </button>
      <input ref={ref} type="file" accept={accept} aria-label={label} className="sr-only" onChange={(e) => take(e.target.files?.[0])} />
      <p className="text-xs text-grey-600">{name ? `Selected: ${name}` : hint ?? "or drop it here"}</p>
    </div>
  );
}
