"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { formatDate, PackUnit, sizeLabel } from "../batches/batch-utils";
import { StackTable } from "@bhini/ui";

interface Product {
  id: string;
  productName: string;
  variantOrSize: string | null;
  sku: string;
  packWeightValue: string | number | null;
  packWeightUnit: PackUnit | null;
}

interface Batch {
  id: string;
  productId: string;
  batchNumber: string;
  expiryDate: string | null;
  plannedQuantity: number | string;
  currentQuantity: number | string;
  createdAt: string;
  product?: Product;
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

  return "Failed to load stock.";
}

export default function StockPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expiryFilter, setExpiryFilter] = useState<"all" | "expired" | "soon">("all");
  // TASK-13 WP-D: low-stock threshold from Settings (default 10, D48).
  const [lowThreshold, setLowThreshold] = useState(10);
  const [isOwner, setIsOwner] = useState(false);

  // TASK-27 (R12): newest first; soonest expiry stays one tap away. ?q= comes from "View in Stock".
  const [sort, setSort] = useState<"latest" | "expiry">("latest");
  const [search, setSearch] = useState("");

  // ?expiry=expired|soon (dashboard links) picks the starting filter, after mount.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const v = params.get("expiry");
    const q = params.get("q");
    if (q) queueMicrotask(() => setSearch(q));
    if (v === "expired" || v === "soon") queueMicrotask(() => setExpiryFilter(v));
  }, []);

  async function loadStock() {
    setLoading(true);
    setError("");

    try {
      const [batchResponse, productResponse, settingsResponse, meResponse] = await Promise.all([
        api.get("/batches"),
        api.get("/products"),
        api.get("/settings"),
        api.get("/users/me"),
      ]);
      const threshold = Number(settingsResponse.data?.data?.lowStockThreshold);
      if (Number.isFinite(threshold)) setLowThreshold(threshold);
      setIsOwner(meResponse.data?.data?.role === "ADMIN");

      const batchData = batchResponse.data?.data;
      const productData = productResponse.data?.data;

      setBatches(Array.isArray(batchData) ? batchData : []);
      setProducts(Array.isArray(productData) ? productData : []);
    } catch (err) {
      console.error("Failed to load stock:", err);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initialize = async () => {
      await loadStock();
    };

    void initialize();
  }, []);

  const byId = new Map(products.map((p) => [p.id, p]));
  const nameOf = (b: Batch) => {
    const p = byId.get(b.productId);
    return p ? `${p.productName} ${sizeLabel(p)}` : "Unknown product";
  };

  const totalPlanned = batches.reduce(
    (total, batch) => total + Number(batch.plannedQuantity),
    0,
  );

  const totalCurrent = batches.reduce(
    (total, batch) => total + Number(batch.currentQuantity),
    0,
  );

  const lowStockCount = batches.filter(
    (batch) =>
      Number(batch.currentQuantity) > 0 && Number(batch.currentQuantity) <= lowThreshold,
  ).length;

  const outOfStockCount = batches.filter(
    (batch) => Number(batch.currentQuantity) <= 0,
  ).length;

  const [now] = useState(() => Date.now());
  const in30 = now + 30 * 24 * 60 * 60 * 1000;
  const expiryTime = (b: Batch) =>
    b.expiryDate ? new Date(b.expiryDate).getTime() : Number.POSITIVE_INFINITY;
  const visible = [...batches]
    .sort((a, b) => (sort === "expiry" ? expiryTime(a) - expiryTime(b) : b.createdAt.localeCompare(a.createdAt)))
    .filter((b) => `${nameOf(b)} ${b.batchNumber} ${byId.get(b.productId)?.sku ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()))
    .filter((b) => {
      const t = expiryTime(b);
      if (expiryFilter === "expired") return t < now;
      if (expiryFilter === "soon") return t >= now && t <= in30;
      return true;
    });
  const expiredCount = batches.filter((b) => expiryTime(b) < now).length;
  const soonCount = batches.filter((b) => expiryTime(b) >= now && expiryTime(b) <= in30).length;

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-grey-600">Inventory</p>

          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Stock
          </h1>

          <p className="mt-2 text-sm text-grey-600">
            View current batch-wise stock across products.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
        {isOwner && (
          <Link
            href="/stock/import"
            className="rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper"
          >
            Import opening stock
          </Link>
        )}
        <button
          type="button"
          onClick={loadStock}
          disabled={loading}
          className="rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper disabled:opacity-50"
        >
          Refresh
        </button>
        </div>
      </div>

      {error && (
        <div className="bh-error mb-5">
          {error}
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm text-grey-600">Total Batches</p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {batches.length}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm text-grey-600">Planned Quantity</p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {totalPlanned}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm text-grey-600">Current Stock</p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {totalCurrent}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <p className="text-sm text-grey-600">Low / Out of Stock</p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {lowStockCount + outOfStockCount}
          </p>

          <p className="mt-1 text-xs text-grey-600">
            {lowStockCount} low (≤ {lowThreshold}) · {outOfStockCount} out
          </p>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-semibold text-ink">Current Stock</h2>

          <p className="mt-1 text-xs text-grey-600">
            Stock is displayed batch-wise using current batch quantity.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-sm" role="group" aria-label="Expiry filter">
            {(
              [
                ["all", `All (${batches.length})`],
                ["expired", `Expired (${expiredCount})`],
                ["soon", `Expiring in 30 days (${soonCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={expiryFilter === key}
                onClick={() => setExpiryFilter(key)}
                className={`rounded-full border px-3 py-1 ${
                  expiryFilter === key
                    ? "border-ink bg-leaf-700 text-white"
                    : "border-line text-grey-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <input type="search" aria-label="Search stock" placeholder="Search product or batch" value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-line px-3 sm:w-72" />
            <label className="flex items-center gap-2">
              Show first
              <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}
                className="min-h-[44px] rounded-lg border border-line bg-white px-3">
                <option value="latest">Latest</option>
                <option value="expiry">Expiring soonest</option>
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-grey-600">
            Loading stock...
          </div>
        ) : batches.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-ink">
              No stock data found
            </p>

            <p className="mt-1 text-sm text-grey-600">
              Stock appears here when a batch is packed into packets.
            </p>
            <Link href="/batches" className="mt-4 inline-flex min-h-[44px] items-center rounded-lg bg-sand-500 px-4 text-sm font-semibold text-ink">
              Open Batches
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <StackTable><table className="w-full min-w-[900px]">
              <thead className="bg-paper">
                <tr className="border-b border-line">
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Product
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Batch
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Expiry
                  </th>

                  <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Planned
                  </th>

                  <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Current
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Status
                  </th>
                </tr>
              </thead>

              <tbody>
                {visible.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-sm text-grey-600">
                      Nothing matches.{" "}
                      <button type="button" onClick={() => { setSearch(""); setExpiryFilter("all"); }} className="min-h-[44px] font-semibold text-ink underline">
                        Show all stock
                      </button>
                    </td>
                  </tr>
                )}
                {visible.map((batch) => {
                  const currentQuantity = Number(batch.currentQuantity);

                  const status =
                    currentQuantity <= 0
                      ? "Out of Stock"
                      : currentQuantity <= lowThreshold
                        ? "Low Stock"
                        : "In Stock";

                  return (
                    <tr
                      key={batch.id}
                      className="border-b border-line last:border-b-0"
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium text-ink">
                          {nameOf(batch)}
                        </p>

                        <p className="mt-1 text-xs text-grey-600">
                          Code {byId.get(batch.productId)?.sku}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-sm font-medium text-ink">
                        {batch.batchNumber}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm text-grey-700">
                        {formatDate(batch.expiryDate)}
                      </td>

                      <td className="px-5 py-4 text-right text-sm text-ink">
                        {Number(batch.plannedQuantity) || "—"}
                      </td>

                      <td className="px-5 py-4 text-right text-sm font-bold text-ink">
                        {currentQuantity}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            status === "In Stock"
                              ? "bg-leaf-100 text-leaf-700"
                              : status === "Low Stock"
                                ? "bg-sand-100 text-sand-700"
                                : "bg-sand-100 text-ink"
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></StackTable>
          </div>
        )}
      </section>
    </div>
  );
}
