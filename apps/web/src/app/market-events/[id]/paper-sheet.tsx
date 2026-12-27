"use client";

import { useState } from "react";
import { Banner, Button, Card, MoneyField, Radio, Select, TextArea, TextField } from "@bhini/ui";

import api from "@/lib/api";
import { apiError, dayName, dayUrl, plural } from "@/lib/market";
import { rupees } from "@/lib/money";

import type { Preview } from "./close-step";

/** The words on the printed sheet, in the same order. */
const RESULTS = [
  ["CASH", "Cash"],
  ["UPI", "UPI received"],
  ["UPI_PENDING", "UPI not yet"],
  ["CARD", "Card"],
  ["PAY_LATER", "Pay later"],
  ["NOT_COLLECTED", "Not collected"],
] as const;
type Result = (typeof RESULTS)[number][0];
const USED = [["sold", "Sold"], ["gift", "Gift"], ["sample", "Sample"], ["damage", "Damaged"]] as const;
type Used = (typeof USED)[number][0];
const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: string | undefined) => Math.max(0, Number(v) || 0);

/** TASK-29: a market that ran on paper. Copy one car's sheet; it is saved like a live day and closes the car. */
export function PaperSheet({ dayId, data, onSaved, onBack }: { dayId: string; data: Preview; onSaved: (message: string) => Promise<void>; onBack: () => void }) {
  const key = (l: { productId: string; batchId: string }) => `${l.productId}|${l.batchId}`;
  const [results, setResults] = useState<Record<string, Result>>({});
  const [used, setUsed] = useState<Record<string, Partial<Record<Used, string>>>>({});
  const [back, setBack] = useState<Record<string, string>>({});
  const [money, setMoney] = useState({ cash: "", upi: "", card: "" });
  const [note, setNote] = useState("");
  const [carry, setCarry] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // What should have come back, once the hand-overs and the typed numbers are taken off.
  const handed = new Map<string, number>();
  for (const o of data.uncollected)
    if (results[o.id] && results[o.id] !== "NOT_COLLECTED") for (const i of o.items) handed.set(i.productId, r2((handed.get(i.productId) ?? 0) + i.quantity));
  const lines = data.lines.map((l) => {
    const u = used[key(l)] ?? {};
    const rest = r2(l.expected - USED.reduce((n, [k]) => n + num(u[k]), 0));
    const take = Math.min(Math.max(0, rest), handed.get(l.productId) ?? 0);
    handed.set(l.productId, r2((handed.get(l.productId) ?? 0) - take));
    const should = r2(rest - take);
    const counted = back[key(l)] === undefined ? Math.max(0, should) : num(back[key(l)]);
    return { ...l, sold: num(u.sold), should, counted, diff: r2(should - counted) };
  });
  // Which batch a hand-over came from is not on the sheet, so a difference counts per product.
  const off = [...new Set(lines.map((l) => l.productId))]
    .map((p) => ({ label: lines.find((l) => l.productId === p)!.label, diff: r2(lines.filter((l) => l.productId === p).reduce((n, l) => n + l.diff, 0)) }))
    .filter((x) => x.diff !== 0);
  const value = r2(lines.reduce((n, l) => n + l.sold * l.price, 0));
  const got = r2(num(money.cash) + num(money.upi) + num(money.card));
  const waiting = data.uncollected.filter((o) => results[o.id] === "NOT_COLLECTED");
  const open = data.uncollected.filter((o) => !results[o.id]);
  const orderMoney = (...r: Result[]) => data.uncollected.filter((o) => r.includes(results[o.id])).reduce((n, o) => n + o.amount, 0);
  const total: [string, number][] = [
    ["Cash", orderMoney("CASH") + num(money.cash)],
    ["UPI received", orderMoney("UPI") + num(money.upi)],
    ["Card", orderMoney("CARD") + num(money.card)],
    ["Still to come (UPI not yet, pay later)", orderMoney("UPI_PENDING", "PAY_LATER") + Math.max(0, r2(value - got))],
  ];

  async function save() {
    if (open.length) return setError(`Choose what happened with: ${open.map((o) => o.customerName).join(", ")}.`);
    if (got > value) return setError(`The walk-in money is ${rupees(got - value)} more than what was sold (${rupees(value)}). Check the sold numbers and the money.`);
    if (off.length && !note.trim()) return setError("The count is different. Write a short note about it, then save.");
    setBusy(true);
    setError("");
    try {
      const r = (await api.post(`${dayUrl(dayId)}/routes/${data.car.id}/paper`, {
        orders: data.uncollected.map((o) => ({ id: o.id, result: results[o.id] })),
        lines: lines.map((l) => ({ productId: l.productId, batchId: l.batchId, counted: l.counted, ...Object.fromEntries(USED.map(([k]) => [k, num(used[key(l)]?.[k])])) })),
        money: { cash: num(money.cash), upi: num(money.upi), card: num(money.card) },
        ...(note.trim() ? { note: note.trim() } : {}),
        uncollected: carry && data.nextDay ? "CARRY" : "RETURN",
      })).data.data;
      await onSaved(`The sheet of ${data.car.name} is saved and the car is closed. ${plural(r.returned, "item")} back in the store.${r.dayClosed ? " The market day is closed." : ""}`);
    } catch (e) {
      setError(apiError(e));
      setBusy(false);
    }
  }

  return (
    <Card data-testid="paper-sheet" onChange={() => error && setError("")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Enter the sheet of {data.car.name}</h2>
        <Button variant="quiet" onClick={onBack}>Back to counting</Button>
      </div>
      <p className="mt-1 text-base text-grey-600">Copy the printed sheet from top to bottom. An empty box counts as 0.</p>

      <h3 className="mt-5 text-lg font-semibold">1. Pre-orders to hand over</h3>
      {data.uncollected.length === 0 && <p className="mt-2 text-base">No pre-orders are waiting in this car.</p>}
      <ul className="divide-y divide-line">
        {data.uncollected.map((o) => (
          <li key={o.id} className="grid items-center gap-2 py-3 sm:grid-cols-[1fr_220px]">
            <span className="text-base"><b>{o.customerName}</b> {rupees(o.amount)}<span className="block text-grey-600">{o.items.map((i) => `${i.quantity} × ${i.label}`).join(", ")}</span></span>
            <Select aria-label={`What happened: ${o.customerName}`} value={results[o.id] ?? ""} onChange={(e) => setResults({ ...results, [o.id]: e.target.value as Result })}>
              <option value="" disabled>Choose</option>
              {RESULTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </Select>
          </li>
        ))}
      </ul>

      <h3 className="mt-5 text-lg font-semibold">2. What was sold and what came back</h3>
      {lines.length === 0 && <p className="mt-2 text-base">Nothing was loaded into this car.</p>}
      <ul className="divide-y divide-line">
        {lines.map((l) => (
          <li key={key(l)} className="py-3" data-testid="paper-line">
            <p className="text-base"><b>{l.label}</b> <span className="text-grey-600">batch {l.batchNumber} · {l.sent} went · {rupees(l.price)}</span></p>
            <div className="mt-1 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {USED.map(([k, t]) => (
                <TextField key={k} label={t} aria-label={`${t}: ${l.label}, batch ${l.batchNumber}`} type="number" min={0} inputMode="decimal" placeholder="0" value={used[key(l)]?.[k] ?? ""} onChange={(e) => setUsed({ ...used, [key(l)]: { ...used[key(l)], [k]: e.target.value } })} />
              ))}
              <TextField label="Came back" aria-label={`Came back: ${l.label}, batch ${l.batchNumber}`} type="number" min={0} inputMode="decimal" value={back[key(l)] ?? String(Math.max(0, l.should))} onChange={(e) => setBack({ ...back, [key(l)]: e.target.value })} />
            </div>
          </li>
        ))}
      </ul>
      <p className="text-base text-grey-600">“Came back” shows what should be there. Change it if the sheet says something else.</p>
      {off.length > 0 && <p className="mt-3 text-base font-bold" data-testid="paper-difference">{off.map((x) => `${x.label}: ${x.diff > 0 ? `${x.diff} missing` : `${-x.diff} more than expected`}`).join("; ")}</p>}
      <TextArea label={off.length ? "What happened? (needed, the count is different)" : "Note from the sheet"} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      {waiting.length > 0 && (
        <fieldset className="mt-4 rounded-[16px] bg-sand-100 p-4">
          <legend className="sr-only">Pre-orders not collected</legend>
          <p className="text-lg font-semibold">{plural(waiting.length, "pre-order")} not collected</p>
          <div className="flex flex-col">
            <Radio name="paper-uncollected" label="Put the products back in stock" checked={!carry} onChange={() => setCarry(false)} />
            {data.nextDay && <Radio name="paper-uncollected" label={<>Move them to the next market, <span className="whitespace-nowrap">{dayName(data.nextDay.marketDate)}</span></>} checked={carry} onChange={() => setCarry(true)} />}
          </div>
        </fieldset>
      )}

      <h3 className="mt-5 text-lg font-semibold">3. Money from walk-ins</h3>
      <p className="text-base text-grey-600">Sold to walk-ins: <b className="text-ink" data-testid="paper-value">{rupees(value)}</b>. The pre-orders are already counted above.</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {([["cash", "Cash"], ["upi", "UPI"], ["card", "Card"]] as const).map(([k, t]) => <MoneyField key={k} label={t} min={0} placeholder="0" value={money[k]} onChange={(e) => setMoney({ ...money, [k]: e.target.value })} />)}
      </div>
      {got < value && <p className="mt-2 text-base" data-testid="paper-due">{rupees(value - got)} is not paid yet. It is saved as Pay later and shows in Dues.</p>}
      <h3 className="mt-5 text-lg font-semibold">Compare with the sheet: total money of {data.car.name}</h3>
      <dl className="mt-2 max-w-md divide-y divide-line" data-testid="paper-total">
        {total.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-2 text-base"><dt>{k}</dt><dd className="tabular-nums">{rupees(v)}</dd></div>)}
      </dl>
      {error && <div className="mt-3"><Banner tone="error">{error}</Banner></div>}
      <Button size="xl" block className="mt-4" loading={busy} onClick={() => void save()}>Save the sheet and close {data.car.name}</Button>
    </Card>
  );
}
