"use client";

import ExportButtons from "@/components/export-buttons";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { invoiceBlocker } from "@/lib/invoice-ready";
import { StackTable, StatusPill, type Tone } from "@bhini/ui";

type OrderType = "DIRECT" | "WEBSITE";

interface Customer {
  id: string;
  customerName: string;
  phone: string | null;
  email: string | null;
  address?: string | null;
  notes?: string | null;
  isActive: boolean;
}

interface Product {
  id: string;
  productName: string;
  variantOrSize: string | null;
  sellingPrice: number | string;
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
  packedBy?: { name: string; at: string } | null;
  packedLines?: { productId: string; batchNumber: string | null; quantity: number }[];
  due?: number;
  invoiceStatus?: "INVOICED" | "NOT_INVOICED";
  dispatchStatus?: string;
}

interface HistoryEntry {
  id: string;
  action: string;
  before: { status?: string } | null;
  after: { status?: string } | null;
  createdAt: string;
  actor?: { fullName: string; role: string };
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

function Badge({ label, value }: { label: string; value?: string }) {
  return (
    <span title={label} className="mb-1 mr-1 inline-block">
      <StatusPill size="sm" tone={badgeTone[value ?? ""] ?? "neutral"}>
        {label}: {(value ?? "—").replace("_", " ")}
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

const rupees = (n: number) => `₹${n.toFixed(2)}`;

const orderStatuses = [
  "PENDING",
  "CONFIRMED",
  "DISPATCHED",
  "DELIVERED",
  "CANCELLED",
];

/** TASK-26: the way from an order to its invoice, or what has to happen first. */
function InvoiceStep({ order }: { order: Order }) {
  const blocker = invoiceBlocker(order);
  // Confirming happens right here (Status above), so no link to this same screen.
  const here = blocker?.href.startsWith("/orders");
  return (
    <p data-testid="invoice-step" className="mt-4 rounded-lg border border-line bg-paper px-4 py-3 text-sm text-ink">
      <span className="font-semibold">Invoice: </span>
      {!blocker && "ready to create. "}
      {here && "first change Status (above) to CONFIRMED, then record a payment."}
      {blocker && !here && `${blocker.text} `}
      {!here && (
        <Link href={blocker?.href ?? `/invoices?order=${order.id}`} className="font-semibold underline">
          {blocker?.link ?? "Create invoice"}
        </Link>
      )}
    </p>
  );
}

function getErrorMessage(error: unknown) {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (
      error as {
        response?: {
          data?: {
            message?: string | string[];
          };
        };
      }
    ).response;

    const message = response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(", ");
    }

    if (message) {
      return message;
    }
  }

  return "Something went wrong. Please try again.";
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [orderType, setOrderType] = useState<OrderType>("DIRECT");
  const [customerId, setCustomerId] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<FormItem[]>([{ ...emptyItem }]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const [detailsLoading, setDetailsLoading] = useState(false);

  const [statusUpdating, setStatusUpdating] = useState(false);

  const [isOwner, setIsOwner] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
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
      const owner = meResponse.data?.data?.role === "ADMIN";
      setIsOwner(owner);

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
      return owner;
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
  const viewOrderRef = useRef(handleViewOrder);
  useEffect(() => {
    loadDataRef.current = loadData;
    viewOrderRef.current = handleViewOrder;
  });

  useEffect(() => {
    const initialize = async () => {
      const owner = await loadDataRef.current();
      // From the Invoices page: open that order at once.
      const wanted = new URLSearchParams(window.location.search).get("order");
      if (wanted) await viewOrderRef.current(wanted, owner);
    };

    void initialize();
  }, []);

  async function handleViewOrder(orderId: string, owner = isOwner) {
    setError("");
    setSuccess("");
    setDetailsLoading(true);

    try {
      const response = await api.get(`/orders/${orderId}`);

      setSelectedOrder(response.data?.data ?? null);
      await loadHistory(orderId, owner);
    } catch (err) {
      console.error("Failed to load order details:", err);

      setError(getErrorMessage(err));
    } finally {
      setDetailsLoading(false);
    }
  }

  // O5: order history — Owner only, like the other activity views.
  async function loadHistory(orderId: string, owner = isOwner) {
    if (!owner) {
      setHistory([]);
      return;
    }
    try {
      const res = await api.get("/audit-logs", {
        params: { entityType: "Order", entityId: orderId, pageSize: 100 },
      });
      setHistory(res.data?.data?.items ?? []);
    } catch {
      setHistory([]);
    }
  }

  async function handleStatusUpdate(orderId: string, status: string) {
    setError("");
    setSuccess("");
    setStatusUpdating(true);

    try {
      const response = await api.patch(`/orders/${orderId}/status`, {
        status,
      });

      const updatedOrder = response.data?.data;

      if (updatedOrder) {
        setSelectedOrder(updatedOrder);
        await loadHistory(orderId);
      } else if (selectedOrder) {
        setSelectedOrder({
          ...selectedOrder,
          status,
        });
      }

      setSuccess("Order status updated successfully.");

      await loadData();
    } catch (err) {
      console.error("Failed to update order status:", err);

      setError(getErrorMessage(err));
    } finally {
      setStatusUpdating(false);
    }
  }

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
        itemIndex === index ? { ...item, productId } : item,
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
  const orderTotal = items.reduce((sum, item) => sum + lineTotal(item), 0);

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
    setItems([{ ...emptyItem }]);
  }

  async function handleCreateOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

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
      });

      const warnings: { requested: number; available: number }[] =
        created.data?.data?.warnings ?? [];
      setSuccess(
        warnings.length
          ? `Order created. Warning: ${warnings.length} product(s) ordered beyond what is available (${warnings
              .map((w) => `${w.requested} ordered, ${w.available} available`)
              .join("; ")}).`
          : "Order created successfully.",
      );

      resetForm();

      await loadData(1);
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
            Create and manage customer orders.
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
          <h2 className="text-lg font-semibold text-ink">Create Order</h2>

          <p className="mt-1 text-sm text-grey-600">
            Create a direct or website order with one or more products.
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
            </div>

            <div>
              <label
                htmlFor="orderType"
                className="mb-2 block text-sm font-medium text-ink"
              >
                Order Type
              </label>

              <select
                id="orderType"
                value={orderType}
                onChange={(event) =>
                  setOrderType(event.target.value as OrderType)
                }
                className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
              >
                <option value="DIRECT">DIRECT</option>

                <option value="WEBSITE">WEBSITE</option>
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
                            {product.productName}
                            {product.variantOrSize
                              ? ` — ${product.variantOrSize}`
                              : ""}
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
                      Price (Product Master)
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
                        Available: {available[item.productId]}
                      </p>
                    )}

                    {item.productId &&
                      available[item.productId] !== undefined &&
                      Number(item.quantity) > available[item.productId] && (
                        <p
                          role="status"
                          className="mt-1 rounded bg-sand-100 px-2 py-1 text-xs font-medium text-sand-700"
                        >
                          Only {available[item.productId]} available —{" "}
                          {orderType === "WEBSITE"
                            ? "a website order will be refused."
                            : "the order can still be saved."}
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
              rows={3}
              placeholder="Add any order notes..."
              className="w-full resize-none rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-grey-600"
            />
          </div>

          <div className="bh-actionbar flex items-center justify-end gap-6 border-t border-line pt-5">
            <p className="text-sm text-grey-700">
              Order total{" "}
              <span data-testid="order-total" className="text-lg font-bold text-ink">
                {rupees(orderTotal)}
              </span>
            </p>

            <button
              type="submit"
              disabled={saving || loading}
              className="rounded-lg bg-sand-500 px-5 py-2.5 text-sm font-semibold text-ink hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Creating Order..." : "Create Order"}
            </button>
          </div>
        </form>
      </section>

      {/* ORDER LIST */}

      <section className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
        <div className="border-b border-line px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-ink">Order List</h2>
            <Link href="/market-events" className="text-xs font-medium text-grey-700 underline">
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
              <option value="DIRECT">DIRECT</option>
              <option value="WEBSITE">WEBSITE</option>
            </select>
            <select aria-label="Status filter" value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="rounded-lg border border-line px-2 py-1.5">
              <option value="">All statuses</option>
              {orderStatuses.map((s) => (
                <option key={s} value={s}>{s}</option>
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
            <button type="submit" className="rounded-lg bg-sand-500 px-3 py-1.5 text-xs font-semibold text-ink">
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
                      <p className="font-medium text-ink">
                        #{order.id.slice(0, 8)}
                      </p>

                      <p className="mt-1 text-xs text-grey-600">{order.id}</p>
                    </td>

                    <td className="px-5 py-4 text-sm text-ink">
                      {order.customer?.customerName ?? order.customerId}
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-paper px-2.5 py-1 text-xs font-medium text-ink">
                        {order.orderType}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-sm text-ink">
                      {order.items?.length ?? 0}
                    </td>

                    <td className="px-5 py-4">
                      <StatusPill status={order.status}>{order.status}</StatusPill>
                      <div className="mt-1.5">
                        <Badge label="Pay" value={order.paymentStatus} />
                        <Badge label="Inv" value={order.invoiceStatus} />
                        <Badge label="Disp" value={order.dispatchStatus} />
                      </div>
                    </td>

                    <td className="px-5 py-4 text-sm text-grey-700">
                      {new Date(order.createdAt).toLocaleString("en-IN")}
                    </td>

                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => handleViewOrder(order.id)}
                        disabled={detailsLoading}
                        className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink hover:bg-paper disabled:opacity-50"
                      >
                        {detailsLoading ? "Loading..." : "View"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></StackTable>
          </div>
        )}
      </section>

      {/* ORDER DETAILS */}

      {selectedOrder && (
        <section className="mt-6 rounded-xl border border-line bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <p className="text-sm text-grey-600">Order Details</p>

              <h2 className="mt-1 text-lg font-semibold text-ink">
                #{selectedOrder.id.slice(0, 8)}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setSelectedOrder(null)}
              className="rounded-lg border border-line px-3 py-2 text-sm text-grey-700 hover:bg-paper"
            >
              Close
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Customer</p>

              <p className="mt-1 font-medium text-ink">
                {selectedOrder.customer?.customerName ??
                  selectedOrder.customerId}
              </p>

              {selectedOrder.customer?.phone && (
                <p className="mt-1 text-xs text-grey-600">
                  {selectedOrder.customer.phone}
                </p>
              )}
            </div>

            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Order Type</p>

              <p className="mt-1 font-medium text-ink">
                {selectedOrder.orderType}
              </p>
            </div>

            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Status</p>

              <select
                value={selectedOrder.status}
                disabled={statusUpdating}
                onChange={(event) =>
                  handleStatusUpdate(selectedOrder.id, event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm font-medium text-ink outline-none focus:border-grey-600 disabled:opacity-60"
              >
                {orderStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Created</p>

              <p className="mt-1 text-sm font-medium text-ink">
                {new Date(selectedOrder.createdAt).toLocaleString("en-IN")}
              </p>
            </div>
          </div>

          <div className="mt-6">
            <h3 className="mb-3 text-sm font-semibold text-ink">
              Order Items
            </h3>

            <div className="overflow-x-auto rounded-lg border border-line">
              <StackTable><table className="w-full min-w-[650px]">
                <thead className="bg-paper">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                      Product
                    </th>

                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-grey-600">
                      Quantity
                    </th>

                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-grey-600">
                      Unit Price
                    </th>

                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-grey-600">
                      Total
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {selectedOrder.items.map((item) => {
                    const quantity = Number(item.quantity);

                    const unitPrice = Number(item.unitPrice);

                    return (
                      <tr key={item.id} className="border-t border-line">
                        <td className="px-4 py-3 text-sm font-medium text-ink">
                          {item.product?.productName ?? item.productId}

                          {item.product?.variantOrSize && (
                            <span className="ml-2 text-xs text-grey-600">
                              {item.product.variantOrSize}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right text-sm text-ink">
                          {quantity}
                        </td>

                        <td className="px-4 py-3 text-right text-sm text-ink">
                          ₹{unitPrice.toFixed(2)}
                        </td>

                        <td className="px-4 py-3 text-right text-sm font-medium text-ink">
                          ₹{(quantity * unitPrice).toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                <tfoot className="border-t border-line bg-paper">
                  <tr>
                    <td
                      colSpan={3}
                      className="px-4 py-3 text-right text-sm font-semibold text-ink"
                    >
                      Order Total
                    </td>

                    <td className="px-4 py-3 text-right text-sm font-bold text-ink">
                      ₹
                      {selectedOrder.items
                        .reduce(
                          (total, item) =>
                            total +
                            Number(item.quantity) * Number(item.unitPrice),
                          0,
                        )
                        .toFixed(2)}
                    </td>
                  </tr>
                </tfoot>
              </table></StackTable>
            </div>
          </div>

          {selectedOrder.packedBy && (
            <p data-testid="packed-by" className="mt-4 text-sm text-ink">
              Packed by <span className="font-medium">{selectedOrder.packedBy.name}</span> at{" "}
              {new Date(selectedOrder.packedBy.at).toLocaleString("en-IN")}
            </p>
          )}

          {selectedOrder.packedLines && selectedOrder.packedLines.length > 0 && (
            <div data-testid="packed-lines" className="mt-3 rounded-lg border border-line p-3">
              <p className="text-xs font-semibold text-grey-700">Packed from batches</p>
              <ul className="mt-1 space-y-0.5 text-sm text-ink">
                {selectedOrder.packedLines.map((l, i) => {
                  const item = selectedOrder.items.find((it) => it.productId === l.productId);
                  return (
                    <li key={i}>
                      {item?.product?.productName ?? l.productId} {item?.product?.variantOrSize ?? ""} · batch{" "}
                      {l.batchNumber ?? "—"} · {l.quantity}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="mt-4">
            <Badge label="Payment" value={selectedOrder.paymentStatus} />
            <Badge label="Invoice" value={selectedOrder.invoiceStatus} />
            <Badge label="Dispatch" value={selectedOrder.dispatchStatus} />
          </div>

          {selectedOrder.status !== "CANCELLED" && selectedOrder.invoiceStatus !== "INVOICED" && (
            <InvoiceStep order={selectedOrder} />
          )}

          {isOwner ? (
            <div className="mt-6" data-testid="order-history">
              <h3 className="mb-3 text-sm font-semibold text-ink">History</h3>
              {history.length === 0 ? (
                <p className="text-sm text-grey-600">No recorded changes.</p>
              ) : (
                <ol className="space-y-2">
                  {history.map((h) => (
                    <li key={h.id} className="rounded-lg border border-line px-3 py-2 text-sm">
                      <span className="font-medium text-ink">
                        {h.action === "order.create"
                          ? `Created (${h.after?.status ?? "PENDING"})`
                          : `${h.before?.status ?? "?"} → ${h.after?.status ?? "?"}`}
                      </span>
                      <span className="ml-2 text-grey-600">
                        by {h.actor?.fullName ?? "—"} ({h.actor?.role === "ADMIN" ? "Owner" : "Staff"}) ·{" "}
                        {new Date(h.createdAt).toLocaleString("en-IN")}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ) : (
            <p className="mt-6 text-xs text-grey-600">
              Created {new Date(selectedOrder.createdAt).toLocaleString("en-IN")}
              {selectedOrder.updatedAt &&
                ` · Updated ${new Date(selectedOrder.updatedAt).toLocaleString("en-IN")}`}
            </p>
          )}

          {selectedOrder.notes && (
            <div className="mt-5 rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Notes</p>

              <p className="mt-1 text-sm text-ink">
                {selectedOrder.notes}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
