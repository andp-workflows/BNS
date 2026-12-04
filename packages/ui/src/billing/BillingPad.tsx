"use client";

import { ArrowLeft, Banknote, Check, Clock, CreditCard, Lock, QrCode, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Icon } from "../brand";
import { cx, rupees } from "../cx";
import { Banner } from "../display";
import { FieldError, MoneyField, TextField } from "../inputs";

/**
 * TASK-15 WP-15D: the one 3-tap market billing UI (OPS market day and, later,
 * the shop's salesperson view). Presentational; data goes through the adapter.
 * Tiles are the market day's stock lines (product + batch): two batches of one
 * product are two tiles, nothing is auto-picked.
 */
export interface StallLine {
  productId: string;
  batchId: string;
  name: string;
  size: string;
  batchNumber: string;
  category: string;
  /** Unit price shown to the seller; the server prices the sale itself. */
  price: number;
  remaining: number;
}

export type WalkInPayment =
  | { status: "PAID"; mode: "CASH" | "UPI" | "HDFC" }
  | { status: "PENDING"; pendingAmount?: number };

export interface WalkInPayload {
  lines: { productId: string; batchId: string; quantity: number }[];
  payment: WalkInPayment;
  customerName?: string;
  customerPhone?: string;
}

export interface BillingAdapter {
  loadStockLines(marketDayId: string): Promise<StallLine[]>;
  submitWalkIn(marketDayId: string, payload: WalkInPayload): Promise<void>;
  /** Gateway UPI QR (shop only). Without it, UPI is a manual confirm. */
  createUpiQr?(amount: number): Promise<{ id: string; qrSvg: string }>;
  pollUpiQr?(id: string): Promise<"PENDING" | "PAID" | "EXPIRED">;
  cancelUpiQr?(id: string): Promise<void>;
  /** Turns a thrown error into words for the seller. */
  errorText?(err: unknown): string;
}

type Screen = "sell" | "pay" | "upi" | "later" | "done";
const key = (l: { productId: string; batchId: string }) => `${l.productId}|${l.batchId}`;
const modeWord = { CASH: "Cash", UPI: "UPI", HDFC: "Card (HDFC)" } as const;

export function BillingPad({
  adapter,
  marketDayId,
  marketName,
  marketDate,
  sellerName,
  onSaved,
}: {
  adapter: BillingAdapter;
  marketDayId: string;
  marketName: string;
  marketDate?: string;
  sellerName?: string;
  onSaved?: () => void;
}) {
  const [lines, setLines] = useState<StallLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [bill, setBill] = useState<Record<string, number>>({});
  const [cat, setCat] = useState("All");
  const [screen, setScreen] = useState<Screen>("sell");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState<{ total: number; mode: string } | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [dueAmount, setDueAmount] = useState("");

  const words = useCallback((e: unknown) => (adapter.errorText ? adapter.errorText(e) : "Could not save the sale."), [adapter]);

  const refresh = useCallback(async () => {
    try {
      setLines(await adapter.loadStockLines(marketDayId));
    } catch (e) {
      setError(words(e));
    } finally {
      setLoading(false);
    }
  }, [adapter, marketDayId, words]);

  useEffect(() => {
    async function run() {
      await refresh();
    }
    void run();
  }, [refresh]);

  const cats = useMemo(() => ["All", ...[...new Set(lines.map((l) => l.category || "Other"))].sort()], [lines]);
  const tiles = lines.filter((l) => cat === "All" || (l.category || "Other") === cat);
  const billLines = lines.filter((l) => bill[key(l)]).map((l) => ({ ...l, qty: bill[key(l)], amount: bill[key(l)] * l.price }));
  const total = Number(billLines.reduce((s, l) => s + l.amount, 0).toFixed(2));
  const count = billLines.reduce((s, l) => s + l.qty, 0);
  const itemsLabel = count === 0 ? "No items yet" : `${count} ${count === 1 ? "item" : "items"}`;

  const add = (l: StallLine) => {
    const q = bill[key(l)] ?? 0;
    if (q >= l.remaining) return;
    setError("");
    setBill({ ...bill, [key(l)]: q + 1 });
    if (screen === "done") setScreen("sell");
  };
  const removeOne = (k: string) => {
    const n = { ...bill };
    if ((n[k] ?? 0) > 1) n[k] -= 1;
    else delete n[k];
    setBill(n);
    if (!Object.keys(n).length && screen !== "sell") setScreen("sell");
  };
  const clear = () => {
    setBill({});
    setScreen("sell");
    setError("");
  };

  async function save(payment: WalkInPayment, label: string) {
    setBusy(true);
    setError("");
    try {
      await adapter.submitWalkIn(marketDayId, {
        lines: billLines.map((l) => ({ productId: l.productId, batchId: l.batchId, quantity: l.qty })),
        payment,
        ...(name.trim() ? { customerName: name.trim() } : {}),
        ...(phone.trim() ? { customerPhone: phone.trim() } : {}),
      });
      setLast({ total, mode: label });
      setBill({});
      setName("");
      setPhone("");
      setDueAmount("");
      setScreen("done");
      await refresh();
      onSaved?.();
    } catch (e) {
      setError(words(e));
    } finally {
      setBusy(false);
    }
  }

  const steps = ["1 · Tap items", "2 · Charge", "3 · Pay"];
  const stepOn = screen === "sell" ? 0 : screen === "done" ? 3 : screen === "pay" ? 1 : 2;

  const panelSell = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-4 pb-1 pt-4">
        <b className="text-lg">Current sale</b>
        <button type="button" onClick={clear} className="min-h-11 px-2 text-sm font-bold text-sand-700">Clear</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4">
        {count === 0 && <p className="my-7 text-center text-[15px] text-grey-600">Tap products to start a sale.</p>}
        {billLines.map((l) => (
          <div key={key(l)} className="flex items-center gap-2.5 border-b border-sand-100 py-2.5">
            <button type="button" onClick={() => removeOne(key(l))} aria-label={`Remove one ${l.name} ${l.size}`} className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-white text-lg">−</button>
            <span className="flex-1 text-sm"><b>{l.qty} ×</b> {l.name} {l.size} <span className="text-grey-600">· {l.batchNumber}</span></span>
            <b className="text-[15px] tabular-nums">{rupees(l.amount, 0)}</b>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 border-t border-line px-4 pb-4 pt-3.5">
        <div className="flex items-baseline justify-between">
          <span className="text-[15px] text-grey-600">{itemsLabel}</span>
          <span className="font-display text-4xl font-extrabold tabular-nums">{rupees(total, 0)}</span>
        </div>
        <button type="button" onClick={() => count && setScreen("pay")} disabled={!count} className={cx("bh-press h-16 rounded-[18px] text-[19px] font-extrabold text-ink", count ? "bg-sand-500" : "bg-line")}>
          Charge {rupees(total, 0)}
        </button>
      </div>
    </div>
  );

  const summary = (
    <div className="bh-grain flex flex-col gap-1.5 rounded-[22px] bg-sand-100 p-4">
      <span className="text-[13px] font-bold text-sand-700">{itemsLabel}</span>
      <span data-testid="bill-total" className="font-display text-5xl font-extrabold leading-none tracking-[-0.03em] tabular-nums">{rupees(total, 0)}</span>
      {billLines.map((l) => (
        <div key={key(l)} className="flex justify-between text-sm">
          <span>{l.qty} × {l.name} {l.size}</span>
          <span className="tabular-nums">{rupees(l.amount, 0)}</span>
        </div>
      ))}
    </div>
  );

  const panelPay = (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
      <button type="button" onClick={() => setScreen("sell")} className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full border border-line bg-white px-3.5 text-sm font-bold">
        <Icon icon={ArrowLeft} size={16} /> Edit items
      </button>
      {summary}
      <b className="text-sm">How is the customer paying?</b>
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" disabled={busy} onClick={() => void save({ status: "PAID", mode: "CASH" }, modeWord.CASH)} className="bh-press flex h-24 flex-col items-center justify-center gap-1.5 rounded-[20px] bg-leaf-700 text-[17px] font-extrabold text-white disabled:opacity-60">
          <Icon icon={Banknote} size={26} /> Cash
        </button>
        <button type="button" disabled={busy} onClick={() => setScreen("upi")} className="bh-press flex h-24 flex-col items-center justify-center gap-1.5 rounded-[20px] bg-sand-500 text-[17px] font-extrabold text-ink disabled:opacity-60">
          <Icon icon={QrCode} size={26} /> {adapter.createUpiQr ? "UPI QR" : "UPI"}
        </button>
        <button type="button" disabled={busy} onClick={() => void save({ status: "PAID", mode: "HDFC" }, modeWord.HDFC)} className="bh-press flex h-[72px] items-center justify-center gap-2 rounded-[20px] border border-line bg-white text-[15px] font-bold text-ink disabled:opacity-60">
          <Icon icon={CreditCard} size={20} /> Card (HDFC machine)
        </button>
        <button type="button" disabled={busy} onClick={() => setScreen("later")} className="bh-press flex h-[72px] items-center justify-center gap-2 rounded-[20px] border border-line bg-white text-[15px] font-bold text-sand-700 disabled:opacity-60">
          <Icon icon={Clock} size={20} /> Pay later
        </button>
      </div>
    </div>
  );

  // OPS: UPI is a manual confirm (staff check the customer's payment). A gateway QR is shop-only.
  const panelUpi = (
    <div className="flex flex-1 flex-col items-center gap-3 overflow-y-auto p-4 text-center">
      <button type="button" onClick={() => setScreen("pay")} className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full border border-line bg-white px-3.5 text-sm font-bold">
        <Icon icon={ArrowLeft} size={16} /> Back
      </button>
      <span className="text-sm font-bold text-grey-600">Ask the customer to pay by UPI</span>
      <span className="font-display text-5xl font-extrabold tabular-nums">{rupees(total, 0)}</span>
      <p className="max-w-xs text-sm text-grey-600">Check the payment on the shop&apos;s UPI app, then confirm.</p>
      <button type="button" disabled={busy} onClick={() => void save({ status: "PAID", mode: "UPI" }, modeWord.UPI)} className="bh-press h-14 w-full max-w-sm rounded-[16px] bg-leaf-700 text-base font-extrabold text-white disabled:opacity-60">
        Payment received
      </button>
      <button type="button" disabled={busy} onClick={() => void save({ status: "PAID", mode: "CASH" }, modeWord.CASH)} className="h-12 w-full max-w-sm rounded-[16px] border border-line bg-white text-sm font-bold">
        Customer paid cash instead
      </button>
    </div>
  );

  const panelLater = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // Same rule as the old walk-in panel: an amount due is optional; empty = the full amount (server default).
        const due = Number(dueAmount);
        void save(dueAmount.trim() && due > 0 ? { status: "PENDING", pendingAmount: due } : { status: "PENDING" }, "Pay later");
      }}
      className="flex flex-1 flex-col gap-3 overflow-y-auto p-4"
    >
      <button type="button" onClick={() => setScreen("pay")} className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full border border-line bg-white px-3.5 text-sm font-bold">
        <Icon icon={ArrowLeft} size={16} /> Back
      </button>
      {summary}
      <p className="text-sm text-grey-600">Leave the amount empty to put the full amount in Dues. A phone number links the customer.</p>
      <TextField label="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
      <TextField label="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="off" />
      <MoneyField label="Amount due (optional)" value={dueAmount} onChange={(e) => setDueAmount(e.target.value)} min="0.01" placeholder={String(total)} />
      <button type="submit" disabled={busy} className="bh-press h-14 rounded-[16px] bg-sand-500 text-base font-extrabold text-ink disabled:opacity-60">
        Save as pay later
      </button>
    </form>
  );

  const panelDone = (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center" role="status">
      <span className="bh-leaf grid size-[104px] animate-[var(--animate-pop)] place-items-center rounded-full bg-leaf-500">
        <Icon icon={Check} size={54} strokeWidth={2.6} className="text-ink" />
      </span>
      <span className="font-display text-[34px] font-extrabold tracking-[-0.02em]">Sale saved</span>
      {last && <span className="text-base tabular-nums">{rupees(last.total, 0)} · {last.mode}</span>}
      <span className="max-w-xs text-[13px] text-grey-600">Stall stock is updated. Pending amounts show in Dues for the owner.</span>
      <button type="button" onClick={() => setScreen("sell")} className="bh-press mt-2.5 h-[60px] w-full max-w-sm rounded-[18px] bg-sand-500 text-lg font-extrabold text-ink">
        Next customer →
      </button>
    </div>
  );

  const panel = screen === "pay" ? panelPay : screen === "upi" ? panelUpi : screen === "later" ? panelLater : screen === "done" ? panelDone : panelSell;

  return (
    <section data-testid="billing-pad" aria-label="Market billing" className="@container overflow-hidden rounded-[22px] border border-line bg-paper">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2.5 bg-leaf-700 px-3.5 py-2.5 text-white">
        <div className="flex min-w-0 flex-[1_1_260px] items-center gap-2.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-sand-500 text-[15px] font-extrabold text-ink">
            {(sellerName ?? "?").split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase()}
          </span>
          <div className="flex min-w-0 flex-col leading-tight">
            <b className="truncate text-[15px]">{marketName}</b>
            <span className="text-xs text-leaf-200">{[marketDate, sellerName].filter(Boolean).join(" · ")}</span>
          </div>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-leaf-200 px-2.5 py-1.5 text-xs font-extrabold text-leaf-700">
            <Icon icon={Lock} size={14} strokeWidth={2.4} /> Locked
          </span>
        </div>
        <ol className="flex max-w-[520px] flex-[1_1_300px] gap-1.5" aria-label="Steps">
          {steps.map((s, i) => (
            <li key={s} aria-current={i === stepOn ? "step" : undefined} className={cx("flex h-[30px] flex-1 items-center justify-center rounded-full text-xs font-extrabold", i < stepOn ? "bg-leaf-200 text-leaf-700" : i === stepOn ? "bg-sand-500 text-ink" : "bg-white/15 text-white")}>
              {s}
            </li>
          ))}
        </ol>
      </header>

      {error && <div className="px-3 pt-3"><FieldError>{error}</FieldError></div>}

      <div className="flex min-h-[520px] flex-col @[601px]:flex-row">
        <div className={cx("flex min-w-0 flex-1 flex-col", screen !== "sell" && "hidden @[601px]:flex")}>
          <div className="flex gap-2 overflow-x-auto px-3 pb-1 pt-3" role="radiogroup" aria-label="Category">
            {cats.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={c === cat} onClick={() => setCat(c)} className={cx("h-11 shrink-0 rounded-full px-4 text-sm font-bold", c === cat ? "bg-leaf-700 text-white" : "border border-line bg-white text-ink")}>
                {c}
              </button>
            ))}
          </div>
          {loading ? (
            <p className="p-4 text-sm text-grey-600">Loading stall stock…</p>
          ) : lines.length === 0 ? (
            <div className="p-3"><Banner tone="info">No stock has been sent to this market yet.</Banner></div>
          ) : (
            <div className="grid flex-1 content-start grid-cols-3 gap-2 overflow-y-auto px-3 pb-3.5 pt-2 @[601px]:grid-cols-[repeat(auto-fill,minmax(140px,1fr))] @[1025px]:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] @[601px]:gap-2.5">
              {tiles.map((t, i) => {
                const q = bill[key(t)] ?? 0;
                const left = t.remaining - q;
                return (
                  <button
                    key={key(t)}
                    type="button"
                    onClick={() => add(t)}
                    disabled={left <= 0}
                    data-testid={`tile-${t.batchNumber}`}
                    className={cx(
                      "bh-press relative flex h-[118px] flex-col justify-between rounded-[18px] p-3 text-left disabled:opacity-60",
                      q ? "border-2 border-leaf-700 bg-leaf-100" : cx("border border-line bg-white", ["bh-leaf", "bh-grain", "bh-tri"][i % 3]),
                    )}
                  >
                    <span className="flex flex-col gap-0.5">
                      <span className="text-sm font-extrabold leading-tight text-ink">{t.name}</span>
                      <span className="text-[11px] font-bold text-leaf-700">{t.batchNumber}</span>
                    </span>
                    <span className="flex flex-col">
                      <b className="text-[17px] tabular-nums text-ink">{rupees(t.price, 0)}</b>
                      <span className="text-xs text-grey-600">{t.size} · {left <= 0 ? "none left" : `${left} at stall`}</span>
                    </span>
                    {q > 0 && (
                      <span className="absolute -right-1.5 -top-1.5 grid h-7 min-w-7 animate-[var(--animate-pop)] place-items-center rounded-full border-2 border-white bg-leaf-700 px-1.5 text-sm font-extrabold text-white">{q}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {screen === "sell" && (
            <div className="bh-safe-bottom flex items-center gap-2.5 border-t border-line bg-white px-3.5 pt-3 @[601px]:hidden">
              <button type="button" onClick={clear} aria-label="Clear sale" className="grid h-14 w-[52px] shrink-0 place-items-center rounded-[16px] border border-line bg-white text-grey-600">
                <Icon icon={Trash2} />
              </button>
              <button type="button" onClick={() => count && setScreen("pay")} disabled={!count} className={cx("bh-press flex h-14 flex-1 items-center justify-between rounded-[16px] px-4 text-[17px] font-extrabold text-ink", count ? "bg-sand-500" : "bg-line")}>
                <span>{itemsLabel}</span>
                <span className="tabular-nums">Charge {rupees(total, 0)}</span>
              </button>
            </div>
          )}
        </div>
        <aside aria-label="Current sale" className={cx("flex flex-col bg-paper @[601px]:w-[340px] @[601px]:shrink-0 @[601px]:border-l @[601px]:border-line @[601px]:bg-white @[1025px]:w-[400px]", screen === "sell" && "hidden @[601px]:flex")}>
          {panel}
        </aside>
      </div>
    </section>
  );
}
