"use client";

import { FormEvent, useEffect, useState } from "react";
import api from "@/lib/api";
import DuesPanel from "./dues-panel";
import PendingByMarket from "./pending-by-market";
import { StackTable } from "@bhini/ui";

type PaymentMode = "CASH" | "UPI" | "HDFC" | "PENDING";

interface Customer {
  id: string;
  customerName: string;
  phone?: string | null;
  email?: string | null;
}

interface OrderItem {
  id: string;
  quantity: string;
  unitPrice: string;
  product?: {
    productName: string;
    variantOrSize?: string | null;
  };
}

interface Order {
  id: string;
  orderType: "DIRECT" | "WEBSITE";
  status: string;
  customer?: Customer | null;
  items?: OrderItem[];
}

interface Payment {
  id: string;
  orderId: string;
  mode: PaymentMode;
  amount: string;
  paymentDate: string;
  createdAt: string;
  updatedAt: string;
  order?: Order | null;
}

interface PaymentForm {
  orderId: string;
  mode: PaymentMode;
  amount: string;
  paymentDate: string;
}

const paymentModes: PaymentMode[] = ["CASH", "UPI", "HDFC", "PENDING"];

const initialForm: PaymentForm = {
  orderId: "",
  mode: "UPI",
  amount: "",
  paymentDate: new Date().toISOString().slice(0, 16),
};

function getErrorMessage(error: unknown, fallback: string) {
  const responseData = (
    error as {
      response?: {
        data?: {
          message?: string | string[];
        };
      };
    }
  )?.response?.data;

  if (Array.isArray(responseData?.message)) {
    return responseData.message.join(", ");
  }

  if (typeof responseData?.message === "string") {
    return responseData.message;
  }

  return fallback;
}

function formatDate(value: string) {
  if (!value) {
    return "-";
  }

  return new Date(value).toLocaleString();
}

function formatAmount(value: string | number) {
  const amount = Number(value);

  if (Number.isNaN(amount)) {
    return "₹0.00";
  }

  return `₹${amount.toFixed(2)}`;
}

export default function PaymentsPage() {
  const [tab, setTab] = useState<"payments" | "dues">("payments");
  const [payments, setPayments] = useState<Payment[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [form, setForm] = useState<PaymentForm>(initialForm);

  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);

  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [paymentsResponse, ordersResponse] = await Promise.all([
        api.get("/payments"),
        api.get("/orders"),
      ]);

      setPayments(paymentsResponse.data?.data ?? []);
      setOrders(ordersResponse.data?.data ?? []);
      return (paymentsResponse.data?.data ?? []) as Payment[];
    } catch (err) {
      console.error("Failed to load payment data:", err);

      setError(getErrorMessage(err, "Failed to load payments and orders."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initialize = async () => {
      const loaded = await loadData();
      // From an order or the Invoices page: that order is already chosen. One order has one
      // payment record, so an order saved as PENDING opens that record to update it.
      const wanted = new URLSearchParams(window.location.search).get("order");
      if (!wanted) return;
      const existing = loaded?.find((p) => p.orderId === wanted);
      if (existing) {
        setEditingPaymentId(existing.id);
        setForm({
          orderId: wanted,
          mode: existing.mode === "PENDING" ? "UPI" : existing.mode,
          amount: Number(existing.amount) > 0 ? String(existing.amount) : "",
          paymentDate: new Date().toISOString().slice(0, 16),
        });
      } else {
        setForm((current) => ({ ...current, orderId: wanted }));
      }
    };

    void initialize();
  }, []);

  function resetForm() {
    setForm({
      ...initialForm,
      paymentDate: new Date().toISOString().slice(0, 16),
    });

    setEditingPaymentId(null);
  }

  function handleFormChange(field: keyof PaymentForm, value: string) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function getOrderDisplay(order: Order) {
    const customerName = order.customer?.customerName || "No customer";

    return `${customerName} — ${order.orderType} — ${order.id.slice(0, 8)}`;
  }

  function getOrderTotal(order: Order) {
    return (
      order.items?.reduce(
        (total, item) => total + Number(item.quantity) * Number(item.unitPrice),
        0,
      ) ?? 0
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!form.orderId) {
      setError("Please select an order.");
      return;
    }

    // "Pending" means nothing collected yet: the amount is 0 (same rule as the API).
    const pending = form.mode === "PENDING";
    const amount = pending ? 0 : Number(form.amount);

    if (!pending && (!form.amount || Number.isNaN(amount) || amount <= 0)) {
      setError("Please enter a valid payment amount.");
      return;
    }

    setSaving(true);

    try {
      if (editingPaymentId) {
        const payload: {
          mode: PaymentMode;
          amount: number;
          paymentDate: string;
        } = {
          mode: form.mode,
          amount,
          paymentDate: new Date(form.paymentDate).toISOString(),
        };

        await api.patch(`/payments/${editingPaymentId}`, payload);

        setSuccess("Payment updated successfully.");
      } else {
        const createPayload = {
          orderId: form.orderId,
          mode: form.mode,
          amount,
        };

        await api.post("/payments", createPayload);

        setSuccess("Payment created successfully.");
      }

      resetForm();
      await loadData();
    } catch (err) {
      console.error("Payment save failed:", err);

      setError(
        getErrorMessage(
          err,
          editingPaymentId
            ? "Failed to update payment."
            : "Failed to create payment.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleViewPayment(paymentId: string) {
    setError("");
    setSuccess("");
    setDetailsLoading(true);

    try {
      const response = await api.get(`/payments/${paymentId}`);

      setSelectedPayment(response.data?.data ?? null);
    } catch (err) {
      console.error("Failed to load payment:", err);

      setError(getErrorMessage(err, "Failed to load payment details."));
    } finally {
      setDetailsLoading(false);
    }
  }

  function handleEditPayment(payment: Payment) {
    setError("");
    setSuccess("");

    setEditingPaymentId(payment.id);

    setForm({
      orderId: payment.orderId,
      mode: payment.mode,
      amount: String(payment.amount),
      paymentDate: payment.paymentDate
        ? new Date(payment.paymentDate).toISOString().slice(0, 16)
        : new Date().toISOString().slice(0, 16),
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  function handleCancelEdit() {
    resetForm();
    setError("");
    setSuccess("");
  }

  const totalPayments = payments.length;

  const totalPaid = payments.reduce(
    (total, payment) => total + Number(payment.amount || 0),
    0,
  );

  const pendingPayments = payments.filter(
    (payment) => payment.mode === "PENDING",
  ).length;

  const paidPayments = payments.filter(
    (payment) => payment.mode !== "PENDING",
  ).length;

  return (
    <main className="space-y-6">
      {/* HEADER */}
      <section>
        <p className="text-sm font-medium text-grey-600">Finance</p>

        <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">
          Payments
        </h1>

        <p className="mt-2 text-sm text-grey-600">
          Manage order payments, payment modes and payment records.
        </p>

        <div role="tablist" className="mt-4 inline-flex rounded-lg border border-line bg-white p-1 text-sm">
          {(["payments", "dues"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-4 py-1.5 font-medium ${tab === t ? "bg-leaf-700 text-white" : "text-grey-700"}`}
            >
              {t === "payments" ? "Payments" : "Dues"}
            </button>
          ))}
        </div>
      </section>

      {tab === "dues" ? (
        <DuesPanel />
      ) : (
      <>

      {/* ALERTS */}
      {error && (
        <div className="bh-error">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-2xl border border-leaf-200 bg-leaf-100 px-4 py-3 text-sm text-leaf-700">
          {success}
        </div>
      )}

      {/* SUMMARY */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm text-grey-600">Total Payments</p>

          <p className="mt-2 text-2xl font-bold text-ink">
            {totalPayments}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm text-grey-600">Total Amount</p>

          <p className="mt-2 text-2xl font-bold text-ink">
            {formatAmount(totalPaid)}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm text-grey-600">Paid Payments</p>

          <p className="mt-2 text-2xl font-bold text-leaf-700">
            {paidPayments}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm text-grey-600">Pending Payments</p>

          <p className="mt-2 text-2xl font-bold text-sand-700">
            {pendingPayments}
          </p>
        </div>
      </section>

      <PendingByMarket />

      {/* CREATE / EDIT PAYMENT */}
      <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-semibold text-ink">
              {editingPaymentId ? "Edit Payment" : "Create Payment"}
            </h2>

            <p className="mt-1 text-sm text-grey-600">
              {editingPaymentId
                ? "Update the selected payment details."
                : "Record a payment against an existing order."}
            </p>
          </div>

          {editingPaymentId && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="rounded-xl border border-line px-4 py-2 text-sm font-medium text-ink transition hover:bg-paper"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="grid gap-5 md:grid-cols-2">
          {/* ORDER */}
          <div className="md:col-span-2">
            <label htmlFor="payment-order" className="mb-2 block text-sm font-medium text-ink">
              Order
            </label>

            <select
              id="payment-order"
              value={form.orderId}
              onChange={(event) =>
                handleFormChange("orderId", event.target.value)
              }
              disabled={Boolean(editingPaymentId)}
              className="h-12 w-full rounded-xl border border-line bg-white px-4 text-sm outline-none transition focus:border-grey-600 focus:ring-4 focus:ring-line disabled:cursor-not-allowed disabled:bg-paper"
            >
              <option value="">Select an order</option>

              {orders.map((order) => (
                <option key={order.id} value={order.id}>
                  {getOrderDisplay(order)}
                </option>
              ))}
            </select>

            {form.orderId && (
              <p className="mt-2 text-xs text-grey-600">
                Order total:{" "}
                {formatAmount(
                  getOrderTotal(
                    orders.find((order) => order.id === form.orderId) as Order,
                  ),
                )}
              </p>
            )}
          </div>

          {/* AMOUNT */}
          <div>
            <label className="mb-2 block text-sm font-medium text-ink">
              Amount
            </label>

            <input
              type="number"
              min="0"
              step="0.01"
              value={form.mode === "PENDING" ? "0" : form.amount}
              disabled={form.mode === "PENDING"}
              onChange={(event) =>
                handleFormChange("amount", event.target.value)
              }
              placeholder="Enter amount"
              className="h-12 w-full rounded-xl border border-line bg-white px-4 text-sm outline-none transition focus:border-grey-600 focus:ring-4 focus:ring-line"
            />
          </div>

          {/* MODE */}
          <div>
            <label htmlFor="payment-mode" className="mb-2 block text-sm font-medium text-ink">
              Payment Mode
            </label>

            <select
              id="payment-mode"
              value={form.mode}
              onChange={(event) => handleFormChange("mode", event.target.value)}
              className="h-12 w-full rounded-xl border border-line bg-white px-4 text-sm outline-none transition focus:border-grey-600 focus:ring-4 focus:ring-line"
            >
              {paymentModes.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </div>

          {/* PAYMENT DATE */}
          {editingPaymentId && (
            <div>
              <label className="mb-2 block text-sm font-medium text-ink">
                Payment Date
              </label>

              <input
                type="datetime-local"
                value={form.paymentDate}
                onChange={(event) =>
                  handleFormChange("paymentDate", event.target.value)
                }
                className="h-12 w-full rounded-xl border border-line bg-white px-4 text-sm outline-none transition focus:border-grey-600 focus:ring-4 focus:ring-line"
              />
            </div>
          )}

          <div className="bh-actionbar flex items-end md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="h-12 w-full rounded-xl bg-sand-500 px-5 text-sm font-semibold text-ink transition hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-60 md:w-auto"
            >
              {saving
                ? "Saving..."
                : editingPaymentId
                  ? "Update Payment"
                  : "Create Payment"}
            </button>
          </div>
        </form>
      </section>

      {/* PAYMENT LIST */}
      <section className="rounded-2xl border border-line bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-line p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-semibold text-ink">
              Payment History
            </h2>

            <p className="mt-1 text-sm text-grey-600">
              All payment records from the backend.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              void loadData();
            }}
            disabled={loading}
            className="rounded-xl border border-line px-4 py-2 text-sm font-medium text-ink transition hover:bg-paper disabled:opacity-60"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-grey-600">
            Loading payments...
          </div>
        ) : payments.length === 0 ? (
          <div className="p-8 text-center text-sm text-grey-600">
            No payments found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <StackTable><table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-paper text-xs uppercase tracking-wide text-grey-600">
                <tr>
                  <th className="px-6 py-4">Order</th>
                  <th className="px-6 py-4">Customer</th>
                  <th className="px-6 py-4">Amount</th>
                  <th className="px-6 py-4">Mode</th>
                  <th className="px-6 py-4">Payment Date</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-line">
                {payments.map((payment) => (
                  <tr key={payment.id} className="transition hover:bg-paper">
                    <td className="px-6 py-4">
                      <p className="font-medium text-ink">
                        {payment.orderId.slice(0, 8)}
                      </p>

                      <p className="text-xs text-grey-600">
                        {payment.order?.orderType ?? "-"}
                      </p>
                    </td>

                    <td className="px-6 py-4 text-ink">
                      {payment.order?.customer?.customerName ?? "-"}
                    </td>

                    <td className="px-6 py-4 font-semibold text-ink">
                      {formatAmount(payment.amount)}
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                          payment.mode === "PENDING"
                            ? "bg-sand-100 text-sand-700"
                            : "bg-leaf-200 text-leaf-700"
                        }`}
                      >
                        {payment.mode}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-grey-700">
                      {formatDate(payment.paymentDate)}
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            void handleViewPayment(payment.id);
                          }}
                          className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink transition hover:bg-paper"
                        >
                          View
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEditPayment(payment)}
                          className="rounded-lg bg-sand-500 px-3 py-2 text-xs font-semibold text-ink transition hover:bg-sand-700 hover:text-white"
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></StackTable>
          </div>
        )}
      </section>

      {/* PAYMENT DETAILS */}
      {(detailsLoading || selectedPayment) && (
        <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-ink">
                Payment Details
              </h2>

              <p className="mt-1 text-sm text-grey-600">
                Detailed payment and order information.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedPayment(null)}
              className="rounded-lg border border-line px-3 py-2 text-sm text-grey-700 hover:bg-paper"
            >
              Close
            </button>
          </div>

          {detailsLoading ? (
            <p className="text-sm text-grey-600">Loading payment details...</p>
          ) : selectedPayment ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-paper p-4">
                <p className="text-xs text-grey-600">Payment ID</p>

                <p className="mt-1 break-all text-sm font-medium text-ink">
                  {selectedPayment.id}
                </p>
              </div>

              <div className="rounded-xl bg-paper p-4">
                <p className="text-xs text-grey-600">Order ID</p>

                <p className="mt-1 break-all text-sm font-medium text-ink">
                  {selectedPayment.orderId}
                </p>
              </div>

              <div className="rounded-xl bg-paper p-4">
                <p className="text-xs text-grey-600">Amount</p>

                <p className="mt-1 text-lg font-bold text-ink">
                  {formatAmount(selectedPayment.amount)}
                </p>
              </div>

              <div className="rounded-xl bg-paper p-4">
                <p className="text-xs text-grey-600">Payment Mode</p>

                <p className="mt-1 text-sm font-semibold text-ink">
                  {selectedPayment.mode}
                </p>
              </div>

              <div className="rounded-xl bg-paper p-4">
                <p className="text-xs text-grey-600">Customer</p>

                <p className="mt-1 text-sm font-semibold text-ink">
                  {selectedPayment.order?.customer?.customerName ?? "-"}
                </p>
              </div>

              <div className="rounded-xl bg-paper p-4">
                <p className="text-xs text-grey-600">Order Type</p>

                <p className="mt-1 text-sm font-semibold text-ink">
                  {selectedPayment.order?.orderType ?? "-"}
                </p>
              </div>

              <div className="rounded-xl bg-paper p-4">
                <p className="text-xs text-grey-600">Payment Date</p>

                <p className="mt-1 text-sm font-semibold text-ink">
                  {formatDate(selectedPayment.paymentDate)}
                </p>
              </div>

              <div className="rounded-xl bg-paper p-4">
                <p className="text-xs text-grey-600">Order Status</p>

                <p className="mt-1 text-sm font-semibold text-ink">
                  {selectedPayment.order?.status ?? "-"}
                </p>
              </div>
            </div>
          ) : null}
        </section>
      )}
      </>
      )}
    </main>
  );
}
