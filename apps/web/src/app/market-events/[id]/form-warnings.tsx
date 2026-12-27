"use client";

import { Card, StatusPill } from "@bhini/ui";

import type { Board } from "@/lib/market";

/** What to take off the Google Form, and what is running low, while pre-orders come in (R22). */
export function FormWarnings({ board, always = false }: { board: Board; always?: boolean }) {
  const low = board.products.filter((p) => p.listed && p.runningLow);
  const sold = board.products.filter((p) => p.listed && p.soldOut);
  if (!always && !low.length && !sold.length) return null;
  return (
    <Card data-testid="stock-warnings">
      <h2 className="font-display text-xl font-bold">Your Google Form</h2>
      {sold.length + low.length === 0 && <p className="mt-1 text-base text-grey-600">Everything on the list can still be ordered.</p>}
      {sold.length > 0 && (
        <div className="mt-3">
          <p className="text-base font-semibold">Remove from your Google Form</p>
          <ul>{sold.map((p) => <li key={p.productId} className="flex flex-wrap items-center gap-2 py-1 text-base"><StatusPill tone="error">Sold out</StatusPill> {p.label}</li>)}</ul>
        </div>
      )}
      {low.length > 0 && (
        <div className="mt-3">
          <p className="text-base font-semibold">Running low</p>
          <ul>{low.map((p) => <li key={p.productId} className="py-1 text-base">{p.label}, {p.left} left after pre-orders</li>)}</ul>
        </div>
      )}
    </Card>
  );
}
