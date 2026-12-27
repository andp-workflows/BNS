"use client";

import ExportButtons from "@/components/export-buttons";
import Link from "next/link";
import { useEffect, useState } from "react";
import api from "@/lib/api";
import { DAY_STATUS } from "@/lib/market";
import { AlertTriangle, Clock } from "lucide-react";
import { StackTable, StatusPill as Pill, Icon, dmy } from "@bhini/ui";

/**
 * TASK-11 D1 (BRD 10.1): Owner dashboard, built only from existing endpoints:
 * /payments/dues, /batches, /farmer-market/market-days (+ stock-lines),
 * /audit-logs (closed-with-unaccounted), /dispatches. Staff see operational
 * cards only — no ₹ figures.
 */

type Batch = { id: string; currentQuantity: number | string; expiryDate?: string | null };
type MarketDay = { id: string; marketDate: string; venue: string; status: "DRAFT" | "LOCKED" | "CLOSED" };
type Dispatch = { id: string; status: string };
type DueRow = { type: string; due: number; marketDayId?: string };
type Dues = { rows: DueRow[]; customerTotals: { customerId: string | null; customerName: string | null; due: number }[]; totalDue: number };
type Line = { sent: number; sold: number; returned: number; gift: number; sample: number; damage: number; unaccounted: boolean };
type StaffOrder = { id: string; status: string; orderType: string; createdAt: string };
type AuditItem = { entityId: string; action: string; after: { status?: string; unaccounted?: unknown } | null };

const DISPATCH_STATUSES = ["PENDING", "READY", "DISPATCHED", "DELIVERED"] as const;
const DAY = 864e5;
const rupees = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dayLabel = (d: MarketDay) =>
  `${dmy(d.marketDate)} · ${d.venue}`;
const list = <T,>(r: { data?: { data?: unknown } }): T[] => (Array.isArray(r.data?.data) ? (r.data!.data as T[]) : []);

/** Same rule as the Stock page: expired before now; expiring within 30 days. */
/** TASK-13 WP-C: IST calendar day (the business's day) and the month so far. */
const TODAY = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
const MONTH_START = `${TODAY.slice(0, 8)}01`;
interface WorkRow {
  key: string;
  label: string;
  counts: Record<string, number>;
  total: number;
  unitsPacked: number;
  orderUnits?: number;
}

function expiryCounts(batches: Batch[], now: number) {
  const t = (b: Batch) => (b.expiryDate ? new Date(b.expiryDate).getTime() : Number.POSITIVE_INFINITY);
  return {
    expired: batches.filter((b) => t(b) < now).length,
    soon: batches.filter((b) => t(b) >= now && t(b) <= now + 30 * DAY).length,
    total: batches.reduce((s, b) => s + Number(b.currentQuantity || 0), 0),
  };
}

function Card({ title, children, testId }: { title: string; children: React.ReactNode; testId?: string }) {
  return (
    <section data-testid={testId} className="rounded-xl border border-line bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Market-day status in the words of the Farmers Market screen. */
function StatusPill({ status }: { status: MarketDay["status"] }) {
  const s = DAY_STATUS[status];
  return <Pill tone={s.tone} size="sm">{s.label}</Pill>;
}

export default function DashboardPage() {
  const [role, setRole] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const [batches, setBatches] = useState<Batch[]>([]);
  const [days, setDays] = useState<MarketDay[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [dues, setDues] = useState<Dues | null>(null);
  const [closedUnaccounted, setClosedUnaccounted] = useState<Set<string>>(new Set());
  const [latest, setLatest] = useState<{ day: MarketDay; lines: Line[]; pending: number } | null>(null);
  const [error, setError] = useState("");
  // TASK-13 WP-C: today's activity, work summary this month, extra carried.
  const [todayWork, setTodayWork] = useState<WorkRow[]>([]);
  const [monthWork, setMonthWork] = useState<WorkRow[]>([]);
  const [extraCarried, setExtraCarried] = useState<number | null>(null);
  const [downloadMsg, setDownloadMsg] = useState("");
  const [staffWork, setStaffWork] = useState<{ orders: StaffOrder[]; packed: Set<string> }>({ orders: [], packed: new Set() });
  const [myName, setMyName] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const me = await api.get("/users/me");
        const r = me.data?.data?.role ?? "";
        const [b, d, x] = await Promise.all([api.get("/batches"), api.get("/farmer-market/market-days"), api.get("/dispatches")]);
        const marketDays = list<MarketDay>(d).sort((p, q) => new Date(p.marketDate).getTime() - new Date(q.marketDate).getTime());
        setBatches(list<Batch>(b));
        setDays(marketDays);
        setDispatches(list<Dispatch>(x));
        if (r !== "ADMIN") {
          // Staff dashboard: work to do from endpoints Staff may read (no ₹ figures).
          const [o, k] = await Promise.all([api.get("/orders"), api.get("/packagings")]);
          setStaffWork({ orders: list<StaffOrder>(o), packed: new Set(list<{ orderId: string; status: string }>(k).filter((p) => p.status === "PACKED").map((p) => p.orderId)) });
          setMyName(me.data?.data?.fullName ?? "");
          setRole(r);
          return;
        }
        setRole(r);

        const [duesRes, audit, workToday, workMonth] = await Promise.all([
          api.get("/payments/dues"),
          api.get("/audit-logs", { params: { entityType: "MarketDay", pageSize: 200 } }),
          api.get("/reports/incentive-summary", { params: { groupBy: "employee", from: TODAY, to: TODAY } }),
          api.get("/reports/incentive-summary", { params: { groupBy: "employee", from: MONTH_START, to: TODAY } }),
        ]);
        setTodayWork(workToday.data?.data?.rows ?? []);
        setMonthWork(workMonth.data?.data?.rows ?? []);
        setDues(duesRes.data?.data ?? null);
        const items: AuditItem[] = audit.data?.data?.items ?? [];
        setClosedUnaccounted(
          new Set(items.filter((i) => i.action === "market-day.status" && i.after?.status === "CLOSED" && i.after?.unaccounted).map((i) => i.entityId)),
        );
        const lastClosed = [...marketDays].reverse().find((m) => m.status === "CLOSED");
        if (lastClosed) {
          const [lines, pending, totals] = await Promise.all([
            api.get(`/farmer-market/market-days/${lastClosed.id}/stock-lines`),
            api.get("/payments/dues", { params: { marketDayId: lastClosed.id } }),
            api.get(`/farmer-market/market-days/${lastClosed.id}/product-totals`),
          ]);
          setExtraCarried(Number(totals.data?.data?.totals?.extra ?? 0));
          setLatest({ day: lastClosed, lines: list<Line>(lines), pending: Number(pending.data?.data?.totalDue ?? 0) });
        }
      } catch {
        setError("Could not load the dashboard. Refresh the page and try again.");
        setRole((current) => current ?? "");
      }
    }
    void load();
  }, []);

  const stock = expiryCounts(batches, now);
  const today = new Date(new Date(now).toDateString()).getTime();
  const past = days.filter((d) => new Date(d.marketDate).getTime() < today).slice(-3).reverse();
  const upcoming = days.filter((d) => new Date(d.marketDate).getTime() >= today).slice(0, 3);
  const dispatchCount = (s: string) => dispatches.filter((d) => d.status === s).length;
  const marketDues = new Map<string, number>();
  for (const row of dues?.rows ?? []) {
    if (row.type === "MARKET" && row.marketDayId) marketDues.set(row.marketDayId, (marketDues.get(row.marketDayId) ?? 0) + row.due);
  }
  const sum = (k: keyof Omit<Line, "unaccounted">) => (latest?.lines ?? []).reduce((s, l) => s + Number(l[k] || 0), 0);

  if (role === null) return <p className="text-sm text-grey-600">Loading dashboard…</p>;

  const stockCard = (
    <Card title="Stock" testId="stock-card">
      <p className="text-2xl font-bold text-ink">{stock.total.toLocaleString("en-IN")} <span className="text-sm font-normal text-grey-600">units in stock</span></p>
      <div className="mt-2 flex flex-wrap gap-2 text-sm">
        <Link href="/stock?expiry=expired" className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ink px-3 text-sm font-semibold text-white"><Icon icon={AlertTriangle} size={14} />Expired: <b data-testid="expired-count">{stock.expired}</b></Link>
        <Link href="/stock?expiry=soon" className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-sand-200 bg-sand-100 px-3 text-sm font-semibold text-sand-700"><Icon icon={Clock} size={14} />Expiring in 30 days: <b data-testid="soon-count">{stock.soon}</b></Link>
      </div>
    </Card>
  );
  const dispatchCard = (
    <Card title="Dispatch" testId="dispatch-card">
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        {DISPATCH_STATUSES.map((s) => (
          <div key={s} className="rounded-lg bg-paper p-2">
            <dt className="text-xs text-grey-600">{s.charAt(0) + s.slice(1).toLowerCase()}</dt>
            <dd className="text-lg font-semibold" data-testid={`dispatch-${s}`}>{dispatchCount(s)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );

  if (role !== "ADMIN") {
    // Staff (RBAC): only what Staff may open and do; no ₹ figures (D38).
    const next = upcoming[0];
    // Market dates are calendar days; compare with today in India (TODAY).
    const sellingNow = days.find((d) => d.status === "LOCKED" && d.marketDate.slice(0, 10) === TODAY);
    const toConfirm = staffWork.orders.filter((o) => o.status === "PENDING").length;
    const toPack = staffWork.orders.filter((o) => o.status === "CONFIRMED" && !staffWork.packed.has(o.id)).length;
    const todo = [
      { n: toConfirm, label: "New orders to confirm", href: "/orders", test: "todo-confirm" },
      { n: toPack, label: "Orders to pack", href: "/packaging", test: "todo-pack" },
      { n: dispatchCount("PENDING") + dispatchCount("READY"), label: "Ready to dispatch", href: "/dispatch", test: "pending-dispatch" },
    ];
    const shortcuts: [string, string][] = [
      ["/orders", "New order"],
      ["/market-events", "Farmers Market"],
      ["/packaging", "Packaging"],
      ["/dispatch", "Dispatch"],
      ["/stock", "Stock"],
      ["/stock-movements", "Stock movements"],
      ["/customers", "Customers"],
      ["/batches", "Batches"],
    ];
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <div>
          <p className="text-sm font-medium text-grey-600" data-testid="role-crumb">Staff</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Dashboard</h1>
          {myName && <p className="mt-2 text-sm text-grey-600">Hello {myName.split(" ")[0]}, here is today&apos;s work.</p>}
        </div>
        {error && <p role="alert" className="bh-error">{error}</p>}

        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Farmers market today" testId="next-market">
            {sellingNow ? (
              <>
                <p className="text-sm"><span className="font-medium">{dayLabel(sellingNow)}</span> <StatusPill status={sellingNow.status} /></p>
                <Link href={`/market-events/${sellingNow.id}`} className="mt-3 inline-flex min-h-11 items-center rounded-full bg-sand-500 px-4 text-sm font-semibold text-ink">Open today’s market →</Link>
              </>
            ) : next ? (
              <>
                <p className="text-sm text-grey-700">No market selling today. Next:</p>
                <p className="mt-1 text-sm"><Link href={`/market-events/${next.id}`} className="font-medium underline">{dayLabel(next)}</Link> <StatusPill status={next.status} /></p>
              </>
            ) : <p className="text-sm text-grey-600">No upcoming market day.</p>}
          </Card>
          <Card title="To do" testId="staff-todo">
            <ul className="space-y-2">
              {todo.map((t) => (
                <li key={t.test}>
                  <Link href={t.href} className="flex min-h-11 items-center justify-between rounded-lg bg-paper px-3 text-sm hover:bg-sand-100">
                    <span>{t.label}</span>
                    <b className="text-lg" data-testid={t.test}>{t.n}</b>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          {stockCard}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Market days" testId="market-days-card">
            <StackTable><table className="w-full text-left text-sm">
              <tbody className="divide-y divide-line">
                {upcoming.map((d) => (
                  <tr key={d.id}>
                    <td className="py-1.5 pr-3"><Link href={`/market-events/${d.id}`} className="underline">{dayLabel(d)}</Link></td>
                    <td className="py-1.5"><StatusPill status={d.status} /></td>
                  </tr>
                ))}
                {upcoming.length === 0 && <tr><td className="py-1.5 text-grey-600">No upcoming market day.</td></tr>}
              </tbody>
            </table></StackTable>
          </Card>
          {dispatchCard}
        </div>

        <Card title="Shortcuts" testId="staff-shortcuts">
          <div className="flex flex-wrap gap-2 text-sm">
            {shortcuts.map(([href, label]) => (
              <Link key={href + label} href={href} className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-ink hover:bg-paper">{label}</Link>
            ))}
          </div>
          <p className="mt-3 text-xs text-grey-600">Reports, activity, users and settings are for the Owner.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div>
        <p className="text-sm font-medium text-grey-600">Owner</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Dashboard</h1>
      </div>
      {error && <p role="alert" className="bh-error">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Pending dues" testId="dues-card">
          <p className="text-2xl font-bold text-sand-700" data-testid="dues-total">{rupees(dues?.totalDue ?? 0)}</p>
          <ol className="mt-2 space-y-1 text-sm">
            {(dues?.customerTotals ?? []).slice(0, 5).map((c) => (
              <li key={`${c.customerId}-${c.customerName}`} className="flex justify-between"><span>{c.customerName ?? "Walk-in"}</span><span className="font-medium">{rupees(c.due)}</span></li>
            ))}
          </ol>
          {marketDues.size > 0 && (
            <div className="mt-3 border-t border-line pt-2 text-xs text-grey-700">
              <p className="font-medium text-ink">By market</p>
              {[...marketDues.entries()].map(([id, v]) => {
                const d = days.find((m) => m.id === id);
                return <p key={id} className="flex justify-between"><span>{d ? dayLabel(d) : id.slice(0, 8)}</span><span>{rupees(v)}</span></p>;
              })}
            </div>
          )}
          <Link href="/payments" className="mt-2 inline-block text-xs underline">Dues →</Link>
        </Card>
        {stockCard}
        {dispatchCard}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Market days" testId="market-days-card">
          <StackTable><table className="w-full text-left text-sm">
            <tbody className="divide-y divide-line">
              {[...upcoming.map((d) => ({ d, when: "Next" })), ...past.map((d) => ({ d, when: "Last" }))].map(({ d, when }) => (
                <tr key={d.id}>
                  <td className="py-1.5 pr-3 text-xs text-grey-600">{when}</td>
                  <td className="py-1.5 pr-3"><Link href={`/market-events/${d.id}`} className="underline">{dayLabel(d)}</Link></td>
                  <td className="py-1.5"><StatusPill status={d.status} /></td>
                  <td className="py-1.5 text-xs">{closedUnaccounted.has(d.id) && <span className="rounded bg-sand-100 px-1.5 py-0.5 text-sand-700">closed with a difference</span>}</td>
                </tr>
              ))}
              {days.length === 0 && <tr><td className="py-2 text-grey-600">No market days.</td></tr>}
            </tbody>
          </table></StackTable>
        </Card>

        <Card title={latest ? `Latest closed market · ${dayLabel(latest.day)}` : "Latest closed market"} testId="latest-market">
          {latest ? (
            <>
              <dl className="grid grid-cols-3 gap-2 text-sm sm:grid-cols-6">
                {(["sent", "sold", "returned", "gift", "sample", "damage"] as const).map((k) => (
                  <div key={k} className="rounded-lg bg-paper p-2"><dt className="text-xs capitalize text-grey-600">{k}</dt><dd className="font-semibold" data-testid={`latest-${k}`}>{sum(k)}</dd></div>
                ))}
              </dl>
              <p className="mt-2 text-sm">
                Lines with a difference: <b data-testid="latest-unaccounted">{latest.lines.filter((l) => l.unaccounted).length}</b> · Pending at this market: <b data-testid="latest-pending">{rupees(latest.pending)}</b>
              </p>
              <p className="mt-1 text-sm">
                Extra carried (sent beyond pre-orders): <b data-testid="latest-extra">{extraCarried ?? "—"}</b>
              </p>
            </>
          ) : <p className="text-sm text-grey-600">No closed market yet.</p>}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Today's activity" testId="today-activity">
          {todayWork.length === 0 ? (
            <p className="text-sm text-grey-600">Nothing recorded today yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {todayWork.slice(0, 5).map((r) => (
                <li key={r.key} className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{r.label}</span>
                  <span className="text-xs text-grey-700">
                    {Object.entries(r.counts)
                      .filter(([, v]) => v)
                      .map(([k, v]) => `${k.toLowerCase().replace(/_/g, " ")} ${v}`)
                      .join(" · ")}{" "}
                    · <b data-testid={`today-total-${r.key}`}>{r.total}</b>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/activity/summary" className="mt-2 inline-block text-xs underline">Employee summary →</Link>
        </Card>
        <Card title="Work summary this month" testId="month-work">
          <p className="text-xs text-grey-600">No incentive value — formula not configured.</p>
          <StackTable><table className="mt-2 w-full text-left text-sm">
            <thead className="text-xs text-grey-600">
              <tr><th className="py-1">Employee</th><th className="py-1 text-right">Actions</th><th className="py-1 text-right">Units packed</th><th className="py-1 text-right">Order units</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {monthWork.slice(0, 8).map((r) => (
                <tr key={r.key}>
                  <td className="py-1">{r.label}</td>
                  <td className="py-1 text-right" data-testid={`month-total-${r.key}`}>{r.total}</td>
                  <td className="py-1 text-right">{r.unitsPacked}</td>
                  <td className="py-1 text-right">{r.orderUnits ?? 0}</td>
                </tr>
              ))}
              {monthWork.length === 0 && <tr><td className="py-1 text-grey-600">No activity this month.</td></tr>}
            </tbody>
          </table></StackTable>
          <div className="mt-2">
            <ExportButtons path="/reports/export/incentive-summary/csv" params={{ groupBy: "employee", from: MONTH_START, to: TODAY }} baseName={`work-summary-${MONTH_START}`} label="Work summary" onDone={setDownloadMsg} />
          </div>
        </Card>
      </div>

      <Card title="Shortcuts">        <div className="flex flex-wrap gap-2 text-sm">
          {[
            ["/activity/summary", "Employee summary"],
            ["/reports", "Reports"],
            ["/payments", "Dues & payments"],
            ["/orders", "Orders export"],
            ["/invoices", "Invoices export"],
            ["/dispatch", "Dispatch export"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="rounded-lg border border-line px-3 py-1.5 text-ink hover:bg-paper">{label}</Link>
          ))}
          <ExportButtons path="/reports/export/stock/csv" baseName="stock" label="Inventory" onDone={setDownloadMsg} />
          <ExportButtons path="/reports/export/payments/csv" baseName="payments" label="Payments" onDone={setDownloadMsg} />
          {latest && (
            <>
              <ExportButtons path={`/reports/export/market-day/${latest.day.id}/csv`} baseName="market-day" label="Latest market sheet" onDone={setDownloadMsg} />
              <ExportButtons path={`/reports/export/day-close/${latest.day.id}/csv`} baseName="day-close" label="Latest day-close" onDone={setDownloadMsg} />
            </>
          )}
          <Link href="/reports?report=daily-summary" className="rounded-lg border border-line px-3 py-1.5 text-ink hover:bg-paper">Daily summary</Link>
        </div>
        {downloadMsg && <p className="mt-2 text-xs text-grey-600">{downloadMsg}</p>}      </Card>
    </div>
  );
}
