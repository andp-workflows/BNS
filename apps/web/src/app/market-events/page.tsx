"use client";

import { FormEvent, useEffect, useState } from "react";

import api from "@/lib/api";
import DayClosePanel from "./day-close-panel";
import { opsBillingAdapter } from "./ops-billing";
import PrintButtons from "./print-buttons";
import { MarketPrep, StateGuide } from "./market-prep";
import ProductTotals from "./product-totals";
import { StackTable, StatusPill, BillingPad } from "@bhini/ui";

type MarketDayStatus = "DRAFT" | "LOCKED" | "CLOSED";

interface MarketDay {
  id: string;
  marketDate: string;
  venue: string;
  status: MarketDayStatus;
  createdAt: string;
  updatedAt?: string;
}

interface MarketOrder {
  id: string;
  marketDayId: string;
  orderType?: string;
  customerName?: string | null;
  customerPhone?: string | null;
  status?: string;
  createdAt?: string;
  items?: MarketOrderItem[];
}

interface MarketOrderItem {
  id: string;
  productId: string;
  quantity: number | string;
  product?: {
    productName: string;
    variantOrSize?: string | null;
  };
}

interface MarketStock {
  id: string;
  productId: string;
  batchId: string;
  quantitySent: number | string;
  product?: {
    productName: string;
    variantOrSize?: string | null;
  };
  batch?: {
    batchNumber: string;
    expiryDate?: string | null;
  };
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

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(date: string) {
  return new Date(date).toLocaleString("en-IN");
}


export default function MarketEventsPage() {
  const [marketDays, setMarketDays] = useState<MarketDay[]>([]);

  const [marketDate, setMarketDate] = useState("");
  const [venue, setVenue] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [sellerName, setSellerName] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  // TASK-19: new stock or a gift changes the stall lines, so billing reloads them.
  const [stockKey, setStockKey] = useState(0);
  const [venueEdit, setVenueEdit] = useState<string | null>(null);

  const [selectedMarketDay, setSelectedMarketDay] =
    useState<MarketDay | null>(null);

  const [marketOrders, setMarketOrders] = useState<MarketOrder[]>([]);
  const [marketStocks, setMarketStocks] = useState<MarketStock[]>([]);

  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadMarketDays() {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/farmer-market/market-days");

      const data = response.data?.data;

      setMarketDays(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load market days:", err);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initialize = async () => {
      await loadMarketDays();
      try {
        const me = await api.get("/users/me");
        setIsOwner(me.data?.data?.role === "ADMIN");
        setSellerName(me.data?.data?.fullName ?? "");
      } catch {
        setIsOwner(false);
      }
    };

    void initialize();
  }, []);

  async function handleCreateMarketDay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!marketDate || !venue.trim()) {
      setError("Please select a market date and enter the venue.");
      return;
    }

    setSaving(true);

    try {
      await api.post("/farmer-market/market-days", {
        marketDate,
        venue: venue.trim(),
      });

      setSuccess("Market day created successfully.");
      setMarketDate("");
      setVenue("");

      await loadMarketDays();
    } catch (err) {
      console.error("Failed to create market day:", err);
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleViewMarketDay(marketDay: MarketDay) {
    setError("");
    setSuccess("");
    setSelectedMarketDay(marketDay);
    setDetailsLoading(true);

    try {
      const [dayResponse, ordersResponse, stockResponse] =
        await Promise.all([
          api.get(`/farmer-market/market-days/${marketDay.id}`),
          api.get(`/farmer-market/market-days/${marketDay.id}/orders`),
          api.get(
            `/farmer-market/market-days/${marketDay.id}/market-stocks`,
          ),
        ]);

      setSelectedMarketDay(dayResponse.data?.data ?? marketDay);

      const ordersData = ordersResponse.data?.data;
      const stocksData = stockResponse.data?.data;

      setMarketOrders(Array.isArray(ordersData) ? ordersData : []);
      setMarketStocks(Array.isArray(stocksData) ? stocksData : []);
    } catch (err) {
      console.error("Failed to load market day details:", err);
      setError(getErrorMessage(err));
    } finally {
      setDetailsLoading(false);
    }
  }

  // Status moves allowed by the API: DRAFT→LOCKED, LOCKED→DRAFT (Owner), LOCKED→CLOSED.
  async function handleStatusUpdate(
    status: MarketDayStatus,
    note?: string,
    rethrow = false,
  ) {
    if (!selectedMarketDay) {
      return;
    }

    setError("");
    setSuccess("");
    setStatusUpdating(true);

    try {
      const response = await api.patch(
        `/farmer-market/market-days/${selectedMarketDay.id}/status`,
        {
          status,
          ...(note ? { note } : {}),
        },
      );

      const updatedMarketDay = response.data?.data;

      if (updatedMarketDay) {
        setSelectedMarketDay(updatedMarketDay);
      } else {
        setSelectedMarketDay({
          ...selectedMarketDay,
          status,
        });
      }

      setSuccess("Market day status updated successfully.");

      await loadMarketDays();
    } catch (err) {
      console.error("Failed to update market day status:", err);
      if (rethrow) throw err;
      setError(getErrorMessage(err));
    } finally {
      setStatusUpdating(false);
    }
  }

  async function handleVenueSave() {
    if (!selectedMarketDay || venueEdit === null) return;
    setError("");
    setSuccess("");
    try {
      const response = await api.patch(
        `/farmer-market/market-days/${selectedMarketDay.id}`,
        { venue: venueEdit.trim() },
      );
      setSelectedMarketDay(response.data?.data ?? selectedMarketDay);
      setVenueEdit(null);
      setSuccess("Venue updated.");
      await loadMarketDays();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  function closeDetails() {
    setSelectedMarketDay(null);
    setVenueEdit(null);
    setMarketOrders([]);
    setMarketStocks([]);
    setError("");
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-grey-600">
            Sell
          </p>

          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Farmers Market
          </h1>

          <p className="mt-2 text-sm text-grey-600">
            Create and manage farmer market days.
          </p>
        </div>

        <button
          type="button"
          onClick={loadMarketDays}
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

      {/* CREATE MARKET DAY */}
      <section className="mb-6 rounded-xl border border-line bg-white p-6 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-ink">
            Create Market Day
          </h2>

          <p className="mt-1 text-sm text-grey-600">
            Schedule a new farmer market event.
          </p>
        </div>

        <form
          onSubmit={handleCreateMarketDay}
          className="flex flex-col gap-4 sm:flex-row sm:items-end"
        >
          <div className="w-full sm:max-w-xs">
            <label
              htmlFor="marketDate"
              className="mb-2 block text-sm font-medium text-ink"
            >
              Market Date
            </label>

            <input
              id="marketDate"
              type="date"
              value={marketDate}
              onChange={(event) => setMarketDate(event.target.value)}
              required
              className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
            />
          </div>

          <div className="w-full sm:max-w-xs">
            <label
              htmlFor="venue"
              className="mb-2 block text-sm font-medium text-ink"
            >
              Venue
            </label>

            <input
              id="venue"
              type="text"
              value={venue}
              maxLength={120}
              placeholder="e.g. Indiranagar"
              onChange={(event) => setVenue(event.target.value)}
              required
              className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-sand-500 px-5 py-2.5 text-sm font-semibold text-ink hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Creating..." : "Create Market Day"}
          </button>
        </form>
      </section>

      {/* MARKET DAY LIST */}
      <section className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-semibold text-ink">
            Market days
          </h2>

          <p className="mt-1 text-xs text-grey-600">
            All scheduled farmer market days.
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-grey-600">
            Loading market events...
          </div>
        ) : marketDays.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-ink">
              No market events found
            </p>

            <p className="mt-1 text-sm text-grey-600">
              Create your first market day above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <StackTable><table className="w-full min-w-[800px]">
              <thead className="bg-paper">
                <tr className="border-b border-line">
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Market Date
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Venue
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
                {marketDays.map((marketDay) => (
                  <tr
                    key={marketDay.id}
                    className="border-b border-line last:border-b-0"
                  >
                    <td className="px-5 py-4">
                      <p className="font-medium text-ink">
                        {formatDate(marketDay.marketDate)}
                      </p>

                      <p className="mt-1 text-xs text-grey-600">
                        #{marketDay.id.slice(0, 8)}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-sm text-ink">
                      {marketDay.venue}
                    </td>

                    <td className="px-5 py-4">
                      <StatusPill status={marketDay.status}>{marketDay.status}</StatusPill>
                    </td>

                    <td className="px-5 py-4 text-sm text-grey-700">
                      {formatDateTime(marketDay.createdAt)}
                    </td>

                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => handleViewMarketDay(marketDay)}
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

      {/* MARKET DAY DETAILS */}
      {selectedMarketDay && (
        <section className="mt-6 rounded-xl border border-line bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <p className="text-sm text-grey-600">
                Market Day Details
              </p>

              <h2 className="mt-1 text-lg font-semibold text-ink">
                {formatDate(selectedMarketDay.marketDate)} ·{" "}
                {selectedMarketDay.venue}
              </h2>

              {isOwner && selectedMarketDay.status !== "CLOSED" && (
                venueEdit === null ? (
                  <button
                    type="button"
                    onClick={() => setVenueEdit(selectedMarketDay.venue)}
                    className="mt-1 text-xs font-medium text-grey-700 underline"
                  >
                    Edit venue
                  </button>
                ) : (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      aria-label="Venue"
                      value={venueEdit}
                      maxLength={120}
                      onChange={(event) => setVenueEdit(event.target.value)}
                      className="rounded-lg border border-line px-2 py-1 text-sm"
                    />
                    <button
                      type="button"
                      disabled={!venueEdit.trim()}
                      onClick={() => void handleVenueSave()}
                      className="rounded-lg bg-sand-500 px-3 py-1 text-xs font-semibold text-ink disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setVenueEdit(null)}
                      className="rounded-lg border border-line px-3 py-1 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                )
              )}

              <p className="mt-1 text-xs text-grey-600">
                {selectedMarketDay.id}
              </p>

              <PrintButtons marketDayId={selectedMarketDay.id} />
            </div>

            <button
              type="button"
              onClick={closeDetails}
              className="rounded-lg border border-line px-3 py-2 text-sm text-grey-700 hover:bg-paper"
            >
              Close
            </button>
          </div>

          {/* SUMMARY */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Market Date</p>

              <p className="mt-1 font-medium text-ink">
                {formatDate(selectedMarketDay.marketDate)}
              </p>
            </div>

            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Status</p>

              <div className="mt-1 flex flex-wrap items-center gap-2">
                <StatusPill status={selectedMarketDay.status}>{selectedMarketDay.status}</StatusPill>
                {selectedMarketDay.status === "DRAFT" && (
                  <button
                    type="button"
                    disabled={statusUpdating}
                    onClick={() => void handleStatusUpdate("LOCKED")}
                    className="rounded-lg bg-sand-500 px-3 py-1.5 text-xs font-semibold text-ink disabled:opacity-50"
                  >
                    Lock (start market)
                  </button>
                )}
                {selectedMarketDay.status === "LOCKED" && isOwner && (
                  <button
                    type="button"
                    disabled={statusUpdating}
                    onClick={() => void handleStatusUpdate("DRAFT")}
                    className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-50"
                  >
                    Unlock (Owner)
                  </button>
                )}
                {selectedMarketDay.status === "LOCKED" && (
                  <span className="text-xs text-grey-600">
                    Close from the day-close below.
                  </span>
                )}
                {selectedMarketDay.status === "CLOSED" && (
                  <span className="text-xs text-grey-600">
                    Closed days are final.
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-grey-600">Orders / Stock</p>

              <p className="mt-1 font-medium text-ink">
                {marketOrders.length} orders · {marketStocks.length} stock
                entries
              </p>
            </div>
          </div>

          <StateGuide status={selectedMarketDay.status} />
          <MarketPrep
            marketDayId={selectedMarketDay.id}
            status={selectedMarketDay.status}
            onSaved={(message) => {
              setStockKey((k) => k + 1);
              setRefreshKey((k) => k + 1);
              void handleViewMarketDay(selectedMarketDay).then(() => setSuccess(message));
            }}
          />

          {detailsLoading ? (
            <div className="mt-6 rounded-lg border border-dashed p-8 text-center text-sm text-grey-600">
              Loading market day details...
            </div>
          ) : (
            <>
              {/* ORDERS */}
              <div className="mt-6">
                <h3 className="mb-3 text-sm font-semibold text-ink">
                  Market Orders
                </h3>

                {marketOrders.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center text-sm text-grey-600">
                    No orders for this market day.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-line">
                    <StackTable><table className="w-full min-w-[700px]">
                      <thead className="bg-paper">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                            Order
                          </th>

                          <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                            Customer
                          </th>

                          <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                            Type
                          </th>

                          <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                            Status
                          </th>

                          <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                            Items
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {marketOrders.map((order) => (
                          <tr
                            key={order.id}
                            className="border-t border-line"
                          >
                            <td className="px-4 py-3 text-sm">
                              <p className="font-medium text-ink">
                                #{order.id.slice(0, 8)}
                              </p>
                            </td>

                            <td className="px-4 py-3 text-sm text-ink">
                              {order.customerName ?? "—"}
                              {order.customerPhone && (
                                <p className="mt-1 text-xs text-grey-600">
                                  {order.customerPhone}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-3 text-sm text-ink">
                              {order.orderType ?? "—"}
                            </td>

                            <td className="px-4 py-3">
                              <span className="rounded-full bg-paper px-2.5 py-1 text-xs font-medium text-ink">
                                {order.status ?? "—"}
                              </span>
                            </td>

                            <td className="px-4 py-3 text-sm text-ink">
                              {order.items?.length ?? 0}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table></StackTable>
                  </div>
                )}
              </div>

              {/* MARKET STOCK */}
              <div className="mt-6">
                <h3 className="mb-3 text-sm font-semibold text-ink">
                  Market Stock
                </h3>

                {marketStocks.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center text-sm text-grey-600">
                    No stock entries for this market day.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-line">
                    <StackTable><table className="w-full min-w-[650px]">
                      <thead className="bg-paper">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                            Product
                          </th>

                          <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                            Batch
                          </th>

                          <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-grey-600">
                            Quantity Sent
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {marketStocks.map((stock) => (
                          <tr
                            key={stock.id}
                            className="border-t border-line"
                          >
                            <td className="px-4 py-3 text-sm font-medium text-ink">
                              {stock.product?.productName ??
                                stock.productId}

                              {stock.product?.variantOrSize && (
                                <span className="ml-2 text-xs text-grey-600">
                                  {stock.product.variantOrSize}
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3 text-sm text-ink">
                              {stock.batch?.batchNumber ?? stock.batchId}
                              {stock.batch?.expiryDate && (
                                <span className="ml-2 text-xs text-grey-600">
                                  exp {formatDate(stock.batch.expiryDate)}
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3 text-right text-sm font-medium text-ink">
                              {Number(stock.quantitySent)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table></StackTable>
                  </div>
                )}
              </div>

              <ProductTotals marketDayId={selectedMarketDay.id} refreshKey={refreshKey} isOwner={isOwner} />

              {/* TASK-15 WP-15D: one billing UI (BillingPad). Selling stays LOCKED-only, as before. */}
              {selectedMarketDay.status === "LOCKED" && (
                <div className="mt-6">
                  <BillingPad
                    key={`${selectedMarketDay.id}-${stockKey}`}
                    adapter={opsBillingAdapter}
                    marketDayId={selectedMarketDay.id}
                    marketName={selectedMarketDay.venue}
                    marketDate={formatDate(selectedMarketDay.marketDate)}
                    sellerName={sellerName || undefined}
                    onSaved={() => setRefreshKey((k) => k + 1)}
                  />
                </div>
              )}

              {selectedMarketDay.status !== "DRAFT" && (
                <DayClosePanel
                  marketDayId={selectedMarketDay.id}
                  status={selectedMarketDay.status}
                  isOwner={isOwner}
                  refreshKey={refreshKey}
                  onClose={(note) => handleStatusUpdate("CLOSED", note, true)}
                />
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}