"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { ACTION_LABELS, AuditEntry, ChangeLines, WEBSITE_AREAS } from "@/components/AuditHistory";
import { Banner, Button, StackTable, dmyTime } from "@bhini/ui";

interface UserOption {
  id: string;
  fullName: string;
}

/** What the records are called on the screens. */
const ENTITY_LABELS: Record<string, string> = {
  User: "Person", Product: "Product", Customer: "Customer", BulkBatch: "Bulk batch", Batch: "Stock batch", RawMaterial: "Raw material", RawMaterialReceipt: "Raw material received",
  RawMaterialReference: "Raw material used", Order: "Order", Packaging: "Packing", Payment: "Payment", Invoice: "Invoice", MarketDay: "Market day", FarmerMarketOrder: "Pre-order", Sale: "Market sale", Settings: "Settings", Website: "Website",
};
const ENTITY_TYPES = ["", ...Object.keys(ENTITY_LABELS)];
const PAGE_SIZE = 50;

export default function ActivityPage() {
  const [role, setRole] = useState<string | null>(null);
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [entityType, setEntityType] = useState("");
  const [actorId, setActorId] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const me = await api.get("/users/me");
      const r = me.data?.data?.role ?? null;
      setRole(r);
      if (r !== "ADMIN") return;
      const [logs, u] = await Promise.all([
        api.get("/audit-logs", {
          params: {
            entityType: entityType || undefined,
            actorId: actorId || undefined,
            page,
            pageSize: PAGE_SIZE,
          },
        }),
        api.get("/users"),
      ]);
      setItems(logs.data?.data?.items ?? []);
      setTotal(logs.data?.data?.total ?? 0);
      setUsers(u.data?.data ?? []);
    } catch {
      setError("Could not load the activity log. Refresh the page and try again.");
    }
  }, [entityType, actorId, page]);

  useEffect(() => {
    async function run() {
      await load();
    }
    run();
  }, [load]);

  if (role === null)
    return error ? (
      <Banner tone="error" title={error} action={<Button variant="outline" onClick={() => { setError(""); void load(); }}>Try again</Button>} />
    ) : (
      <p className="text-sm text-grey-600">Loading…</p>
    );

  if (role !== "ADMIN") {
    return (
      <section className="rounded-xl border border-sand-200 bg-sand-100 p-6">
        <h1 className="text-xl font-semibold text-ink">Not permitted</h1>
        <p className="mt-2 text-sm text-ink">Only the Owner can see the activity log.</p>
      </section>
    );
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <p className="text-sm font-medium text-grey-600">Owner</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Activity</h1>
        <p className="mt-2 text-sm text-grey-600">
          Who changed what, and when. Only changed fields are shown; passwords are never recorded.
        </p>
        <Link href="/activity/summary" className="mt-2 inline-block text-sm font-medium text-ink underline">
          Employee summary →
        </Link>
      </div>

      {error && (
        <div className="bh-error">{error}</div>
      )}

      <section className="rounded-xl border border-line bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <select aria-label="Record type" value={entityType}
            onChange={(e) => { setEntityType(e.target.value); setPage(1); }}
            className="rounded-lg border border-line px-3 py-2 text-sm">
            {ENTITY_TYPES.map((t) => (
              <option key={t} value={t}>{t ? ENTITY_LABELS[t] : "All records"}</option>
            ))}
          </select>
          <select aria-label="Person" value={actorId}
            onChange={(e) => { setActorId(e.target.value); setPage(1); }}
            className="rounded-lg border border-line px-3 py-2 text-sm">
            <option value="">Everyone</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.fullName}</option>
            ))}
          </select>
          <span className="ml-auto text-sm text-grey-600">{total} entries</span>
        </div>
        <div className="overflow-x-auto">
          <StackTable><table className="w-full text-left text-sm">
            <thead className="bg-paper text-grey-700">
              <tr>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Who</th>
                <th className="px-4 py-3">What</th>
                <th className="px-4 py-3">Record</th>
                <th className="px-4 py-3">Changes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line align-top">
              {items.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-grey-600">No activity recorded.</td></tr>
              )}
              {items.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap px-4 py-3">
                    {dmyTime(e.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    {e.actor.fullName}
                    <div className="text-xs text-grey-600">{e.actor.role === "ADMIN" ? "Owner" : "Staff"}</div>
                  </td>
                  <td className="px-4 py-3">{ACTION_LABELS[e.action] ?? e.action}</td>
                  <td className="px-4 py-3 text-xs text-grey-600">
                    {e.entityType === "Website" ? (
                      <>Website → {WEBSITE_AREAS[e.entityId] ?? e.entityId}</>
                    ) : (
                      <>
                        {ENTITY_LABELS[e.entityType] ?? e.entityType}
                        <div className="font-mono">{e.entityId.slice(0, 8)}</div>
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3"><ChangeLines entry={e} /></td>
                </tr>
              ))}
            </tbody>
          </table></StackTable>
        </div>
        <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-line px-3 py-1.5 disabled:opacity-40">Previous</button>
          <span className="text-grey-600">Page {page} of {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-line px-3 py-1.5 disabled:opacity-40">Next</button>
        </div>
      </section>
    </div>
  );
}
