"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Banner, Button, Card, EmptyState, Icon, MoneyField, Page, PageHeader, Skeleton, StackTable, StatusPill, Timeline, dmy, dmyTime } from "@bhini/ui";

import { sizeLabel, type PackUnit } from "@/app/batches/batch-utils";
import PackPanel from "@/app/packaging/pack-panel";
import RecordPayment from "@/components/record-payment";
import api from "@/lib/api";
import { sendInvoice } from "@/lib/invoice-pdf";
import { apiError, MODE_LABEL, ORDER_STATUS, ORDER_VS_INVOICE, orderMoney, rupees } from "@/lib/money";

interface Order {
  id: string;
  orderType: "DIRECT" | "WEBSITE";
  status: string;
  notes: string | null;
  createdAt: string;
  shippingCharge: string;
  total: number;
  collected: number;
  due: number;
  paymentStatus: string;
  invoiceStatus: string;
  customer: { id: string; customerName: string; phone: string | null; address: string | null; paysAfterDelivery: boolean };
  items: {
    id: string;
    productId: string;
    quantity: string;
    unitPrice: string;
    product?: { productName: string; variantOrSize: string; packWeightValue: string | null; packWeightUnit: PackUnit | null };
  }[];
  payment: { mode: string; amount: string; pendingAmount: string | null; pendingMode: string | null; reference: string | null } | null;
  invoice: { id: string; invoiceNumber: string } | null;
  packaging: { id: string; status: string } | null;
  dispatch: { id: string; status: string } | null;
  packedBy: { name: string; at: string } | null;
  packedLines: { productId: string; batchNumber: string | null; quantity: number }[];
}
interface HistoryEntry {
  id: string;
  action: string;
  before: { status?: string; shippingCharge?: number } | null;
  after: { status?: string; shippingCharge?: number } | null;
  createdAt: string;
  actor?: { fullName: string };
}

type Step = "confirm" | "invoice" | "payment" | "receive" | "pack" | "dispatch" | "deliver";
const STEP_LABEL: Record<Step, string> = {
  confirm: "Confirm order",
  invoice: "Create invoice",
  payment: "Record payment",
  receive: "Mark received",
  pack: "Pack",
  dispatch: "Dispatch",
  deliver: "Mark delivered",
};

/** The one next thing to do. A website order must be paid before it leaves; the others may be paid later. */
function nextStep(o: Order): Step | null {
  if (o.status === "CANCELLED") return null;
  if (o.status === "PENDING") return "confirm";
  if (!o.invoice) return "invoice";
  const waiting = Number(o.payment?.pendingAmount ?? 0) > 0;
  const pay: Step = waiting ? "receive" : "payment";
  if (o.status === "CONFIRMED") {
    if (o.due > 0 && (o.orderType === "WEBSITE" || (!waiting && !o.customer.paysAfterDelivery))) return pay;
    return o.packaging?.status === "PACKED" ? "dispatch" : "pack";
  }
  if (o.status === "DISPATCHED") return "deliver";
  return o.due > 0 ? pay : null;
}

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<"payment" | "receive" | "pack" | "shipping" | "cancel" | null>(null);
  const [packagingId, setPackagingId] = useState("");
  const [shipping, setShipping] = useState("");
  const [askInvoice, setAskInvoice] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const [o, me] = await Promise.all([api.get(`/orders/${id}`), api.get("/users/me")]);
      setOrder(o.data.data);
      const owner = me.data?.data?.role === "ADMIN";
      setIsOwner(owner);
      if (owner) {
        const h = await api.get("/audit-logs", { params: { entityType: "Order", entityId: id, pageSize: 100 } });
        setHistory(h.data?.data?.items ?? []);
      }
    } catch (err) {
      setError(apiError(err, "Could not open this order."));
    }
  }, [id]);

  useEffect(() => {
    void (async () => {
      await load();
      // Left by the New order form (saved, or more ordered than there is).
      const note = sessionStorage.getItem("order-notice");
      if (note) {
        sessionStorage.removeItem("order-notice");
        setNotice(note);
      }
    })();
  }, [load]);
  useEffect(() => {
    if (panel) panelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [panel]);

  async function run(work: () => Promise<string>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const said = await work();
      await load();
      setNotice(said);
    } catch (err) {
      setError(apiError(err));
      await load();
    } finally {
      setBusy(false);
    }
  }
  const done = async (message: string) => {
    setPanel(null);
    setError("");
    await load();
    setNotice(message);
  };

  if (!order)
    return (
      <Page>
        {error ? (
          <EmptyState title="This order could not be opened." description={error}
            action={<Link href="/orders" className="inline-flex min-h-11 items-center rounded-[14px] bg-sand-500 px-4 text-sm font-semibold">Open Orders</Link>} />
        ) : (
          <Skeleton className="h-64" />
        )}
      </Page>
    );

  const step = nextStep(order);
  const money = orderMoney(order);
  const expected = Number(order.payment?.pendingAmount ?? 0);
  const packed = order.packaging?.status === "PACKED";
  const shipped = ["DISPATCHED", "DELIVERED"].includes(order.status);
  const cancelled = order.status === "CANCELLED";

  function go(s: Step) {
    setNotice("");
    setError("");
    if (s === "payment" || s === "receive") return setPanel(s);
    if (s === "pack")
      return void run(async () => {
        const p = order!.packaging ?? (await api.post("/packagings", { orderId: id })).data.data;
        setPackagingId(p.id);
        setPanel("pack");
        return "";
      });
    if (s === "confirm")
      return void run(async () => {
        await api.patch(`/orders/${id}/status`, { status: "CONFIRMED" });
        return "Order confirmed. Next: create the invoice.";
      });
    if (s === "invoice")
      return void run(async () => {
        const inv = (await api.post("/invoices", { orderId: id })).data.data;
        return `Invoice ${inv.invoiceNumber} is ready. Send it to the customer.`;
      });
    if (s === "dispatch")
      return void run(async () => {
        let d = order!.dispatch ?? (await api.post("/dispatches", { orderId: id })).data.data;
        for (const status of ["READY", "DISPATCHED"])
          if (d.status !== status && d.status !== "DISPATCHED") d = (await api.patch(`/dispatches/${d.id}/status`, { status })).data.data;
        return "Order dispatched.";
      });
    return void run(async () => {
      await api.patch(`/dispatches/${order!.dispatch!.id}/status`, { status: "DELIVERED" });
      return "Order delivered.";
    });
  }

  async function saveShipping(updateInvoice = false) {
    setBusy(true);
    setError("");
    try {
      await api.patch(`/orders/${id}/shipping`, { amount: Number(shipping), ...(updateInvoice ? { updateInvoice } : {}) });
      setAskInvoice(false);
      await done(updateInvoice ? "Shipping saved. The invoice is updated." : "Shipping saved.");
    } catch (err) {
      const text = apiError(err);
      if (text.endsWith("Update the invoice?")) setAskInvoice(true);
      else setError(text);
    } finally {
      setBusy(false);
    }
  }

  const steps: [string, boolean][] = [
    ["Confirmed", !["PENDING", "CANCELLED"].includes(order.status)],
    ["Invoiced", Boolean(order.invoice)],
    ["Paid", order.paymentStatus === "PAID"],
    [shipped ? "Dispatched" : packed ? "Packed" : "Packed / Dispatched", packed || shipped],
  ];
  const paidWord =
    order.paymentStatus === "PAID" ? "Paid in full" : order.customer.paysAfterDelivery ? "Payment due after delivery" : "Payment due";

  return (
    <Page>
      <PageHeader
        breadcrumb={<Link href="/orders" className="inline-flex min-h-11 items-center hover:text-ink">← Orders</Link>}
        title={order.customer.customerName}
        subtitle={`Order #${order.id.slice(0, 8)} · ${order.orderType === "WEBSITE" ? "Website" : "Direct"} · ${dmy(order.createdAt)}`}
      />

      <Card className="mb-4" data-testid="order-steps">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StatusPill status={order.status}>{ORDER_STATUS[order.status]}</StatusPill>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {order.invoice && (
              <Button variant="outline" size="lg" className="flex-1 sm:flex-none" disabled={busy}
                onClick={() => void sendInvoice(order.invoice!, true).catch((e) => setError(apiError(e, "The invoice could not be made. Try again.")))}>
                Send invoice (PDF)
              </Button>
            )}
            {step && !panel && (
              <Button size="lg" data-testid="next-step" className="flex-1 sm:flex-none" loading={busy} onClick={() => go(step)}>
                {STEP_LABEL[step]}
              </Button>
            )}
          </div>
        </div>
        {!cancelled && (
          <ol aria-label="Order progress" className="mt-4 grid grid-cols-4 gap-1.5">
            {steps.map(([label, ok]) => (
              <li key={label} data-done={ok} className="min-w-0">
                <span aria-hidden="true" className={`block h-1.5 rounded-full ${ok ? "bg-leaf-700" : "bg-line"}`} />
                <span className={`mt-1.5 flex flex-col items-start gap-1 text-xs sm:flex-row sm:text-sm ${ok ? "font-semibold text-leaf-700" : "text-grey-700"}`}>
                  {ok && <Icon icon={Check} size={14} className="mt-0.5 shrink-0" />}
                  <span className="min-w-0 break-words">{label}</span>
                  <span className="sr-only">{ok ? "done" : "not done yet"}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-3 text-xs text-grey-700">{ORDER_VS_INVOICE}</p>
      </Card>

      {notice && <Banner tone="success" className="mb-4">{notice}</Banner>}
      {error && (
        <Banner tone="error" className="mb-4" action={<Button variant="quiet" onClick={() => { setError(""); void load(); }}>Try again</Button>}>
          {error}
        </Banner>
      )}

      <div ref={panelRef} className="scroll-mt-24">
        {(panel === "payment" || panel === "receive") && (
          <Card className="mb-4">
            <h2 className="mb-3 font-display text-lg font-bold">{panel === "receive" ? "Mark received" : "Record payment"}</h2>
            <RecordPayment order={order} onDone={(m) => void done(m)} onCancel={() => setPanel(null)} />
          </Card>
        )}
        {panel === "pack" && packagingId && (
          <div className="mb-4">
            <PackPanel packagingId={packagingId} onDone={() => void done("Packed. Stock is updated. Next: dispatch.")} onCancel={() => setPanel(null)} />
          </div>
        )}
        {panel === "shipping" && (
          <Card className="mb-4">
            <form data-testid="shipping-form" className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void saveShipping(); }}>
              <MoneyField label="Shipping charge" autoFocus required min="0" value={shipping} onChange={(e) => setShipping(e.target.value)} />
              {!askInvoice && <Button type="submit" loading={busy}>Save shipping</Button>}
              <Button variant="ghost" onClick={() => { setPanel(null); setAskInvoice(false); }}>Cancel</Button>
            </form>
            {askInvoice && (
              <Banner tone="warning" title="Update the invoice?" className="mt-3">
                <p>Invoice {order.invoice?.invoiceNumber} keeps its number and shows the new shipping and total.</p>
                <Button className="mt-3" loading={busy} onClick={() => void saveShipping(true)}>Update the invoice</Button>
              </Banner>
            )}
          </Card>
        )}
        {panel === "cancel" && (
          <Banner tone="warning" className="mb-4" title="Cancel this order?">
            <p>{packed ? "It is packed: its stock goes back to the same batches." : "Its products are free to sell again."} This can’t be undone.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="destructive" loading={busy}
                onClick={() => { setPanel(null); void run(async () => { await api.patch(`/orders/${id}/status`, { status: "CANCELLED" }); return "Order cancelled."; }); }}>
                Cancel the order
              </Button>
              <Button variant="quiet" onClick={() => setPanel(null)}>Keep the order</Button>
            </div>
          </Banner>
        )}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_360px]">
        <Card padding={false} className="overflow-hidden">
          <StackTable label="Order items"><table className="w-full text-left text-sm">
            <thead className="bg-paper text-grey-700">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3 text-right">Quantity</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {order.items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3 font-medium text-ink">{i.product ? `${i.product.productName} ${sizeLabel(i.product)}` : "Product"}</td>
                  <td className="px-4 py-3 text-right">{Number(i.quantity)}</td>
                  <td className="px-4 py-3 text-right">{rupees(i.unitPrice)}</td>
                  <td className="px-4 py-3 text-right font-medium">{rupees(Number(i.quantity) * Number(i.unitPrice))}</td>
                </tr>
              ))}
            </tbody>
          </table></StackTable>
          {(order.packedLines.length > 0 || order.packedBy) && (
            <div data-testid="packed-lines" className="border-t border-line p-4 text-sm">
              {order.packedBy && (
                <p data-testid="packed-by">
                  Packed by <span className="font-medium">{order.packedBy.name}</span> at {dmyTime(order.packedBy.at)}
                </p>
              )}
              <ul className="mt-1 text-grey-700">
                {order.packedLines.map((l, i) => {
                  const item = order.items.find((x) => x.productId === l.productId);
                  return <li key={i}>{l.quantity} × {item?.product?.productName} {item?.product && sizeLabel(item.product)}, batch {l.batchNumber ?? "not known"}</li>;
                })}
              </ul>
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card data-testid="order-money">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt>Items</dt><dd className="tabular-nums">{rupees(money.items)}</dd></div>
              <div className="flex items-center justify-between">
                <dt>Shipping</dt>
                <dd className="flex items-center gap-2 tabular-nums">
                  {money.shipping > 0 && rupees(money.shipping)}
                  {!cancelled && !panel && (
                    <Button variant="quiet" onClick={() => { setShipping(money.shipping ? String(money.shipping) : ""); setPanel("shipping"); }}>
                      {money.shipping > 0 ? "Change" : "Add shipping"}
                    </Button>
                  )}
                </dd>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-base font-bold"><dt>Total</dt><dd data-testid="order-total" className="tabular-nums">{rupees(money.total)}</dd></div>
              <div className="flex justify-between"><dt>Paid{order.payment && order.payment.mode !== "PENDING" ? ` (${MODE_LABEL[order.payment.mode]})` : ""}</dt><dd className="tabular-nums">{rupees(money.paid)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Balance due</dt><dd data-testid="balance-due" className="tabular-nums">{rupees(money.due)}</dd></div>
            </dl>
            {!cancelled && <p className="mt-2 text-sm font-medium text-sand-700">{paidWord}</p>}
            {expected > 0 && (
              <p data-testid="expected" className="mt-2 rounded-[12px] bg-sand-100 px-3 py-2 text-sm">
                {rupees(expected)} not received yet{order.payment?.pendingMode ? `, expected by ${MODE_LABEL[order.payment.pendingMode]}` : " (pay later)"}.
              </p>
            )}
            {!panel && !cancelled && order.status !== "PENDING" && money.due > 0 && step !== "payment" && step !== "receive" && (
              <Button variant="outline" block className="mt-3" onClick={() => go(expected > 0 ? "receive" : "payment")}>
                {expected > 0 ? "Mark received" : "Record payment"}
              </Button>
            )}
          </Card>
          <Card>
            <p className="text-sm font-semibold">
              <Link href={`/customers/${order.customer.id}`} className="inline-flex min-h-11 items-center underline">{order.customer.customerName}</Link>
            </p>
            {order.customer.phone && <p className="text-sm text-grey-700">{order.customer.phone}</p>}
            {order.customer.address && <p className="text-sm text-grey-700">{order.customer.address}</p>}
            {order.notes && <p className="mt-2 text-sm">Note: {order.notes}</p>}
          </Card>
          {["PENDING", "CONFIRMED"].includes(order.status) && (!packed || isOwner) && !panel && (
            <Button variant="ghost" onClick={() => setPanel("cancel")}>Cancel order…</Button>
          )}
        </div>
      </div>

      {isOwner && history.length > 0 && (
        <Card className="mt-4" data-testid="order-history">
          <h2 className="mb-3 text-sm font-bold">History</h2>
          <Timeline
            items={history.map((h) => ({
              id: h.id,
              title:
                h.action === "order.create"
                  ? "Order saved"
                  : h.action === "order.shipping"
                    ? `Shipping ${rupees(h.before?.shippingCharge)} → ${rupees(h.after?.shippingCharge)}`
                    : ORDER_STATUS[h.after?.status ?? ""] ?? "Changed",
              meta: `${h.actor?.fullName ?? "Website"} · ${dmyTime(h.createdAt)}`,
            }))}
          />
        </Card>
      )}
    </Page>
  );
}
