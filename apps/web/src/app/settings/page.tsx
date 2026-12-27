"use client";

import { Banner, Button } from "@bhini/ui";
import { FormEvent, useEffect, useState } from "react";
import { Tabs } from "@bhini/ui";

import WebsiteSettings from "@/components/website/WebsiteSettings";
import api from "@/lib/api";
import { MODE_LABEL } from "@/lib/money";

/**
 * TASK-13 WP-D (BRD 10.15): Owner settings — business details printed on
 * invoices (stored here first, server BUSINESS_* values as fallback), the
 * low-stock threshold, and read-only lists of payment modes, roles and
 * product categories in use.
 * TASK-23: two tabs, General (this page as before) and Website (the shop's content).
 */
interface SettingsView {
  businessName: string | null;
  businessAddress: string | null;
  businessPhone: string | null;
  businessEmail: string | null;
  businessGstin: string | null;
  lowStockThreshold: number;
  stored: Record<string, unknown>;
  paymentModes: string[];
  roles: { role: string; label: string }[];
  productCategories: string[];
}
const FIELDS = [
  ["businessName", "Business name", "Bhini Naturals"],
  ["businessAddress", "Address", "Street, city, PIN"],
  ["businessPhone", "Phone", "+91 …"],
  ["businessEmail", "Email", "name@example.com"],
  ["businessGstin", "GSTIN", "15 characters"],
] as const;
type Field = (typeof FIELDS)[number][0];

function errorText(err: unknown) {
  const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(m) ? m.join(", ") : m || "Could not save. Please try again.";
}

export default function SettingsPage() {
  const [role, setRole] = useState<string | null>(null);
  const [view, setView] = useState<SettingsView | null>(null);
  const [form, setForm] = useState<Record<Field, string>>({
    businessName: "",
    businessAddress: "",
    businessPhone: "",
    businessEmail: "",
    businessGstin: "",
  });
  const [threshold, setThreshold] = useState("10");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"general" | "website">("general");
  const [websiteDirty, setWebsiteDirty] = useState<string[]>([]);

  useEffect(() => {
    const fromHash = () => setTab(window.location.hash.startsWith("#website") ? "website" : "general");
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  function pickTab(t: "general" | "website") {
    if (t === tab) return;
    if (t === "general" && websiteDirty.length && !window.confirm("Some website changes are not saved. Leave them?")) return;
    setTab(t);
    if (t === "website") window.history.replaceState(null, "", "#website");
    else window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setWebsiteDirty([]);
  }

  const apply = (v: SettingsView) => {
    setView(v);
    const text = (k: Field) => (typeof v.stored?.[k] === "string" ? (v.stored[k] as string) : "");
    setForm({
      businessName: text("businessName"),
      businessAddress: text("businessAddress"),
      businessPhone: text("businessPhone"),
      businessEmail: text("businessEmail"),
      businessGstin: text("businessGstin"),
    });
    setThreshold(String(v.lowStockThreshold));
  };

  useEffect(() => {
    let live = true;
    Promise.all([api.get("/users/me"), api.get("/settings")])
      .then(([me, s]) => {
        if (!live) return;
        setRole(me.data?.data?.role ?? "");
        apply(s.data?.data);
      })
      .catch((e) => live && setError(errorText(e)));
    return () => {
      live = false;
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await api.patch("/settings", { ...form, lowStockThreshold: Number(threshold) });
      apply(r.data?.data);
      setMessage("Settings saved.");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (role === null)
    return error ? <Banner tone="error" action={<Button size="sm" variant="outline" onClick={() => location.reload()}>Try again</Button>}>{error}</Banner> : <p className="text-sm text-grey-600">Loading settings…</p>;
  if (role !== "ADMIN") return <p className="text-sm text-grey-700">Owner only.</p>;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <p className="text-sm font-medium text-grey-600">Owner</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Settings</h1>
      </div>
      <Tabs label="Settings" value={tab} onChange={pickTab} tabs={[{ value: "general", label: "General" }, { value: "website", label: "Website" }]} />
      {tab === "website" ? (
        <WebsiteSettings onDirtyChange={setWebsiteDirty} />
      ) : (
      <>
      {error && <p role="alert" className="bh-error">{error}</p>}
      {message && <p className="rounded-lg border border-leaf-200 bg-leaf-100 px-3 py-2 text-sm text-leaf-700">{message}</p>}

      <form onSubmit={save} className="space-y-5 rounded-xl border border-line bg-white p-5 shadow-sm">
        <section>
          <h2 className="text-sm font-semibold text-ink">Business details (printed on invoices)</h2>
          <p className="mt-1 text-xs text-grey-600">Leave a line empty to use the server setting, or to leave it off the invoice.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {FIELDS.map(([key, label, placeholder]) => (
              <label key={key} className={`text-sm ${key === "businessAddress" ? "sm:col-span-2" : ""}`}>
                <span className="mb-1 block font-medium text-ink">{label}</span>
                <input
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  placeholder={placeholder}
                  className="w-full rounded-lg border border-line px-3 py-2"
                />
                {!form[key] && view?.[key] && (
                  <span className="mt-1 block text-xs text-grey-600">In use from the server setting: {view[key]}</span>
                )}
              </label>
            ))}
          </div>
        </section>
        <section>
          <h2 className="text-sm font-semibold text-ink">Stock</h2>
          <label className="mt-2 block text-sm">
            <span className="mb-1 block font-medium text-ink">Low stock: a batch at or below</span>
            <input
              type="number"
              min={0}
              step={1}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="w-32 rounded-lg border border-line px-3 py-2"
            />{" "}
            <span className="text-grey-700">units</span>
          </label>
        </section>
        <button type="submit" disabled={busy} className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50">
          {busy ? "Saving…" : "Save settings"}
        </button>
      </form>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-white p-4 text-sm">
          <h2 className="font-semibold text-ink">Payment modes</h2>
          <ul className="mt-2 space-y-0.5 text-ink">{view?.paymentModes.map((m) => <li key={m}>{MODE_LABEL[m] ?? m}</li>)}</ul>
        </div>
        <div className="rounded-xl border border-line bg-white p-4 text-sm">
          <h2 className="font-semibold text-ink">Roles</h2>
          <ul className="mt-2 space-y-0.5 text-ink">{view?.roles.map((r) => <li key={r.role}>{r.label}</li>)}</ul>
        </div>
        <div className="rounded-xl border border-line bg-white p-4 text-sm">
          <h2 className="font-semibold text-ink">Product categories in use</h2>
          <ul className="mt-2 space-y-0.5 text-ink">
            {view?.productCategories.length ? view.productCategories.map((c) => <li key={c}>{c}</li>) : <li className="text-grey-600">None yet</li>}
          </ul>
        </div>
      </section>
      <p className="text-xs text-grey-600">Payment modes, roles and categories are read-only here.</p>
      </>
      )}
    </div>
  );
}
