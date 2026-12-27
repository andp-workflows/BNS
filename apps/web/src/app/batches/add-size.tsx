"use client";

import { FormEvent, useState } from "react";

import api from "@/lib/api";
import { getErrorMessage, PackUnit, unitLabel } from "./batch-utils";

/**
 * TASK-26: add a packet size without leaving the pack screen. Creates the size product with the
 * batch's name and unit (so it is packable at once). Products are Owner only, so Staff do not see it.
 */
export default function AddSize({
  formulation,
  unit,
  category,
  skus,
  onAdded,
}: {
  formulation: string;
  unit: PackUnit;
  category: string | null;
  skus: string[];
  onAdded: (productId: string, label: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [weight, setWeight] = useState("");
  const [price, setPrice] = useState("");
  const [ownSku, setOwnSku] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const size = weight ? `${Number(weight)} ${unitLabel(unit)}` : "";
  const suggest = () => {
    const base = `${formulation}-${weight || ""}`.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36);
    let code = base;
    for (let i = 2; skus.includes(code); i++) code = `${base}-${i}`;
    return code;
  };
  const sku = ownSku ?? suggest();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api.post("/products", {
        sku,
        productName: formulation,
        variantOrSize: name.trim() || size,
        sellingPrice: Number(price),
        packWeightValue: Number(weight),
        packWeightUnit: unit,
        ...(category ? { category } : {}),
      });
      await onAdded(r.data.data.id, `${formulation} ${name.trim() ? `${name.trim()} (${size})` : size}`);
      setOpen(false);
      setName("");
      setWeight("");
      setPrice("");
      setOwnSku(null);
    } catch (err) {
      setError(getErrorMessage(err, "Could not add the packet size."));
    } finally {
      setBusy(false);
    }
  }

  const input = "mt-1.5 block min-h-[44px] w-full rounded-lg border border-line bg-white px-3 text-sm font-normal outline-none focus:border-grey-600";
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="mt-4 min-h-[44px] rounded-lg border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-paper">
        Add packet size
      </button>
    );
  return (
    <form onSubmit={save} data-testid="add-size" className="mt-4 rounded-lg border border-line bg-paper p-4">
      <p className="text-sm font-semibold text-ink">New packet size of {formulation}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Size name (optional), e.g. Small / Medium / Large
          <input maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className={input} />
        </label>
        <label className="text-sm font-medium">
          Weight or volume of one packet ({unitLabel(unit)})
          <input required type="number" min="0.01" step="0.01" value={weight} onChange={(e) => setWeight(e.target.value)} className={input} />
        </label>
        <label className="text-sm font-medium">
          Selling price (₹)
          <input required type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={input} />
        </label>
        <label className="text-sm font-medium">
          Product code (SKU), the same for every batch
          <input required pattern="[A-Z0-9\-]{2,40}" title="2 to 40 characters: capital letters, digits and -" value={sku}
            onChange={(e) => setOwnSku(e.target.value.toUpperCase())} className={input} />
        </label>
      </div>
      {error && <p role="alert" className="bh-error mt-3">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={busy}
          className="min-h-[44px] rounded-lg bg-sand-500 px-4 text-sm font-semibold text-ink hover:bg-sand-700 hover:text-white disabled:opacity-50">
          {busy ? "Saving…" : "Save packet size"}
        </button>
        <button type="button" onClick={() => setOpen(false)}
          className="min-h-[44px] rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink">
          Cancel
        </button>
      </div>
      <p className="mt-2 text-xs text-grey-600">It is added to Products, off the website until you approve it there.</p>
    </form>
  );
}
