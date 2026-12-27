"use client";

import { word } from "@/lib/words";
import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import AuditHistory from "@/components/AuditHistory";
import {
  ExistingCustomerRef,
  formatDate,
  formatInr,
  getErrorMessage,
  getPhoneConflict,
} from "../customer-utils";
import { MODE_LABEL, orderMoney } from "@/lib/money";
import { Checkbox, StackTable } from "@bhini/ui";

type Product = { id: string; productName: string; variantOrSize: string };

type Customer = {
  id: string;
  customerName: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  paysAfterDelivery?: boolean;
  isActive: boolean;
  mergedIntoId: string | null;
};

type LiveOrder = {
  id: string;
  status: string;
  orderType: string;
  createdAt: string;
  items: { id: string; quantity: string; unitPrice: string; product: Product }[];
  payment: { mode: string; amount: string } | null;
};

type MarketOrder = {
  id: string;
  orderType: string;
  status: string;
  customerName: string | null;
  customerPhone: string | null;
  createdAt: string;
  marketDay: { marketDate: string } | null;
  items: { id: string; quantity: string; product: Product }[];
};

type GiftSample = {
  id: string;
  movementType: string;
  quantity: string;
  note: string | null;
  createdAt: string;
  product: Product;
};

type HistoricalOrder = {
  id: string;
  marketName: string;
  marketDate: string;
  pickUpPoint: string | null;
  totalAmount: string;
  paymentRaw: string | null;
  paymentStatus: string;
  totalMismatch: boolean;
  sourceType?: "MARKET_SHEET" | "RECEIPT_BOOK";
  receiptNo?: string | null;
  channel?: string | null;
  giftNote?: string | null;
  flags?: string[];
  lines: {
    id: string;
    rawProductLabel: string;
    quantity: string;
    unitPrice: string;
    lineTotal: string;
  }[];
};

type Profile = {
  customer: Customer;
  liveOrders: LiveOrder[];
  marketPurchases: MarketOrder[];
  giftsAndSamples: GiftSample[];
  historicalOrders: HistoricalOrder[];
  summary: {
    liveOrderValue: number;
    liveDues: number;
    ordersAwaitingPayment: number;
    historicalPaidValue: number;
    historicalMarkedPending: number;
    historicalPaymentNotRecorded: number;
  };
};

type Duplicate = {
  id: string;
  customerName: string;
  phone: string | null;
  reason: "SAME_NAME" | "SHARED_PHONE";
};

type Tab = "orders" | "market" | "gifts" | "historical";

const tabs: { key: Tab; label: string }[] = [
  { key: "orders", label: "Orders" },
  { key: "market", label: "Market purchases" },
  { key: "gifts", label: "Gifts & samples" },
  { key: "historical", label: "Historical" },
];

const inputClass =
  "w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-grey-600";

const productLabel = (p: Product) =>
  `${p.productName}${p.variantOrSize ? ` ${p.variantOrSize}` : ""}`;

export default function CustomerProfilePage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [profile, setProfile] = useState<Profile | null>(null);
  const [duplicates, setDuplicates] = useState<Duplicate[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [tab, setTab] = useState<Tab>("orders");
  const [histSource, setHistSource] = useState<"ALL" | "MARKET_SHEET" | "RECEIPT_BOOK">("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    customerName: "",
    phone: "",
    email: "",
    address: "",
    notes: "",
    paysAfterDelivery: false,
  });
  const [editConflict, setEditConflict] = useState<ExistingCustomerRef[] | null>(
    null,
  );
  const [confirmMerge, setConfirmMerge] = useState<Duplicate | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [profileRes, dupRes, meRes] = await Promise.all([
        api.get(`/customers/${id}/profile`),
        api.get(`/customers/${id}/possible-duplicates`),
        api.get("/users/me"),
      ]);
      setError("");
      setProfile(profileRes.data?.data ?? null);
      setDuplicates(dupRes.data?.data ?? []);
      setIsOwner(meRes.data?.data?.role === "ADMIN");
    } catch (err) {
      setError(getErrorMessage(err, "Could not load the customer. Refresh the page and try again."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    async function run() {
      await load();
    }
    run();
  }, [load]);

  function startEdit() {
    if (!profile) return;
    const c = profile.customer;
    setForm({
      customerName: c.customerName,
      phone: c.phone ?? "",
      email: c.email ?? "",
      address: c.address ?? "",
      notes: c.notes ?? "",
      paysAfterDelivery: c.paysAfterDelivery ?? false,
    });
    setEditConflict(null);
    setEditing(true);
  }

  async function saveEdit(confirmDifferentPerson = false) {
    setBusy(true);
    setError("");
    try {
      await api.patch(`/customers/${id}`, {
        customerName: form.customerName,
        phone: form.phone,
        ...(form.email ? { email: form.email } : {}),
        address: form.address,
        notes: form.notes,
        paysAfterDelivery: form.paysAfterDelivery,
        ...(confirmDifferentPerson ? { confirmDifferentPerson: true } : {}),
      });
      setEditing(false);
      setEditConflict(null);
      setNotice("Customer updated.");
      await load();
    } catch (err) {
      const existing = getPhoneConflict(err);
      if (existing) setEditConflict(existing);
      else setError(getErrorMessage(err, "Could not update the customer."));
    } finally {
      setBusy(false);
    }
  }

  async function merge(source: Duplicate) {
    setBusy(true);
    setError("");
    try {
      await api.post(`/customers/${id}/merge`, { sourceId: source.id });
      setConfirmMerge(null);
      setNotice(`${source.customerName} was merged into this customer.`);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, "Could not merge the customers."));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="text-sm text-grey-600">Loading…</p>;

  if (!profile) {
    return (
      <div className="bh-error">
        {error || "Customer not found."}
      </div>
    );
  }

  const { customer, summary } = profile;
  const visibleHistory = profile.historicalOrders.filter(
    (h) => histSource === "ALL" || (h.sourceType ?? "MARKET_SHEET") === histSource,
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Link href="/customers" className="text-sm font-medium text-grey-600 hover:text-ink">
        ← Customers
      </Link>

      {error && (
        <div className="bh-error">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-leaf-200 bg-leaf-100 px-4 py-3 text-sm text-leaf-700">
          {notice}
        </div>
      )}

      {customer.mergedIntoId && (
        <div className="rounded-lg border border-line bg-paper px-4 py-3 text-sm text-ink">
          This customer was merged.{" "}
          <Link href={`/customers/${customer.mergedIntoId}`} className="font-medium underline">
            Open the merged profile
          </Link>
        </div>
      )}

      {duplicates.map((dup) => (
        <div
          key={dup.id}
          role="status"
          className="flex flex-col gap-3 rounded-lg border border-sand-200 bg-sand-100 px-4 py-3 text-sm text-sand-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="font-semibold">
              Possible duplicate:{" "}
              <Link href={`/customers/${dup.id}`} className="underline">
                {dup.customerName}
              </Link>
            </p>
            <p className="mt-0.5 text-sand-700">
              {dup.reason === "SHARED_PHONE"
                ? `Shares phone with this customer${dup.phone ? ` (${dup.phone})` : ""} but has a different name.`
                : "Same name; at least one of the two has no phone."}
            </p>
          </div>

          {isOwner && !customer.mergedIntoId && (
            <div className="flex shrink-0 gap-2">
              {confirmMerge?.id === dup.id ? (
                <>
                  <span className="self-center text-sand-700">
                    Move all of {dup.customerName}&apos;s activity here?
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => merge(dup)}
                    className="rounded-lg bg-sand-700 px-3 py-1.5 font-medium text-white hover:bg-sand-700 disabled:opacity-50"
                  >
                    Confirm merge
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmMerge(null)}
                    className="rounded-lg border border-sand-700 bg-white px-3 py-1.5 font-medium text-sand-700"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmMerge(dup)}
                  className="rounded-lg border border-sand-700 bg-white px-3 py-1.5 font-medium text-sand-700 hover:bg-sand-100"
                >
                  Merge into this customer
                </button>
              )}
            </div>
          )}
        </div>
      ))}

      <section className="rounded-xl border border-line bg-white p-6 shadow-sm">
        {!editing ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink">
                {customer.customerName}
                {!customer.isActive && (
                  <span className="ml-2 rounded bg-paper px-2 py-0.5 align-middle text-xs font-medium text-grey-600">
                    Inactive
                  </span>
                )}
              </h1>
              <dl className="mt-3 grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
                <div className="flex gap-2">
                  <dt className="text-grey-600">Phone</dt>
                  <dd className="text-ink">{customer.phone ?? "—"}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-grey-600">Email</dt>
                  <dd className="text-ink">{customer.email ?? "—"}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-grey-600">Address</dt>
                  <dd className="text-ink">{customer.address ?? "—"}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-grey-600">Notes</dt>
                  <dd className="text-ink">{customer.notes ?? "—"}</dd>
                </div>
              </dl>
            </div>
            <button
              type="button"
              onClick={startEdit}
              className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-paper"
            >
              Edit
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault();
              setEditConflict(null);
              saveEdit(false);
            }}
            className="grid gap-4 md:grid-cols-2"
          >
            <input
              required
              aria-label="Name"
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
              className={inputClass}
            />
            <input
              aria-label="Phone"
              maxLength={20}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className={inputClass}
              placeholder="Phone"
            />
            <input
              aria-label="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={inputClass}
              placeholder="Email"
            />
            <input
              aria-label="Address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className={inputClass}
              placeholder="Address"
            />
            <textarea
              aria-label="Notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={`${inputClass} md:col-span-2`}
              rows={2}
              placeholder="Notes"
            />
            <Checkbox className="md:col-span-2" checked={form.paysAfterDelivery}
              onChange={(e) => setForm({ ...form, paysAfterDelivery: e.target.checked })}
              label="Pays after delivery" />
            {editConflict && (
              <div className="rounded-lg border border-sand-200 bg-sand-100 p-3 text-sm text-sand-700 md:col-span-2">
                A customer with this phone exists:{" "}
                {editConflict.map((c) => c.customerName).join(", ")}.{" "}
                <button
                  type="button"
                  onClick={() => saveEdit(true)}
                  className="ml-2 rounded-lg bg-sand-700 px-3 py-1 font-medium text-white"
                >
                  Save as a different person
                </button>
              </div>
            )}
            <div className="flex gap-2 md:col-span-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white disabled:opacity-50"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-grey-600">Live orders</p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {formatInr(summary.liveOrderValue)}
          </p>
          <p className="mt-1 text-xs text-grey-600">
            {profile.liveOrders.length} order{profile.liveOrders.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-grey-600">Dues</p>
          <p
            className={`mt-2 text-2xl font-bold ${summary.liveDues > 0 ? "text-sand-700" : "text-ink"}`}
          >
            {formatInr(summary.liveDues)}
          </p>
          <p className="mt-1 text-xs text-grey-600">
            Orders awaiting payment: {summary.ordersAwaitingPayment}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-grey-600">Historical purchases</p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {formatInr(summary.historicalPaidValue)}
          </p>
          <p className="mt-1 text-xs text-grey-600">Marked paid in old sheets</p>
        </div>
        <div
          data-testid="historical-unverified-card"
          className="rounded-xl border border-dashed border-sand-200 bg-sand-100/70 p-5"
        >
          <p className="text-sm font-medium text-sand-700">
            From old sheets – unverified
          </p>
          <p className="mt-2 text-sm text-sand-700">
            Marked pending{" "}
            <span className="font-semibold">{formatInr(summary.historicalMarkedPending)}</span>
          </p>
          <p className="mt-1 text-sm text-sand-700">
            Payment not recorded{" "}
            <span className="font-semibold">
              {formatInr(summary.historicalPaymentNotRecorded)}
            </span>
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white shadow-sm">
        <div role="tablist" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line px-2">
          {tabs.map((t) => {
            const count =
              t.key === "orders"
                ? profile.liveOrders.length
                : t.key === "market"
                  ? profile.marketPurchases.length
                  : t.key === "gifts"
                    ? profile.giftsAndSamples.length
                    : profile.historicalOrders.length;
            return (
              <button
                key={t.key}
                role="tab"
                type="button"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium ${
                  tab === t.key
                    ? "border-ink text-ink"
                    : "border-transparent text-grey-600 hover:text-ink"
                }`}
              >
                {t.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="overflow-x-auto">
          {tab === "orders" && (
            <StackTable><table className="w-full text-left text-sm">
              <thead className="bg-paper text-grey-700">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {profile.liveOrders.length === 0 && <EmptyRow cols={5} />}
                {profile.liveOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="whitespace-nowrap px-4 py-3">{formatDate(o.createdAt)}</td>
                    <td className="px-4 py-3">{word(o.status)}</td>
                    <td className="px-4 py-3">
                      {o.items.map((i) => (
                        <div key={i.id}>
                          {productLabel(i.product)} × {Number(i.quantity)} @ {formatInr(i.unitPrice)}
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3">
                      {o.payment ? `${MODE_LABEL[o.payment.mode] ?? o.payment.mode} ${formatInr(o.payment.amount)}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {formatInr(orderMoney(o).total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></StackTable>
          )}

          {tab === "market" && (
            <StackTable><table className="w-full text-left text-sm">
              <thead className="bg-paper text-grey-700">
                <tr>
                  <th className="px-4 py-3">Market date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Name / phone as typed</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {profile.marketPurchases.length === 0 && <EmptyRow cols={5} />}
                {profile.marketPurchases.map((o) => (
                  <tr key={o.id}>
                    <td className="whitespace-nowrap px-4 py-3">{formatDate(o.marketDay?.marketDate ?? o.createdAt)}</td>
                    <td className="px-4 py-3">{word(o.orderType)}</td>
                    <td className="px-4 py-3">
                      {o.customerName ?? "—"} {o.customerPhone ? `· ${o.customerPhone}` : ""}
                    </td>
                    <td className="px-4 py-3">
                      {o.items.length === 0
                        ? "—"
                        : o.items.map((i) => (
                            <div key={i.id}>
                              {productLabel(i.product)} × {Number(i.quantity)}
                            </div>
                          ))}
                    </td>
                    <td className="px-4 py-3">{o.orderType === "WALK_IN" ? "Sold" : word(o.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table></StackTable>
          )}

          {tab === "gifts" && (
            <StackTable><table className="w-full text-left text-sm">
              <thead className="bg-paper text-grey-700">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {profile.giftsAndSamples.length === 0 && <EmptyRow cols={5} />}
                {profile.giftsAndSamples.map((g) => (
                  <tr key={g.id}>
                    <td className="whitespace-nowrap px-4 py-3">{formatDate(g.createdAt)}</td>
                    <td className="px-4 py-3">{word(g.movementType)}</td>
                    <td className="px-4 py-3">{productLabel(g.product)}</td>
                    <td className="px-4 py-3">{Number(g.quantity)}</td>
                    <td className="px-4 py-3">{g.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table></StackTable>
          )}

          {tab === "historical" && (
            <div>
              <div className="flex flex-wrap items-center gap-2 border-b border-sand-200 bg-sand-100 px-4 py-2 text-xs text-sand-700">
                <span>
                  Imported from old market sheets and the receipt book exactly as recorded. Not
                  verified; not part of live orders, stock or payments.
                </span>
                <span className="ml-auto flex gap-1" role="group" aria-label="Historical source">
                  {(
                    [
                      ["ALL", "All"],
                      ["MARKET_SHEET", "Market sheets"],
                      ["RECEIPT_BOOK", "Receipt book"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={histSource === key}
                      onClick={() => setHistSource(key)}
                      className={`rounded-full border px-2.5 py-0.5 font-medium ${
                        histSource === key
                          ? "border-sand-700 bg-sand-700 text-white"
                          : "border-sand-200 bg-white text-sand-700"
                      }`}
                    >
                      {label} (
                      {key === "ALL"
                        ? profile.historicalOrders.length
                        : profile.historicalOrders.filter((h) => (h.sourceType ?? "MARKET_SHEET") === key).length}
                      )
                    </button>
                  ))}
                </span>
              </div>

              {visibleHistory.some((h) => h.sourceType === "RECEIPT_BOOK") && (
                <StackTable><table className="w-full text-left text-sm" data-testid="receipt-book-table">
                  <thead className="bg-paper text-grey-700">
                    <tr>
                      <th className="px-4 py-3">Receipt book</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Receipt no</th>
                      <th className="px-4 py-3">Channel</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Gift note</th>
                      <th className="px-4 py-3">Flags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {visibleHistory
                      .filter((h) => h.sourceType === "RECEIPT_BOOK")
                      .map((h) => (
                        <tr key={h.id} className="align-top">
                          <td className="px-4 py-3 text-xs text-grey-600">{h.paymentStatus}</td>
                          <td className="whitespace-nowrap px-4 py-3">{formatDate(h.marketDate)}</td>
                          <td className="px-4 py-3 font-mono">{h.receiptNo ?? "—"}</td>
                          <td className="px-4 py-3">{h.channel ?? "—"}</td>
                          <td className="px-4 py-3 text-right font-medium">{formatInr(h.totalAmount)}</td>
                          <td className="px-4 py-3 text-xs">{h.giftNote ?? "—"}</td>
                          <td className="px-4 py-3">
                            {(h.flags ?? []).length === 0
                              ? "—"
                              : (h.flags ?? []).map((f) => (
                                  <span key={f} className="mr-1 inline-block rounded bg-paper px-1.5 py-0.5 text-xs text-grey-700">
                                    {f}
                                  </span>
                                ))}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table></StackTable>
              )}

              {(visibleHistory.length === 0 ||
                visibleHistory.some((h) => (h.sourceType ?? "MARKET_SHEET") === "MARKET_SHEET")) && (
              <StackTable><table className="w-full text-left text-sm">
                <thead className="bg-paper text-grey-700">
                  <tr>
                    <th className="px-4 py-3">Market</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Products (as recorded)</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">Price</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Payment note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visibleHistory.length === 0 && <EmptyRow cols={7} />}
                  {visibleHistory
                    .filter((h) => (h.sourceType ?? "MARKET_SHEET") === "MARKET_SHEET")
                    .map((h) => (
                    <tr key={h.id} className="align-top">
                      <td className="px-4 py-3">
                        {h.marketName}
                        {h.pickUpPoint && (
                          <div className="text-xs text-grey-600">{h.pickUpPoint}</div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{formatDate(h.marketDate)}</td>
                      <td className="px-4 py-3">
                        {h.lines.length === 0
                          ? "—"
                          : h.lines.map((l) => <div key={l.id}>{l.rawProductLabel}</div>)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {h.lines.map((l) => (
                          <div key={l.id}>{Number(l.quantity)}</div>
                        ))}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {h.lines.map((l) => (
                          <div key={l.id}>{formatInr(l.unitPrice)}</div>
                        ))}
                      </td>
                      <td className="px-4 py-3 text-right font-medium">
                        {formatInr(h.totalAmount)}
                        {h.totalMismatch && (
                          <div className="text-xs font-normal text-sand-700">
                            Total differs from items
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs">{h.paymentRaw ?? "(blank)"}</span>
                        <div className="text-xs text-grey-600">{h.paymentStatus}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></StackTable>
              )}
            </div>
          )}
        </div>
      </section>

      {isOwner && (
        <AuditHistory key={customer.id} entityType="Customer" entityId={customer.id} />
      )}
    </div>
  );
}

function EmptyRow({ cols }: { cols: number }) {
  return (
    <tr>
      <td colSpan={cols} className="px-4 py-6 text-center text-grey-600">
        Nothing recorded.
      </td>
    </tr>
  );
}
