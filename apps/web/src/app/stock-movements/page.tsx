"use client";

import { word } from "@/lib/words";
import { FormEvent, useEffect, useState } from "react";
import api from "@/lib/api";
import { PackUnit, sizeLabel } from "../batches/batch-utils";
import { StackTable, dmyTime } from "@bhini/ui";

type MovementType =
  | "IN"
  | "OUT"
  | "RETURN"
  | "DAMAGE"
  | "GIFT"
  | "SAMPLE"
  | "ADJUSTMENT";

interface Product {
  id: string;
  productName: string;
  variantOrSize: string | null;
  isActive: boolean;
  packWeightValue: string | number | null;
  packWeightUnit: PackUnit | null;
}

interface Batch {
  id: string;
  productId: string;
  batchNumber: string;
  currentQuantity: number | string;
  expiryDate: string | null;
}

interface CurrentUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
}

interface StockMovement {
  id: string;
  batchId: string;
  productId: string;
  userId: string;
  movementType: MovementType;
  quantity: number | string;
  note: string | null;
  createdAt: string;
}

interface MovementForm {
  batchId: string;
  movementType: MovementType | "";
  quantity: string;
  note: string;
}

const movementTypes: MovementType[] = [
  "IN",
  "OUT",
  "RETURN",
  "DAMAGE",
  "GIFT",
  "SAMPLE",
];

// IN = opening stock / correction (Owner only). Production stock comes in through packing.
const NOTE_REQUIRED: MovementType[] = ["IN", "RETURN"];

const emptyForm: MovementForm = {
  batchId: "",
  movementType: "",
  quantity: "",
  note: "",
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

  return "Something went wrong. Please try again.";
}

export default function StockMovementsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);

  const [form, setForm] = useState<MovementForm>(emptyForm);

  const [loading, setLoading] = useState(true);
  const [oldestFirst, setOldestFirst] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [
        productsResponse,
        batchesResponse,
        movementsResponse,
        userResponse,
      ] = await Promise.all([
        api.get("/products"),
        api.get("/batches"),
        api.get("/inventory/stock-movements"),
        api.get("/users/me"),
      ]);

      const productData = productsResponse.data?.data;
      const batchData = batchesResponse.data?.data;
      const movementData = movementsResponse.data?.data;
      const userData = userResponse.data?.data;

      setProducts(Array.isArray(productData) ? productData : []);
      setBatches(Array.isArray(batchData) ? batchData : []);
      setMovements(Array.isArray(movementData) ? movementData : []);
      setCurrentUser(userData ?? null);
    } catch (err) {
      console.error("Failed to load stock movement data:", err);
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

  function handleChange(field: keyof MovementForm, value: string) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function getProductName(productId: string) {
    const product = products.find((p) => p.id === productId);
    return product ? `${product.productName} ${sizeLabel(product)}` : productId;
  }

  function getBatch(batchId: string) {
    return batches.find((batch) => batch.id === batchId);
  }

  async function handleCreateMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!currentUser?.id) {
      setError("Your sign-in has ended. Sign in again.");
      return;
    }

    if (!form.batchId) {
      setError("Please select a batch.");
      return;
    }

    if (!form.movementType) {
      setError("Please select a movement type.");
      return;
    }

    const quantity = Number(form.quantity);

    if (!form.quantity || Number.isNaN(quantity) || quantity <= 0) {
      setError("Quantity must be greater than 0.");
      return;
    }

    const selectedBatch = getBatch(form.batchId);

    if (!selectedBatch) {
      setError("This batch is no longer in the list. Refresh the page and choose again.");
      return;
    }

    const currentQuantity = Number(selectedBatch.currentQuantity);

    if (
      ["OUT", "DAMAGE", "GIFT", "SAMPLE"].includes(form.movementType) &&
      quantity > currentQuantity
    ) {
      setError(`Quantity cannot exceed available stock (${currentQuantity}).`);
      return;
    }

    setSaving(true);

    try {
      await api.post("/inventory/stock-movements", {
        batchId: selectedBatch.id,
        productId: selectedBatch.productId,
        movementType: form.movementType,
        quantity,
        note: form.note.trim() || undefined,
      });

      setSuccess("Stock movement recorded successfully.");
      setForm(emptyForm);

      await loadData();
    } catch (err) {
      console.error("Failed to create stock movement:", err);
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-grey-600">Inventory</p>

          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Stock Movements
          </h1>

          <p className="mt-2 text-sm text-grey-600">
            Record and review inventory movements.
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

      <section className="mb-6 rounded-xl border border-line bg-white p-6 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-ink">
            Record Stock Movement
          </h2>

          <p className="mt-1 text-sm text-grey-600">
            Select a batch and record the inventory movement.
          </p>
        </div>

        <form
          onSubmit={handleCreateMovement}
          className="grid gap-5 sm:grid-cols-2"
        >
          <div>
            <label
              htmlFor="batch"
              className="mb-2 block text-sm font-medium text-ink"
            >
              Batch
            </label>

            <select
              id="batch"
              value={form.batchId}
              onChange={(event) => handleChange("batchId", event.target.value)}
              required
              className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
            >
              <option value="">Select batch</option>

              {batches.map((batch) => (
                <option key={batch.id} value={batch.id}>
                  {getProductName(batch.productId)} — {batch.batchNumber} —
                  Stock: {Number(batch.currentQuantity)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="movementType"
              className="mb-2 block text-sm font-medium text-ink"
            >
              Movement Type
            </label>

            <select
              id="movementType"
              value={form.movementType}
              onChange={(event) =>
                handleChange("movementType", event.target.value)
              }
              required
              className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-grey-600"
            >
              <option value="">Select movement type</option>

              {movementTypes
                .filter((type) => type !== "IN" || currentUser?.role === "ADMIN")
                .map((type) => (
                <option key={type} value={type}>
                  {word(type)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="quantity"
              className="mb-2 block text-sm font-medium text-ink"
            >
              Quantity
            </label>

            <input
              id="quantity"
              type="number"
              min="1"
              step="1"
              value={form.quantity}
              onChange={(event) => handleChange("quantity", event.target.value)}
              placeholder="e.g. 10"
              required
              className="w-full rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-grey-600"
            />
          </div>

          <div>
            <label
              htmlFor="note"
              className="mb-2 block text-sm font-medium text-ink"
            >
              Note
            </label>

            <input
              id="note"
              type="text"
              required={NOTE_REQUIRED.includes(form.movementType as MovementType)}
              value={form.note}
              onChange={(event) => handleChange("note", event.target.value)}
              placeholder={
                NOTE_REQUIRED.includes(form.movementType as MovementType)
                  ? "Required: e.g. opening stock, correction, reason for return"
                  : "Optional"
              }
              className="w-full rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-grey-600"
            />
          </div>

          <div className="bh-actionbar flex items-center justify-between rounded-lg bg-paper px-4 py-3 sm:col-span-2">
            <div>
              <p className="text-xs text-grey-600">Logged in as</p>

              <p className="text-sm font-medium text-ink">
                {currentUser?.fullName ?? (loading ? "Loading…" : "Not known. Refresh the page.")}
              </p>
            </div>

            <button
              type="submit"
              disabled={saving || !currentUser}
              className="rounded-lg bg-sand-500 px-4 py-2.5 text-sm font-semibold text-ink hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Recording..." : "Record Movement"}
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-semibold text-ink">Movement History</h2>

          <p className="mt-1 text-xs text-grey-600">
            Latest inventory movement records.
          </p>
          <label className="mt-3 flex items-center gap-2 text-sm">
            Show first
            <select value={oldestFirst ? "oldest" : "latest"} onChange={(e) => setOldestFirst(e.target.value === "oldest")}
              className="min-h-[44px] rounded-lg border border-line bg-white px-3">
              <option value="latest">Latest</option>
              <option value="oldest">Oldest</option>
            </select>
          </label>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-grey-600">
            Loading movements...
          </div>
        ) : movements.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-ink">
              No movements found
            </p>

            <p className="mt-1 text-sm text-grey-600">
              Record your first stock movement above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <StackTable><table className="w-full min-w-[950px]">
              <thead className="bg-paper">
                <tr className="border-b border-line">
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Date
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Product
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Batch
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Type
                  </th>

                  <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Quantity
                  </th>

                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-grey-600">
                    Note
                  </th>
                </tr>
              </thead>

              <tbody>
                {(oldestFirst ? [...movements].reverse() : movements).map((movement) => {
                  const batch = getBatch(movement.batchId);

                  return (
                    <tr
                      key={movement.id}
                      className="border-b border-line last:border-b-0"
                    >
                      <td className="whitespace-nowrap px-5 py-4 text-sm text-grey-700">
                        {dmyTime(movement.createdAt)}
                      </td>

                      <td className="px-5 py-4 text-sm font-medium text-ink">
                        {getProductName(movement.productId)}
                      </td>

                      <td className="px-5 py-4 text-sm text-grey-700">
                        {batch?.batchNumber ?? movement.batchId}
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-full bg-paper px-2.5 py-1 text-xs font-medium text-ink">
                          {word(movement.movementType)}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right text-sm font-semibold text-ink">
                        {Number(movement.quantity)}
                      </td>

                      <td className="max-w-xs px-5 py-4 text-sm text-grey-700">
                        {movement.note || "—"}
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
