"use client";

import { apiError } from "@/lib/money";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { BhiniMark, Button, FieldError, Logo, TextField } from "@bhini/ui";
import api from "@/lib/api";
import { setAccessToken, setRefreshToken } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // TASK-22: the staging API sleeps when idle and takes about a minute to wake; say so instead of a frozen button.
  const [slow, setSlow] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setLoading(true);
    setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), 3000);

    try {
      const response = await api.post("/auth/login", {
        email,
        password,
      });

      const accessToken = response.data?.data?.accessToken;

      const refreshToken = response.data?.data?.refreshToken;

      if (!accessToken) {
        throw new Error("Access token was not returned by the server.");
      }

      if (!refreshToken) {
        throw new Error("Refresh token was not returned by the server.");
      }

      setAccessToken(accessToken);
      setRefreshToken(refreshToken);

      router.push("/");
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response?.status;
      setError(status === 401 || status === 400 ? "The email or password is not right. Try again, or ask the Owner to reset your password." : apiError(err));
    } finally {
      clearTimeout(slowTimer);
      setSlow(false);
      setLoading(false);
    }
  }

  return (
    <main className="@container min-h-dvh">
      <div className="flex min-h-dvh flex-col @[1025px]:flex-row">
        {/* Desktop: leaf-700 brand panel with the leaf pattern. */}
        <section
          aria-hidden="true"
          className="bh-leaf relative hidden flex-1 flex-col justify-between overflow-hidden bg-leaf-700 p-12 text-white @[1025px]:flex"
        >
          <Logo tone="light" />
          <div className="max-w-md">
            <p className="font-display text-4xl font-extrabold leading-[1.05] tracking-[-0.035em]">
              Operations for Bhini Naturals.
            </p>
            <p className="mt-3 text-base text-leaf-200">Orders, batches, market days, packing and dues in one place.</p>
          </div>
          <BhiniMark size={280} className="pointer-events-none absolute -bottom-10 -right-10 text-white opacity-[0.08]" />
        </section>

        <section className="flex flex-1 items-center justify-center px-4 py-10 @[601px]:px-8 @[1025px]:max-w-[560px] @[1025px]:bg-white">
          <div className="w-full max-w-sm">
            <div className="mb-8 @[1025px]:hidden">
              <Logo />
            </div>

            <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-ink">Sign in</h1>
            <p className="mt-2 text-sm text-grey-600">Sign in to access the operations dashboard.</p>

            <form onSubmit={handleSubmit} className="mt-8 space-y-5">
              <TextField
                id="email"
                label="Email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                placeholder="Enter email"
              />

              <TextField
                id="password"
                label="Password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                placeholder="Enter password"
              />

              <FieldError>{error}</FieldError>

              <Button type="submit" size="lg" block loading={loading} disabled={loading}>
                {loading ? (slow ? "Connecting to server…" : "Signing in...") : "Sign in"}
              </Button>
              {slow && (
                <p role="status" data-testid="login-slow" className="text-sm text-grey-600">
                  The server is waking up. This can take up to a minute.
                </p>
              )}
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}
