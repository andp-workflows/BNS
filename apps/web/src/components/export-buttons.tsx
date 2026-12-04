"use client";

import { useState } from "react";

import { downloadExport, type ExportFormat } from "@/lib/download";

/**
 * TASK-21 WP-D: "Download Excel (.xlsx)" as the main button, CSV as the second option.
 * Both come from the same endpoint, so the columns and rows are the same.
 */
export default function ExportButtons({
  path,
  baseName,
  params,
  onDone,
  size = "sm",
  label,
}: {
  path: string;
  baseName: string;
  params?: Record<string, string | undefined>;
  onDone?: (message: string) => void;
  size?: "sm" | "md";
  /** Short name shown on the Excel button, for rows of several exports. */
  label?: string;
}) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [message, setMessage] = useState("");
  const pad = size === "md" ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs";

  async function go(format: ExportFormat) {
    setBusy(format);
    try {
      const name = await downloadExport(path, baseName, format, params);
      const shown = Object.entries(params ?? {})
        .filter(([, v]) => v)
        .map(([k, v]) => `${k}=${v}`)
        .join(", ");
      const m = `Downloaded ${name}${shown ? ` (${shown})` : ""}.`;
      setMessage(m);
      onDone?.(m);
    } catch {
      setMessage("Download failed. Try again.");
      onDone?.("Download failed. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2" data-testid="export-buttons">
      <button
        type="button"
        onClick={() => void go("xlsx")}
        disabled={busy !== null}
        className={`min-h-[44px] rounded-lg bg-sand-500 font-semibold text-ink hover:bg-sand-700 hover:text-white disabled:opacity-60 sm:min-h-0 ${pad}`}
      >
        {busy === "xlsx" ? "Preparing…" : label ? `${label} · Excel` : "Download Excel (.xlsx)"}
      </button>
      <button
        type="button"
        onClick={() => void go("csv")}
        disabled={busy !== null}
        className={`min-h-[44px] rounded-lg border border-line bg-white font-medium text-ink hover:bg-sand-100 disabled:opacity-60 sm:min-h-0 ${pad}`}
      >
        {busy === "csv" ? "Preparing…" : label ? `${label} · CSV` : "CSV"}
      </button>
      {!onDone && message && (
        <span role="status" className="text-xs text-grey-600">
          {message}
        </span>
      )}
    </span>
  );
}
