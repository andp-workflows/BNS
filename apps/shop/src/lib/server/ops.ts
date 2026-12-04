/**
 * The server-only OPS client (no Next imports, so it can be unit tested).
 * Nothing here logs request bodies, phone numbers or tokens.
 */
/** Next bundles every route on its own, so one class can exist twice: compare by kind, not by identity. */
const kindOf = (e: unknown) => (e as { opsKind?: string } | null)?.opsKind;

export class OpsError extends Error {
  opsKind = "error";
  status: number;
  static [Symbol.hasInstance](e: unknown) {
    return kindOf(e) === "error";
  }
  constructor(status: number, message: string) {
    super(message);
    this.name = "OpsError";
    this.status = status;
  }
}
/** The OPS API did not answer (down, timeout, 5xx). */
export class OpsUnreachable extends Error {
  opsKind = "unreachable";
  static [Symbol.hasInstance](e: unknown) {
    return kindOf(e) === "unreachable" || kindOf(e) === "busy";
  }
  constructor(message = "OPS is not reachable") {
    super(message);
    this.name = "OpsUnreachable";
  }
}
/** The OPS request limit was hit. */
export class OpsBusy extends OpsUnreachable {
  opsKind = "busy";
  static [Symbol.hasInstance](e: unknown) {
    return kindOf(e) === "busy";
  }
  constructor() {
    super("OPS is busy");
    this.name = "OpsBusy";
  }
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}
export interface CallOptions {
  body?: unknown;
  token?: string;
  clientIp?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Request timeout: SHOP_OPS_TIMEOUT_MS, default 10 s. Staging sets 60000 because the free API sleeps and
 * takes about a minute to wake (TASK-22).
 */
export const opsTimeout = (env: Record<string, string | undefined> = process.env) => {
  const n = Number(env.SHOP_OPS_TIMEOUT_MS);
  return Number.isFinite(n) && n >= 1000 ? n : 10_000;
};

/** One call. Unwraps `{ data }`, maps failures to typed errors. A GET that gets no answer is tried once more. */
export async function opsCall<T>(base: string, method: string, path: string, o: CallOptions = {}): Promise<T> {
  let res: Response | undefined;
  for (let attempt = 0; !res; attempt++) {
    try {
      res = await (o.fetchImpl ?? fetch)(base + path, {
        method,
        cache: "no-store",
        signal: AbortSignal.timeout(o.timeoutMs ?? opsTimeout()),
        headers: {
          Accept: "application/json",
          ...(o.body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}),
          ...(o.clientIp ? { "X-Forwarded-For": o.clientIp } : {}),
        },
        body: o.body === undefined ? undefined : JSON.stringify(o.body),
      });
    } catch {
      // Only a GET is repeated: a POST may have reached OPS, and must not be sent twice.
      if (method !== "GET" || attempt >= 1) throw new OpsUnreachable();
    }
  }
  const raw = await res.text().catch(() => "");
  let json: { data?: unknown; message?: unknown } | null = null;
  try {
    json = raw ? JSON.parse(raw) : null;
  } catch {
    /* not JSON */
  }
  if (res.ok) {
    if (raw && !json) throw new OpsUnreachable();
    return (json && "data" in json ? json.data : json) as T;
  }
  if (res.status === 429) throw new OpsBusy();
  if (res.status >= 500) throw new OpsUnreachable();
  const m = json?.message;
  throw new OpsError(res.status, Array.isArray(m) ? m.join("; ") : typeof m === "string" ? m : `OPS answered ${res.status}`);
}

/** Expiry of a JWT in ms, or 0 when it cannot be read. */
export function jwtExpiry(token: string): number {
  try {
    return Number(JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")).exp) * 1000 || 0;
  } catch {
    return 0;
  }
}

/** The website service account: logs in, keeps the token in memory, refreshes it early, retries once on 401. */
export class OpsClient {
  private base: string;
  private email: string;
  private password: string;
  private fetchImpl?: typeof fetch;
  private tokens: Tokens | null = null;
  private pending: Promise<Tokens> | null = null;

  constructor(o: { base: string; email: string; password: string; fetchImpl?: typeof fetch }) {
    this.base = o.base;
    this.email = o.email;
    this.password = o.password;
    this.fetchImpl = o.fetchImpl;
  }

  private async obtain(): Promise<Tokens> {
    const old = this.tokens;
    if (old) {
      try {
        return await opsCall<Tokens>(this.base, "POST", "/auth/refresh", { body: { refreshToken: old.refreshToken }, fetchImpl: this.fetchImpl });
      } catch (e) {
        if (!(e instanceof OpsError)) throw e; // unreachable: do not burn a login attempt
      }
    }
    if (!this.email || !this.password) throw new OpsUnreachable("SHOP_OPS_EMAIL / SHOP_OPS_PASSWORD are not set");
    try {
      return await opsCall<Tokens>(this.base, "POST", "/auth/login", { body: { email: this.email, password: this.password }, fetchImpl: this.fetchImpl });
    } catch (e) {
      // A wrong service password is a setup fault, not something to show a customer.
      if (e instanceof OpsError) throw new OpsUnreachable("The website service account cannot log in");
      throw e;
    }
  }

  private async fresh(used?: string): Promise<string> {
    const t = this.tokens;
    if (t && t.accessToken !== used && jwtExpiry(t.accessToken) - Date.now() > 30_000) return t.accessToken;
    this.pending ??= this.obtain()
      .then((n) => (this.tokens = n))
      .catch((e) => {
        this.tokens = null;
        throw e;
      })
      .finally(() => (this.pending = null));
    return (await this.pending).accessToken;
  }

  async call<T>(method: string, path: string, o: { body?: unknown; clientIp?: string } = {}): Promise<T> {
    const token = await this.fresh();
    try {
      return await opsCall<T>(this.base, method, path, { ...o, token, fetchImpl: this.fetchImpl });
    } catch (e) {
      if (!(e instanceof OpsError) || e.status !== 401) throw e;
      return opsCall<T>(this.base, method, path, { ...o, token: await this.fresh(token), fetchImpl: this.fetchImpl });
    }
  }

  get<T>(path: string, o: { clientIp?: string } = {}) {
    return this.call<T>("GET", path, o);
  }
  post<T>(path: string, body: unknown, o: { clientIp?: string } = {}) {
    return this.call<T>("POST", path, { body, ...o });
  }
}
