"use client";

import { word } from "@/lib/words";
import ExportButtons from "@/components/export-buttons";
import { useEffect, useState } from "react";
import api from "@/lib/api";

/** From/to (+ optional status) filters and a CSV download for a reports export endpoint. */
export default function CsvExport({
  endpoint,
  filename,
  statuses,
}: {
  endpoint: string;
  filename: string;
  statuses?: string[];
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("");
  const [message, setMessage] = useState("");
  const [isOwner, setIsOwner] = useState(false);

  // TASK-11 D2: exports are Owner only, so Staff do not see the button.
  useEffect(() => {
    api
      .get("/users/me")
      .then((r) => setIsOwner(r.data?.data?.role === "ADMIN"))
      .catch(() => setIsOwner(false));
  }, []);
  const input = "rounded-lg border border-line bg-white px-2 py-1.5 text-sm";

  if (!isOwner) return null;

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="CSV export">
      {statuses && (
        <select aria-label="Export status" value={status} onChange={(e) => setStatus(e.target.value)} className={input}>
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s} value={s}>{s === "PENDING" && endpoint.includes("dispatch") ? "Not packed yet" : word(s)}</option>
          ))}
        </select>
      )}
      <input aria-label="Export from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={input} />
      <input aria-label="Export to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className={input} />
      <ExportButtons path={endpoint} baseName={filename.replace(/\.csv$/, "")} params={{ from, to, status }} onDone={setMessage} />
      {message && <span className="text-xs text-grey-600">{message}</span>}
    </div>
  );
}
