"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

import { Banner, Button, Select, TextField } from "@bhini/ui";
import api from "@/lib/api";

/**
 * TASK-19 C2: the market-day screens that were missing (TASK-18 finding), on the existing, tested endpoints only:
 *   POST /farmer-market/market-stocks      send stock (DRAFT or LOCKED)
 *   POST /farmer-market/orders + order-items  pre-orders (the API's order-stage rule)
 *   POST /farmer-market/market-movements   gift, sample, damage, return (LOCKED)
 * Owner and Staff may do all three (the API allows both). Staff choose the batch; nothing is picked for them (D57).
 */

type Status = "DRAFT" | "LOCKED" | "CLOSED";
type Product = { id: string; productName: string; variantOrSize?: string | null; isActive?: boolean };
type Batch = { id: string; productId: string; batchNumber: string; expiryDate?: string | null; currentQuantity: number | string };
type Line = { productId: string; productName: string; variantOrSize: string; batchId: string; batchNumber: string; remaining: number };

const errorText = (e: unknown) => {
  const m = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(m) ? m.join(", ") : m || "That did not save. Please try again.";
};
const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "no expiry");
const label = (p: Product) => `${p.productName}${p.variantOrSize ? ` ${p.variantOrSize}` : ""}`;

/** What each state allows (D72: the stall sells while LOCKED). */
export function StateGuide({ status }: { status: Status }) {
  const rows: [Status, string][] = [
    ["DRAFT", "Preparing: enter pre-orders and send stock. No selling yet."],
    ["LOCKED", "At the market: sell with billing, send more stock, record gifts, samples, damage and returns."],
    ["CLOSED", "Day-close done: nothing can change."],
  ];
  return (
    <div data-testid="state-guide" className="mt-4 grid gap-2 sm:grid-cols-3">
      {rows.map(([s, t]) => (
        <div key={s} className={s === status ? "rounded-xl border-2 border-leaf-700 bg-leaf-100 p-3" : "rounded-xl border border-line bg-white p-3"}>
          <p className="text-xs font-bold tracking-wide text-ink">{s}{s === status ? " · now" : ""}</p>
          <p className="mt-1 text-sm text-grey-700">{t}</p>
        </div>
      ))}
    </div>
  );
}

export function MarketPrep({ marketDayId, status, onSaved }: { marketDayId: string; status: Status; onSaved: (message: string) => void }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const [p, b, l] = await Promise.all([api.get("/products?active=true"), api.get("/batches"), api.get(`/farmer-market/market-days/${marketDayId}/stock-lines`)]);
        if (!live) return;
        setProducts((p.data?.data ?? []).filter((x: Product) => x.isActive !== false));
        setBatches(b.data?.data ?? []);
        setLines(l.data?.data ?? []);
      } catch {
        /* the forms show their own errors on save */
      }
    })();
    return () => {
      live = false;
    };
  }, [marketDayId, reload]);

  const saved = (m: string) => {
    setReload((n) => n + 1);
    onSaved(m);
  };
  if (status === "CLOSED") return null;
  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-2">
      <SendStock marketDayId={marketDayId} products={products} batches={batches} onSaved={saved} />
      {status === "DRAFT" && <PreOrder marketDayId={marketDayId} products={products} onSaved={saved} />}
      {status === "LOCKED" && <Movement marketDayId={marketDayId} lines={lines} onSaved={saved} />}
    </div>
  );
}

function Panel({ title, hint, children, testId }: { title: string; hint: string; children: React.ReactNode; testId: string }) {
  return (
    <section data-testid={testId} aria-label={title} className="rounded-xl border border-line bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1 text-xs text-grey-600">{hint}</p>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function SendStock({ marketDayId, products, batches, onSaved }: { marketDayId: string; products: Product[]; batches: Batch[]; onSaved: (m: string) => void }) {
  const [productId, setProductId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [qty, setQty] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const options = useMemo(
    () => batches.filter((b) => b.productId === productId && Number(b.currentQuantity) > 0).sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate))),
    [batches, productId],
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const n = Number(qty);
    if (!productId || !batchId || !(n > 0)) return setError("Choose a product, a batch and a quantity.");
    setBusy(true);
    try {
      await api.post("/farmer-market/market-stocks", { marketDayId, productId, batchId, quantitySent: n });
      const p = products.find((x) => x.id === productId);
      onSaved(`Sent ${n} × ${p ? label(p) : "product"} to this market.`);
      setQty("");
      setBatchId("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel testId="send-stock" title="Send stock to this market" hint="One line per batch. The stall's billing tiles come from these lines.">
      <form onSubmit={(e) => void submit(e)} className="space-y-3">
        <Select label="Product" value={productId} onChange={(e) => { setProductId(e.target.value); setBatchId(""); }}>
          <option value="">Choose a product</option>
          {products.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}
        </Select>
        <Select label="Batch" value={batchId} onChange={(e) => setBatchId(e.target.value)} disabled={!productId} hint={productId && !options.length ? "No batch of this product has stock." : "Sorted by expiry; you choose."}>
          <option value="">Choose a batch</option>
          {options.map((b) => <option key={b.id} value={b.id}>{b.batchNumber} · {Number(b.currentQuantity)} in stock · best before {day(b.expiryDate)}</option>)}
        </Select>
        <TextField label="Quantity to send" inputMode="numeric" type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} />
        {error && <Banner tone="error">{error}</Banner>}
        <Button type="submit" loading={busy} block>Send to market</Button>
      </form>
    </Panel>
  );
}

function PreOrder({ marketDayId, products, onSaved }: { marketDayId: string; products: Product[]; onSaved: (m: string) => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [items, setItems] = useState<{ productId: string; qty: string }[]>([{ productId: "", qty: "1" }]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const lines = items.filter((i) => i.productId && Number(i.qty) > 0);
    if (!name.trim() || !lines.length) return setError("Enter the customer's name and at least one product.");
    if (phone && !/^[0-9]{10}$/.test(phone)) return setError("The phone number must be 10 digits.");
    setBusy(true);
    try {
      const o = await api.post("/farmer-market/orders", { marketDayId, orderType: "PRE_ORDER", customerName: name.trim(), ...(phone ? { customerPhone: phone } : {}) });
      const orderId = o.data?.data?.id;
      for (const l of lines) await api.post("/farmer-market/order-items", { orderId, productId: l.productId, quantity: Number(l.qty) });
      onSaved(`Pre-order saved for ${name.trim()}.`);
      setName("");
      setPhone("");
      setItems([{ productId: "", qty: "1" }]);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel testId="pre-order" title="Add a pre-order" hint="Before the market. Pre-orders count in Preparation by product. To change one, ask the Owner (no edit yet).">
      <form onSubmit={(e) => void submit(e)} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Customer name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          <TextField label="Phone (optional)" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} />
        </div>
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-[1fr_88px] gap-2">
            <Select label={i ? undefined : "Product"} aria-label={`Product ${i + 1}`} value={it.productId} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)))}>
              <option value="">Choose a product</option>
              {products.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}
            </Select>
            <TextField label={i ? undefined : "Qty"} aria-label={`Quantity ${i + 1}`} type="number" min={1} inputMode="numeric" value={it.qty} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} />
          </div>
        ))}
        <Button variant="quiet" size="sm" onClick={() => setItems([...items, { productId: "", qty: "1" }])}>+ Another product</Button>
        {error && <Banner tone="error">{error}</Banner>}
        <Button type="submit" loading={busy} block>Save pre-order</Button>
      </form>
    </Panel>
  );
}

const TYPES = [
  ["GIFT", "Gift"],
  ["SAMPLE", "Sample"],
  ["DAMAGED", "Damaged"],
  ["RETURNED", "Returned (back from the stall)"],
] as const;

function Movement({ marketDayId, lines, onSaved }: { marketDayId: string; lines: Line[]; onSaved: (m: string) => void }) {
  const [key, setKey] = useState("");
  const [type, setType] = useState("");
  const [qty, setQty] = useState("1");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const line = lines.find((l) => `${l.productId}:${l.batchId}` === key);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const n = Number(qty);
    if (!line || !type || !(n > 0)) return setError("Choose a stock line, what happened and a quantity.");
    setBusy(true);
    try {
      await api.post("/farmer-market/market-movements", { marketDayId, productId: line.productId, batchId: line.batchId, movementType: type, quantity: n, ...(note.trim() ? { note: note.trim() } : {}) });
      onSaved(`Recorded: ${n} × ${line.productName} (${TYPES.find((t) => t[0] === type)?.[1]}).`);
      setQty("1");
      setNote("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel testId="market-movement" title="Gift, sample, damage or return" hint="At the market. Each comes off the stall's stock line. Sales are made in billing.">
      <form onSubmit={(e) => void submit(e)} className="space-y-3">
        <Select label="Stock line" value={key} onChange={(e) => setKey(e.target.value)}>
          <option value="">Choose product and batch</option>
          {lines.map((l) => <option key={`${l.productId}:${l.batchId}`} value={`${l.productId}:${l.batchId}`}>{l.productName} {l.variantOrSize} · {l.batchNumber} · {l.remaining} at stall</option>)}
        </Select>
        <Select label="What happened" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Choose</option>
          {TYPES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </Select>
        <div className="grid grid-cols-[88px_1fr] gap-2">
          <TextField label="Qty" type="number" min={1} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
          <TextField label="Note (who, why)" value={note} onChange={(e) => setNote(e.target.value)} hint="For a gift, write the customer here." />
        </div>
        {error && <Banner tone="error">{error}</Banner>}
        <Button type="submit" loading={busy} block>Record</Button>
      </form>
    </Panel>
  );
}
