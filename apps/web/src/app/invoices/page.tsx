"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import api from "@/lib/api";
import { invoiceBlocker } from "@/lib/invoice-ready";
import CsvExport from "@/components/csv-export";
import { StackTable } from "@bhini/ui";

interface Customer {
  id: string;
  customerName: string;
  phone?: string | null;
  email?: string | null;
}

interface Product {
  id: string;
  productName: string;
  variantOrSize?: string | null;
}

interface OrderItem {
  id: string;
  quantity: string;
  unitPrice: string;
  product?: Product | null;
}

interface Order {
  id: string;
  orderType: "DIRECT" | "WEBSITE";
  status: string;
  paymentStatus?: "UNPAID" | "PARTIAL" | "PAID";
  customer?: Customer | null;
  items?: OrderItem[];
}

interface Payment {
  id: string;
  mode: string;
  amount: string;
  paymentDate: string;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  orderId: string;
  order?: Order | null;
  payment?: Payment | null;
  createdAt?: string;
  updatedAt?: string;
}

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

function getOrderTotal(order?: Order | null) {
  if (!order?.items) {
    return 0;
  }

  return order.items.reduce(
    (total, item) => total + Number(item.quantity) * Number(item.unitPrice),
    0,
  );
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [pdfLoadingId, setPdfLoadingId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [invoicesResponse, ordersResponse] = await Promise.all([
        api.get("/invoices"),
        api.get("/orders"),
      ]);

      setInvoices(invoicesResponse.data?.data ?? []);
      setOrders(ordersResponse.data?.data ?? []);
    } catch (err) {
      console.error("Failed to load invoice data:", err);

      setError(getErrorMessage(err, "Failed to load invoices and orders."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initialize = async () => {
      await loadData();
      // From an order's "Create invoice" link: that order is already chosen.
      const wanted = new URLSearchParams(window.location.search).get("order");
      if (wanted) setSelectedOrderId(wanted);
    };

    void initialize();
  }, []);

  async function handleCreateInvoice(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedOrderId) {
      setError("Please select an order.");
      return;
    }

    setSaving(true);

    try {
      await api.post("/invoices", {
        orderId: selectedOrderId,
      });

      setSuccess("Invoice created successfully.");
      setSelectedOrderId("");

      await loadData();
    } catch (err) {
      console.error("Invoice creation failed:", err);

      setError(getErrorMessage(err, "Failed to create invoice."));
    } finally {
      setSaving(false);
    }
  }

  async function handleViewInvoice(invoiceId: string) {
    setError("");
    setSuccess("");
    setDetailsLoading(true);

    try {
      const response = await api.get(`/invoices/${invoiceId}`);

      setSelectedInvoice(response.data?.data ?? null);
    } catch (err) {
      console.error("Failed to load invoice:", err);

      setError(getErrorMessage(err, "Failed to load invoice details."));
    } finally {
      setDetailsLoading(false);
    }
  }

  async function handleDownloadPdf(invoice: Invoice) {
    setError("");
    setSuccess("");
    setPdfLoadingId(invoice.id);

    try {
      const response = await api.get(`/invoices/${invoice.id}/pdf`, {
        responseType: "blob",
      });

      const blob = new Blob([response.data], {
        type: "application/pdf",
      });

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `invoice-${invoice.invoiceNumber}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);

      setSuccess("Invoice PDF generated successfully.");
    } catch (err) {
      console.error("Invoice PDF generation failed:", err);

      setError(getErrorMessage(err, "Failed to generate invoice PDF."));
    } finally {
      setPdfLoadingId(null);
    }
  }

  const invoicedOrderIds = new Set(invoices.map((invoice) => invoice.orderId));

  // TASK-26: ready orders first; the others stay listed with what is missing.
  const openOrders = orders.filter(
    (order) => !invoicedOrderIds.has(order.id) && order.status !== "CANCELLED",
  );
  const readyOrders = openOrders.filter((order) => !invoiceBlocker(order));
  const notReadyOrders = openOrders.filter((order) => invoiceBlocker(order));
  const selectedOrder = openOrders.find((order) => order.id === selectedOrderId);
  const blocker = selectedOrder ? invoiceBlocker(selectedOrder) : null;
  const orderLabel = (order: Order) =>
    `${order.customer?.customerName ?? "No customer"} — ${order.orderType} — ${order.id.slice(0, 8)}`;

  const totalInvoices = invoices.length;

  const totalInvoiceAmount = invoices.reduce(
    (total, invoice) => total + getOrderTotal(invoice.order),
    0,
  );

  return (
    <main className="space-y-6">
      {/* HEADER */}
      <section>
        <p className="text-sm font-medium text-grey-600">Finance</p>

        <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">
          Invoices
        </h1>

        <p className="mt-2 text-sm text-grey-600">
          Create invoices, view invoice details and generate invoice PDFs.
        </p>
      </section>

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
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm text-grey-600">Total Invoices</p>

          <p className="mt-2 text-2xl font-bold text-ink">
            {totalInvoices}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm text-grey-600">Total Invoice Value</p>

          <p className="mt-2 text-2xl font-bold text-ink">
            {formatAmount(totalInvoiceAmount)}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm text-grey-600">
            Orders Ready for Invoicing
          </p>

          <p className="mt-2 text-2xl font-bold text-ink">
            {readyOrders.length}
          </p>
        </div>
      </section>

      {/* CREATE INVOICE */}
      <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
        <div className="mb-6">
          <h2 className="text-xl font-semibold text-ink">
            Create Invoice
          </h2>

          <p className="mt-1 text-sm text-grey-600">
            An order can be invoiced once it is confirmed and a payment is recorded. It does not have to be packed first.
          </p>
        </div>

        <form
          onSubmit={handleCreateInvoice}
          className="grid gap-5 md:grid-cols-[1fr_auto]"
        >
          <div>
            <label htmlFor="invoice-order" className="mb-2 block text-sm font-medium text-ink">
              Order
            </label>

            <select
              id="invoice-order"
              value={selectedOrderId}
              onChange={(event) => setSelectedOrderId(event.target.value)}
              className="h-12 w-full rounded-xl border border-line bg-white px-4 text-sm outline-none transition focus:border-grey-600 focus:ring-4 focus:ring-line"
            >
              <option value="">Select an order</option>

              {readyOrders.length > 0 && (
                <optgroup label="Ready to invoice">
                  {readyOrders.map((order) => (
                    <option key={order.id} value={order.id}>
                      {orderLabel(order)}
                    </option>
                  ))}
                </optgroup>
              )}
              {notReadyOrders.length > 0 && (
                <optgroup label="Not ready yet">
                  {notReadyOrders.map((order) => (
                    <option key={order.id} value={order.id}>
                      {orderLabel(order)} ({invoiceBlocker(order)?.short})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            {selectedOrderId && (
              <p className="mt-2 text-xs text-grey-600">
                Order total:{" "}
                {formatAmount(
                  getOrderTotal(
                    orders.find((order) => order.id === selectedOrderId),
                  ),
                )}
              </p>
            )}

            {blocker && (
              <p
                id="invoice-blocker"
                role="status"
                className="mt-3 rounded-xl border border-sand-200 bg-sand-100 px-4 py-3 text-sm text-ink"
              >
                {blocker.text}{" "}
                <Link href={blocker.href} className="font-semibold underline">
                  {blocker.link}
                </Link>
              </p>
            )}
          </div>

          <div className="flex items-start md:pt-7">
            <button
              type="submit"
              disabled={saving || !selectedOrderId || Boolean(blocker)}
              aria-describedby={blocker ? "invoice-blocker" : undefined}
              className="h-12 w-full rounded-xl bg-sand-500 px-6 text-sm font-semibold text-ink transition hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-60 md:w-auto"
            >
              {saving ? "Creating..." : "Create Invoice"}
            </button>
          </div>
        </form>
      </section>

      {/* INVOICE LIST */}
      <section className="rounded-2xl border border-line bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-line p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-semibold text-ink">
              Invoice History
            </h2>

            <p className="mt-1 text-sm text-grey-600">
              All invoice records from the backend.
            </p>
          </div>

          <CsvExport endpoint="/reports/export/invoices/csv" filename="invoices.csv" />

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
            Loading invoices...
          </div>
        ) : invoices.length === 0 ? (
          <div className="p-8 text-center text-sm text-grey-600">
            No invoices found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <StackTable><table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-paper text-xs uppercase tracking-wide text-grey-600">
                <tr>
                  <th className="px-6 py-4">Invoice</th>

                  <th className="px-6 py-4">Customer</th>

                  <th className="px-6 py-4">Order</th>

                  <th className="px-6 py-4">Amount</th>

                  <th className="px-6 py-4">Invoice Date</th>

                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-line">
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="transition hover:bg-paper">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-ink">
                        {invoice.invoiceNumber}
                      </p>

                      <p className="mt-1 text-xs text-grey-600">
                        {invoice.id.slice(0, 8)}
                      </p>
                    </td>

                    <td className="px-6 py-4 text-ink">
                      {invoice.order?.customer?.customerName ?? "-"}
                    </td>

                    <td className="px-6 py-4">
                      <p className="font-medium text-ink">
                        {invoice.orderId.slice(0, 8)}
                      </p>

                      <p className="text-xs text-grey-600">
                        {invoice.order?.orderType ?? "-"}
                      </p>
                    </td>

                    <td className="px-6 py-4 font-semibold text-ink">
                      {formatAmount(getOrderTotal(invoice.order))}
                    </td>

                    <td className="px-6 py-4 text-grey-700">
                      {formatDate(invoice.invoiceDate)}
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            void handleViewInvoice(invoice.id);
                          }}
                          className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink transition hover:bg-paper"
                        >
                          View
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            void handleDownloadPdf(invoice);
                          }}
                          disabled={pdfLoadingId === invoice.id}
                          className="rounded-lg bg-sand-500 px-3 py-2 text-xs font-semibold text-ink transition hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {pdfLoadingId === invoice.id
                            ? "Generating..."
                            : "PDF"}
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

      {/* INVOICE DETAILS */}
      {(detailsLoading || selectedInvoice) && (
        <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-ink">
                Invoice Details
              </h2>

              <p className="mt-1 text-sm text-grey-600">
                Detailed invoice, order, customer and payment information.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedInvoice(null)}
              className="rounded-lg border border-line px-3 py-2 text-sm text-grey-700 hover:bg-paper"
            >
              Close
            </button>
          </div>

          {detailsLoading ? (
            <p className="text-sm text-grey-600">Loading invoice details...</p>
          ) : selectedInvoice ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl bg-paper p-4">
                  <p className="text-xs text-grey-600">Invoice Number</p>

                  <p className="mt-1 text-lg font-bold text-ink">
                    {selectedInvoice.invoiceNumber}
                  </p>
                </div>

                <div className="rounded-xl bg-paper p-4">
                  <p className="text-xs text-grey-600">Customer</p>

                  <p className="mt-1 text-sm font-semibold text-ink">
                    {selectedInvoice.order?.customer?.customerName ?? "-"}
                  </p>
                </div>

                <div className="rounded-xl bg-paper p-4">
                  <p className="text-xs text-grey-600">Order Type</p>

                  <p className="mt-1 text-sm font-semibold text-ink">
                    {selectedInvoice.order?.orderType ?? "-"}
                  </p>
                </div>

                <div className="rounded-xl bg-paper p-4">
                  <p className="text-xs text-grey-600">Invoice Date</p>

                  <p className="mt-1 text-sm font-semibold text-ink">
                    {formatDate(selectedInvoice.invoiceDate)}
                  </p>
                </div>
              </div>

              {/* ITEMS */}
              <div>
                <h3 className="mb-3 text-sm font-semibold text-ink">
                  Order Items
                </h3>

                {selectedInvoice.order?.items?.length ? (
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <StackTable><table className="w-full min-w-[650px] text-left text-sm">
                      <thead className="bg-paper text-xs uppercase tracking-wide text-grey-600">
                        <tr>
                          <th className="px-4 py-3">Product</th>

                          <th className="px-4 py-3">Variant / Size</th>

                          <th className="px-4 py-3">Quantity</th>

                          <th className="px-4 py-3">Unit Price</th>

                          <th className="px-4 py-3">Line Total</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-line">
                        {selectedInvoice.order.items.map((item) => (
                          <tr key={item.id}>
                            <td className="px-4 py-3 font-medium text-ink">
                              {item.product?.productName ?? "-"}
                            </td>

                            <td className="px-4 py-3 text-grey-700">
                              {item.product?.variantOrSize ?? "-"}
                            </td>

                            <td className="px-4 py-3 text-grey-700">
                              {item.quantity}
                            </td>

                            <td className="px-4 py-3 text-grey-700">
                              {formatAmount(item.unitPrice)}
                            </td>

                            <td className="px-4 py-3 font-semibold text-ink">
                              {formatAmount(
                                Number(item.quantity) * Number(item.unitPrice),
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table></StackTable>
                  </div>
                ) : (
                  <p className="text-sm text-grey-600">
                    No order items found.
                  </p>
                )}
              </div>

              {/* PAYMENT */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-paper p-4">
                  <p className="text-xs text-grey-600">Payment Mode</p>

                  <p className="mt-1 text-sm font-semibold text-ink">
                    {selectedInvoice.payment?.mode ?? "-"}
                  </p>
                </div>

                <div className="rounded-xl bg-paper p-4">
                  <p className="text-xs text-grey-600">Payment Amount</p>

                  <p className="mt-1 text-lg font-bold text-ink">
                    {selectedInvoice.payment
                      ? formatAmount(selectedInvoice.payment.amount)
                      : "-"}
                  </p>
                </div>
              </div>

              {/* TOTAL */}
              <div className="flex justify-end border-t border-line pt-5">
                <div className="text-right">
                  <p className="text-sm text-grey-600">Grand Total</p>

                  <p className="mt-1 text-2xl font-bold text-ink">
                    {formatAmount(getOrderTotal(selectedInvoice.order))}
                  </p>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      )}
    </main>
  );
}
