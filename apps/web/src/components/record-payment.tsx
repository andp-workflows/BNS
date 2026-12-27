"use client";

import { FormEvent, useState } from "react";
import { Banner, Button, DateField, MoneyField, TextField } from "@bhini/ui";

import api from "@/lib/api";
import { apiError, MODE_LABEL, RECEIVED_MODES, rupees } from "@/lib/money";

export interface PayableOrder {
  id: string;
  total?: number;
  collected?: number;
  due?: number;
  shippingCharge?: number | string | null;
  invoiceStatus?: string;
  customer?: { paysAfterDelivery?: boolean } | null;
  payment?: { mode: string; amount: number | string; pendingAmount?: number | string | null; pendingMode?: string | null } | null;
}

/** Today in India, for the date field. */
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

/**
 * TASK-27: Record payment. Received = the money is here. Not received yet (Pending) = it stays due,
 * with how much and how it is expected. A shipping charge can be added in the same step.
 */
export default function RecordPayment({
  order,
  onDone,
  onCancel,
}: {
  order: PayableOrder;
  onDone: (message: string) => void;
  onCancel?: () => void;
}) {
  const due = Number(order.due ?? 0);
  const [received, setReceived] = useState(true);
  const [typed, setTyped] = useState<string | null>(null);
  const [mode, setMode] = useState<string | null>(order.payment?.pendingMode ?? null); // only what she said before; never a guess
  const [date, setDate] = useState(today);
  const [reference, setReference] = useState("");
  const [shipping, setShipping] = useState<string | null>(null);
  const [askInvoice, setAskInvoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const oldShipping = Number(order.shippingCharge ?? 0);
  const newDue = Math.round((due + (shipping === null ? 0 : Number(shipping) - oldShipping)) * 100) / 100;
  // Follows the balance (and the shipping being added) until she types an amount.
  const amount = typed ?? String(newDue);

  async function save(updateInvoice = false) {
    if (mode === null || (received && !mode)) return setError(received ? "Choose how it was paid." : "Choose how you expect it, or Pay later.");
    setBusy(true);
    setError("");
    setAskInvoice("");
    try {
      await api.post("/payments/record", {
        orderId: order.id,
        received,
        amount: Number(amount),
        ...(mode ? { mode } : {}),
        ...(received ? { paymentDate: date, reference: reference.trim() || undefined } : {}),
        ...(shipping === null ? {} : { shippingCharge: Number(shipping), updateInvoice: updateInvoice || undefined }),
      });
      onDone(
        received
          ? `${rupees(amount)} received by ${MODE_LABEL[mode!]}.`
          : `${rupees(amount)} is not received yet${mode ? ` (expected by ${MODE_LABEL[mode]})` : ""}. It stays in Dues.`,
      );
    } catch (err) {
      const text = apiError(err);
      if (text.endsWith("Update the invoice?")) setAskInvoice(text);
      else setError(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      data-testid="record-payment"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void save();
      }}
      className="space-y-4"
    >
      <div role="radiogroup" aria-label="Is the money here?" className="grid gap-2 sm:grid-cols-2">
        {(
          [
            [true, "Received", "The money is here."],
            [false, "Not received yet (Pending)", "It stays due."],
          ] as const
        ).map(([value, label, help]) => (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={received === value}
            onClick={() => setReceived(value)}
            className={`min-h-14 rounded-[14px] border px-4 py-2 text-left ${
              received === value ? "border-leaf-700 bg-leaf-100 ring-1 ring-leaf-700" : "border-line bg-white"
            }`}
          >
            <span className="block text-sm font-semibold text-ink">{label}</span>
            <span className="block text-xs text-grey-600">{help}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyField
          label={received ? "Amount received" : "Amount not received yet"}
          required
          min="0.01"
          max={newDue}
          value={amount}
          onChange={(e) => setTyped(e.target.value)}
          hint={`Balance due ${rupees(newDue)}`}
        />
        <div role="radiogroup" aria-label={received ? "How it was paid" : "How you expect it"}>
          <p className="mb-1.5 text-sm font-semibold text-ink">{received ? "How it was paid" : "How you expect it"}</p>
          <div className="flex flex-wrap gap-2">
            {[...RECEIVED_MODES, ...(received ? [] : [""])].map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => { setMode(m); setError(""); }}
                className={`min-h-11 rounded-full border px-4 text-sm font-semibold text-ink ${mode === m ? "border-leaf-700 bg-leaf-100 ring-1 ring-leaf-700" : "border-line bg-white"}`}>
                {m ? MODE_LABEL[m] : "Pay later"}
              </button>
            ))}
          </div>
        </div>
        {received && (
          <>
            <DateField label="Date" required value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
            <TextField label="Reference (optional)" maxLength={100} placeholder="e.g. UPI number" value={reference} onChange={(e) => setReference(e.target.value)} />
          </>
        )}
        {shipping !== null && (
          <MoneyField label="Shipping charge" min="0" required value={shipping} onChange={(e) => setShipping(e.target.value)}
            hint="Added to the order total and the invoice." />
        )}
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {askInvoice && (
        <Banner tone="warning" title="Update the invoice?">
          <p>This order already has an invoice. It keeps its number and shows the new shipping and total.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => void save(true)} loading={busy}>Update the invoice</Button>
            <Button variant="quiet" onClick={() => { setAskInvoice(""); setShipping(null); }}>Leave shipping as it is</Button>
          </div>
        </Banner>
      )}
      {!askInvoice && (
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg" loading={busy} disabled={newDue <= 0}>
            {received ? "Save payment" : "Save as not received"}
          </Button>
          {shipping === null && (
            <Button variant="quiet" size="lg" onClick={() => setShipping(oldShipping ? String(oldShipping) : "")}>
              {oldShipping ? "Change shipping charge" : "Add shipping charge"}
            </Button>
          )}
          {onCancel && <Button variant="ghost" size="lg" onClick={onCancel}>Cancel</Button>}
        </div>
      )}
    </form>
  );
}
