"use client";

import { word } from "@/lib/words";
import { FormEvent, useEffect, useState } from "react";

import api from "@/lib/api";

import PackPanel from "./pack-panel";
import { StackTable, StatusPill, dmy, dmyTime } from "@bhini/ui";

type PackagingStatus = "PENDING" | "PACKED";

interface Customer {
  id: string;
  customerName: string;
  phone?: string | null;
}

interface Order {
  id: string;
  customerId: string;
  orderType: "DIRECT" | "WEBSITE";
  status: string;
  notes?: string | null;
  customer?: Customer;
  items?: OrderItem[];
}

interface OrderItem {
  id: string;
  productId: string;
  quantity: number | string;
  unitPrice: number | string;
  product?: {
    productName: string;
    variantOrSize?: string | null;
  };
}

interface Packaging {
  id: string;
  orderId: string;
  status: PackagingStatus;
  packagingDate?: string | null;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
  order?: Order;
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

const formatDate = (date?: string | null) => dmy(date);
const formatDateTime = (date?: string | null) => dmyTime(date);


export default function PackagingPage() {
  const [packagings, setPackagings] = useState<Packaging[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [orderId, setOrderId] = useState("");
  const [notes, setNotes] = useState("");

  const [selectedPackaging, setSelectedPackaging] = useState<Packaging | null>(
    null,
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [packing, setPacking] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [packagingResponse, ordersResponse] = await Promise.all([
        api.get("/packagings"),
        api.get("/orders"),
      ]);

      const packagingData = packagingResponse.data?.data;
      const ordersData = ordersResponse.data?.data;

      setPackagings(Array.isArray(packagingData) ? packagingData : []);

      setOrders(Array.isArray(ordersData) ? ordersData : []);
    } catch (err) {
      console.error("Failed to load packaging data:", err);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initialize = async () => {
      await loadData();
    };

    void initialize();
  }, []);

  async function handleCreatePackaging(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!orderId) {
      setError("Please select an order.");
      return;
    }

    setSaving(true);

    try {
      await api.post("/packagings", {
        orderId,
        notes: notes.trim() || undefined,
      });

      setSuccess("Packaging record created successfully.");

      setOrderId("");
      setNotes("");

      await loadData();
    } catch (err) {
      console.error("Failed to create packaging:", err);
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleViewPackaging(packagingId: string) {
    setError("");
    setSuccess("");
    setDetailsLoading(true);

    try {
      const response = await api.get(`/packagings/${packagingId}`);

      setSelectedPackaging(response.data?.data ?? null);
    } catch (err) {
      console.error("Failed to load packaging details:", err);
      setError(getErrorMessage(err));
    } finally {
      setDetailsLoading(false);
    }
  }

  // TASK-13 WP-A: packing records batch + quantity and takes the stock out.
  async function handlePacked() {
    if (!selectedPackaging) {
      return;
    }
    setPacking(false);
    await handleViewPackaging(selectedPackaging.id);
    await loadData();
    setSuccess("Order packed. Stock was taken out of the chosen batches.");
  }

  function closeDetails() {
    setSelectedPackaging(null);
    setPacking(false);
    setError("");
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-grey-600">Fulfilment</p>

          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Packaging
          </h1>

          <p className="mt-2 text-sm text-grey-600">
            Create and manage packaging records for customer orders.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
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

      {/* CREATE PACKAGING */}
      <section className="mb-6 rounded-xl border border-line bg-white p-6 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-ink">
            Create Packaging
          </h2>

          <p className="mt-1 text-sm text-grey-600">
            Create a packaging record for an existing order.
          </p>
        </div>

        <form onSubmit={handleCreatePackaging} className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="order"
                className="mb-2 block text-sm font-medium text-ink"
              >
                Order
              </label>

              <select
                id="order"
                value={orderId}
                onChange={(event) => setOrderId(event.target.value)}
                required
                className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
              >
                <option value="">Select order</option>

                {orders.map((order) => (
                  <option key={order.id} value={order.id}>
                    #{order.id.slice(0, 8)} —{" "}
                    {order.customer?.customerName ?? order.customerId} —{" "}
                    {word(order.status)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="notes"
                className="mb-2 block text-sm font-medium text-ink"
              >
                Notes
              </label>

              <input
                id="notes"
                type="text"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Optional packaging notes"
                className="w-full rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-grey-600"
              />
            </div>
          </div>

          <div className="bh-actionbar flex justify-end border-t border-line pt-5">
            <button
              type="submit"
              disabled={saving || loading}
              className="rounded-lg bg-sand-500 px-5 py-2.5 text-sm font-semibold text-ink hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Creating..." : "Create Packaging"}
            </button>
          </div>
        </form>
      </section>

      {/* PACKAGING LIST */}
      <section className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-semibold text-ink">Packaging Records</h2>

          <p className="mt-1 text-xs text-grey-600">
            Existing packaging records from the backend.
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-grey-600">
            Loading packaging records...
          </div>
        ) : packagings.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-ink">
              No packaging records found
            </p>

            <p className="mt-1 text-sm text-grey-600">
              Create packaging for an order above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <StackTable><table className="w-full min-w-[950px]">
              <thead className="bg-paper">
                <tr className="border-b border-line">
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Packaging
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Order
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Customer
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Status
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Packaging Date
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {packagings.map((packaging) => (
                  <tr
                    key={packaging.id}
                    className="border-b border-line last:border-b-0"
                  >
                    <td className="px-5 py-4">
                      <p className="font-medium text-ink">
                        #{packaging.id.slice(0, 8)}
                      </p>

                      <p className="mt-1 text-xs text-grey-600">
                        {packaging.id}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-sm text-ink">
                      #{packaging.orderId.slice(0, 8)}
                    </td>

                    <td className="px-5 py-4 text-sm text-ink">
                      {packaging.order?.customer?.customerName ?? "—"}
                    </td>

                    <td className="px-5 py-4">
                      <StatusPill status={packaging.status}>{packaging.status === "PENDING" ? "Not packed yet" : word(packaging.status)}</StatusPill>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-grey-700">
                      {formatDate(packaging.packagingDate)}
                    </td>

                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => handleViewPackaging(packaging.id)}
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

      {/* PACKAGING DETAILS */}
      {selectedPackaging && (
        <section className="mt-6 rounded-xl border border-line bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <p className="text-sm text-grey-600">Packaging Details</p>

              <h2 className="mt-1 text-lg font-semibold text-ink">
                #{selectedPackaging.id.slice(0, 8)}
              </h2>

              <p className="mt-1 text-xs text-grey-600">
                {selectedPackaging.id}
              </p>
            </div>

            <button
              type="button"
              onClick={closeDetails}
              className="rounded-lg border border-line px-3 py-2 text-sm text-grey-700 hover:bg-paper"
            >
              Close
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Order</p>

              <p className="mt-1 font-medium text-ink">
                #{selectedPackaging.orderId.slice(0, 8)}
              </p>
            </div>

            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Customer</p>

              <p className="mt-1 font-medium text-ink">
                {selectedPackaging.order?.customer?.customerName ?? "—"}
              </p>

              {selectedPackaging.order?.customer?.phone && (
                <p className="mt-1 text-xs text-grey-600">
                  {selectedPackaging.order.customer.phone}
                </p>
              )}
            </div>

            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Status</p>

              <StatusPill status={selectedPackaging.status} className="mt-1">{selectedPackaging.status === "PENDING" ? "Not packed yet" : word(selectedPackaging.status)}</StatusPill>
              {selectedPackaging.status === "PENDING" &&
                selectedPackaging.order?.status === "CONFIRMED" &&
                !packing && (
                  <button
                    type="button"
                    onClick={() => setPacking(true)}
                    className="mt-2 block rounded-lg border border-leaf-700 bg-white text-leaf-700 hover:bg-leaf-100 px-3 py-1.5 text-xs font-semibold"
                  >
                    Mark packed
                  </button>
                )}
            </div>

            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Packaging Date</p>

              <p className="mt-1 text-sm font-medium text-ink">
                {formatDate(selectedPackaging.packagingDate)}
              </p>
            </div>
          </div>

          {packing && selectedPackaging.status === "PENDING" && (
            <PackPanel
              packagingId={selectedPackaging.id}
              onCancel={() => setPacking(false)}
              onDone={() => void handlePacked()}
            />
          )}

          {selectedPackaging.order?.items &&
            selectedPackaging.order.items.length > 0 && (
              <div className="mt-6">
                <h3 className="mb-3 text-sm font-semibold text-ink">
                  Order Items
                </h3>

                <div className="overflow-x-auto rounded-lg border border-line">
                  <StackTable><table className="w-full min-w-[600px]">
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
                      </tr>
                    </thead>

                    <tbody>
                      {selectedPackaging.order.items.map((item) => (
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
                            {Number(item.quantity)}
                          </td>

                          <td className="px-4 py-3 text-right text-sm text-ink">
                            ₹{Number(item.unitPrice).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table></StackTable>
                </div>
              </div>
            )}

          {selectedPackaging.notes && (
            <div className="mt-5 rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Notes</p>

              <p className="mt-1 text-sm text-ink">
                {selectedPackaging.notes}
              </p>
            </div>
          )}

          <div className="mt-5 text-xs text-grey-600">
            Created: {formatDateTime(selectedPackaging.createdAt)}
          </div>
        </section>
      )}
    </div>
  );
}
