"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Banner, BillingPad, Button, Card, EmptyState, QuantityStepper, SearchField, SegmentedControl, Select, Sheet, StatusPill, TextField, type BillingAdapter, type StallLine } from "@bhini/ui";

import api from "@/lib/api";
import { apiError, dayName, dayUrl, FM, plural, type PreOrder } from "@/lib/market";
import { rupees } from "@/lib/money";

import type { StepProps } from "./page";
import { PreOrderSheet } from "./pre-order-sheet";

interface CarLine { productId: string; batchId: string; productName: string; variantOrSize: string; batchNumber: string; remaining: number; forSale: number }
type Mode = "hand" | "walk" | "other";
const MODE_KEY = "bhini-market-mode";
const PAY = [["CASH", "Cash"], ["UPI", "UPI"], ["CARD", "Card"], ["PAY_LATER", "Pay later"]] as const;

/** Step 5: at the stop. Hand over what was ordered; sell the rest from this car. */
export function SellStep(props: StepProps) {
  const { board, stop, done, go, sellerName } = props;
  const status = board.day.status;
  const car = board.routes.find((r) => r.id === stop?.routeId);
  const point = board.pickupPoints.find((p) => p.id === stop?.pickupPointId);
  const [mode, setMode] = useState<Mode>(() => {
    const saved = typeof window === "undefined" ? null : window.localStorage.getItem(MODE_KEY);
    return saved === "walk" || saved === "other" ? saved : "hand";
  });
  const [stockKey, setStockKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const choose = (m: Mode) => {
    setMode(m);
    try {
      window.localStorage.setItem(MODE_KEY, m);
    } catch {
      /* the choice lasts for this page only */
    }
  };

  // The pad's tiles are this car's extra stock: pre-orders still waiting are kept back.
  const routeId = car?.id;
  const pointId = point?.id;
  const adapter = useMemo<BillingAdapter>(() => ({
    async loadStockLines(dayId): Promise<StallLine[]> {
      const [l, p] = await Promise.all([api.get(`${dayUrl(dayId)}/stock-lines`, { params: { routeId } }), api.get("/products")]);
      const byId = new Map<string, { sellingPrice?: number | string; category?: string | null }>((p.data?.data ?? []).map((x: { id: string }) => [x.id, x]));
      return (l.data?.data ?? []).map((x: CarLine) => ({
        productId: x.productId,
        batchId: x.batchId,
        name: x.productName,
        size: x.variantOrSize,
        batchNumber: x.batchNumber,
        category: byId.get(x.productId)?.category?.trim() || "Other",
        price: Number(byId.get(x.productId)?.sellingPrice ?? 0),
        remaining: x.forSale,
      })).sort((a: StallLine, b: StallLine) => Number(b.remaining > 0) - Number(a.remaining > 0)); // what can be sold comes first
    },
    async submitWalkIn(dayId, payload) {
      await api.post(`${dayUrl(dayId)}/walk-in`, { ...payload, routeId, pickupPointId: pointId });
    },
    errorText: (e) => apiError(e, "Could not save the sale. Try again."),
  }), [routeId, pointId]);

  if (status === "CLOSED")
    return <EmptyState title="This market day is closed." description="Sales can no longer be added." action={<Button onClick={() => go("close")}>See the day report</Button>} />;
  if (status === "DRAFT") {
    const start = async () => {
      setBusy(true);
      setError("");
      try {
        await api.patch(`${dayUrl(board.day.id)}/status`, { status: "LOCKED" });
        await done("The market is on. You can sell now.");
      } catch (e) {
        setError(apiError(e));
        setBusy(false);
      }
    };
    const waiting = board.routes.filter((r) => r.toLoad > 0 || r.inCar === 0);
    return (
      <Card>
        <h2 className="font-display text-xl font-bold">Selling starts when you tap Start market</h2>
        {waiting.length > 0 && <p className="mt-1 text-base text-grey-600">{waiting.map((r) => r.name).join(" and ")} {waiting.length === 1 ? "is" : "are"} not loaded yet.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="xl" loading={busy} onClick={() => void start()}>Start market</Button>
          {waiting.length > 0 && <Button size="xl" variant="outline" onClick={() => go("load")}>Load cars</Button>}
        </div>
        {error && <div className="mt-3"><Banner tone="error">{error}</Banner></div>}
      </Card>
    );
  }
  if (!car || !point) return null;
  if (car.closedAt)
    return <EmptyState title={`${car.name} is closed.`} description="Its unsold stock is back in the store." action={<Button onClick={() => go("close")}>Go to Close day</Button>} />;

  return (
    <div className="space-y-4">
      <SegmentedControl
        label="What are you doing?"
        value={mode}
        onChange={choose}
        options={[
          { value: "hand", label: `Hand over (${car.openPreOrders})` },
          { value: "walk", label: "Walk-in sale" },
          { value: "other", label: "Gift, sample, damage" },
        ]}
      />
      {mode === "hand" && <HandOver {...props} />}
      {mode === "walk" &&
        (car.inCar === 0 ? (
          <EmptyState title={`Nothing is in ${car.name} yet`} description="Load extra stock first, then it shows here to sell." action={<Button onClick={() => go("load")}>Load cars</Button>} />
        ) : (
          <BillingPad key={stockKey} adapter={adapter} marketDayId={board.day.id} marketName={`${point.name}, ${car.name}`} marketDate={dayName(board.day.marketDate)} sellerName={sellerName || undefined} place={car.name} />
        ))}
      {mode === "other" && <OtherMovement {...props} routeId={car.id} carName={car.name} onSaved={async (m) => { setStockKey((k) => k + 1); await done(m); }} />}
    </div>
  );
}

function HandOver(props: StepProps) {
  const { board, stop, done, go } = props;
  const car = board.routes.find((r) => r.id === stop!.routeId)!;
  const [q, setQ] = useState("");
  const [whole, setWhole] = useState(false);
  const [open, setOpen] = useState<PreOrder | null>(null);
  const [paying, setPaying] = useState(false);
  const [edit, setEdit] = useState<PreOrder | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const mine = board.preOrders.filter((o) => o.routeId === car.id && o.status !== "CANCELLED");
  // A search looks through the whole car: people do turn up at the other stop.
  const shown = mine.filter((o) => (words.length ? words.every((w) => `${o.customerName} ${o.customerPhone ?? ""}`.toLowerCase().includes(w)) : whole || o.pickupPointId === stop!.pickupPointId));
  const waiting = shown.filter((o) => o.status === "OPEN").sort((a, b) => a.customerName.localeCompare(b.customerName));
  const given = shown.filter((o) => o.status === "COMPLETED").sort((a, b) => String(b.handedOverAt).localeCompare(String(a.handedOverAt)));
  const elsewhere = board.preOrders.filter((o) => o.status === "OPEN" && o.routeId !== car.id && words.length > 0 && words.every((w) => `${o.customerName} ${o.customerPhone ?? ""}`.toLowerCase().includes(w)));

  async function pay(mode: (typeof PAY)[number][0]) {
    const o = open!;
    setBusy(mode);
    setError("");
    try {
      await api.post(`${FM}/pre-orders/${o.id}/hand-over`, { payment: mode });
      setOpen(null);
      setPaying(false);
      setQ("");
      await done(mode === "UPI" ? `Handed over to ${o.customerName}. When the UPI money arrives, tap Payment received.` : `Handed over to ${o.customerName}: ${rupees(o.amount)}, ${PAY.find(([m]) => m === mode)![1].toLowerCase()}.`);
    } catch (e) {
      setError(apiError(e));
    } finally {
      setBusy("");
    }
  }
  async function received(o: PreOrder) {
    setBusy(o.id);
    setError("");
    try {
      await api.post(`${FM}/orders/${o.id}/payment-received`, {});
      await done(`${rupees(o.upiPending || o.due)} received from ${o.customerName}.`);
    } catch (e) {
      setError(apiError(e));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-4" data-testid="hand-over">
      <SearchField label="Find a pre-order" placeholder="Name or mobile" value={q} onChange={setQ} />
      {error && !open && <Banner tone="error">{error}</Banner>}
      {waiting.length > 0 ? (
        <ul className="grid gap-2 lg:grid-cols-2">
          {waiting.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => { setOpen(o); setPaying(false); setError(""); }} className="bh-press flex min-h-16 w-full items-center justify-between gap-3 rounded-[18px] border border-line bg-white px-4 py-3 text-left">
                <span className="text-base"><b className="text-lg">{o.customerName}</b><span className="block text-grey-600">{o.items.map((i) => `${i.quantity} × ${i.label}`).join(", ")}</span>{o.pickupPointId !== stop!.pickupPointId && <span className="block font-semibold">{o.pickupPoint ?? "No pickup point"}</span>}</span>
                <b className="shrink-0 text-lg tabular-nums">{rupees(o.amount)}</b>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title={words.length ? `Nobody called “${q}” is waiting in ${car.name}` : "Nobody is waiting here"}
          description={elsewhere.length ? `Found in ${elsewhere[0].car ?? "no car yet"}: ${elsewhere.map((o) => o.customerName).join(", ")}.` : words.length ? "Try the mobile number, or sell it as a walk-in." : "Every pre-order for this pickup point is handed over."}
        />
      )}
      {!words.length && board.pickupPoints.filter((p) => p.routeId === car.id).length > 1 && (
        <Button variant="quiet" onClick={() => setWhole(!whole)}>{whole ? "Only my pickup point" : `Show all of ${car.name}`}</Button>
      )}
      {given.length > 0 && (
        <section data-testid="handed-over">
          <h2 className="text-lg font-semibold">Handed over ({given.length})</h2>
          <ul className="divide-y divide-line">
            {given.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-base">
                <span><b>{o.customerName}</b> {rupees(o.amount)}</span>
                {o.upiPending > 0 ? (
                  <span className="flex flex-wrap items-center gap-2"><StatusPill tone="warning">UPI pending</StatusPill><Button variant="outline" loading={busy === o.id} aria-label={`Payment received from ${o.customerName}`} onClick={() => void received(o)}>Payment received</Button></span>
                ) : o.due > 0 ? <StatusPill tone="warning">Pays later</StatusPill> : <StatusPill tone="success">Paid</StatusPill>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <Sheet open={Boolean(open)} onClose={() => setOpen(null)} title={open?.customerName ?? ""} width={520}>
        {open && (
          <div className="bh-read space-y-4" data-testid="hand-over-sheet">
            <p className="text-base text-grey-600">{[open.customerPhone, open.pickupPoint].filter(Boolean).join(" · ")}</p>
            <ul className="divide-y divide-line">{open.items.map((i) => <li key={i.productId} className="flex justify-between gap-2 py-2 text-lg"><span><b>{i.quantity} ×</b> {i.label}</span><span className="tabular-nums">{rupees(i.amount)}</span></li>)}</ul>
            {open.note && <p className="text-base">Note: {open.note}</p>}
            <p className="flex justify-between text-xl font-bold"><span>Total</span><span className="tabular-nums">{rupees(open.amount)}</span></p>
            {car.toLoad > 0 && <Banner tone="warning" action={<Button variant="quiet" onClick={() => go("load")}>Load {car.name}</Button>}>{car.name} still needs {plural(car.toLoad, "item")} for its pre-orders.</Banner>}
            {error && <Banner tone="error" action={<Button variant="quiet" onClick={() => { setEdit(open); setOpen(null); }}>Change the order</Button>}>{error}</Banner>}
            {paying ? (
              <div>
                <p className="mb-2 text-base font-semibold">How do they pay?</p>
                <div className="grid grid-cols-2 gap-2">
                  {PAY.map(([m, t]) => <Button key={m} size="xl" variant="outline" loading={busy === m} disabled={Boolean(busy)} onClick={() => void pay(m)}>{t}</Button>)}
                </div>
                <p className="mt-2 text-base text-grey-600">UPI stays pending until you tap Payment received.</p>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button size="xl" block onClick={() => setPaying(true)}>Handed over</Button>
                <Button size="lg" block variant="quiet" onClick={() => { setEdit(open); setOpen(null); }}>Change this order</Button>
              </div>
            )}
          </div>
        )}
      </Sheet>
      {edit && <PreOrderSheet board={board} order={edit} onClose={() => setEdit(null)} onSaved={async (m) => { setEdit(null); await done(m); }} />}
    </div>
  );
}

const TYPES = [["GIFT", "Gift"], ["SAMPLE", "Sample"], ["DAMAGED", "Damaged"], ["RETURNED", "Back to the store"]] as const;

function OtherMovement({ board, go, routeId, carName, onSaved }: StepProps & { routeId: string; carName: string; onSaved: (m: string) => Promise<void> }) {
  const [lines, setLines] = useState<CarLine[] | null>(null);
  const [key, setKey] = useState("");
  const [type, setType] = useState<(typeof TYPES)[number][0]>("GIFT");
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = board.day.id;
  const load = useCallback(async () => {
    try {
      setLines((await api.get(`${dayUrl(id)}/stock-lines`, { params: { routeId } })).data.data);
    } catch (e) {
      setError(apiError(e, "Could not load what is in the car. Refresh the page."));
      setLines([]);
    }
  }, [id, routeId]);
  useEffect(() => {
    async function run() {
      await load();
    }
    void run();
  }, [load]);
  const line = lines?.find((l) => `${l.productId}:${l.batchId}` === key);
  // Something kept for a pre-order can break too; it cannot be given away.
  const canTake = (l: CarLine) => (type === "DAMAGED" ? l.remaining : l.forSale);
  const usable = (lines ?? []).filter((l) => canTake(l) > 0);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!line) return setError("Choose the product.");
    setBusy(true);
    setError("");
    try {
      await api.post(`${FM}/market-movements`, { marketDayId: id, routeId, productId: line.productId, batchId: line.batchId, movementType: type, quantity: qty, ...(note.trim() ? { note: note.trim() } : {}) });
      const m = `${TYPES.find(([t]) => t === type)![1]}: ${qty} × ${line.productName} ${line.variantOrSize}, from ${carName}.`;
      setKey("");
      setQty(1);
      setNote("");
      await load();
      await onSaved(m);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }
  if (lines && !lines.some((l) => l.remaining > 0) && !error) return <EmptyState title={`Nothing is left in ${carName}`} description="Load more, then it shows here." action={<Button onClick={() => go("load")}>Load more</Button>} />;
  return (
    <Card>
      <form onSubmit={(e) => void save(e)} className="space-y-4" data-testid="other-movement">
        <SegmentedControl label="What happened" value={type} onChange={(t) => { setType(t); setKey(""); setQty(1); }} options={TYPES.map(([value, label]) => ({ value, label }))} />
        <Select label="Product" value={key} onChange={(e) => { setKey(e.target.value); setQty(1); }}>
          <option value="">Choose the product</option>
          {usable.map((l) => <option key={`${l.productId}:${l.batchId}`} value={`${l.productId}:${l.batchId}`}>{l.productName} {l.variantOrSize} · batch {l.batchNumber} · {canTake(l)} left</option>)}
        </Select>
        {lines && !usable.length && <div className="flex flex-wrap items-center gap-3 text-base text-grey-700"><p>Nothing to give away: what is still in {carName} is kept for pre-orders.</p><Button size="lg" variant="outline" onClick={() => go("load")}>Load more</Button></div>}
        <div className="flex items-center gap-3"><span className="text-base font-semibold">How many?</span><QuantityStepper label="How many" min={1} max={line ? canTake(line) : undefined} value={qty} onChange={setQty} /></div>
        <TextField label="Note (who, why)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        {error && <Banner tone="error">{error}</Banner>}
        <Button type="submit" size="lg" loading={busy}>Save</Button>
      </form>
    </Card>
  );
}
