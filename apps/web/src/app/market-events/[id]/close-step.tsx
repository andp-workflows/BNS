"use client";

import { useCallback, useEffect, useState } from "react";
import { Banner, Button, Card, QuantityStepper, Radio, StatusPill, TextArea } from "@bhini/ui";

import api from "@/lib/api";
import { apiError, dayName, dayUrl, plural, type PreOrder } from "@/lib/market";

import { DayReport, type MoneySplit, MoneyList } from "./day-report";
import type { StepProps } from "./page";
import { PaperSheet } from "./paper-sheet";

export interface Preview {
  car: { id: string; name: string; closedAt: string | null };
  lines: { productId: string; batchId: string; label: string; batchNumber: string; sent: number; sold: number; gone: number; expected: number; price: number }[];
  uncollected: PreOrder[];
  money: MoneySplit;
  nextDay: { id: string; marketDate: string; name: string } | null;
}

/** Step 6: count what came back, car by car, then the whole day; then the day report. */
export function CloseStep(props: StepProps) {
  const { board, isOwner, stop, done, go } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<string | null>(null);

  if (board.day.status === "CLOSED") return <DayReport dayId={board.day.id} isOwner={isOwner} final />;
  if (board.day.status === "DRAFT")
    return (
      <Card>
        <h2 className="font-display text-xl font-bold">This market hasn’t started</h2>
        <p className="mt-1 text-base text-grey-600">Load the cars and tap Start market. After selling, count here what came back.</p>
        <Button size="lg" className="mt-4" onClick={() => go("load")}>Load cars</Button>
      </Card>
    );

  const open = board.routes.filter((r) => !r.closedAt);
  const mine = isOwner ? open : open.filter((r) => r.id === stop?.routeId);
  const car = mine.find((r) => r.id === picked) ?? mine.find((r) => r.id === stop?.routeId) ?? mine[0];

  async function closeDay() {
    setBusy(true);
    setError("");
    try {
      await api.post(`${dayUrl(board.day.id)}/close`);
      await done("The market day is closed. Unsold stock is back in the store.");
    } catch (e) {
      setError(apiError(e));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {board.routes.length > 1 && (
        <ul className="flex flex-wrap gap-2" data-testid="cars-to-close">
          {board.routes.map((r) => (
            <li key={r.id}>
              {r.closedAt ? <span className="inline-flex min-h-11 items-center gap-2 text-base">{r.name} <StatusPill tone="success">Closed</StatusPill></span> : isOwner ? <Button variant={r.id === car?.id ? "secondary" : "quiet"} aria-pressed={r.id === car?.id} onClick={() => setPicked(r.id)}>{r.name}</Button> : <span className="inline-flex min-h-11 items-center gap-2 text-base">{r.name} <StatusPill tone="neutral">Open</StatusPill></span>}
            </li>
          ))}
        </ul>
      )}
      {open.length === 0 && (
        <Card tone="leaf">
          <h2 className="font-display text-xl font-bold">Every car is closed</h2>
          <p className="mt-1 text-base">One more tap finishes the day and makes the day report final.</p>
          <Button size="xl" className="mt-4" loading={busy} onClick={() => void closeDay()}>Close the whole day</Button>
          {error && <div className="mt-3"><Banner tone="error">{error}</Banner></div>}
        </Card>
      )}
      {car ? <CloseCar key={car.id} {...props} routeId={car.id} /> : open.length > 0 && <Card><p className="text-base">Your car is closed. Waiting for {open.map((r) => r.name).join(" and ")}.</p></Card>}
      {open.length === 0 && <DayReport dayId={board.day.id} isOwner={isOwner} />}
    </div>
  );
}

function CloseCar({ board, isOwner, done, go, routeId }: StepProps & { routeId: string }) {
  const url = `${dayUrl(board.day.id)}/routes/${routeId}/close`;
  const [data, setData] = useState<Preview | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [carry, setCarry] = useState(false);
  const [paper, setPaper] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = (l: { productId: string; batchId: string }) => `${l.productId}|${l.batchId}`;

  const load = useCallback(async () => {
    try {
      const d = (await api.get(url)).data.data as Preview;
      setData(d);
      setCounts(Object.fromEntries(d.lines.map((l) => [key(l), l.expected])));
    } catch (e) {
      setError(apiError(e, "Could not load this car. Refresh the page."));
    }
  }, [url]);
  useEffect(() => {
    async function run() {
      await load();
    }
    void run();
  }, [load]);
  if (!data) return error ? <Banner tone="error">{error}</Banner> : <p className="text-base text-grey-600">Counting…</p>;

  if (paper) return <PaperSheet dayId={board.day.id} data={data} onSaved={done} onBack={() => setPaper(false)} />;

  const diff = (l: Preview["lines"][number]) => Math.round((l.expected - (counts[key(l)] ?? 0)) * 100) / 100;
  const off = data.lines.filter((l) => diff(l) !== 0);
  const last = board.routes.length === 1;

  async function close() {
    if (off.length && !note.trim()) return setError("The count is different. Write a short note about it, then close.");
    setBusy(true);
    setError("");
    try {
      const r = (await api.post(url, {
        counts: data!.lines.map((l) => ({ productId: l.productId, batchId: l.batchId, counted: counts[key(l)] ?? 0 })),
        ...(note.trim() ? { note: note.trim() } : {}),
        uncollected: carry && data!.nextDay ? "CARRY" : "RETURN",
      })).data.data;
      await done(`${data!.car.name} is closed. ${plural(r.returned, "item")} back in the store.${r.dayClosed ? " The market day is closed." : ""}`);
    } catch (e) {
      setError(apiError(e));
      setBusy(false);
    }
  }

  return (
    <Card data-testid="close-car">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Close {data.car.name}</h2>
        {isOwner && <Button variant="quiet" onClick={() => setPaper(true)}>Enter results from the sheet</Button>}
      </div>
      <p className="mt-1 text-base text-grey-600">Count what came back. The number shown is what should be there; change it if yours is different.</p>
      {data.lines.length === 0 ? (
        <p className="mt-3 text-base">Nothing was loaded into this car.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {data.lines.map((l) => (
            <li key={key(l)} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span className="text-base"><b>{l.label}</b><span className="block text-grey-600">batch {l.batchNumber} · {l.sent} went, {l.sold} sold{l.gone ? `, ${l.gone} given or damaged` : ""}</span>
                {diff(l) !== 0 && <b className="block">{diff(l) > 0 ? `${diff(l)} missing` : `${-diff(l)} more than expected`}</b>}
              </span>
              <QuantityStepper size="lg" label={`${l.label} came back`} value={counts[key(l)] ?? 0} onChange={(v) => setCounts({ ...counts, [key(l)]: v })} />
            </li>
          ))}
        </ul>
      )}
      {off.length > 0 && <TextArea label="What happened? (needed, the count is different)" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="mt-3" />}
      {data.uncollected.length > 0 && (
        <fieldset className="mt-4 rounded-[16px] bg-sand-100 p-4" data-testid="uncollected">
          <legend className="sr-only">Pre-orders not collected</legend>
          <p className="text-lg font-semibold">{plural(data.uncollected.length, "pre-order")} not collected</p>
          <ul>{data.uncollected.map((o) => <li key={o.id} className="text-base">{o.customerName}: {o.items.map((i) => `${i.quantity} × ${i.label}`).join(", ")}</li>)}</ul>
          <Button variant="quiet" className="mt-2" onClick={() => go("sell")}>Hand one over first</Button>
          <div className="mt-2 flex flex-col">
            <Radio name="uncollected" label="Put the products back in stock" checked={!carry} onChange={() => setCarry(false)} />
            {data.nextDay ? <Radio name="uncollected" label={<>Move them to the next market, <span className="whitespace-nowrap">{dayName(data.nextDay.marketDate)}</span></>} checked={carry} onChange={() => setCarry(true)} /> : <span className="text-base text-grey-700">There is no next market day planned{isOwner ? "" : " yet"}, so they can’t be moved.</span>}
          </div>
        </fieldset>
      )}
      <h3 className="mt-5 text-lg font-semibold">Money of {data.car.name}</h3>
      <MoneyList money={data.money} />
      {error && <div className="mt-3"><Banner tone="error">{error}</Banner></div>}
      <Button size="xl" block className="mt-4" loading={busy} onClick={() => void close()}>{last ? "Close day" : `Close ${data.car.name}`}</Button>
    </Card>
  );
}
