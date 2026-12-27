"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Banner, Button, Card, DateField, EmptyState, PageHeader, Section, SegmentedControl, StatusPill, TextField } from "@bhini/ui";

import api from "@/lib/api";
import { apiError, DAY_STATUS, dayName, type DayStatus, FM, plural } from "@/lib/market";

interface DayRow {
  id: string;
  marketDate: string;
  venue: string;
  status: DayStatus;
  pickupPoints: { id: string; name: string; pickupTime: string | null; routeId: string }[];
  _count: { routes: number; orders: number };
}
interface PointDraft {
  name: string;
  pickupTime: string;
  car: number;
}

const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

/** TASK-27: every market day, the next one first, and a form to plan a new one. */
export default function MarketDaysPage() {
  const [days, setDays] = useState<DayRow[] | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const [d, me] = await Promise.all([api.get(`${FM}/market-days`), api.get("/users/me")]);
        setDays(d.data?.data ?? []);
        setIsOwner(me.data?.data?.role === "ADMIN");
      } catch (e) {
        setDays([]);
        setError(apiError(e, "Could not load the market days. Refresh the page."));
      }
    })();
  }, []);

  const open = (days ?? []).filter((d) => d.status !== "CLOSED").sort((a, b) => a.marketDate.localeCompare(b.marketDate));
  const closed = (days ?? []).filter((d) => d.status === "CLOSED");

  return (
    <div className="bh-read">
      <PageHeader
        title="Farmers Market"
        subtitle="Each market day goes: plan, pre-orders, check & share, load cars, sell, close day."
        actions={isOwner && !planning && <Button onClick={() => setPlanning(true)}>Plan a market day</Button>}
      />
      {error && <div className="mb-4"><Banner tone="error">{error}</Banner></div>}
      {planning && <PlanForm onCancel={() => setPlanning(false)} />}

      <Section title="Coming up">
        {days === null ? (
          <p className="text-base text-grey-600">Loading market days…</p>
        ) : open.length ? (
          <DayList days={open} />
        ) : (
          <EmptyState
            title="No market day planned"
            description={isOwner ? "Choose the date and pickup points; pre-orders and stock come after." : "Ask the Owner to plan the next one."}
          />
        )}
      </Section>
      {closed.length > 0 && (
        <Section title="Closed" description="Open one to see its day report.">
          <DayList days={closed} />
        </Section>
      )}
    </div>
  );
}

function DayList({ days }: { days: DayRow[] }) {
  return (
    <ul className="grid gap-3 lg:grid-cols-2" data-testid="market-days">
      {days.map((d) => (
        <li key={d.id}>
          <Link href={`/market-events/${d.id}`} className="block rounded-[22px] border border-line bg-white p-4 hover:border-leaf-700">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <b className="font-display text-xl text-ink">{dayName(d.marketDate)}</b>
              <StatusPill tone={DAY_STATUS[d.status].tone}>{DAY_STATUS[d.status].label}</StatusPill>
            </span>
            <span className="mt-1 block text-base text-ink">{d.venue}</span>
            <span className="mt-1 block text-base text-grey-600">
              {[plural(Math.max(1, d._count.routes), "car"), plural(d.pickupPoints.length, "pickup point"), d.status !== "CLOSED" && plural(d._count.orders, "open pre-order")].filter(Boolean).join(" · ")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PlanForm({ onCancel }: { onCancel: () => void }) {
  const router = useRouter();
  const [date, setDate] = useState("");
  const [points, setPoints] = useState<PointDraft[]>([{ name: "", pickupTime: "", car: 1 }]);
  const [cars, setCars] = useState(1);
  const [names, setNames] = useState<{ name: string; pickupTime: string | null }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get(`${FM}/pickup-point-names`).then((r) => setNames(r.data?.data ?? [])).catch(() => {});
  }, []);

  const change = (i: number, patch: Partial<PointDraft>) => setPoints(points.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  async function save(e: FormEvent) {
    e.preventDefault();
    const used = points.filter((p) => p.name.trim());
    if (!date) return setError("Choose the date of the market.");
    if (!used.length) return setError("Write at least one pickup point, for example Aundh.");
    setBusy(true);
    setError("");
    try {
      const r = await api.post(`${FM}/market-days`, {
        marketDate: date,
        pickupPoints: used.map((p) => ({ name: p.name.trim(), car: `Car ${p.car}`, ...(p.pickupTime.trim() ? { pickupTime: p.pickupTime.trim() } : {}) })),
      });
      router.push(`/market-events/${r.data.data.id}`);
    } catch (err) {
      setError(apiError(err));
      setBusy(false);
    }
  }

  return (
    <Card className="mb-6">
      <form onSubmit={(e) => void save(e)} data-testid="plan-day">
        <h2 className="font-display text-xl font-bold">Plan a market day</h2>
        <div className="mt-3 max-w-xs">
          <DateField label="Market date" value={date} min={today()} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-base font-semibold">How many cars?</span>
          <SegmentedControl
            label="Number of cars"
            value={String(cars)}
            options={["1", "2", "3"].map((v) => ({ value: v, label: v }))}
            onChange={(v) => {
              setCars(Number(v));
              setPoints(points.map((p) => ({ ...p, car: Math.min(p.car, Number(v)) })));
            }}
          />
        </div>
        <h3 className="mt-4 text-base font-semibold">Pickup points</h3>
        <datalist id="pickup-names">{names.map((n) => <option key={n.name} value={n.name} />)}</datalist>
        <ul className="mt-2 space-y-3">
          {points.map((p, i) => (
            <li key={i} className="grid gap-3 rounded-[16px] bg-paper p-3 sm:grid-cols-[1fr_170px_auto] sm:items-end">
              <TextField
                label={`Pickup point ${i + 1}`}
                list="pickup-names"
                placeholder="e.g. Aundh"
                maxLength={80}
                value={p.name}
                autoComplete="off"
                onChange={(e) => {
                  const known = names.find((n) => n.name.toLowerCase() === e.target.value.toLowerCase());
                  change(i, { name: e.target.value, ...(known?.pickupTime && !p.pickupTime ? { pickupTime: known.pickupTime } : {}) });
                }}
              />
              <TextField label="Time (optional)" placeholder="e.g. 8:00 am" maxLength={40} value={p.pickupTime} onChange={(e) => change(i, { pickupTime: e.target.value })} />
              {cars > 1 && (
                <SegmentedControl
                  label={`Car for pickup point ${i + 1}`}
                  value={String(p.car)}
                  options={Array.from({ length: cars }, (_, c) => ({ value: String(c + 1), label: `Car ${c + 1}` }))}
                  onChange={(v) => change(i, { car: Number(v) })}
                />
              )}
            </li>
          ))}
        </ul>
        <Button variant="quiet" className="mt-3" onClick={() => setPoints([...points, { name: "", pickupTime: "", car: points.at(-1)?.car ?? 1 }])}>
          + Another pickup point
        </Button>
        {error && <div className="mt-3"><Banner tone="error">{error}</Banner></div>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="submit" size="lg" loading={busy}>Save market day</Button>
          <Button variant="quiet" size="lg" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}
