"use client";

import ExportButtons from "@/components/export-buttons";
import { XLSX_TYPE } from "@/lib/download";
import { useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { StackTable } from "@bhini/ui";

type MarketDay = {
  id: string;
  marketDate: string;
  venue?: string;
  status: string;
};

type ReportType =
  | "products"
  | "stock"
  | "inventory-movements"
  | "orders"
  | "payments"
  | "pending-payments"
  | "invoices"
  | "sales"
  | "website-orders"
  | "special-stock-movements"
  | "employee-activity"
  | "daily-summary"
  | "stock-attention"
  | "sales-by-product"
  | "customer-history"
  | "orders-all-sources";

type ReportData = Record<string, unknown>[];

type ReportConfig = {
  key: ReportType;
  title: string;
  description: string;
  endpoint: string;
  csvEndpoint?: string;
  excelEndpoint?: string;
  exportParams?: Record<string, string>;
  /** TASK-13 WP-C: date (one IST day) or optional from/to range. */
  dateMode?: "day" | "range";
  /** Turns the API response into table rows. */
  toRows?: (data: unknown) => ReportData;
  printEndpoint?: string;
  /** Export only (no table view). */
  csvOnly?: boolean;
};

/** Flattens nested objects to Item / Value rows (daily summary view). */
function flatten(value: unknown, prefix = ""): ReportData {
  if (value === null || typeof value !== "object") return [{ Item: prefix, Value: value as unknown }];
  if (Array.isArray(value)) {
    return value.flatMap((v, i) => flatten(v, `${prefix}[${i + 1}]`));
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) =>
    flatten(v, prefix ? `${prefix} › ${k}` : k),
  );
}

const rowsOf = (d: unknown) => ((d as { rows?: ReportData })?.rows ?? []) as ReportData;

const reports: ReportConfig[] = [
  {
    key: "daily-summary",
    title: "Daily Business Summary",
    description:
      "One day (IST): orders by source, packed, dispatched, delivered, cancelled; money collected by mode; market days; stock; open dues now.",
    endpoint: "/reports/daily-summary",
    csvEndpoint: "/reports/export/daily-summary/csv",
    printEndpoint: "/reports/print/daily-summary",
    dateMode: "day",
    toRows: (d) => flatten(d),
  },
  {
    key: "stock-attention",
    title: "Stock Attention",
    description:
      "Expired batches with stock, expiring within 30 days, low stock (at or below the threshold) and out-of-stock active products.",
    endpoint: "/reports/stock-attention",
    csvEndpoint: "/reports/export/stock-attention/csv",
    toRows: (d) => {
      const s = d as Record<string, ReportData>;
      const tag = (label: string, rows: ReportData = []) => rows.map((r) => ({ Attention: label, ...r }));
      return [...tag("Expired", s.expired), ...tag("Expiring soon", s.expiringSoon), ...tag("Low", s.low), ...tag("Out of stock", s.outOfStock)];
    },
  },
  {
    key: "sales-by-product",
    title: "Sales by Product",
    description:
      "Units by source (orders from packing, market sold and pending), gift and sample units, order value, and market value from the price stored on each market sale (TASK-21).",
    endpoint: "/reports/sales-by-product",
    csvEndpoint: "/reports/export/sales-by-product/csv",
    dateMode: "range",
    toRows: rowsOf,
  },
  {
    key: "customer-history",
    title: "Customer Order History",
    description:
      "Per customer: orders and value, collected, due, market purchases and pending market due, gifts, samples, last activity. Includes phone (Owner only).",
    endpoint: "/reports/customer-history",
    csvEndpoint: "/reports/export/customer-history/csv",
    dateMode: "range",
    toRows: rowsOf,
  },
  {
    key: "orders-all-sources",
    title: "Orders, All Sources",
    description: "Direct, website and farmers market pre-order lines in one CSV, with a Source column.",
    endpoint: "",
    csvEndpoint: "/reports/export/orders-all-sources/csv",
    csvOnly: true,
  },  {
    key: "products",
    title: "Products Report",
    description: "View all products and their current configuration.",
    endpoint: "/reports/products",
    csvEndpoint: "/reports/export/products/csv",
    excelEndpoint: "/reports/export/products/excel",
  },
  {
    key: "stock",
    title: "Stock Report",
    description: "View current inventory and batch stock information.",
    endpoint: "/reports/stock",
    csvEndpoint: "/reports/export/stock/csv",
    excelEndpoint: "/reports/export/stock/excel",
  },
  {
    key: "inventory-movements",
    title: "Inventory Movements",
    description: "Track stock IN, OUT, RETURN, DAMAGE and other movements.",
    endpoint: "/reports/inventory-movements",
    csvEndpoint: "/reports/export/inventory-movements/csv",
    excelEndpoint: "/reports/export/inventory-movements/excel",
  },
  {
    key: "orders",
    title: "Orders Report",
    description: "View direct and website order information.",
    endpoint: "/reports/orders",
    csvEndpoint: "/reports/export/orders/csv",
    excelEndpoint: "/reports/export/orders/excel",
  },
  {
    key: "payments",
    title: "Payments Report",
    description: "View recorded customer payments.",
    endpoint: "/reports/payments",
    csvEndpoint: "/reports/export/payments/csv",
    excelEndpoint: "/reports/export/payments/excel",
  },
  {
    key: "pending-payments",
    title: "Pending Payments",
    description: "Open dues on orders and market sales (one dues rule).",
    endpoint: "/reports/pending-payments",
    csvEndpoint: "/payments/dues/export/csv",
  },
  {
    key: "invoices",
    title: "Invoices Report",
    description: "View generated invoices and invoice details.",
    endpoint: "/reports/invoices",
    csvEndpoint: "/reports/export/invoices/csv",
  },
  {
    key: "website-orders",
    title: "Website Orders",
    description: "Orders placed through the website.",
    endpoint: "/reports/website-orders",
    csvEndpoint: "/reports/export/orders/csv",
    excelEndpoint: "/reports/export/orders/excel",
    exportParams: { source: "WEBSITE" },
  },
  {
    key: "special-stock-movements",
    title: "Gift / Sample / Damage / Return",
    description: "Special stock movements, with whether each counts against the lot.",
    endpoint: "/reports/special-stock-movements",
    csvEndpoint: "/reports/export/special-stock-movements/csv",
  },
  {
    key: "employee-activity",
    title: "Employee Activity",
    description: "Stock activity rows per employee. Summary: Activity → Employee summary.",
    endpoint: "/reports/employee-activity",
    csvEndpoint: "/reports/export/employee-activity/csv",
  },
  {
    key: "sales",
    title: "Sales Report",
    description: "View sales across direct, website and farmer market sources.",
    endpoint: "/reports/sales",
    csvEndpoint: "/reports/export/sales/csv",
    excelEndpoint: "/reports/export/sales/excel",
  },
];

function getErrorMessage(error: unknown) {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (
      error as {
        response?: {
          data?: {
            message?: string | string[];
          };
        };
      }
    ).response;

    const message = response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(", ");
    }

    if (typeof message === "string") {
      return message;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong";
}

function formatValue(value: unknown) {
  if (value === null || value === undefined) {
    return "-";
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

function downloadFile(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  window.URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const [selectedReport, setSelectedReport] = useState<ReportConfig | null>(
    null,
  );

  const [data, setData] = useState<ReportData>([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState<"csv" | "excel" | null>(null);
  const [error, setError] = useState("");

  const [marketDays, setMarketDays] = useState<MarketDay[]>([]);
  const [selectedMarketDayId, setSelectedMarketDayId] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const [printLoading, setPrintLoading] = useState<
    "market-day" | "packing" | "day-close" | null
  >(null);
  // TASK-13 WP-C: one IST day for the daily summary; optional from/to ranges.
  const [reportDate, setReportDate] = useState(() =>
    new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10),
  );
  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");

  const printSelected = async (report: ReportConfig) => {
    if (!report.printEndpoint) return;
    setError("");
    try {
      const response = await api.get(report.printEndpoint, {
        params: paramsFor(report),
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(
        new Blob([response.data], { type: "text/html" }),
      );
      window.open(url, "_blank");
      setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const loadMarketDays = async () => {
    try {
      const response = await api.get("/farmer-market/market-days");

      const marketDayData = response.data?.data;

      if (Array.isArray(marketDayData)) {
        setMarketDays(marketDayData);

        if (marketDayData.length > 0) {
          setSelectedMarketDayId(marketDayData[0].id);
        }
      }
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const printMarketDayReport = async (
    type: "market-day" | "packing" | "day-close",
  ) => {
    if (!selectedMarketDayId) {
      setError("Please select a market day first.");
      return;
    }

    setPrintLoading(type);
    setError("");

    try {
      const endpointMap = {
        "market-day": `/reports/print/market-day/${selectedMarketDayId}`,
        packing: `/reports/print/packing/${selectedMarketDayId}`,
        "day-close": `/reports/print/day-close/${selectedMarketDayId}`,
      };

      const response = await api.get(endpointMap[type], {
        responseType: "blob",
      });

      const contentType = String(
        response.headers["content-type"] || "application/pdf",
      );

      const blob = new Blob([response.data], {
        type: contentType,
      });

      const url = window.URL.createObjectURL(blob);

      window.open(url, "_blank");

      setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 60_000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPrintLoading(null);
    }
  };

  const paramsFor = (report: ReportConfig) =>
    report.dateMode === "day"
      ? { date: reportDate }
      : report.dateMode === "range"
        ? Object.fromEntries(Object.entries({ from: rangeFrom, to: rangeTo }).filter(([, v]) => v))
        : undefined;

  const loadReport = async (report: ReportConfig) => {
    setSelectedReport(report);
    setLoading(true);
    setError("");
    setData([]);

    if (report.csvOnly) {
      setLoading(false);
      return;
    }

    try {
      const response = await api.get(report.endpoint, { params: paramsFor(report) });

      const responseData = response.data;
      if (report.toRows) {
        setData(report.toRows(responseData?.data));
        return;
      }

      if (Array.isArray(responseData)) {
        setData(responseData);
      } else if (responseData && typeof responseData === "object") {
        const possibleData =
          responseData.data ?? responseData.results ?? responseData.items;

        if (Array.isArray(possibleData)) {
          setData(possibleData);
        } else {
          setData([responseData]);
        }
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const downloadReport = async (
    report: ReportConfig,
    type: "csv" | "excel",
  ) => {
    // TASK-21 WP-D: Excel comes from the CSV endpoint (same columns and rows), asked for by Accept.
    const endpoint = report.csvEndpoint ?? report.excelEndpoint;
    const asXlsx = type === "excel" && !!report.csvEndpoint;

    if (!endpoint) {
      return;
    }

    setDownloading(type);
    setError("");

    try {
      const response = await api.get(endpoint, {
        params: { ...report.exportParams, ...paramsFor(report) },
        responseType: "blob",
        headers: asXlsx ? { Accept: XLSX_TYPE } : undefined,
      });

      const extension = type === "csv" ? "csv" : "xlsx";

      downloadFile(
        response.data,
        `bhini-${report.key}-${new Date()
          .toISOString()
          .slice(0, 10)}.${extension}`,
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDownloading(null);
    }
  };

  // Latest loaders for the run-once mount effect below.
  const loaders = useRef({ loadReport, loadMarketDays });
  useEffect(() => {
    loaders.current = { loadReport, loadMarketDays };
  });

  useEffect(() => {
    const initialize = async () => {
      // TASK-11 D2 (BRD 10.13): reports and exports are Owner only.
      const me = await api.get("/users/me").catch(() => null);
      const r = me?.data?.data?.role ?? "";
      setRole(r);
      if (r !== "ADMIN") return;
      // TASK-13 WP-C: /reports?report=<key> opens that report (dashboard shortcut).
      const key = new URLSearchParams(window.location.search).get("report");
      const first = reports.find((x) => x.key === key) ?? reports[0];
      await Promise.all([
        loaders.current.loadReport(first),
        loaders.current.loadMarketDays(),
      ]);
    };

    void initialize();
  }, []);

  if (role === null) {
    return <p className="text-sm text-grey-600">Loading…</p>;
  }

  if (role !== "ADMIN") {
    return (
      <section className="rounded-xl border border-sand-200 bg-sand-100 p-6">
        <h1 className="text-xl font-semibold text-ink">Owner only</h1>
        <p className="mt-2 text-sm text-ink">
          Reports and exports are for the Owner. Market-day, packing and day-close sheets can be printed from Farmers Market.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold text-ink">Reports</h1>

        <p className="mt-1 text-sm text-grey-600">
          View operational reports and export business data.
        </p>
      </div>

      {/* Report cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {reports.map((report) => {
          const isSelected = selectedReport?.key === report.key;

          return (
            <button
              key={report.key}
              type="button"
              onClick={() => void loadReport(report)}
              className={`rounded-xl border p-5 text-left transition ${
                isSelected
                  ? "border-ink bg-paper shadow-sm"
                  : "border-line bg-white hover:border-grey-600"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-medium text-ink">{report.title}</h2>

                  <p className="mt-2 text-xs leading-5 text-grey-600">
                    {report.description}
                  </p>
                </div>

                <span className="rounded-lg bg-paper px-2 py-1 text-xs font-medium text-grey-700">
                  View
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Print Reports */}
      <section className="rounded-xl border border-line bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              Print Reports
            </h2>

            <p className="mt-1 text-sm text-grey-600">
              Generate operational print reports for a selected market day.
            </p>
          </div>

          <div className="w-full lg:w-72">
            <label
              htmlFor="market-day"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              Market Day
            </label>

            <select
              id="market-day"
              value={selectedMarketDayId}
              onChange={(event) => setSelectedMarketDayId(event.target.value)}
              className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-grey-600"
            >
              <option value="">Select market day</option>

              {marketDays.map((marketDay) => (
                <option key={marketDay.id} value={marketDay.id}>
                  {new Date(marketDay.marketDate).toLocaleDateString("en-IN")}
                  {marketDay.venue ? ` · ${marketDay.venue}` : ""} — {marketDay.status}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void printMarketDayReport("market-day")}
            disabled={!selectedMarketDayId || printLoading !== null}
            className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-paper disabled:cursor-not-allowed disabled:opacity-50"
          >
            {printLoading === "market-day" ? "Opening..." : "Market Day Print"}
          </button>

          <button
            type="button"
            onClick={() => void printMarketDayReport("packing")}
            disabled={!selectedMarketDayId || printLoading !== null}
            className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-paper disabled:cursor-not-allowed disabled:opacity-50"
          >
            {printLoading === "packing" ? "Opening..." : "Packing Print"}
          </button>

          <button
            type="button"
            onClick={() => void printMarketDayReport("day-close")}
            disabled={!selectedMarketDayId || printLoading !== null}
            className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {printLoading === "day-close" ? "Opening..." : "Day Close Print"}
          </button>

          {selectedMarketDayId && (
            <ExportButtons
              path={`/reports/export/market-day/${selectedMarketDayId}/csv`}
              baseName={`bhini-market-day-${selectedMarketDayId.slice(0, 8)}`}
              label="Market day sheet"
              size="md"
            />
          )}
        </div>
      </section>

      {/* Selected report */}
      {selectedReport && (
        <section className="rounded-xl border border-line bg-white">
          {/* Report toolbar */}
          <div className="flex flex-col gap-4 border-b border-line p-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-ink">
                {selectedReport.title}
              </h2>

              <p className="mt-1 text-sm text-grey-600">
                {selectedReport.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedReport.dateMode === "day" && (
                <input
                  aria-label="Report date"
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="rounded-lg border border-line px-2 py-1.5 text-sm"
                />
              )}
              {selectedReport.dateMode === "range" && (
                <>
                  <input aria-label="Report from" type="date" value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} className="rounded-lg border border-line px-2 py-1.5 text-sm" />
                  <input aria-label="Report to" type="date" value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} className="rounded-lg border border-line px-2 py-1.5 text-sm" />
                </>
              )}
              {selectedReport.printEndpoint && (
                <button
                  type="button"
                  onClick={() => void printSelected(selectedReport)}
                  className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-paper"
                >
                  Print
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadReport(selectedReport)}
                disabled={loading || selectedReport.csvOnly}
                className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-paper disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Refreshing..." : "Refresh"}
              </button>

              {(selectedReport.csvEndpoint || selectedReport.excelEndpoint) && (
                <button
                  type="button"
                  onClick={() => void downloadReport(selectedReport, "excel")}
                  disabled={downloading !== null}
                  className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {downloading === "excel" ? "Downloading..." : "Download Excel (.xlsx)"}
                </button>
              )}

              {selectedReport.csvEndpoint && (
                <button
                  type="button"
                  onClick={() => void downloadReport(selectedReport, "csv")}
                  disabled={downloading !== null}
                  className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-paper disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {downloading === "csv" ? "Downloading..." : "CSV"}
                </button>
              )}
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="bh-error mx-5 mt-5">
              {error}
            </div>
          )}

          {/* Loading */}
          {loading ? (
            <div className="p-10 text-center text-sm text-grey-600">
              Loading report...
            </div>
          ) : data.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-ink">
                No data available
              </p>

              <p className="mt-1 text-xs text-grey-600">
                There are no records available for this report.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <StackTable><table className="min-w-full text-left text-sm">
                <thead className="border-b border-line bg-paper">
                  <tr>
                    {Object.keys(data[0]).map((key) => (
                      <th
                        key={key}
                        className="whitespace-nowrap px-5 py-3 font-medium text-grey-700"
                      >
                        {key}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {data.map((row, rowIndex) => (
                    <tr
                      key={rowIndex}
                      className="border-b border-line last:border-0 hover:bg-paper"
                    >
                      {Object.keys(data[0]).map((key) => (
                        <td
                          key={`${rowIndex}-${key}`}
                          className="max-w-[300px] whitespace-nowrap px-5 py-3 text-ink"
                        >
                          <span className="block truncate">
                            {formatValue(row[key])}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table></StackTable>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
