"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Banner, Button, cx, PageHeader, StatusPill } from "@bhini/ui";

import api from "@/lib/api";
import { apiError, type Board, DAY_STATUS, dayName, dayUrl, plural, readStop, saveStop, type Stop } from "@/lib/market";

import { CheckStep } from "./check-step";
import { CloseStep } from "./close-step";
import { LoadStep } from "./load-step";
import { PlanStep } from "./plan-step";
import { PreOrdersStep } from "./pre-orders-step";
import { SellStep } from "./sell-step";
import { StopPicker } from "./stop-picker";

const STEPS = [
  ["plan", "Plan"],
  ["pre-orders", "Pre-orders"],
  ["check", "Check & share"],
  ["load", "Load cars"],
  ["sell", "Sell"],
  ["close", "Close day"],
] as const;
export type StepId = (typeof STEPS)[number][0];

export interface StepProps {
  board: Board;
  isOwner: boolean;
  sellerName: string;
  stop: Stop | null;
  /** Reload the day; the message shows at the top. */
  done: (message?: string) => Promise<void>;
  go: (step: StepId) => void;
  chooseStop: (stop: Stop | null) => void;
}

const todayIst = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

/** Where this day stands: the step to open when nobody asked for one. */
function currentStep(b: Board, isOwner: boolean): StepId {
  if (b.day.status === "CLOSED") return "close";
  if (b.day.status === "LOCKED") return b.routes.every((r) => r.closedAt) ? "close" : "sell";
  if (!isOwner || b.day.marketDate.slice(0, 10) <= todayIst()) return "load";
  if (!b.products.some((p) => p.listed)) return "plan";
  return b.counts.open ? "check" : "pre-orders";
}

/** One line: what is done and what is next. */
function progress(b: Board, step: StepId): string {
  const c = b.counts;
  const orders = [plural(c.open, "pre-order"), c.noPickupPoint && `${c.noPickupPoint} ${c.noPickupPoint === 1 ? "needs" : "need"} a pickup point`].filter(Boolean).join(", ");
  const listed = b.products.filter((p) => p.listed).length;
  const toLoad = b.routes.filter((r) => r.toLoad > 0);
  const left = b.routes.filter((r) => !r.closedAt);
  switch (step) {
    case "plan":
      return `${plural(b.pickupPoints.length, "pickup point")}, ${plural(b.routes.length, "car")}, ${listed ? plural(listed, "product") : "no products yet"}.`;
    case "pre-orders":
    case "check":
      return c.preOrders ? `${orders}.` : "No pre-orders yet.";
    case "load":
      return toLoad.length ? `${toLoad.map((r) => `${r.name} needs ${plural(r.toLoad, "item")} for its pre-orders`).join(". ")}.` : "The cars have everything for their pre-orders.";
    case "sell":
      return b.day.status === "DRAFT" ? "Selling starts when you tap Start market." : `${c.handedOver} of ${plural(c.preOrders, "pre-order")} handed over.`;
    case "close":
      return b.day.status === "CLOSED" ? "Closed. The day report is below." : b.day.status === "DRAFT" ? "This market hasn’t started yet." : left.length ? `Still open: ${left.map((r) => r.name).join(", ")}.` : "Every car is closed. Close the whole day.";
  }
}

function MarketDay() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const query = useSearchParams();
  const [board, setBoard] = useState<Board | null>(null);
  const [me, setMe] = useState<{ isOwner: boolean; name: string } | null>(null);
  const [stop, setStop] = useState<Stop | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const nav = useRef<HTMLOListElement>(null);
  // The step the page opened on: finishing something never moves you to another step by itself.
  const [landed, setLanded] = useState<StepId | null>(null);

  const load = useCallback(async () => {
    const r = await api.get(`${dayUrl(id)}/board`);
    const b = r.data.data as Board;
    setBoard(b);
    const saved = readStop(id);
    const known = saved && b.pickupPoints.some((p) => p.id === saved.pickupPointId && p.routeId === saved.routeId);
    // Only one place it can be: nothing to choose.
    const only = b.pickupPoints.length === 1 ? { routeId: b.pickupPoints[0].routeId, pickupPointId: b.pickupPoints[0].id } : null;
    setStop(known ? saved : only);
    return b;
  }, [id]);

  useEffect(() => {
    void (async () => {
      try {
        const u = await api.get("/users/me");
        const isOwner = u.data?.data?.role === "ADMIN";
        setMe({ isOwner, name: u.data?.data?.fullName ?? "" });
        setLanded(currentStep(await load(), isOwner));
      } catch (e) {
        setError(apiError(e, "Could not open this market day. Refresh the page."));
      }
    })();
  }, [load]);

  const asked = query.get("step") as StepId | null;
  const steps = STEPS.filter((_, i) => me?.isOwner || i >= 3);
  const auto = board && me ? currentStep(board, me.isOwner) : "plan";
  const step = steps.some(([s]) => s === asked) ? asked! : (landed ?? auto);

  useEffect(() => {
    nav.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [step, board]);

  if (!board || !me)
    return error ? (
      <Banner tone="error" action={<Link href="/market-events" className="inline-flex min-h-11 items-center font-semibold underline">All market days</Link>}>{error}</Banner>
    ) : (
      <p className="text-base text-grey-600">Loading the market day…</p>
    );

  const go = (s: StepId) => {
    setMessage("");
    setError("");
    router.push(`/market-events/${id}?step=${s}`, { scroll: true });
  };
  const chooseStop = (s: Stop | null) => {
    saveStop(id, s);
    setStop(s);
  };
  const done = async (m = "") => {
    setMessage(m);
    setError("");
    try {
      await load();
    } catch (e) {
      setError(apiError(e, "Saved, but the page could not refresh. Reload it."));
    }
  };
  async function reopen() {
    try {
      await api.patch(`${dayUrl(id)}/status`, { status: "DRAFT" });
      await done("Back to planning. Selling is off until you tap Start market.");
    } catch (e) {
      setError(apiError(e));
    }
  }

  const props: StepProps = { board, isOwner: me.isOwner, sellerName: me.name, stop, done, go, chooseStop };
  const at = STEPS.findIndex(([s]) => s === auto);
  const needsStop = board.day.status !== "CLOSED" && (step === "sell" ? board.day.status === "LOCKED" : !me.isOwner && (step === "load" || board.day.status === "LOCKED"));
  const car = board.routes.find((r) => r.id === stop?.routeId);
  const point = board.pickupPoints.find((p) => p.id === stop?.pickupPointId);

  return (
    <div className="bh-read" data-testid="market-day">
      <PageHeader
        breadcrumb={<Link href="/market-events" className="inline-flex min-h-11 items-center underline">All market days</Link>}
        title={`${dayName(board.day.marketDate)} market`}
        subtitle={board.day.name}
        actions={
          <>
            <StatusPill tone={DAY_STATUS[board.day.status].tone}>{DAY_STATUS[board.day.status].label}</StatusPill>
            {me.isOwner && board.day.status === "LOCKED" && step === "sell" && board.counts.handedOver === 0 && board.routes.every((r) => !r.closedAt) && (
              <Button variant="quiet" onClick={() => void reopen()}>Back to planning</Button>
            )}
          </>
        }
      />
      <nav aria-label="Steps of the market day">
        <ol ref={nav} data-testid="market-steps" className="flex gap-2 overflow-x-auto pb-1">
          {steps.map(([s, label], i) => {
            const n = STEPS.findIndex(([x]) => x === s);
            const on = s === step;
            const past = board.day.status === "CLOSED" || n < at;
            return (
              <li key={s} className="shrink-0 grow">
                <button
                  type="button"
                  aria-current={on ? "step" : undefined}
                  onClick={() => go(s)}
                  className={cx("flex min-h-12 w-full items-center justify-center gap-2 rounded-full border px-4 text-base font-semibold", on ? "border-leaf-700 bg-leaf-700 text-white" : past ? "border-leaf-200 bg-leaf-100 text-leaf-700" : "border-line bg-white text-ink")}
                >
                  <span aria-hidden="true">{past && !on ? "✓" : i + 1}</span> {label}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      <p data-testid="step-progress" className="my-4 text-base text-ink">{progress(board, step)}</p>
      {message && <div className="mb-4"><Banner tone="success">{message}</Banner></div>}
      {error && <div className="mb-4"><Banner tone="error">{error}</Banner></div>}

      {needsStop && !(car && point) ? (
        <StopPicker board={board} onChoose={chooseStop} />
      ) : (
        <>
          {needsStop && car && point && board.pickupPoints.length > 1 && (
            <div data-testid="my-stop" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-leaf-100 px-4 py-2">
              <span className="text-base font-semibold">You are at {point.name}, {car.name}</span>
              <Button variant="quiet" onClick={() => chooseStop(null)}>Change</Button>
            </div>
          )}
          {step === "plan" && <PlanStep {...props} />}
          {step === "pre-orders" && <PreOrdersStep {...props} />}
          {step === "check" && <CheckStep {...props} />}
          {step === "load" && <LoadStep {...props} />}
          {step === "sell" && <SellStep key={stop?.pickupPointId} {...props} />}
          {step === "close" && <CloseStep {...props} />}
        </>
      )}
    </div>
  );
}

export default function MarketDayPage() {
  return (
    <Suspense fallback={<p className="text-base text-grey-600">Loading the market day…</p>}>
      <MarketDay />
    </Suspense>
  );
}
