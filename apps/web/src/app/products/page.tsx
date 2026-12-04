"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import AuditHistory from "@/components/AuditHistory";
import { StackTable, StatusPill } from "@bhini/ui";

type PackUnit = "G" | "ML" | "PCS";
type Approval = "PROVISIONAL" | "APPROVED";

interface Product {
  id: string;
  sku: string;
  productName: string;
  variantOrSize: string;
  category: string | null;
  description: string | null;
  packWeightValue: string | number | null;
  packWeightUnit: PackUnit | null;
  sellingPrice: string | number;
  isActive: boolean;
  isWebsiteAvailable: boolean;
  approvalStatus: Approval;
}

interface ProductForm {
  sku: string;
  productName: string;
  variantOrSize: string;
  category: string;
  description: string;
  packWeightValue: string;
  packWeightUnit: "" | PackUnit;
  sellingPrice: string;
  approvalStatus: Approval;
  isActive: boolean;
  isWebsiteAvailable: boolean;
}

const emptyForm: ProductForm = {
  sku: "",
  productName: "",
  variantOrSize: "",
  category: "",
  description: "",
  packWeightValue: "",
  packWeightUnit: "",
  sellingPrice: "",
  approvalStatus: "PROVISIONAL",
  isActive: true,
  isWebsiteAvailable: false,
};

const inputClass =
  "w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-grey-600 disabled:bg-paper";
const labelClass = "mb-1.5 block text-sm font-medium text-ink";

function getErrorMessage(error: unknown) {
  const message = (
    error as { response?: { data?: { message?: string | string[] } } }
  )?.response?.data?.message;
  if (Array.isArray(message)) return message.join(", ");
  return message || "Something went wrong. Please try again.";
}

const inr = (v: string | number) =>
  `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const packWeight = (p: Product) =>
  p.packWeightValue !== null && p.packWeightUnit
    ? `${Number(p.packWeightValue)} ${p.packWeightUnit === "PCS" ? "pcs" : p.packWeightUnit.toLowerCase()}`
    : "—";

function ApprovalBadge({ status }: { status: Approval }) {
  return status === "APPROVED" ? (
    <StatusPill tone="success" size="sm">APPROVED</StatusPill>
  ) : (
    <StatusPill tone="warning" size="sm">PROVISIONAL</StatusPill>
  );
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [q, setQ] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "true" | "false">("all");
  const [editing, setEditing] = useState<Product | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, me] = await Promise.all([
        api.get("/products", {
          params: {
            q: q.trim() || undefined,
            active: activeFilter === "all" ? undefined : activeFilter,
          },
        }),
        api.get("/users/me"),
      ]);
      setProducts(p.data?.data ?? []);
      setIsOwner(me.data?.data?.role === "ADMIN");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [q, activeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      load();
    }, 250);
    return () => clearTimeout(timer);
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      sku: p.sku,
      productName: p.productName,
      variantOrSize: p.variantOrSize,
      category: p.category ?? "",
      description: p.description ?? "",
      packWeightValue: p.packWeightValue === null ? "" : String(Number(p.packWeightValue)),
      packWeightUnit: p.packWeightUnit ?? "",
      sellingPrice: String(Number(p.sellingPrice)),
      approvalStatus: p.approvalStatus,
      isActive: p.isActive,
      isWebsiteAvailable: p.isWebsiteAvailable,
    });
    setShowForm(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    const payload: Record<string, unknown> = {
      sku: form.sku.trim(),
      productName: form.productName,
      variantOrSize: form.variantOrSize,
      sellingPrice: Number(form.sellingPrice),
      approvalStatus: form.approvalStatus,
      isActive: form.isActive,
      isWebsiteAvailable: form.isWebsiteAvailable,
      ...(form.category.trim() ? { category: form.category } : {}),
      ...(form.description.trim() ? { description: form.description } : {}),
      ...(form.packWeightValue && form.packWeightUnit
        ? { packWeightValue: Number(form.packWeightValue), packWeightUnit: form.packWeightUnit }
        : {}),
    };
    try {
      if (editing) {
        await api.patch(`/products/${editing.id}`, payload);
        setSuccess(`Saved ${form.productName} ${form.variantOrSize}.`);
      } else {
        await api.post("/products", payload);
        setSuccess(`Created ${form.productName} ${form.variantOrSize}.`);
      }
      setShowForm(false);
      setEditing(null);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const websiteAllowed = form.isActive && form.approvalStatus === "APPROVED";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-grey-600">Operations</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Products
          </h1>
          <p className="mt-2 text-sm text-grey-600">
            Product master. {isOwner ? "Only the Owner can add or edit products." : "Read-only for Staff."}
          </p>
        </div>
        {isOwner && (
          <div className="flex flex-wrap gap-2">
            <Link href="/imports?kind=products" className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-ink">
              Import from Excel
            </Link>
            <button type="button" onClick={openCreate}
              className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white">
              Add product
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="bh-error">{error}</div>
      )}
      {success && (
        <div className="rounded-lg border border-leaf-200 bg-leaf-100 px-4 py-3 text-sm text-leaf-700">{success}</div>
      )}

      {isOwner && showForm && (
        <section className="rounded-xl border border-line bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-ink">
            {editing ? `Edit ${editing.productName} ${editing.variantOrSize}` : "Add product"}
          </h2>
          <form onSubmit={save} className="mt-5 grid gap-4 md:grid-cols-4">
            <div>
              <label htmlFor="sku" className={labelClass}>SKU</label>
              <input id="sku" required pattern="[A-Z0-9\-]{3,40}" value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="productName" className={labelClass}>Name</label>
              <input id="productName" required value={form.productName}
                onChange={(e) => setForm({ ...form, productName: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="variantOrSize" className={labelClass}>Variant / size</label>
              <input id="variantOrSize" required value={form.variantOrSize}
                onChange={(e) => setForm({ ...form, variantOrSize: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="category" className={labelClass}>Category</label>
              <input id="category" value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="packWeightValue" className={labelClass}>Pack weight</label>
              <div className="flex gap-2">
                <input id="packWeightValue" type="number" min="0.01" step="0.01" value={form.packWeightValue}
                  onChange={(e) => setForm({ ...form, packWeightValue: e.target.value })} className={inputClass} />
                <select aria-label="Pack weight unit" value={form.packWeightUnit}
                  onChange={(e) => setForm({ ...form, packWeightUnit: e.target.value as ProductForm["packWeightUnit"] })}
                  className="rounded-lg border border-line px-2 text-sm">
                  <option value="">—</option>
                  <option value="G">g</option>
                  <option value="ML">ml</option>
                  <option value="PCS">pcs</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="sellingPrice" className={labelClass}>Selling price ₹</label>
              <input id="sellingPrice" required type="number" min="0" step="0.01" value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="approvalStatus" className={labelClass}>Approval</label>
              <select id="approvalStatus" value={form.approvalStatus}
                onChange={(e) => {
                  const approvalStatus = e.target.value as Approval;
                  setForm({
                    ...form,
                    approvalStatus,
                    isWebsiteAvailable: approvalStatus === "APPROVED" ? form.isWebsiteAvailable : false,
                  });
                }}
                className={inputClass}>
                <option value="PROVISIONAL">Provisional</option>
                <option value="APPROVED">Approved</option>
              </select>
            </div>
            <div className="flex flex-col justify-end gap-2 text-sm text-ink">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.isActive}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      isActive: e.target.checked,
                      isWebsiteAvailable: e.target.checked ? form.isWebsiteAvailable : false,
                    })
                  } />
                Active
              </label>
              <label className="flex items-center gap-2" title={websiteAllowed ? "" : "Needs Active + Approved"}>
                <input type="checkbox" checked={form.isWebsiteAvailable} disabled={!websiteAllowed}
                  onChange={(e) => setForm({ ...form, isWebsiteAvailable: e.target.checked })} />
                On website {websiteAllowed ? "" : "(needs Active + Approved)"}
              </label>
            </div>
            <div className="md:col-span-4">
              <label htmlFor="description" className={labelClass}>Description</label>
              <textarea id="description" rows={2} value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputClass} />
            </div>
            <div className="flex gap-2 md:col-span-4">
              <button type="submit" disabled={saving}
                className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink disabled:opacity-50">
                {saving ? "Saving…" : editing ? "Save changes" : "Create product"}
              </button>
              <button type="button" onClick={() => { setShowForm(false); setEditing(null); }}
                className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink">
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {isOwner && showForm && editing && (
        <AuditHistory
          key={editing.id}
          entityType="Product"
          entityId={editing.id}
          title={`History — ${editing.productName} ${editing.variantOrSize}`}
        />
      )}

      <section className="rounded-xl border border-line bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center">
          <input type="search" aria-label="Search products" placeholder="Search name, SKU or category"
            value={q} onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-lg border border-line px-3 py-2 text-sm sm:max-w-sm" />
          <select aria-label="Active filter" value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as typeof activeFilter)}
            className="rounded-lg border border-line px-3 py-2 text-sm">
            <option value="all">All</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
          <span className="text-sm text-grey-600 sm:ml-auto">{products.length} products</span>
        </div>
        <div className="overflow-x-auto">
          <StackTable><table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-paper text-grey-700">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Pack weight</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3">Approval</th>
                <th className="px-4 py-3">Status</th>
                {isOwner && <th className="px-4 py-3">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading && (
                <tr><td colSpan={8} className="px-4 py-6 text-center text-grey-600">Loading…</td></tr>
              )}
              {!loading && products.map((p) => (
                <tr key={p.id} className={p.isActive ? "" : "text-grey-600"}>
                  <td className="px-4 py-2.5 font-mono text-xs">{p.sku}</td>
                  <td className="px-4 py-2.5 font-medium text-ink">{p.productName} <span className="font-normal text-grey-600">{p.variantOrSize}</span></td>
                  <td className="px-4 py-2.5">{p.category ?? "—"}</td>
                  <td className="px-4 py-2.5">{packWeight(p)}</td>
                  <td className="px-4 py-2.5 text-right">{inr(p.sellingPrice)}</td>
                  <td className="px-4 py-2.5"><ApprovalBadge status={p.approvalStatus} /></td>
                  <td className="px-4 py-2.5">
                    {p.isActive ? "Active" : "Inactive"}
                    {p.isWebsiteAvailable && <span className="ml-1 text-xs text-leaf-700">· Web</span>}
                  </td>
                  {isOwner && (
                    <td className="px-4 py-2.5">
                      <button type="button" onClick={() => openEdit(p)} className="text-ink underline">
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table></StackTable>
        </div>
      </section>
    </div>
  );
}
