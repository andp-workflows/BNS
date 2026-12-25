"use client";

import Link from "next/link";
import { useState } from "react";
import { PackUnit, unitLabel } from "./batch-utils";

export interface SizeProduct {
  id: string;
  productName: string;
  variantOrSize: string;
  packWeightValue: string | number | null;
  packWeightUnit: PackUnit | null;
}

/** Products that can be packed from bulk, one entry per name and unit ("Hair Oil", g: 45 g, 90 g, 180 g). */
export function packFamilies(products: SizeProduct[]) {
  const map = new Map<string, { name: string; unit: PackUnit; sizes: string[] }>();
  for (const p of products) {
    if (!p.packWeightUnit || !(Number(p.packWeightValue ?? 0) > 0)) continue;
    const key = `${p.productName}|${p.packWeightUnit}`;
    const family = map.get(key) ?? { name: p.productName, unit: p.packWeightUnit, sizes: [] };
    family.sizes.push(p.variantOrSize);
    map.set(key, family);
  }
  return [...map.entries()]
    .map(([key, f]) => ({ key, ...f }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * TASK-26: shown instead of an empty size list. Says why nothing can be packed and how to fix it:
 * no product with this name, sizes in another unit, or sizes without a pack weight.
 */
export default function NoSizes({
  formulation,
  unit,
  quantity,
  products,
  sameName,
  noWeight,
  canFix,
  canAdd,
  busy,
  onFix,
}: {
  formulation: string;
  unit: PackUnit;
  quantity: string;
  products: SizeProduct[];
  sameName: SizeProduct[];
  noWeight: SizeProduct[];
  canFix: boolean;
  /** Owner: the Add packet size button is on the screen. */
  canAdd: boolean;
  busy: boolean;
  onFix: (name: string, unit: PackUnit) => void;
}) {
  const [choice, setChoice] = useState("");
  const families = packFamilies(products);
  const chosen = families.find((f) => f.key === choice);
  const otherUnit = sameName.find((p) => p.packWeightUnit && p.packWeightUnit !== unit);
  const link = (
    <Link href="/products" className="font-semibold underline">
      Open Products
    </Link>
  );

  return (
    <div data-testid="no-sizes" role="status" className="mt-4 space-y-3 rounded-lg border border-sand-200 bg-sand-100 p-4 text-sm text-ink">
      <p className="font-semibold">No packet sizes are set up for this batch.</p>
      {sameName.length === 0 ? (
        <p>
          This batch is recorded as “{formulation}”, but no active product has that name. The name must be the
          same as the product name. {canAdd ? "If the product is new, click Add packet size below." : "If the product is new, ask the Owner to add its packet sizes."} {link}
        </p>
      ) : otherUnit ? (
        <p>
          The {formulation} sizes are in {unitLabel(otherUnit.packWeightUnit)}, but this batch is recorded in{" "}
          {unitLabel(unit)}. Both must use the same unit. {link}
        </p>
      ) : (
        <p>
          {noWeight.map((p) => `${p.productName} ${p.variantOrSize}`).join(", ")}: the pack weight is missing. Edit the
          product and fill in Pack weight (for example 45 g). {link}
        </p>
      )}
      {canFix && families.length > 0 && !(sameName.length > 0 && !otherUnit) && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (chosen) onFix(chosen.name, chosen.unit);
          }}
        >
          <label className="min-w-0 flex-1 text-sm font-medium">
            Recorded under the wrong name or unit? Choose the right product
            <select
              value={choice}
              onChange={(event) => setChoice(event.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm font-normal outline-none focus:border-grey-600"
            >
              <option value="">Select product</option>
              {families.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.name} ({f.sizes.join(", ")})
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={!chosen || busy}
            className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white disabled:opacity-40"
          >
            Use this product
          </button>
          {chosen && chosen.unit !== unit && (
            <p className="w-full text-xs text-grey-700">
              The unit changes from {unitLabel(unit)} to {unitLabel(chosen.unit)}: {quantity} becomes the same number in{" "}
              {unitLabel(chosen.unit)}. Change it only if that is what was made.
            </p>
          )}
        </form>
      )}
      {!canFix && <p>If the batch was recorded under the wrong name, ask the Owner to correct it here.</p>}
    </div>
  );
}
