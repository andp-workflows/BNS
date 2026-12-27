"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Banner, Button, Card, QuantityStepper, Select, StatusPill, dmy } from "@bhini/ui";

import api from "@/lib/api";
import { saveBlob } from "@/lib/download";
import { apiError, dayName, dayUrl, openSheet, plural } from "@/lib/market";

import type { StepProps } from "./page";

interface Crate { productId: string; label: string }
interface LoadPlan {
  suggestionFrom: { marketDate: string; name: string } | null;
  products: { productId: string; label: string; free: number; inStock: number }[];
  routes: {
    id: string;
    name: string;
    closedAt: string | null;
    pickupPoints: string[];
    orderCrate: (Crate & { needed: number; loaded: number; toLoad: number; short: number })[];
    extraCrate: (Crate & { loaded: number; left: number; lastSold: number; suggest: number })[];
  }[];
}

/** Step 4: per car, the crate for the pre-orders and the crate of extra stock to sell. */
export function LoadStep({ board, isOwner, stop, done, go }: StepProps) {
  const id = board.day.id;
  const [plan, setPlan] = useState<LoadPlan | null>(null);
  const [extra, setExtra] = useState<Record<string, Record<string, number>>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<{ car?: string; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const p = (await api.get(`${dayUrl(id)}/load-plan`)).data.data as LoadPlan;
      setPlan(p);
      setExtra(Object.fromEntries(p.routes.map((r) => [r.id, Object.fromEntries(r.extraCrate.filter((x) => x.suggest > 0).map((x) => [x.productId, x.suggest]))])));
    } catch (e) {
      setError({ text: apiError(e, "Could not load the cars’ lists. Refresh the page.") });
    }
  }, [id]);
  useEffect(() => {
    async function run() {
      await load();
    }
    void run();
  }, [load]);

  if (!plan) return error ? <Banner tone="error">{error.text}</Banner> : <p className="text-base text-grey-600">Loading the cars’ lists…</p>;

  const status = board.day.status;
  const cars = plan.routes.filter((r) => isOwner || r.id === stop?.routeId);
  const label = (p: string) => plan.products.find((x) => x.productId === p)?.label ?? "Product";
  const needs = cars.filter((r) => !r.closedAt && r.orderCrate.some((o) => o.toLoad > 0));
  const loadedAny = plan.routes.some((r) => r.orderCrate.some((o) => o.loaded > 0) || r.extraCrate.some((o) => o.loaded > 0));
  // The one big button: the first car that still waits, else Start market.
  const next = needs[0] ?? (loadedAny ? undefined : cars.find((r) => !r.closedAt));

  async function loadCar(routeId: string, name: string) {
    setBusy(routeId);
    setError(null);
    try {
      const extras = Object.entries(extra[routeId] ?? {}).filter(([, n]) => n > 0).map(([productId, quantity]) => ({ productId, quantity }));
      const r = (await api.post(`${dayUrl(id)}/routes/${routeId}/load`, { orders: true, extras })).data.data;
      await load();
      await done(`${name} is loaded: ${r.orders} for pre-orders, ${r.extras} extra.`);
    } catch (e) {
      setError({ car: routeId, text: apiError(e) });
    } finally {
      setBusy("");
    }
  }
  async function kit(type: "pdf" | "xlsx") {
    setBusy(type);
    setError(null);
    try {
      const r = await api.get(`${dayUrl(id)}/kit/${type}`, { responseType: "blob" });
      saveBlob(r.data as Blob, `market-kit-${dmy(board.day.marketDate)}.${type}`);
    } catch (e) {
      setError({ text: apiError(e) });
    } finally {
      setBusy("");
    }
  }
  async function start() {
    setBusy("start");
    setError(null);
    try {
      await api.patch(`${dayUrl(id)}/status`, { status: "LOCKED" });
      await done("The market is on. You can sell now.");
      go("sell");
    } catch (e) {
      setError({ text: apiError(e) });
      setBusy("");
    }
  }

  return (
    <div className="space-y-5">
      {status === "CLOSED" && <p className="text-base text-grey-600">This market day is closed. The cars’ numbers are in the day report.</p>}
      {cars.map((r) => {
        const mine = extra[r.id] ?? {};
        const toLoad = r.orderCrate.reduce((n, o) => n + o.toLoad, 0);
        const adding = Object.values(mine).reduce((n, q) => n + q, 0);
        const editable = status !== "CLOSED" && !r.closedAt;
        const loaded = r.extraCrate.filter((x) => x.loaded > 0);
        // Free in stock, less what the other cars' lists on this page already ask for.
        const free = (p: string) => Math.max(0, (plan.products.find((x) => x.productId === p)?.free ?? 0) - plan.routes.reduce((n, o) => n + (o.id === r.id ? 0 : (extra[o.id]?.[p] ?? 0)), 0));
        const addable = plan.products.filter((p) => mine[p.productId] === undefined && free(p.productId) > 0);
        return (
          <Card key={r.id} data-testid={`load-${r.name}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold">{r.name}</h2>
              {r.closedAt ? <StatusPill tone="info">Closed</StatusPill> : toLoad ? <StatusPill tone="warning">{toLoad} to load</StatusPill> : r.orderCrate.length + loaded.length ? <StatusPill tone="success">Pre-orders loaded</StatusPill> : null}
            </div>
            <p className="text-base text-grey-600">{r.pickupPoints.join(", ") || "No pickup point"}</p>
            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              <section aria-label={`Order crate, ${r.name}`}>
                <h3 className="text-lg font-semibold">Order crate</h3>
                <p className="text-base text-grey-600">Filled from the pre-orders of this car.</p>
                {r.orderCrate.length === 0 && <p className="py-2 text-base">No pre-orders for this car.</p>}
                <ul className="divide-y divide-line">
                  {r.orderCrate.map((o) => (
                    <li key={o.productId} className="flex items-center justify-between gap-2 py-2 text-base">
                      <span>{o.label}{o.short > 0 && <b className="block">Only {o.toLoad - o.short} in stock, {o.short} missing</b>}</span>
                      <span className="shrink-0 tabular-nums">{o.toLoad > 0 ? <b>{o.toLoad}</b> : `${o.loaded} ✓`}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section aria-label={`Extra stock, ${r.name}`}>
                <h3 className="text-lg font-semibold">Extra stock</h3>
                <p className="text-base text-grey-600">
                  To sell to walk-ins.{editable && Object.keys(mine).length > 0 && plan.suggestionFrom && loaded.length === 0 ? <> The numbers are what sold on <span className="whitespace-nowrap">{dayName(plan.suggestionFrom.marketDate)}</span>; change them as you like.</> : ""}
                </p>
                <ul className="divide-y divide-line">
                  {loaded.map((x) => <li key={x.productId} className="flex justify-between gap-2 py-2 text-base"><span>{x.label}</span><span className="tabular-nums">{x.loaded} ✓</span></li>)}
                  {editable && Object.entries(mine).map(([p, n]) => (
                    <li key={p} className="flex items-center justify-between gap-2 py-2 text-base">
                      <span>{label(p)}<span className="block text-grey-600">{free(p)} free in stock</span></span>
                      <QuantityStepper label={`${label(p)}, ${r.name}`} value={n} max={free(p)} onChange={(v) => setExtra({ ...extra, [r.id]: { ...mine, [p]: v } })} />
                    </li>
                  ))}
                </ul>
                {editable && addable.length > 0 && (
                  <Select aria-label={`Add extra stock to ${r.name}`} value="" onChange={(e) => e.target.value && setExtra({ ...extra, [r.id]: { ...mine, [e.target.value]: 1 } })} className="mt-2">
                    <option value="">+ Add a product</option>
                    {addable.map((p) => <option key={p.productId} value={p.productId}>{p.label} ({free(p.productId)} free)</option>)}
                  </Select>
                )}
                {editable && !addable.length && !Object.keys(mine).length && !loaded.length && <p className="py-2 text-base">Nothing free in stock to take along. Pack more in <Link href="/batches" className="inline-flex min-h-11 items-center underline">Batches</Link>.</p>}
              </section>
            </div>
            {error?.car === r.id && (
              <div className="mt-3">
                <Banner tone="error">
                  {error.text}
                  <span className="mt-1 flex flex-wrap gap-4"><Link href="/batches" className="inline-flex min-h-11 items-center font-semibold underline">Pack more</Link>{isOwner && <button type="button" onClick={() => go("pre-orders")} className="min-h-11 font-semibold underline">Change the pre-orders</button>}</span>
                </Banner>
              </div>
            )}
            {editable && toLoad + adding > 0 && (
              <Button size="lg" className="mt-4" variant={next?.id === r.id ? "primary" : "outline"} loading={busy === r.id} disabled={Boolean(busy)} onClick={() => void loadCar(r.id, r.name)}>
                {toLoad ? `Load ${r.name} (${plural(Math.round((toLoad + adding) * 100) / 100, "item")})` : `Add ${plural(adding, "extra item")} to ${r.name}`}
              </Button>
            )}
          </Card>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        {status === "DRAFT" && (
          <Button size="xl" variant={next && Object.values(extra[next.id] ?? {}).concat(next.orderCrate.map((o) => o.toLoad)).some((n) => n > 0) ? "outline" : "primary"} loading={busy === "start"} disabled={Boolean(busy)} onClick={() => void start()}>Start market</Button>
        )}
        {status === "LOCKED" && <Button size="lg" onClick={() => go("sell")}>Go to Sell</Button>}
        <Button size="lg" variant="quiet" onClick={() => void openSheet(`/reports/print/car-packing/${id}`).catch(() => setError({ text: "The packing list did not open. Try again." }))}>Print packing list</Button>
        {isOwner && status !== "CLOSED" && (
          <>
            <Button size="lg" variant="quiet" loading={busy === "pdf"} disabled={Boolean(busy)} onClick={() => void kit("pdf")}>Print market kit (PDF)</Button>
            <Button size="lg" variant="quiet" loading={busy === "xlsx"} disabled={Boolean(busy)} onClick={() => void kit("xlsx")}>Market kit (Excel)</Button>
          </>
        )}
      </div>
      {isOwner && status !== "CLOSED" && <p className="text-base text-grey-700">The market kit is the whole market on paper, for a day without the system. Print it after loading, so the crates are on it.</p>}
      {status === "DRAFT" && needs.length > 0 && <p className="text-base text-grey-700">You can start before {needs.map((r) => r.name).join(" and ")} {needs.length === 1 ? "is" : "are"} loaded; pre-orders can be handed over once their crate is in the car.</p>}
      {error && !error.car && <Banner tone="error">{error.text}</Banner>}
    </div>
  );
}
