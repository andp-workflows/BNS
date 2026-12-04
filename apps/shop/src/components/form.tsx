"use client";

import { useId, type InputHTMLAttributes } from "react";

import { c } from "@/lib/c";
import { Alert } from "./icons";

/** The no-red error: a sand-100 box, a sand-700 left bar, an icon and "Error:". */
export function ErrorBox({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <span id={id} role="alert" data-testid="error" style={{ display: "flex", alignItems: "flex-start", gap: 8, background: c.sand1, borderLeft: `4px solid ${c.sand7}`, borderRadius: 8, padding: "9px 12px", fontSize: 13, fontWeight: 500, color: c.ink, lineHeight: 1.4 }}>
      <span style={{ flex: "none", marginTop: 1 }}><Alert size={16} /></span>
      <span><b>Error:</b> {children}</span>
    </span>
  );
}

const box = (bad: boolean): React.CSSProperties => ({ minHeight: 50, border: bad ? `2px solid ${c.sand7}` : `1px solid ${c.line}`, borderRadius: 14, background: c.white });
const label: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 700 };
const input: React.CSSProperties = { border: 0, outline: "none", background: "transparent", font: "inherit", fontSize: 15, fontWeight: 400, width: "100%", minWidth: 0, color: c.ink };

type FieldProps = { label: string; error?: string; prefix?: string; hint?: string; area?: boolean; value: string; onValue: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "prefix">;

export function Field({ label: text, error, prefix, hint, area, value, onValue, ...rest }: FieldProps) {
  const id = useId();
  const describe = [error && `${id}-e`, hint && `${id}-h`].filter(Boolean).join(" ") || undefined;
  const a11y = { id, "aria-invalid": error ? true : undefined, "aria-describedby": describe };
  return (
    <div style={label}>
      <label htmlFor={id}>{text}</label>
      <span className="bx-field" style={{ ...box(!!error), display: "flex", alignItems: area ? "stretch" : "center", padding: "0 14px", gap: 8 }}>
        {prefix && <span style={{ color: c.grey6, fontWeight: 700 }}>{prefix}</span>}
        {area ? (
          <textarea {...a11y} name={rest.name} rows={2} value={value} autoComplete={rest.autoComplete} maxLength={rest.maxLength} onChange={(e) => onValue(e.target.value)} style={{ ...input, padding: "12px 0", resize: "none", lineHeight: 1.4 }} />
        ) : (
          <input {...rest} {...a11y} value={value} onChange={(e) => onValue(e.target.value)} style={{ ...input, height: 48 }} />
        )}
      </span>
      {hint && <span id={`${id}-h`} style={{ fontSize: 12, fontWeight: 400, color: c.grey6 }}>{hint}</span>}
      {error && <ErrorBox id={`${id}-e`}>{error}</ErrorBox>}
    </div>
  );
}

export async function post<T>(url: string, body: unknown): Promise<{ status: number; data: T & { error?: string } }> {
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, data: await r.json() };
  } catch {
    return { status: 0, data: { error: "You seem to be offline. Please try again." } as T & { error?: string } };
  }
}

/** A full page load on purpose: every page is drawn again for the new role. */
export const fullLoad = (to: string) => window.location.assign(to);
