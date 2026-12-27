"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import api from "@/lib/api";
import {
  ExistingCustomerRef,
  formatDate,
  formatInr,
  getErrorMessage,
  getPhoneConflict,
} from "./customer-utils";
import { Checkbox, StackTable } from "@bhini/ui";

type CustomerRow = {
  id: string;
  customerName: string;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  lastActivity: string | null;
  liveDues: number;
};

type ListResponse = {
  items: CustomerRow[];
  total: number;
  page: number;
  pageSize: number;
};

type CustomerForm = {
  customerName: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  paysAfterDelivery: boolean;
};

const emptyForm: CustomerForm = {
  customerName: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
  paysAfterDelivery: false,
};

const PAGE_SIZE = 25;

const inputClass =
  "w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-grey-600";

export default function CustomersPage() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<CustomerForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<ExistingCustomerRef[] | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Debounce the search box.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await api.get("/customers", {
          params: { q: query || undefined, page, pageSize: PAGE_SIZE },
        });
        if (!cancelled) setList(response.data?.data ?? null);
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err, "Could not load customers. Refresh the page and try again."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [query, page, reloadKey]);

  async function submit(confirmDifferentPerson = false) {
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const body = Object.fromEntries(
        Object.entries(form).filter(([, value]) => (typeof value === "string" ? value.trim() : value)),
      );
      await api.post("/customers", {
        ...body,
        ...(confirmDifferentPerson ? { confirmDifferentPerson: true } : {}),
      });
      setForm(emptyForm);
      setConflict(null);
      setShowForm(false);
      setSuccess("Customer added.");
      setReloadKey((key) => key + 1);
    } catch (err) {
      const existing = getPhoneConflict(err);
      if (existing) {
        setConflict(existing);
      } else {
        setError(getErrorMessage(err, "Could not add the customer."));
      }
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setConflict(null);
    submit(false);
  }

  const totalPages = list ? Math.max(1, Math.ceil(list.total / PAGE_SIZE)) : 1;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-grey-600">Operations</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Customers
          </h1>
          <p className="mt-2 text-sm text-grey-600">
            Search customers, see their dues and open a profile.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowForm((value) => !value);
            setConflict(null);
          }}
          className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white"
        >
          {showForm ? "Close form" : "Add customer"}
        </button>
        <Link href="/imports?kind=customers" className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-ink">
          Import from Excel
        </Link>
      </div>

      {error && (
        <div className="bh-error">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-leaf-200 bg-leaf-100 px-4 py-3 text-sm text-leaf-700">
          {success}
        </div>
      )}

      {showForm && (
        <section className="rounded-xl border border-line bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-ink">Add customer</h2>
          <p className="mt-1 text-sm text-grey-600">
            Phone can be typed in any format; it is matched on the 10-digit
            number.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="customerName" className="mb-1.5 block text-sm font-medium text-ink">
                Name
              </label>
              <input
                id="customerName"
                required
                maxLength={100}
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                className={inputClass}
                placeholder="Customer name"
              />
            </div>
            <div>
              <label htmlFor="phone" className="mb-1.5 block text-sm font-medium text-ink">
                Phone
              </label>
              <input
                id="phone"
                maxLength={20}
                value={form.phone}
                onChange={(e) => {
                  setForm({ ...form, phone: e.target.value });
                  setConflict(null);
                }}
                className={inputClass}
                placeholder="+91 90000 00000"
              />
            </div>
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputClass}
                placeholder="Optional"
              />
            </div>
            <div>
              <label htmlFor="address" className="mb-1.5 block text-sm font-medium text-ink">
                Address
              </label>
              <input
                id="address"
                maxLength={255}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className={inputClass}
                placeholder="Optional"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="notes" className="mb-1.5 block text-sm font-medium text-ink">
                Notes
              </label>
              <textarea
                id="notes"
                maxLength={500}
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className={inputClass}
                placeholder="Optional"
              />
            </div>

            <Checkbox className="md:col-span-2" checked={form.paysAfterDelivery}
              onChange={(e) => setForm({ ...form, paysAfterDelivery: e.target.checked })}
              label="Pays after delivery (their invoices say so, and Dues lists them separately)" />

            {conflict && (
              <div
                role="alert"
                className="rounded-lg border border-sand-200 bg-sand-100 p-4 text-sm text-sand-700 md:col-span-2"
              >
                <p className="font-semibold">Customer already exists</p>
                <p className="mt-1">
                  A customer with this phone exists:{" "}
                  {conflict.map((c) => c.customerName).join(", ")}.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {conflict.map((c) => (
                    <Link
                      key={c.id}
                      href={`/customers/${c.id}`}
                      className="rounded-lg border border-sand-700 bg-white px-3 py-1.5 font-medium text-sand-700 hover:bg-sand-100"
                    >
                      Open profile{conflict.length > 1 ? `: ${c.customerName}` : ""}
                    </Link>
                  ))}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => submit(true)}
                    className="rounded-lg bg-sand-700 px-3 py-1.5 font-medium text-white hover:bg-sand-700 disabled:opacity-50"
                  >
                    Add as a different person
                  </button>
                </div>
              </div>
            )}

            <div className="bh-actionbar flex gap-2 md:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save customer"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm(emptyForm);
                  setConflict(null);
                  setShowForm(false);
                }}
                className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-paper"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="rounded-xl border border-line bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="search"
            aria-label="Search customers"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone or email"
            className="w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-grey-600 sm:max-w-sm"
          />
          <p className="text-sm text-grey-600">
            {list ? `${list.total} customer${list.total === 1 ? "" : "s"}` : ""}
          </p>
        </div>

        <div className="overflow-x-auto">
          <StackTable><table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-paper text-grey-700">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Last activity</th>
                <th className="px-4 py-3 text-right">Live dues</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-grey-600">
                    Loading…
                  </td>
                </tr>
              )}
              {!loading && list?.items.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-grey-600">
                    No customers found.
                  </td>
                </tr>
              )}
              {!loading &&
                list?.items.map((customer) => (
                  <tr key={customer.id} className="hover:bg-paper">
                    <td className="px-4 py-3">
                      <Link
                        href={`/customers/${customer.id}`}
                        className="font-medium text-ink underline-offset-2 hover:underline"
                      >
                        {customer.customerName}
                      </Link>
                      {!customer.isActive && (
                        <span className="ml-2 rounded bg-paper px-1.5 py-0.5 text-xs text-grey-600">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-grey-700">{customer.phone ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-grey-700">
                      {formatDate(customer.lastActivity)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-medium ${
                        customer.liveDues > 0 ? "font-semibold text-sand-700" : "text-grey-700"
                      }`}
                    >
                      {formatInr(customer.liveDues)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table></StackTable>
        </div>

        <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-line px-3 py-1.5 text-ink hover:bg-paper disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-grey-600">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-line px-3 py-1.5 text-ink hover:bg-paper disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </section>
    </div>
  );
}
