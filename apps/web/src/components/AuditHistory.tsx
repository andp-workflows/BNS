"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import { StackTable } from "@bhini/ui";

export interface AuditEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string;
  actor: { id: string; fullName: string; role: string };
}

export const ACTION_LABELS: Record<string, string> = {
  "user.create": "Created user",
  "user.update": "Updated user",
  "user.reset-password": "Reset password",
  "product.create": "Created product",
  "product.update": "Updated product",
  "raw-material.create": "Added raw material",
  "raw-material.receive": "Received raw material",
  "raw-material.reference": "Recorded raw material used",
  "customer.create": "Created customer",
  "customer.update": "Updated customer",
  "customer.merge": "Merged a customer into this one",
  "customer.merged-into": "Merged into another customer",
  "bulk.create": "Recorded bulk batch",
  "bulk.update": "Updated bulk batch",
  "bulk.pack": "Packed into stock",
  "bulk.wastage": "Recorded wastage",
  "batch.update": "Updated stock lot",
};

function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** Field-by-field "old → new" lines for one entry. */
export function ChangeLines({ entry }: { entry: AuditEntry }) {
  const keys = Array.from(
    new Set([...Object.keys(entry.before ?? {}), ...Object.keys(entry.after ?? {})]),
  );
  if (!keys.length) return <span className="text-grey-600">—</span>;
  return (
    <ul className="space-y-0.5">
      {keys.map((k) => (
        <li key={k}>
          <span className="text-grey-600">{k}:</span>{" "}
          {entry.before ? (
            <>
              <span className="text-grey-600 line-through">{show(entry.before[k])}</span>{" "}
              → <span className="font-medium text-ink">{show(entry.after?.[k])}</span>
            </>
          ) : (
            <span className="font-medium text-ink">{show(entry.after?.[k])}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Owner-only "History" section for one record. Renders nothing for Staff (API returns 403). */
export default function AuditHistory({
  entityType,
  entityId,
  title = "History",
}: {
  entityType: string;
  entityId: string;
  title?: string;
}) {
  const [items, setItems] = useState<AuditEntry[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await api.get("/audit-logs", { params: { entityType, entityId, pageSize: 50 } });
        if (!cancelled) setItems(res.data?.data?.items ?? []);
      } catch {
        if (!cancelled) setItems(null);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [entityType, entityId]);

  if (items === null) return null;

  return (
    <section className="rounded-xl border border-line bg-white shadow-sm" data-testid="audit-history">
      <h2 className="border-b border-line px-4 py-3 font-semibold text-ink">{title}</h2>
      {items.length === 0 ? (
        <p className="px-4 py-4 text-sm text-grey-600">No recorded changes yet.</p>
      ) : (
        <StackTable><table className="w-full text-left text-sm">
          <thead className="bg-paper text-grey-700">
            <tr>
              <th className="px-4 py-2">When</th>
              <th className="px-4 py-2">Who</th>
              <th className="px-4 py-2">What</th>
              <th className="px-4 py-2">Changes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line align-top">
            {items.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap px-4 py-2">
                  {new Date(e.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                </td>
                <td className="px-4 py-2">{e.actor.fullName}</td>
                <td className="px-4 py-2">{ACTION_LABELS[e.action] ?? e.action}</td>
                <td className="px-4 py-2"><ChangeLines entry={e} /></td>
              </tr>
            ))}
          </tbody>
        </table></StackTable>
      )}
    </section>
  );
}
