"use client";

import { word } from "@/lib/words";
import { FormEvent, useEffect, useState } from "react";

import api from "@/lib/api";
import CsvExport from "@/components/csv-export";
import { StackTable, dmyTime } from "@bhini/ui";

type DispatchStatus = "PENDING" | "READY" | "DISPATCHED" | "DELIVERED";

type OrderItem = {
  id: string;
  quantity: number;
  unitPrice: number | string;
  product?: {
    id: string;
    productName: string;
    variantOrSize?: string | null;
  };
};

type Order = {
  id: string;
  status: string;
  orderType: string;
  customer?: {
    id: string;
    customerName: string;
    phone?: string | null;
  };
  items?: OrderItem[];
};

type Dispatch = {
  id: string;
  orderId: string;
  status: DispatchStatus;
  dispatchDate?: string | null;
  notes?: string | null;
  order?: Order;
  createdAt?: string;
  updatedAt?: string;
};

type ApiResponse<T> = {
  success?: boolean;
  data?: T;
  message?: string;
};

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

  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong.";
}

const formatDate = (value?: string | null) => dmyTime(value);

function getCustomerName(order?: Order) {
  return order?.customer?.customerName || "Walk-in / No customer";
}

export default function DispatchPage() {
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [selectedDispatch, setSelectedDispatch] = useState<Dispatch | null>(
    null,
  );

  const [orderId, setOrderId] = useState("");
  const [notes, setNotes] = useState("");

  const [status, setStatus] = useState<DispatchStatus>("PENDING");
  const [editNotes, setEditNotes] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadData() {
    try {
      setLoading(true);
      setError("");

      const [dispatchResponse, ordersResponse] = await Promise.all([
        api.get<ApiResponse<Dispatch[]> | Dispatch[]>("/dispatches"),
        api.get<ApiResponse<Order[]> | Order[]>("/orders"),
      ]);

      const dispatchData = Array.isArray(dispatchResponse.data)
        ? dispatchResponse.data
        : (dispatchResponse.data.data ?? []);

      const orderData = Array.isArray(ordersResponse.data)
        ? ordersResponse.data
        : (ordersResponse.data.data ?? []);

      setDispatches(dispatchData);
      setOrders(orderData);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  function resetForm() {
    setOrderId("");
    setNotes("");
  }

  function closeForm() {
    resetForm();
    setShowForm(false);
  }

  async function handleCreateDispatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!orderId) {
      setError("Please select an order.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      await api.post("/dispatches", {
        orderId,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });

      setSuccess("Dispatch created successfully.");
      closeForm();
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleViewDispatch(id: string) {
    try {
      setError("");

      const response = await api.get<ApiResponse<Dispatch>>(
        `/dispatches/${id}`,
      );

      const dispatchData = response.data.data;

      if (!dispatchData) {
        throw new Error("Dispatch details not found.");
      }

      setSelectedDispatch(dispatchData);
      setStatus(dispatchData.status);
      setEditNotes(dispatchData.notes ?? "");
      setShowDetails(true);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function handleStatusUpdate() {
    if (!selectedDispatch) {
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      await api.patch(`/dispatches/${selectedDispatch.id}/status`, {
        status,
        notes: editNotes, // D1: notes editable with the status
      });

      setSuccess("Dispatch status updated successfully.");

      setShowDetails(false);
      setSelectedDispatch(null);

      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const dispatchedOrderIds = new Set(
    dispatches.map((dispatch) => dispatch.orderId),
  );

  const availableOrders = orders.filter(
    (order) => !dispatchedOrderIds.has(order.id),
  );

  const pendingCount = dispatches.filter(
    (dispatch) => dispatch.status === "PENDING",
  ).length;

  const readyCount = dispatches.filter(
    (dispatch) => dispatch.status === "READY",
  ).length;

  const dispatchedCount = dispatches.filter(
    (dispatch) => dispatch.status === "DISPATCHED",
  ).length;

  const deliveredCount = dispatches.filter(
    (dispatch) => dispatch.status === "DELIVERED",
  ).length;

  return (
    <div className="space-y-0">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-ink">Dispatch</h1>
            <p className="mt-1 text-sm text-grey-600">
              Manage order dispatches and delivery status.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => void loadData()}
              className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-paper"
            >
              Refresh
            </button>

            <button
              type="button"
              onClick={() => {
                setError("");
                setSuccess("");
                resetForm();
                setShowForm(true);
              }}
              className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white"
            >
              + Create Dispatch
            </button>
          </div>
        </div>

        {error && (
          <div className="bh-error mb-6">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-6 rounded-lg border border-leaf-200 bg-leaf-100 px-4 py-3 text-sm text-leaf-700">
            {success}
          </div>
        )}

        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
            <p className="text-sm text-grey-600">Pending</p>
            <p className="mt-2 text-3xl font-bold text-ink">
              {pendingCount}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
            <p className="text-sm text-grey-600">Ready</p>
            <p className="mt-2 text-3xl font-bold text-ink">
              {readyCount}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
            <p className="text-sm text-grey-600">Dispatched</p>
            <p className="mt-2 text-3xl font-bold text-ink">
              {dispatchedCount}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
            <p className="text-sm text-grey-600">Delivered</p>
            <p className="mt-2 text-3xl font-bold text-ink">
              {deliveredCount}
            </p>
          </div>
        </div>

        {showForm && (
          <section className="mb-8 rounded-xl border border-line bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-ink">
                  Create Dispatch
                </h2>
                <p className="text-sm text-grey-600">
                  Create a dispatch record for an order.
                </p>
              </div>

              <button
                type="button"
                onClick={closeForm}
                className="text-sm font-medium text-grey-600 hover:text-ink"
              >
                Cancel
              </button>
            </div>

            <form
              onSubmit={(event) => void handleCreateDispatch(event)}
              className="grid gap-5 md:grid-cols-2"
            >
              <div>
                <label className="mb-2 block text-sm font-medium text-ink">
                  Order
                </label>

                <select
                  value={orderId}
                  onChange={(event) => setOrderId(event.target.value)}
                  className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
                  required
                >
                  <option value="">Select order</option>

                  {availableOrders.map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.id.slice(0, 8)} — {getCustomerName(order)} —{" "}
                      {word(order.status)}
                    </option>
                  ))}
                </select>

                {availableOrders.length === 0 && (
                  <p className="mt-2 text-xs text-grey-600">
                    No orders available for dispatch.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-ink">
                  Notes
                </label>

                <input
                  type="text"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Optional dispatch notes"
                  className="w-full rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-grey-600"
                />
              </div>

              <div className="md:col-span-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={closeForm}
                  className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-paper"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting || availableOrders.length === 0}
                  className="rounded-lg bg-sand-500 px-5 py-2 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? "Creating..." : "Create Dispatch"}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="rounded-xl border border-line bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
            <h2 className="text-lg font-semibold text-ink">
              Dispatch History
            </h2>
            <CsvExport
              endpoint="/reports/export/dispatch/csv"
              filename="dispatch.csv"
              statuses={["PENDING", "READY", "DISPATCHED", "DELIVERED"]}
            />
          </div>

          {loading ? (
            <div className="px-6 py-12 text-center text-sm text-grey-600">
              Loading dispatches...
            </div>
          ) : dispatches.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-grey-600">
              No dispatch records found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <StackTable><table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-paper text-xs uppercase text-grey-600">
                  <tr>
                    <th className="px-6 py-3 font-medium">Order</th>
                    <th className="px-6 py-3 font-medium">Customer</th>
                    <th className="px-6 py-3 font-medium">Order Type</th>
                    <th className="px-6 py-3 font-medium">Status</th>
                    <th className="px-6 py-3 font-medium">Dispatch Date</th>
                    <th className="px-6 py-3 font-medium">Notes</th>
                    <th className="px-6 py-3 font-medium">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-line">
                  {dispatches.map((dispatch) => (
                    <tr key={dispatch.id} className="hover:bg-paper">
                      <td className="px-6 py-4 font-medium text-ink">
                        {dispatch.orderId.slice(0, 8)}
                      </td>

                      <td className="px-6 py-4 text-ink">
                        {getCustomerName(dispatch.order)}
                      </td>

                      <td className="px-6 py-4 text-ink">
                        {word(dispatch.order?.orderType) || "—"}
                      </td>

                      <td className="px-6 py-4">
                        <span className="rounded-full bg-paper px-3 py-1 text-xs font-medium text-ink">
                          {dispatch.status === "PENDING" ? "Not packed yet" : word(dispatch.status)}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-ink">
                        {formatDate(dispatch.dispatchDate)}
                      </td>

                      <td className="max-w-[220px] truncate px-6 py-4 text-grey-700">
                        {dispatch.notes || "-"}
                      </td>

                      <td className="px-6 py-4">
                        <button
                          type="button"
                          onClick={() => void handleViewDispatch(dispatch.id)}
                          className="font-medium text-ink hover:underline"
                        >
                          View / Update
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></StackTable>
            </div>
          )}
        </section>

        {showDetails && selectedDispatch && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4">
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
              <div className="mb-6 flex items-start justify-between">
                <div>
                  <h2 className="text-xl font-semibold text-ink">
                    Dispatch Details
                  </h2>
                  <p className="mt-1 text-sm text-grey-600">
                    {selectedDispatch.id}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowDetails(false);
                    setSelectedDispatch(null);
                  }}
                  className="text-sm font-medium text-grey-600 hover:text-ink"
                >
                  Close
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg bg-paper p-4">
                  <p className="text-xs uppercase text-grey-600">Order ID</p>
                  <p className="mt-1 break-all text-sm font-medium text-ink">
                    {selectedDispatch.orderId}
                  </p>
                </div>

                <div className="rounded-lg bg-paper p-4">
                  <p className="text-xs uppercase text-grey-600">Customer</p>
                  <p className="mt-1 text-sm font-medium text-ink">
                    {getCustomerName(selectedDispatch.order)}
                  </p>
                </div>

                <div className="rounded-lg bg-paper p-4">
                  <p className="text-xs uppercase text-grey-600">
                    Order Status
                  </p>
                  <p className="mt-1 text-sm font-medium text-ink">
                    {selectedDispatch.order?.status || "-"}
                  </p>
                </div>

                <div className="rounded-lg bg-paper p-4">
                  <p className="text-xs uppercase text-grey-600">Order Type</p>
                  <p className="mt-1 text-sm font-medium text-ink">
                    {word(selectedDispatch.order?.orderType || "-")}
                  </p>
                </div>

                <div className="rounded-lg bg-paper p-4 sm:col-span-2">
                  <p className="text-xs uppercase text-grey-600">
                    Dispatch Notes
                  </p>
                  <p className="mt-1 text-sm text-ink">
                    {selectedDispatch.notes || "-"}
                  </p>
                </div>

                <div className="rounded-lg bg-paper p-4 sm:col-span-2">
                  <p className="text-xs uppercase text-grey-600">
                    Dispatch Date
                  </p>
                  <p className="mt-1 text-sm text-ink">
                    {formatDate(selectedDispatch.dispatchDate)}
                  </p>
                </div>
              </div>

              {selectedDispatch.order?.items &&
                selectedDispatch.order.items.length > 0 && (
                  <div className="mt-6">
                    <h3 className="mb-3 text-sm font-semibold text-ink">
                      Order Items
                    </h3>

                    <div className="overflow-x-auto rounded-lg border border-line">
                      <StackTable><table className="w-full text-left text-sm">
                        <thead className="bg-paper">
                          <tr>
                            <th className="px-4 py-3">Product</th>
                            <th className="px-4 py-3">Quantity</th>
                            <th className="px-4 py-3">Unit Price</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-line">
                          {selectedDispatch.order.items.map((item) => (
                            <tr key={item.id}>
                              <td className="px-4 py-3">
                                {item.product?.productName ||
                                  item.product?.id ||
                                  "-"}
                              </td>
                              <td className="px-4 py-3">{item.quantity}</td>
                              <td className="px-4 py-3">
                                ₹{Number(item.unitPrice).toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table></StackTable>
                    </div>
                  </div>
                )}

              <div className="mt-6 border-t border-line pt-6">
                <label className="mb-2 block text-sm font-medium text-ink">
                  Update Status
                </label>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <select
                    value={status}
                    onChange={(event) =>
                      setStatus(event.target.value as DispatchStatus)
                    }
                    className="flex-1 rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
                  >
                    <option value="PENDING">Not packed yet</option>
                    <option value="READY">Ready</option>
                    <option value="DISPATCHED">Dispatched</option>
                    <option value="DELIVERED">Delivered</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => void handleStatusUpdate()}
                    disabled={
                      submitting ||
                      (status === selectedDispatch.status &&
                        editNotes === (selectedDispatch.notes ?? ""))
                    }
                    className="rounded-lg bg-sand-500 px-5 py-2.5 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? "Updating..." : "Update Status"}
                  </button>
                </div>

                <label htmlFor="dispatch-notes" className="mb-2 mt-4 block text-sm font-medium text-ink">
                  Dispatch Notes
                </label>
                <textarea
                  id="dispatch-notes"
                  rows={2}
                  maxLength={500}
                  value={editNotes}
                  onChange={(event) => setEditNotes(event.target.value)}
                  placeholder="e.g. courier, tracking number, delivery remarks"
                  className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
