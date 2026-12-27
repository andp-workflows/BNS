"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Banner, Button, cx, QuantityStepper, SearchField, Sheet, TextArea, TextField } from "@bhini/ui";

import api from "@/lib/api";
import { apiError, type Board, dayUrl, FM, type PreOrder } from "@/lib/market";
import { rupees } from "@/lib/money";

interface Match {
  id: string;
  customerName: string;
  phone?: string | null;
}
const digits = (s: string) => s.replace(/\D/g, "").slice(-10);

/** Add, correct or cancel one pre-order. Lines keep the price they were taken at. */
export function PreOrderSheet({ board, order, onClose, onSaved }: { board: Board; order: PreOrder | null; onClose: () => void; onSaved: (message: string) => Promise<void> }) {
  const [phone, setPhone] = useState(order?.customerPhone ?? "");
  const [name, setName] = useState(order?.customerName ?? "");
  const [point, setPoint] = useState(order?.pickupPointId ?? (board.pickupPoints.length === 1 ? board.pickupPoints[0].id : ""));
  const [note, setNote] = useState(order?.note ?? "");
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries((order?.items ?? []).map((i) => [i.productId, i.quantity])));
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const started = board.day.status !== "DRAFT";
  // Once the car has left, an order can only move between that car's stops.
  const points = board.pickupPoints.filter((p) => !started || !order?.routeId || p.routeId === order.routeId);
  const old = new Map((order?.items ?? []).map((i) => [i.productId, i]));

  useEffect(() => {
    if (order || phone.replace(/\D/g, "").length < 4) return;
    const t = setTimeout(() => {
      api.get("/customers/search", { params: { search: digits(phone) } })
        .then((r) => setMatches((r.data?.data ?? []).slice(0, 4)))
        .catch(() => setMatches([]));
    }, 250);
    return () => clearTimeout(t);
  }, [phone, order]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const offered = board.products.filter((p) => p.listed || old.has(p.productId));
  const tiles = offered
    .filter((p) => words.every((w) => p.label.toLowerCase().includes(w)))
    .sort((a, b) => Number(old.has(b.productId)) - Number(old.has(a.productId)));
  const price = (id: string) => old.get(id)?.unitPrice || board.products.find((p) => p.productId === id)?.price || 0;
  const lines = Object.entries(qty).filter(([, n]) => n > 0);
  const total = lines.reduce((s, [id, n]) => s + n * price(id), 0);
  const suggestions = !order && phone.replace(/\D/g, "").length >= 4 ? matches.filter((m) => digits(m.phone ?? "") !== digits(phone) || m.customerName !== name) : [];

  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    try {
      await work();
      await onSaved(message);
    } catch (e) {
      setError(apiError(e));
      setBusy(false);
    }
  }
  function save(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Write the customer’s name.");
    if (phone.trim() && !/^[6-9]\d{9}$/.test(digits(phone))) return setError("Mobile number: 10 digits, like 9876543210.");
    if (!lines.length) return setError("Add at least one product with +.");
    const body = {
      customerName: name.trim(),
      customerPhone: digits(phone),
      ...(point ? { pickupPointId: point } : {}),
      items: lines.map(([productId, quantity]) => ({ productId, quantity })),
      note: note.trim(),
    };
    void run(() => (order ? api.patch(`${FM}/pre-orders/${order.id}`, body) : api.post(`${dayUrl(board.day.id)}/pre-orders`, body)), order ? `${body.customerName}’s pre-order is corrected.` : `Pre-order added for ${body.customerName}.`);
  }

  return (
    <Sheet open onClose={onClose} width={560} title={order ? `${order.customerName}’s pre-order` : "Add pre-order"}>
      <form onSubmit={save} className="bh-read space-y-4" data-testid="pre-order-form">
        {offered.length === 0 ? (
          <Banner tone="warning" title="This market has no products yet." action={<Link href={`/market-events/${board.day.id}?step=plan`} onClick={onClose} className="inline-flex min-h-11 items-center font-semibold underline">Add products in Plan</Link>} />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="Mobile" inputMode="tel" autoComplete="off" placeholder="10 digits" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <TextField label="Customer name" autoComplete="off" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            {suggestions.length > 0 && (
              <ul aria-label="Customers with this number" className="rounded-[14px] border border-line">
                {suggestions.map((m) => (
                  <li key={m.id}><button type="button" className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-left text-base" onClick={() => { setName(m.customerName); setPhone(digits(m.phone ?? "")); setMatches([]); }}><b>{m.customerName}</b> <span className="text-grey-600">{m.phone}</span></button></li>
                ))}
              </ul>
            )}
            <fieldset>
              <legend className="mb-2 text-base font-semibold">Pickup point</legend>
              <div className="flex flex-wrap gap-2">
                {points.map((p) => (
                  <button key={p.id} type="button" aria-pressed={point === p.id} onClick={() => setPoint(p.id)} className={cx("min-h-11 rounded-full border px-4 text-base font-semibold", point === p.id ? "border-leaf-700 bg-leaf-700 text-white" : "border-line bg-white")}>
                    {p.name}{p.pickupTime ? ` · ${p.pickupTime}` : ""}
                  </button>
                ))}
              </div>
            </fieldset>
            <div>
              <p className="mb-2 text-base font-semibold">Products</p>
              {offered.length > 6 && <SearchField label="Find a product" placeholder="Find a product" value={q} onChange={setQ} className="mb-2" />}
              <ul className="divide-y divide-line">
                {tiles.map((p) => {
                  const n = qty[p.productId] ?? 0;
                  const max = Math.max(0, p.left) + (old.get(p.productId)?.quantity ?? 0);
                  return (
                    <li key={p.productId} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-base"><b>{p.label}</b><span className="block text-grey-600">{rupees(price(p.productId))} · {max > 0 ? `${max} left` : "Sold out"}</span></span>
                      {max > 0 ? <QuantityStepper label={p.label} value={n} max={max} onChange={(v) => setQty({ ...qty, [p.productId]: v })} /> : null}
                    </li>
                  );
                })}
              </ul>
              {tiles.length === 0 && <p className="text-base text-grey-600">No product matches “{q}”.</p>}
            </div>
            <TextArea label="Note (optional)" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          </>
        )}
        {error && <Banner tone="error">{error}</Banner>}
        <div className="bh-safe-bottom sticky -bottom-4 -mx-5 -mb-4 border-t border-line bg-white px-5 py-3">
          {cancelling ? (
            <div className="space-y-3">
              <TextField label="Why? (optional)" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <Button size="lg" loading={busy} onClick={() => void run(() => api.post(`${FM}/pre-orders/${order!.id}/cancel`, reason.trim() ? { reason: reason.trim() } : {}), `${order!.customerName}’s pre-order is cancelled. Its products can be ordered again.`)}>Cancel this pre-order</Button>
                <Button size="lg" variant="quiet" onClick={() => setCancelling(false)}>Keep it</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto text-lg font-bold tabular-nums" data-testid="pre-order-total">{rupees(total)}</span>
              {order && <Button variant="quiet" size="lg" onClick={() => setCancelling(true)}>Cancel order…</Button>}
              {offered.length > 0 && <Button type="submit" size="lg" loading={busy}>{order ? "Save changes" : "Save pre-order"}</Button>}
            </div>
          )}
        </div>
      </form>
    </Sheet>
  );
}
