"use client";

import { word } from "@/lib/words";
import { useEffect, useState } from "react";
import api from "@/lib/api";
import RawMaterials from "./raw-materials";
import { StackTable, dmyTime } from "@bhini/ui";

interface Person { fullName: string; role: string }
interface Card {
  batch: { batchNumber: string; product: { productName: string; variantOrSize: string }; currentQuantity: number; bulkBatch: { code: string } | null };
  owner: Person;
  createdBy: { by: Person; at: string; source: "batch" | "bulk" } | null;
  productions: { id: string; manufacturedQuantity: number; packedQuantity: number; recordedBy: Person | null; at: string }[];
  packing: { units: number; by: Person; at: string; source: string }[];
  movements: { id: string; movementType: string; quantity: number; note: string | null; by: Person; at: string }[];
}

const when = (d: string) => dmyTime(d);
const who = (p?: Person | null) => (p ? `${p.fullName} (${p.role === "ADMIN" ? "Owner" : "Staff"})` : "not recorded");

/** TASK-10 R2: batch card — owner, creator, producer, packer, raw materials, movements. */
export default function BatchCard({ batchId }: { batchId: string }) {
  const [card, setCard] = useState<Card | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get(`/batches/${batchId}/card`)
      .then((r) => setCard(r.data?.data ?? null))
      .catch(() => setError("Could not load the batch card. Refresh the page and try again."));
  }, [batchId]);

  if (error) return <p role="alert" className="bh-error">{error}</p>;
  if (!card) return <p className="text-sm text-grey-600">Loading batch card…</p>;

  return (
    <section data-testid="batch-card" className="space-y-4 rounded-xl border border-line bg-paper p-4">
      <div>
        <h2 className="text-lg font-semibold text-ink">
          Batch card · {card.batch.batchNumber}
        </h2>
        <p className="text-sm text-grey-700">
          {card.batch.product.productName} {card.batch.product.variantOrSize} · stock {card.batch.currentQuantity}
          {card.batch.bulkBatch ? ` · from bulk ${card.batch.bulkBatch.code}` : ""}
        </p>
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div className="rounded-lg bg-white p-3"><dt className="text-xs text-grey-600">Batch owner</dt><dd className="font-medium">{who(card.owner)}</dd></div>
        <div className="rounded-lg bg-white p-3">
          <dt className="text-xs text-grey-600">{card.createdBy?.source === "bulk" ? "Bulk batch created by" : "Created by"}</dt>
          <dd className="font-medium">{who(card.createdBy?.by)}{card.createdBy ? ` · ${when(card.createdBy.at)}` : ""}</dd>
        </div>
        <div className="rounded-lg bg-white p-3">
          <dt className="text-xs text-grey-600">Packed by</dt>
          <dd className="font-medium">
            {card.packing.length === 0 ? "—" : [...new Set(card.packing.map((p) => who(p.by)))].join(", ")}
          </dd>
        </div>
      </dl>

      {card.productions.length > 0 && (
        <div className="rounded-lg bg-white p-3 text-sm">
          <h3 className="font-semibold text-ink">Production</h3>
          <ul className="mt-1 space-y-1">
            {card.productions.map((p) => (
              <li key={p.id}>{p.manufacturedQuantity} made ({p.packedQuantity} packed) · by {who(p.recordedBy)} · {when(p.at)}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="rounded-lg bg-white p-3 text-sm">
        <h3 className="font-semibold text-ink">Packing</h3>
        {card.packing.length === 0 ? <p className="text-grey-600">Nothing packed yet.</p> : (
          <ul className="mt-1 space-y-1">
            {card.packing.map((p, i) => (
              <li key={i}>{p.units} units · by {who(p.by)} · {when(p.at)}{p.source === "bulk" ? " (bulk run)" : ""}</li>
            ))}
          </ul>
        )}
      </div>

      <RawMaterials batchId={batchId} />

      <div className="rounded-lg bg-white p-3 text-sm">
        <h3 className="font-semibold text-ink">Stock movements</h3>
        <StackTable><table className="mt-1 w-full text-left">
          <tbody className="divide-y divide-line">
            {card.movements.map((m) => (
              <tr key={m.id}>
                <td className="py-1">{word(m.movementType)}</td>
                <td className="py-1 text-right">{m.quantity}</td>
                <td className="px-3 py-1 text-grey-700">{m.note ?? ""}</td>
                <td className="py-1 text-grey-700">{who(m.by)} · {when(m.at)}</td>
              </tr>
            ))}
          </tbody>
        </table></StackTable>
      </div>
    </section>
  );
}
