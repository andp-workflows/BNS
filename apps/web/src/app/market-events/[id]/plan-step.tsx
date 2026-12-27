"use client";

import { FormEvent, useEffect, useState } from "react";
import { ActionBar, Banner, Button, Card, EmptyState, SearchField, Select, StatusPill, TextField } from "@bhini/ui";

import api from "@/lib/api";
import { downloadExport } from "@/lib/download";
import { apiError, dayUrl, FM, type PickupPoint, plural } from "@/lib/market";
import { rupees } from "@/lib/money";

import type { StepProps } from "./page";

interface Product {
  id: string;
  productName: string;
  variantOrSize?: string | null;
  sellingPrice: number | string;
  isActive?: boolean;
}

/** Step 1: where, which car, and what is offered. */
export function PlanStep(props: StepProps) {
  const { board, go } = props;
  const listed = board.products.filter((p) => p.listed);
  const planning = board.day.status === "DRAFT";
  return (
    <div className="space-y-5">
      <Places {...props} />
      <Offered {...props} />
      <ActionBar>
        {planning && listed.length === 0 ? null : (
          <Button size="lg" onClick={() => go("pre-orders")}>Next: Pre-orders</Button>
        )}
      </ActionBar>
    </div>
  );
}

function Places({ board, done }: StepProps) {
  const id = board.day.id;
  const planning = board.day.status === "DRAFT";
  const closed = board.day.status === "CLOSED";
  const [names, setNames] = useState<{ name: string; pickupTime: string | null }[]>([]);
  const [form, setForm] = useState<{ id?: string; name: string; pickupTime: string; routeId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get(`${FM}/pickup-point-names`).then((r) => setNames(r.data?.data ?? [])).catch(() => {});
  }, []);

  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    try {
      await work();
      setForm(null);
      await done(message);
    } catch (e) {
      setError(apiError(e));
    } finally {
      setBusy(false);
    }
  }
  function save(e: FormEvent) {
    e.preventDefault();
    if (!form?.name.trim()) return setError("Write the name of the pickup point.");
    const body = { name: form.name.trim(), pickupTime: form.pickupTime.trim(), ...(form.routeId === "new" ? { car: `Car ${board.routes.length + 1}` } : form.routeId ? { routeId: form.routeId } : {}) };
    void run(
      () => (form.id ? api.patch(`${FM}/pickup-points/${form.id}`, body) : api.post(`${dayUrl(id)}/pickup-points`, body)),
      form.id ? `${body.name} saved.` : `${body.name} added.`,
    );
  }
  const edit = (p?: PickupPoint) => {
    setError("");
    setForm(p ? { id: p.id, name: p.name, pickupTime: p.pickupTime ?? "", routeId: p.routeId } : { name: "", pickupTime: "", routeId: board.routes.at(-1)?.id ?? "" });
  };

  return (
    <Card data-testid="places">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Pickup points and cars</h2>
        {!closed && !form && <Button variant="outline" onClick={() => edit()}>Add pickup point</Button>}
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {board.routes.map((r) => (
          <div key={r.id} className="rounded-[16px] bg-paper p-3">
            <h3 className="text-base font-semibold">{r.name}</h3>
            <ul>
              {board.pickupPoints.filter((p) => p.routeId === r.id).map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-1 last:border-0">
                  <span className="text-base">{p.name}{p.pickupTime ? <span className="text-grey-600"> · {p.pickupTime}</span> : null}</span>
                  {!closed && <Button variant="quiet" aria-label={`Change ${p.name}`} onClick={() => edit(p)}>Change</Button>}
                </li>
              ))}
              {!board.pickupPoints.some((p) => p.routeId === r.id) && <li className="py-2 text-base text-grey-600">No pickup point yet. Add one, or change another one to {r.name}.</li>}
            </ul>
          </div>
        ))}
      </div>
      {form && (
        <form onSubmit={save} data-testid="point-form" className="mt-4 grid gap-3 rounded-[16px] border border-line p-3 sm:grid-cols-3 sm:items-end">
          <datalist id="pickup-names">{names.map((n) => <option key={n.name} value={n.name} />)}</datalist>
          <TextField label="Pickup point" list="pickup-names" maxLength={80} value={form.name} autoComplete="off" onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField label="Time (optional)" placeholder="e.g. 8:00 am" maxLength={40} value={form.pickupTime} onChange={(e) => setForm({ ...form, pickupTime: e.target.value })} />
          <Select label="Car" value={form.routeId} disabled={Boolean(form.id) && !planning} onChange={(e) => setForm({ ...form, routeId: e.target.value })}>
            {board.routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            {planning && !form.id && <option value="new">New car (Car {board.routes.length + 1})</option>}
          </Select>
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <Button type="submit" variant="secondary" loading={busy}>{form.id ? "Save pickup point" : "Add"}</Button>
            <Button variant="quiet" onClick={() => setForm(null)}>Cancel</Button>
            {form.id && planning && board.pickupPoints.length > 1 && board.pickupPoints.find((p) => p.id === form.id)?.openPreOrders === 0 && (
              <Button variant="quiet" disabled={busy} onClick={() => void run(() => api.delete(`${FM}/pickup-points/${form.id}`), `${form.name} removed.`)}>Remove</Button>
            )}
          </div>
        </form>
      )}
      {error && <div className="mt-3"><Banner tone="error">{error}</Banner></div>}
    </Card>
  );
}

function Offered({ board, done }: StepProps) {
  const id = board.day.id;
  const closed = board.day.status === "CLOSED";
  const listed = board.products.filter((p) => p.listed);
  const [all, setAll] = useState<Product[]>([]);
  const [q, setQ] = useState("");
  const [caps, setCaps] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/products?active=true").then((r) => setAll((r.data?.data ?? []).filter((p: Product) => p.isActive !== false))).catch(() => {});
  }, []);

  const label = (p: Product) => `${p.productName}${p.variantOrSize ? ` ${p.variantOrSize}` : ""}`;
  const free = all.filter((p) => !listed.some((l) => l.productId === p.id));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? free.filter((p) => words.every((w) => label(p).toLowerCase().includes(w))) : [];

  async function run(key: string, work: () => Promise<string>) {
    setBusy(key);
    setError("");
    try {
      const m = await work();
      setCaps({});
      await done(m);
    } catch (e) {
      setError(apiError(e));
    } finally {
      setBusy("");
    }
  }
  const put = (items: { productId: string; cap: number | null }[]) => api.put(`${dayUrl(id)}/products`, { items });
  const now = listed.map((l) => ({ productId: l.productId, cap: l.cap }));
  const copy = () =>
    run("copy", async () => {
      const r = await api.post(`${dayUrl(id)}/products/copy-last`);
      return `${plural(r.data.data.added, "product")} copied from ${r.data.data.from}.`;
    });

  return (
    <Card data-testid="offered">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Products for this market</h2>
        {listed.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {!closed && <Button variant="outline" loading={busy === "copy"} onClick={() => void copy()}>Copy from last market day</Button>}
            <Button variant="outline" loading={busy === "form"} onClick={() => void run("form", async () => { await downloadExport(`${dayUrl(id)}/products/google-form/csv`, "google-form-products"); return "Downloaded google-form-products.xlsx. Paste its first column into your Google Form."; })}>
              Download for Google Form
            </Button>
          </div>
        )}
      </div>
      {!closed && (
        <div className="mt-3 max-w-xl">
          <SearchField label="Add a product" placeholder="Search a product to add" value={q} onChange={setQ} />
          {words.length > 0 && (
            <ul className="mt-2 rounded-[14px] border border-line">
              {found.slice(0, 8).map((p) => (
                <li key={p.id} className="border-b border-line last:border-0">
                  <button type="button" disabled={Boolean(busy)} onClick={() => void run("add", async () => { await put([...now, { productId: p.id, cap: null }]); setQ(""); return `${label(p)} added.`; })} className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-left text-base">
                    <span>{label(p)}</span><span className="font-semibold text-leaf-700">+ Add</span>
                  </button>
                </li>
              ))}
              {found.length === 0 && <li className="p-3 text-base text-grey-600">Nothing found that isn’t already on the list.</li>}
            </ul>
          )}
        </div>
      )}
      {error && <div className="mt-3"><Banner tone="error">{error}</Banner></div>}
      {listed.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="No products on the list yet"
            description="Start from the last market day, then add or remove. This list fills your Google Form and the pre-orders."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="lg" loading={busy === "copy"} onClick={() => void copy()}>Copy from last market day</Button>
                <Button size="lg" variant="outline" disabled={!all.length} loading={busy === "all"} onClick={() => void run("all", async () => { await put(all.map((p) => ({ productId: p.id, cap: null }))); return `${plural(all.length, "product")} added.`; })}>Add all products</Button>
              </div>
            }
          />
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line" data-testid="offered-list">
          {listed.map((p) => {
            const typed = caps[p.productId];
            return (
              <li key={p.productId} className="grid gap-2 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <span className="text-base">
                  <b>{p.label}</b> <span className="text-grey-600">{rupees(p.price)}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2">
                    {p.soldOut ? <StatusPill tone="error">Sold out</StatusPill> : p.runningLow ? <StatusPill tone="warning">{p.left} left</StatusPill> : <span className="text-grey-600">{p.left} left to order</span>}
                    {p.preOrdered > 0 && <span className="text-grey-600">{p.preOrdered} pre-ordered</span>}
                  </span>
                </span>
                {!closed && (
                  <span className="flex flex-wrap items-end gap-2">
                    <label className="text-base">
                      <span className="mr-2 text-grey-600">Limit</span>
                      <input
                        aria-label={`Limit for ${p.label}`}
                        inputMode="numeric"
                        placeholder="none"
                        className="h-11 w-20 rounded-[12px] border border-line px-3 text-base"
                        value={typed ?? (p.cap === null ? "" : String(p.cap))}
                        onChange={(e) => setCaps({ ...caps, [p.productId]: e.target.value.replace(/[^\d.]/g, "") })}
                      />
                    </label>
                    {typed !== undefined && typed !== (p.cap === null ? "" : String(p.cap)) && (
                      <Button variant="secondary" loading={busy === p.productId} onClick={() => void run(p.productId, async () => { await put(now.map((n) => (n.productId === p.productId ? { ...n, cap: typed === "" ? null : Number(typed) } : n))); return typed === "" ? `No limit for ${p.label}.` : `At most ${typed} ${p.label} for this market.`; })}>Save limit</Button>
                    )}
                    {p.preOrdered === 0 && (
                      <Button variant="quiet" disabled={Boolean(busy)} aria-label={`Remove ${p.label}`} onClick={() => void run("remove", async () => { await put(now.filter((n) => n.productId !== p.productId)); return `${p.label} removed.`; })}>Remove</Button>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
