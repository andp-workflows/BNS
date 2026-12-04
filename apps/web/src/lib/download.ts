import api from "@/lib/api";

/** TASK-21 WP-D: Excel is asked for with this Accept header; the same CSV endpoint answers. */
export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export type ExportFormat = "xlsx" | "csv";

/** Save a file the API returns (an export or a template) under `filename`. */
export function saveBlob(data: Blob, filename: string) {
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Download an export as .xlsx (default) or .csv. `baseName` has no extension. */
export async function downloadExport(
  path: string,
  baseName: string,
  format: ExportFormat = "xlsx",
  params?: Record<string, string | undefined>,
) {
  const clean = Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => v));
  const res = await api.get(path, {
    params: clean,
    responseType: "blob",
    headers: format === "xlsx" ? { Accept: XLSX_TYPE } : undefined,
  });
  const filename = `${baseName}.${format}`;
  saveBlob(res.data as Blob, filename);
  return filename;
}
