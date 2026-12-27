"use client";

import { useState } from "react";
import { Banner, Button, Card, FileDrop, Select, StatTile, StatusPill } from "@bhini/ui";

import api from "@/lib/api";
import { apiError, dayUrl, plural } from "@/lib/market";

import type { StepProps } from "./page";

type Use = "timestamp" | "name" | "phone" | "pickup" | "note" | "product" | "item" | "quantity" | "ignore";
interface Column { index: number; header: string; use: Use; productId: string | null; sure: boolean; sample: string[] }
interface Preview {
  answers: number;
  columns: Column[];
  pickupPoints: { value: string; pickupPointId: string | null; sure: boolean }[];
  items: { value: string; productId: string | null; sure: boolean }[];
  missing: ("name" | "phone" | "pickup")[];
  products: { id: string; label: string }[];
  needsYou: number;
}
interface Line { row: number; customer: string; pickupPoint: string; items: string; status: "NEW" | "SAME" | "PROBLEM"; soldOut?: boolean; message: string }
interface Result { summary: { answers: number; new: number; same: number; problems: number }; lines: Line[] }

const USES: [Use, string][] = [
  ["name", "Customer name"],
  ["phone", "Mobile"],
  ["pickup", "Pickup point"],
  ["note", "Note"],
  ["item", "Product name (one row per product)"],
  ["quantity", "Quantity"],
  ["timestamp", "When they answered"],
  ["ignore", "Leave out"],
];
const MISSING = { name: "the customer’s name", phone: "the mobile number", pickup: "the pickup point" };
const PILL = { NEW: ["success", "New"], SAME: ["neutral", "Already here"], PROBLEM: ["warning", "Needs you"] } as const;

const FILE = { headers: { "Content-Type": "multipart/form-data" } };

/** The Google Form's answers: match the columns once, check, import. Uploading again adds nothing twice. */
export function FormImport({ board, done, onClose }: StepProps & { onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [map, setMap] = useState<Preview | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [asked, setAsked] = useState({ columns: new Set<number>(), points: new Set<string>(), items: new Set<string>() });
  const [result, setResult] = useState<Result | null>(null);
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = `${dayUrl(board.day.id)}/form-import`;

  async function run<T>(work: () => Promise<T>) {
    setBusy(true);
    setError("");
    try {
      return await work();
    } catch (e) {
      setError(apiError(e, "Could not read this file. Download the answers from Google Forms again (CSV or Excel)."));
    } finally {
      setBusy(false);
    }
  }
  async function send(f: File, m: Preview, confirm: boolean) {
    const form = new FormData();
    form.append("file", f);
    form.append("confirm", String(confirm));
    form.append("mapping", JSON.stringify({
      columns: m.columns.map(({ index, header, use, productId }) => ({ index, header, use, productId })),
      pickupPoints: Object.fromEntries(m.pickupPoints.map((p) => [p.value, p.pickupPointId])),
      items: Object.fromEntries(m.items.map((i) => [i.value, i.productId])),
    }));
    return (await api.post(url, form, FILE)).data.data as Result;
  }
  const take = (f: File) =>
    run(async () => {
      setFile(f);
      setResult(null);
      setFinished(false);
      const form = new FormData();
      form.append("file", f);
      const m = (await api.post(`${url}/preview`, form, FILE)).data.data as Preview;
      setMap(m);
      setAsked({
        columns: new Set(m.columns.filter((c) => !c.sure).map((c) => c.index)),
        points: new Set(m.pickupPoints.filter((p) => !p.sure).map((p) => p.value)),
        items: new Set(m.items.filter((i) => !i.sure).map((i) => i.value)),
      });
      // Everything known from last time: straight to the check.
      if (m.needsYou === 0) setResult(await send(f, m, false));
    });
  const check = () => run(async () => setResult(await send(file!, map!, false)));
  const save = () =>
    run(async () => {
      const r = await send(file!, map!, true);
      setResult(r);
      setFinished(true);
      await done(`${plural(r.summary.new, "pre-order")} imported.${r.summary.problems ? ` ${r.summary.problems} still ${r.summary.problems === 1 ? "needs" : "need"} you.` : ""}`);
    });

  if (!board.pickupPoints.length || !board.products.some((p) => p.listed))
    return (
      <Card>
        <Banner tone="warning" action={<Button onClick={onClose}>Back</Button>}>Add the products of this market in the Plan step first, so the answers can be matched to them.</Banner>
      </Card>
    );

  const column = (i: number, patch: Partial<Column>) => setMap({ ...map!, columns: map!.columns.map((c) => (c.index === i ? { ...c, ...patch } : c)) });
  const sold = result?.lines.filter((l) => l.soldOut) ?? [];

  return (
    <Card data-testid="form-import">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Import from Google Form</h2>
        <Button variant="quiet" onClick={onClose}>{finished ? "Close" : "Cancel"}</Button>
      </div>
      {!map && (
        <div className="mt-3">
          <p className="mb-3 text-base text-grey-600">In Google Forms: Responses, then the three dots, then Download responses. Choose that file here. You can import it again later: nothing is added twice.</p>
          <FileDrop accept=".csv,.xlsx,.zip" label={busy ? "Reading…" : "Choose the file"} hint="CSV or Excel (.xlsx)" onFile={(f) => void take(f)} />
        </div>
      )}
      {error && <div className="mt-3"><Banner tone="error" action={map ? <Button variant="quiet" onClick={() => { setMap(null); setResult(null); setError(""); }}>Choose another file</Button> : undefined}>{error}</Banner></div>}

      {map && !result && (
        <div className="mt-4 space-y-5">
          <p className="text-base">{plural(map.answers, "answer")} in {file?.name}. {map.needsYou ? "Look at the lines below once; next time they are remembered." : "Everything matches."}</p>
          {map.missing.length > 0 && <Banner tone="warning">Which question holds {map.missing.map((m) => MISSING[m]).join(" and ")}? Choose it below.</Banner>}
          <section data-testid="match-columns">
            <h3 className="text-lg font-semibold">Questions in the form</h3>
            <ul className="divide-y divide-line">
              {map.columns.filter((c) => c.header && (showAll || asked.columns.has(c.index) || (map.missing.length > 0 && c.use !== "product"))).map((c) => (
                <li key={c.index} className="grid gap-2 py-3 sm:grid-cols-2 sm:items-center">
                  <span className="text-base"><b>{c.header}</b>{c.sample.length > 0 && <span className="block text-grey-600">Answers: {c.sample.join(", ")}</span>}</span>
                  <Select
                    aria-label={`${c.header} is`}
                    value={c.use === "product" ? `p:${c.productId ?? ""}` : c.use}
                    onChange={(e) => {
                      const v = e.target.value;
                      column(c.index, v.startsWith("p:") ? { use: "product", productId: v.slice(2) || null } : { use: v as Use, productId: null });
                    }}
                  >
                    <option value="p:">Choose a product…</option>
                    <optgroup label="Product">{map.products.map((p) => <option key={p.id} value={`p:${p.id}`}>{p.label}</option>)}</optgroup>
                    <optgroup label="Not a product">{USES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</optgroup>
                  </Select>
                </li>
              ))}
            </ul>
            <Button variant="quiet" className="mt-2" onClick={() => setShowAll(!showAll)}>{showAll ? "Show only what needs me" : `Show all ${map.columns.length} questions`}</Button>
          </section>
          {map.pickupPoints.some((p) => showAll || asked.points.has(p.value)) && (
            <section data-testid="match-points">
              <h3 className="text-lg font-semibold">Pickup points in the form</h3>
              {map.pickupPoints.filter((p) => showAll || asked.points.has(p.value)).map((p) => (
                <div key={p.value} className="grid gap-2 py-2 sm:grid-cols-2 sm:items-center">
                  <span className="text-base font-semibold">{p.value}</span>
                  <Select aria-label={`${p.value} is`} value={p.pickupPointId ?? ""} onChange={(e) => setMap({ ...map, pickupPoints: map.pickupPoints.map((x) => (x.value === p.value ? { ...x, pickupPointId: e.target.value || null } : x)) })}>
                    <option value="">Choose later, per order</option>
                    {board.pickupPoints.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </Select>
                </div>
              ))}
            </section>
          )}
          {map.items.some((i) => showAll || asked.items.has(i.value)) && (
            <section>
              <h3 className="text-lg font-semibold">Products in the form</h3>
              {map.items.filter((i) => showAll || asked.items.has(i.value)).map((i) => (
                <div key={i.value} className="grid gap-2 py-2 sm:grid-cols-2 sm:items-center">
                  <span className="text-base font-semibold">{i.value}</span>
                  <Select aria-label={`${i.value} is`} value={i.productId ?? ""} onChange={(e) => setMap({ ...map, items: map.items.map((x) => (x.value === i.value ? { ...x, productId: e.target.value || null } : x)) })}>
                    <option value="">Choose a product…</option>
                    {map.products.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </Select>
                </div>
              ))}
            </section>
          )}
          <Button size="lg" loading={busy} onClick={() => void check()}>Check the answers</Button>
        </div>
      )}

      {result && (
        <div className="mt-4 space-y-4" data-testid="import-result">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatTile label={finished ? "Imported" : "New"} value={result.summary.new} />
            <StatTile label="Already here" value={result.summary.same} />
            <StatTile label="Needs you" value={result.summary.problems} tone={result.summary.problems ? "sand" : "white"} />
          </div>
          {sold.length > 0 && <Banner tone="warning" title="Over the stock">{plural(sold.length, "answer")} asked for more than is left. Nothing is kept for {sold.length === 1 ? "it" : "them"}: call the customer, or add the order by hand with a smaller quantity.</Banner>}
          {!finished && (
            <div className="flex flex-wrap gap-2">
              {result.summary.new > 0 ? <Button size="lg" loading={busy} onClick={() => void save()}>Import {plural(result.summary.new, "pre-order")}</Button> : <Button size="lg" onClick={onClose}>Nothing new: go back</Button>}
              <Button size="lg" variant="quiet" onClick={() => { setShowAll(true); setResult(null); }}>Change the matching</Button>
            </div>
          )}
          {finished && <Button size="lg" onClick={onClose}>See the pre-orders</Button>}
          <ul className="divide-y divide-line">
            {[...result.lines].sort((a, b) => Number(b.status === "PROBLEM") - Number(a.status === "PROBLEM") || a.row - b.row).map((l) => (
              <li key={l.row} className="grid gap-1 py-3 sm:grid-cols-[160px_1fr] sm:items-start">
                <span><StatusPill tone={PILL[l.status][0]}>{PILL[l.status][1]}</StatusPill></span>
                <span className="text-base"><b>Row {l.row}, {l.customer || "no name"}</b>{l.pickupPoint ? ` · ${l.pickupPoint}` : ""}<span className="block text-grey-700">{l.items}</span>{l.message && <span className="block text-ink">{l.message}</span>}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
