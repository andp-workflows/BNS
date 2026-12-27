"use client";

import ExportButtons from "@/components/export-buttons";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { apiError as getErrorMessage, ORDER_STATUS, ORDER_VS_INVOICE, rupees } from "@/lib/money";
import { sizeLabel, type PackUnit } from "../batches/batch-utils";
import { Button, StackTable, StatusPill, type Tone, dmyTime } from "@bhini/ui";

type OrderType = "DIRECT" | "WEBSITE";

interface Customer {
  id: string;
  customerName: string;
  phone: string | null;
  email: string | null;
  address?: string | null;
  notes?: string | null;
  isActive: boolean;
  paysAfterDelivery?: boolean;
}

interface Product {
  id: string;
  productName: string;
  variantOrSize: string | null;
  sellingPrice: number | string;
  packWeightValue: string | number | null;
  packWeightUnit: PackUnit | null;
  isActive: boolean;
}

interface OrderItem {
  id: string;
  orderId?: string;
  productId: string;
  quantity: number | string;
  unitPrice: number | string;
  createdAt?: string;
  product?: Product;
}

interface Order {
  id: string;
  customerId: string;
  orderType: OrderType;
  status: string;
  notes: string | null;
  createdAt: string;
  updatedAt?: string;
  customer?: Customer;
  items: OrderItem[];
  paymentStatus?: "UNPAID" | "PARTIAL" | "PAID";
  total?: number;
  due?: number;
  invoiceStatus?: "INVOICED" | "NOT_INVOICED";
  dispatchStatus?: string;
}

const PAGE_SIZE = 25;

// Same meanings as before (done / waiting / in transit / not started), now as palette tint + icon + word.
const badgeTone: Record<string, Tone> = {
  PAID: "success",
  PARTIAL: "warning",
  UNPAID: "warning",
  INVOICED: "success",
  NOT_INVOICED: "neutral",
  NOT_DISPATCHED: "neutral",
  READY: "info",
  DISPATCHED: "info",
  DELIVERED: "success",
};

const BADGE: Record<string, string> = {
  PAID: "Paid", PARTIAL: "Part paid", UNPAID: "Not paid", INVOICED: "Invoiced", NOT_INVOICED: "No invoice yet",
  NOT_DISPATCHED: "Not sent yet", PENDING: "Not packed yet", READY: "Ready", DISPATCHED: "Dispatched", DELIVERED: "Delivered",
};

function Badge({ label, value }: { label: string; value?: string }) {
  return (
    <span title={label} className="mb-1 mr-1 inline-block">
      <StatusPill size="sm" tone={badgeTone[value ?? ""] ?? "neutral"}>
        {BADGE[value ?? ""] ?? "—"}
      </StatusPill>
    </span>
  );
}

interface FormItem {
  productId: string;
  quantity: string;
}

const emptyItem: FormItem = {
  productId: "",
  quantity: "",
};

const orderStatuses = [
  "PENDING",
  "CONFIRMED",
  "DISPATCHED",
  "DELIVERED",
  "CANCELLED",
];

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [orderType, setOrderType] = useState<OrderType>("DIRECT");
  const [customerId, setCustomerId] = useState("");
  const [notes, setNotes] = useState("");
  const [shipping, setShipping] = useState("");
  const [items, setItems] = useState<FormItem[]>([{ ...emptyItem }]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [isOwner, setIsOwner] = useState(false);
  const [available, setAvailable] = useState<Record<string, number>>({});
  const [filters, setFilters] = useState({ source: "", status: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const activeFilters = useCallback(
    () =>
      Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value),
      ) as Record<string, string>,
    [filters],
  );

  async function loadData(targetPage = page) {
    setLoading(true);
    setError("");

    try {
      const [ordersResponse, customersResponse, productsResponse, meResponse] =
        await Promise.all([
          api.get("/orders", {
            params: { ...activeFilters(), page: targetPage, pageSize: PAGE_SIZE },
          }),
          api.get("/customers", { params: { pageSize: 200 } }),
          api.get("/products"),
          api.get("/users/me"),
        ]);

      setTotal(Number(ordersResponse.headers?.["x-total-count"] ?? 0));
      setPage(targetPage);
      setIsOwner(meResponse.data?.data?.role === "ADMIN");

      const orderData = ordersResponse.data?.data;
      const customerData = customersResponse.data?.data;
      const productData = productsResponse.data?.data;

      setOrders(Array.isArray(orderData) ? orderData : []);

      setCustomers(
        Array.isArray(customerData?.items)
          ? customerData.items
          : Array.isArray(customerData)
            ? customerData
            : [],
      );

      setProducts(Array.isArray(productData) ? productData : []);
    } catch (err) {
      console.error("Failed to load order data:", err);

      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  // TASK-13 WP-E (P24): run-once load through a ref to the latest loadData
  // (same behaviour as before, without a stale-closure lint warning).
  const loadDataRef = useRef(loadData);
  useEffect(() => {
    loadDataRef.current = loadData;
  });

  useEffect(() => {
    const initialize = async () => {
      // Older links used /orders?order=…; an order now has its own page.
      const wanted = new URLSearchParams(window.location.search).get("order");
      if (wanted) router.replace(`/orders/${wanted}`);
      else await loadDataRef.current();
    };

    void initialize();
  }, [router]);

  function updateItem(index: number, field: keyof FormItem, value: string) {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              [field]: value,
            }
          : item,
      ),
    );
  }

  function handleProductChange(index: number, productId: string) {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, productId, quantity: item.quantity || "1" } : item,
      ),
    );
  }

  // O7: display only — "Available: N", never blocks or reserves.
  const productKey = items.map((item) => item.productId).filter(Boolean).join(",");
  useEffect(() => {
    if (!productKey) return;
    let cancelled = false;
    api
      .get("/orders/availability", { params: { productIds: productKey } })
      .then((res) => {
        if (cancelled) return;
        const map: Record<string, number> = {};
        // TASK-13 WP-A: available = saleable stock − open orders not packed yet.
        for (const row of res.data?.data ?? []) map[row.productId] = Number(row.available);
        setAvailable(map);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [productKey]);

  const priceOf = (productId: string) =>
    Number(products.find((product) => product.id === productId)?.sellingPrice ?? 0);
  const lineTotal = (item: FormItem) => priceOf(item.productId) * (Number(item.quantity) || 0);
  const orderTotal = items.reduce((sum, item) => sum + lineTotal(item), 0) + (Number(shipping) || 0);
  const payLater = customers.find((c) => c.id === customerId)?.paysAfterDelivery;

  function addItem() {
    setItems((current) => [...current, { ...emptyItem }]);
  }

  function removeItem(index: number) {
    if (items.length === 1) {
      return;
    }

    setItems((current) =>
      current.filter((_, itemIndex) => itemIndex !== index),
    );
  }

  function resetForm() {
    setCustomerId("");
    setOrderType("DIRECT");
    setNotes("");
    setShipping("");
    setItems([{ ...emptyItem }]);
  }

  async function handleCreateOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // "Save and confirm" is the main button; most orders arrive on WhatsApp already agreed.
    const confirm = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") !== "draft";

    setError("");
    setSuccess("");

    if (!customerId) {
      setError("Please select a customer.");
      return;
    }

    if (items.length === 0) {
      setError("Add at least one order item.");
      return;
    }

    // O2: no price is sent — the server uses Product Master sellingPrice.
    const preparedItems = items.map((item) => ({
      productId: item.productId,
      quantity: Number(item.quantity),
    }));

    const invalidItem = preparedItems.some(
      (item) =>
        !item.productId || Number.isNaN(item.quantity) || item.quantity <= 0,
    );

    if (invalidItem) {
      setError("Each item needs a valid product and quantity.");
      return;
    }

    setSaving(true);

    try {
      const created = await api.post("/orders", {
        customerId,
        orderType,
        notes: notes.trim() || undefined,
        items: preparedItems,
        confirm,
        ...(Number(shipping) > 0 ? { shippingCharge: Number(shipping) } : {}),
      });

      const warnings: { requested: number; available: number }[] =
        created.data?.data?.warnings ?? [];
      sessionStorage.setItem(
        "order-notice",
        `${confirm ? "Order confirmed. Next: create the invoice." : "Saved as a draft. Confirm it when the customer agrees."}${
          warnings.length
            ? ` You ordered more than is in stock (${warnings.map((w) => `${w.requested} ordered, ${w.available} available`).join("; ")}): make or pack more before sending.`
            : ""
        }`,
      );
      resetForm();
      router.push(`/orders/${created.data.data.id}`);
    } catch (err) {
      console.error("Failed to create order:", err);

      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-grey-600">Sales</p>

          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Orders
          </h1>

          <p className="mt-2 text-sm text-grey-600">
            {ORDER_VS_INVOICE}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="bh-error mb-4">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-4 rounded-lg border border-leaf-200 bg-leaf-100 px-4 py-3 text-sm text-leaf-700">
          {success}
        </div>
      )}

      {/* CREATE ORDER */}

      <section className="mb-6 rounded-xl border border-line bg-white p-6 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-ink">New order</h2>

          <p className="mt-1 text-sm text-grey-600">
            Most orders come on WhatsApp. Save and confirm, then create the invoice.
          </p>
        </div>

        <form onSubmit={handleCreateOrder} className="space-y-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="customer"
                className="mb-2 block text-sm font-medium text-ink"
              >
                Customer
              </label>

              <select
                id="customer"
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
                required
                className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
              >
                <option value="">Select customer</option>

                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.customerName}
                    {customer.phone ? ` — ${customer.phone}` : ""}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-grey-700">
                {payLater ? "Pays after delivery: no payment is needed now. " : ""}
                <Link href="/customers" className="inline-flex min-h-11 items-center font-semibold underline">
                  New customer? Add them first
                </Link>
              </p>
            </div>

            <div>
              <label
                htmlFor="orderType"
                className="mb-2 block text-sm font-medium text-ink"
              >
                Where it came from
              </label>

              <select
                id="orderType"
                value={orderType}
                onChange={(event) =>
                  setOrderType(event.target.value as OrderType)
                }
                className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
              >
                <option value="DIRECT">Direct (WhatsApp, phone, in person)</option>

                <option value="WEBSITE">Website</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Order Items
                </h3>

                <p className="mt-1 text-xs text-grey-600">
                  Add products and quantities for this order.
                </p>
              </div>

              <button
                type="button"
                onClick={addItem}
                className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink hover:bg-paper"
              >
                + Add Item
              </button>
            </div>

            <div className="space-y-3">
              {items.map((item, index) => (
                <div
                  key={index}
                  className="grid gap-3 rounded-lg border border-line bg-paper p-4 sm:grid-cols-[1.5fr_0.7fr_0.8fr_auto]"
                >
                  <div>
                    <label
                      htmlFor={`product-${index}`}
                      className="mb-1.5 block text-xs font-medium text-grey-700"
                    >
                      Product
                    </label>

                    <select
                      id={`product-${index}`}
                      value={item.productId}
                      onChange={(event) =>
                        handleProductChange(index, event.target.value)
                      }
                      required
                      className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
                    >
                      <option value="">Select product</option>

                      {products
                        .filter((product) => product.isActive)
                        .map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.productName} {sizeLabel(product)}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor={`quantity-${index}`}
                      className="mb-1.5 block text-xs font-medium text-grey-700"
                    >
                      Quantity
                    </label>

                    <input
                      id={`quantity-${index}`}
                      type="number"
                      min="1"
                      step="1"
                      value={item.quantity}
                      onChange={(event) =>
                        updateItem(index, "quantity", event.target.value)
                      }
                      placeholder="Qty"
                      required
                      className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
                    />
                  </div>

                  <div>
                    <p className="mb-1.5 block text-xs font-medium text-grey-700">
                      Price
                    </p>

                    <p
                      data-testid={`price-${index}`}
                      className="rounded-lg border border-line bg-paper px-3 py-2.5 text-sm text-ink"
                    >
                      {item.productId ? rupees(priceOf(item.productId)) : "—"}
                      {item.productId && Number(item.quantity) > 0 && (
                        <span className="ml-2 font-semibold text-ink">
                          = {rupees(lineTotal(item))}
                        </span>
                      )}
                    </p>

                    {item.productId && available[item.productId] !== undefined && (
                      <p className="mt-1 text-xs text-grey-600">
                        {available[item.productId]} available
                      </p>
                    )}

                    {item.productId &&
                      available[item.productId] !== undefined &&
                      Number(item.quantity) > available[item.productId] && (
                        <p
                          role="status"
                          className="mt-1 rounded bg-sand-100 px-2 py-1 text-xs font-medium text-sand-700"
                        >
                          Only {available[item.productId]} available.{" "}
                          {orderType === "WEBSITE"
                            ? "A website order can’t take more: lower the quantity."
                            : "You can still save the order; make or pack more before sending."}
                        </p>
                      )}
                  </div>

                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => removeItem(index)}
                      disabled={items.length === 1}
                      className="w-full rounded-lg border border-sand-700 px-3 py-2.5 text-sm font-medium text-ink hover:bg-sand-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-[220px_1fr]">
          <div>
            <label htmlFor="shipping" className="mb-2 block text-sm font-medium text-ink">
              Shipping charge (₹)
            </label>
            <input id="shipping" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0" value={shipping}
              onChange={(event) => setShipping(event.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-grey-600" />
          </div>
          <div>
            <label
              htmlFor="notes"
              className="mb-2 block text-sm font-medium text-ink"
            >
              Notes
            </label>

            <textarea
              id="notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={2}
              placeholder="Add any order notes..."
              className="w-full resize-none rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-grey-600"
            />
          </div>
          </div>

          <div className="bh-actionbar flex flex-wrap items-center justify-end gap-3 border-t border-line pt-5">
            <p className="mr-auto text-sm text-grey-700">
              Order total{" "}
              <span data-testid="order-total" className="text-lg font-bold text-ink">
                {rupees(orderTotal)}
              </span>
            </p>

            <Button type="submit" value="draft" variant="quiet" size="lg" disabled={saving || loading}>
              Save as draft
            </Button>
            <Button type="submit" size="lg" loading={saving} disabled={loading}>
              Save and confirm
            </Button>
          </div>
        </form>
      </section>

      {/* ORDER LIST */}

      <section className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
        <div className="border-b border-line px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-ink">Order List</h2>
            <Link href="/market-events" className="inline-flex min-h-11 items-center text-sm font-medium text-grey-700 underline">
              Market pre-orders →
            </Link>
          </div>

          <form
            aria-label="Order filters"
            onSubmit={(event) => {
              event.preventDefault();
              void loadData(1);
            }}
            className="mt-3 flex flex-wrap items-end gap-2 text-sm"
          >
            <select aria-label="Source" value={filters.source}
              onChange={(e) => setFilters({ ...filters, source: e.target.value })}
              className="rounded-lg border border-line px-2 py-1.5">
              <option value="">All sources</option>
              <option value="DIRECT">Direct</option>
              <option value="WEBSITE">Website</option>
            </select>
            <select aria-label="Status filter" value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="rounded-lg border border-line px-2 py-1.5">
              <option value="">All statuses</option>
              {orderStatuses.map((s) => (
                <option key={s} value={s}>{ORDER_STATUS[s]}</option>
              ))}
            </select>
            <label className="text-xs text-grey-600">
              From{" "}
              <input aria-label="From" type="date" value={filters.from}
                onChange={(e) => setFilters({ ...filters, from: e.target.value })}
                className="rounded-lg border border-line px-2 py-1" />
            </label>
            <label className="text-xs text-grey-600">
              To{" "}
              <input aria-label="To" type="date" value={filters.to}
                onChange={(e) => setFilters({ ...filters, to: e.target.value })}
                className="rounded-lg border border-line px-2 py-1" />
            </label>
            <button type="submit" className="rounded-lg border border-leaf-700 bg-white text-leaf-700 hover:bg-leaf-100 px-3 py-1.5 text-xs font-semibold">
              Apply
            </button>
            {isOwner && (
              <ExportButtons path="/reports/export/orders/csv" baseName="orders-report" params={activeFilters()}
                onDone={(m) => setSuccess(`${m} Filters: ${Object.entries(activeFilters()).map(([k, v]) => `${k}=${v}`).join(", ") || "none"}.`)} />
            )}
            <span className="ml-auto text-xs text-grey-600">
              {total} order{total === 1 ? "" : "s"} · page {page} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
              <button type="button" disabled={page <= 1} onClick={() => void loadData(page - 1)}
                className="ml-2 rounded border px-2 disabled:opacity-40">‹</button>
              <button type="button" disabled={page * PAGE_SIZE >= total} onClick={() => void loadData(page + 1)}
                className="ml-1 rounded border px-2 disabled:opacity-40">›</button>
            </span>
          </form>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-grey-600">
            Loading orders...
          </div>
        ) : orders.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-ink">
              No orders found
            </p>

            <p className="mt-1 text-sm text-grey-600">
              Create your first order above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <StackTable><table className="w-full min-w-[1100px]">
              <thead className="bg-paper">
                <tr className="border-b border-line">
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Order
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Customer
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Type
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Items
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Status
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Created
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    className="border-b border-line last:border-b-0"
                  >
                    <td className="px-5 py-4">
                      <Link href={`/orders/${order.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                        #{order.id.slice(0, 8)}
                      </Link>
                    </td>

                    <td className="px-5 py-4 text-sm text-ink">
                      {order.customer?.customerName ?? order.customerId}
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-paper px-2.5 py-1 text-xs font-medium text-ink">
                        {order.orderType === "WEBSITE" ? "Website" : "Direct"}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-sm text-ink">
                      {order.items?.length ?? 0}
                      {order.total !== undefined && <span className="block text-xs text-grey-600">{rupees(order.total)}</span>}
                    </td>

                    <td className="px-5 py-4">
                      <StatusPill status={order.status}>{ORDER_STATUS[order.status] ?? order.status}</StatusPill>
                      <div className="mt-1.5">
                        <Badge label="Payment" value={order.paymentStatus} />
                        <Badge label="Invoice" value={order.invoiceStatus} />
                        <Badge label="Dispatch" value={order.dispatchStatus} />
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-grey-700">
                      {dmyTime(order.createdAt)}
                    </td>

                    <td className="px-5 py-4">
                      <Link href={`/orders/${order.id}`}
                        className="inline-flex min-h-[44px] items-center rounded-lg border border-line px-4 text-sm font-semibold text-ink hover:bg-paper">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></StackTable>
          </div>
        )}
      </section>

    </div>
  );
}
