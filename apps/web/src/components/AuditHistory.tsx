"use client";

import { fieldName, isInternal, show } from "@/lib/words";
import { useEffect, useState } from "react";
import api from "@/lib/api";
import { StackTable, dmyTime } from "@bhini/ui";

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
  "batch.update": "Updated stock batch",
  "batch.create": "Added stock batch",
  "batch.pack": "Packed into stock",
  "batch.production": "Updated how it was made",
  "order.create": "Created order",
  "order.status": "Changed order status",
  "order.shipping": "Changed shipping",
  "packaging.packed": "Packed order",
  "payment.create": "Recorded payment",
  "payment.update": "Updated payment",
  "sale.payment": "Market payment received",
  "invoice.create": "Created invoice",
  "invoice.update": "Updated invoice",
  "settings.update": "Changed settings",
  "market-day.status": "Market day started, closed or reopened",
  "market-day.venue": "Changed pickup points",
  "market-day.pickup-add": "Added pickup point",
  "market-day.pickup-edit": "Changed pickup point",
  "market-day.pickup-remove": "Removed pickup point",
  "market-day.car-add": "Added car",
  "market-day.car-close": "Closed car",
  "market-day.load": "Loaded car",
  "market-day.paper": "Entered the market sheet",
  "market-day.products": "Changed products for the market",
  "pre-order.create": "Added pre-order",
  "pre-order.edit": "Corrected pre-order",
  "pre-order.cancel": "Cancelled pre-order",
  "pre-order.handover": "Handed over pre-order",
  "website.update": "Changed the website",
};

/** TASK-23: website entries keep the area in entityId ("band", "reviews"…); shown as "Website → Top band". */
export const WEBSITE_AREAS: Record<string, string> = {
  brand: "Brand and contact",
  social: "Social and review links",
  band: "Top band",
  story: "Our Story",
  founders: "Founders and team",
  gallery: "Gallery",
  policies: "Policies",
  reviews: "Customer reviews",
  faqs: "FAQs",
  hero: "Hero (top of Home)",
  carousel: "Moving products on Home",
  headings: "Titles on Home",
  footer: "Trust boxes and footer",
  seo: "Google and sharing",
  "product-photos": "Product photos",
};

/** Field-by-field "old → new" lines for one entry. */
export function ChangeLines({ entry }: { entry: AuditEntry }) {
  const keys = Array.from(
    new Set([...Object.keys(entry.before ?? {}), ...Object.keys(entry.after ?? {})]),
  ).filter((k) => !isInternal(k, entry.before?.[k], entry.after?.[k]));
  if (!keys.length) return <span className="text-grey-600">—</span>;
  return (
    <ul className="space-y-0.5">
      {keys.map((k) => (
        <li key={k}>
          <span className="text-grey-600">{fieldName(k)}:</span>{" "}
          {entry.before ? (
            <>
              <span className="text-grey-600 line-through">{show(entry.before[k], k)}</span>{" "}
              → <span className="font-medium text-ink">{show(entry.after?.[k], k)}</span>
            </>
          ) : (
            <span className="font-medium text-ink">{show(entry.after?.[k], k)}</span>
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
                  {dmyTime(e.createdAt)}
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
