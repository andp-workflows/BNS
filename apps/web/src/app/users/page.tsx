"use client";

import { FormEvent, useEffect, useState } from "react";
import api from "@/lib/api";
import { StackTable } from "@bhini/ui";

type Role = "ADMIN" | "EMPLOYEE";

interface User {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  isActive: boolean;
  lastLogin: string | null;
}

const emptyCreate = { fullName: "", email: "", password: "" };

export default function UsersPage() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [createForm, setCreateForm] = useState(emptyCreate);
  const [editing, setEditing] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadUsers() {
    const response = await api.get("/users");
    setUsers(response.data?.data ?? []);
  }

  useEffect(() => {
    async function load() {
      try {
        const meResponse = await api.get("/users/me");
        const me = meResponse.data?.data as User;
        setCurrentUser(me);

        if (me.role === "ADMIN") {
          await loadUsers();
        }
      } catch {
        setError("Unable to load users.");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  async function createStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    try {
      await api.post("/users", { ...createForm, role: "EMPLOYEE" });
      setCreateForm(emptyCreate);
      await loadUsers();
    } catch {
      setError("Could not create the Staff account.");
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setError("");

    try {
      await api.patch(`/users/${editing.id}`, {
        fullName: editing.fullName,
        role: editing.role,
      });
      setEditing(null);
      await loadUsers();
    } catch {
      setError("Could not update the user.");
    }
  }

  async function toggleActive(user: User) {
    setError("");
    try {
      await api.patch(`/users/${user.id}`, { isActive: !user.isActive });
      await loadUsers();
    } catch {
      setError("Could not change account access.");
    }
  }

  async function resetPassword(user: User) {
    const newPassword = window.prompt(
      `New password for ${user.fullName} (8–72 characters)`,
    );
    if (!newPassword) return;

    setError("");
    try {
      await api.post(`/users/${user.id}/reset-password`, { newPassword });
    } catch {
      setError("Could not reset the password.");
    }
  }

  if (loading) return <p className="text-sm text-grey-600">Loading…</p>;

  if (currentUser?.role !== "ADMIN") {
    return (
      <section className="rounded-xl border border-sand-200 bg-sand-100 p-6">
        <h1 className="text-xl font-semibold text-ink">Not permitted</h1>
        <p className="mt-2 text-sm text-ink">
          Only the Owner can manage user accounts.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-ink">Users &amp; Roles</h1>
        <p className="mt-1 text-sm text-grey-600">
          Create Staff accounts and manage access.
        </p>
      </div>

      {error && (
        <div className="bh-error">
          {error}
        </div>
      )}

      <form
        onSubmit={createStaff}
        className="grid gap-4 rounded-xl border border-line bg-white p-5 md:grid-cols-4"
      >
        <input
          required
          value={createForm.fullName}
          onChange={(event) =>
            setCreateForm({ ...createForm, fullName: event.target.value })
          }
          placeholder="Full name"
          className="rounded-lg border border-line px-3 py-2 text-sm"
        />
        <input
          required
          type="email"
          value={createForm.email}
          onChange={(event) =>
            setCreateForm({ ...createForm, email: event.target.value })
          }
          placeholder="Email"
          className="rounded-lg border border-line px-3 py-2 text-sm"
        />
        <input
          required
          type="password"
          minLength={8}
          maxLength={72}
          value={createForm.password}
          onChange={(event) =>
            setCreateForm({ ...createForm, password: event.target.value })
          }
          placeholder="Temporary password"
          className="rounded-lg border border-line px-3 py-2 text-sm"
        />
        <button className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-semibold text-ink">
          Create Staff
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        <StackTable><table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-paper text-grey-700">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Last login</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((user) => (
              <tr key={user.id}>
                <td className="px-4 py-3 font-medium text-ink">
                  {user.fullName}
                </td>
                <td className="px-4 py-3 text-grey-700">{user.email}</td>
                <td className="px-4 py-3">
                  {user.role === "ADMIN" ? "Owner" : "Staff"}
                </td>
                <td className="px-4 py-3">
                  {user.isActive ? "Active" : "Inactive"}
                </td>
                <td className="px-4 py-3 text-grey-700">
                  {user.lastLogin
                    ? new Date(user.lastLogin).toLocaleString()
                    : "Never"}
                </td>
                <td className="space-x-2 px-4 py-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setEditing({ ...user })}
                    className="text-ink underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={user.id === currentUser.id}
                    onClick={() => toggleActive(user)}
                    className="text-ink underline disabled:text-grey-600"
                  >
                    {user.isActive ? "Deactivate" : "Activate"}
                  </button>
                  <button
                    type="button"
                    onClick={() => resetPassword(user)}
                    className="text-ink underline"
                  >
                    Reset password
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></StackTable>
      </div>

      {editing && (
        <form
          onSubmit={saveEdit}
          className="grid gap-4 rounded-xl border border-line bg-white p-5 md:grid-cols-3"
        >
          <input
            required
            value={editing.fullName}
            onChange={(event) =>
              setEditing({ ...editing, fullName: event.target.value })
            }
            className="rounded-lg border border-line px-3 py-2 text-sm"
          />
          <select
            value={editing.role}
            disabled={editing.id === currentUser.id}
            onChange={(event) =>
              setEditing({ ...editing, role: event.target.value as Role })
            }
            className="rounded-lg border border-line px-3 py-2 text-sm"
          >
            <option value="EMPLOYEE">Staff</option>
            <option value="ADMIN">Owner</option>
          </select>
          <div className="flex gap-2">
            <button className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-semibold text-ink">
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-line px-4 py-2 text-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
