import assert from "node:assert/strict";
import { test } from "node:test";

import { findOrCreateCustomer, opsMode, placeOrder, recordPayment, toOrderView, trackOrder, type Ops, type OpsOrder } from "../src/lib/server/checkout.ts";
import { cached } from "../src/lib/server/cache.ts";
import { allow, clientIp } from "../src/lib/server/limit.ts";
import { OpsBusy, opsCall, OpsClient, OpsError, opsTimeout, OpsUnreachable } from "../src/lib/server/ops.ts";
import { demoProvider, gatewayStub, noneProvider, paymentProvider } from "../src/lib/server/pay.ts";
import { seal, unseal } from "../src/lib/server/seal.ts";

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const ORDER = "abcdef12-3456-4789-8abc-def012345678";
const form = { phone: "9000000001", name: "Synthetic Asha", address: "1 Synthetic Lane, Baner", pincode: "411045", city: "Pune", method: "UPI" };
const product = (id: string, price: number, more = {}) => ({ id, sku: id.slice(0, 4), productName: "Synthetic", variantOrSize: "80 g", category: "Soaps", sellingPrice: String(price), isActive: true, isWebsiteAvailable: true, approvalStatus: "APPROVED", ...more });

type Call = { method: string; path: string; body?: unknown };
function fakeOps(handler: (c: Call) => unknown): { ops: Ops; calls: Call[] } {
  const calls: Call[] = [];
  const run = async (c: Call) => {
    calls.push(c);
    const r = handler(c);
    if (r instanceof Error) throw r;
    return r as never;
  };
  return { calls, ops: { get: (path) => run({ method: "GET", path }), post: (path, body) => run({ method: "POST", path, body }) } };
}
const customer = (id: string, name: string, phone = "9000000001", more = {}) => ({ id, customerName: name, phoneNormalized: phone, isActive: true, mergedIntoId: null, createdAt: "2026-01-01T00:00:00Z", ...more });
const shopOps = (o: { customers?: unknown[]; available?: number; order?: (c: Call) => unknown; onCustomer?: (c: Call) => unknown } = {}) =>
  fakeOps((c) => {
    if (c.path.startsWith("/products")) return [product(P1, 150), product(P2, 235)];
    if (c.path.startsWith("/orders/availability")) return c.path.split("=")[1].split(",").map((productId) => ({ productId, available: o.available ?? 6 }));
    if (c.path.startsWith("/customers") && c.method === "GET") return { items: o.customers ?? [] };
    if (c.path === "/customers") return o.onCustomer ? o.onCustomer(c) : { id: "new-customer" };
    if (c.path === "/orders") return o.order ? o.order(c) : { id: ORDER, total: "300" };
    throw new Error(`unexpected ${c.method} ${c.path}`);
  });

// ---------- price never comes from the client ----------
test("a price, total or name sent by the browser never reaches OPS", async () => {
  const { ops, calls } = shopOps();
  const r = await placeOrder(ops, { bag: [{ productId: P1, quantity: 2, price: 1, unitPrice: 1, name: "x" }], form: { ...form, total: 1 }, total: 1 } as never);
  assert.equal(r.kind, "ok");
  assert.equal(r.kind === "ok" && r.total, 300); // OPS total
  const sent = calls.find((c) => c.method === "POST" && c.path === "/orders")!.body as Record<string, unknown>;
  assert.deepEqual(sent.items, [{ productId: P1, quantity: 2 }]);
  assert.equal(sent.orderType, "WEBSITE");
  assert.ok(!JSON.stringify(sent.items).includes("rice"));
});

test("a product that is not on the website, not approved or has no price cannot be bought", async () => {
  for (const bad of [{ isWebsiteAvailable: false }, { approvalStatus: "PROVISIONAL" }, { isActive: false }, { sellingPrice: "0" }]) {
    const { ops, calls } = fakeOps((c) => (c.path.startsWith("/products") ? [product(P1, 150, bad)] : [{ productId: P1, available: 50 }]));
    assert.deepEqual(await placeOrder(ops, { bag: [{ productId: P1, quantity: 1 }], form }), { kind: "stock", lines: [{ productId: P1, available: 0 }] });
    assert.ok(!calls.some((c) => c.method === "POST"));
  }
});

// ---------- stock / 409 ----------
test("more than available is refused before anything is created", async () => {
  const { ops, calls } = shopOps({ available: 1 });
  assert.deepEqual(await placeOrder(ops, { bag: [{ productId: P1, quantity: 2 }], form }), { kind: "stock", lines: [{ productId: P1, available: 1 }] });
  assert.ok(!calls.some((c) => c.method === "POST"));
});

test("409 from OPS (someone took the last units) returns the updated amounts", async () => {
  let asked = 0;
  const { ops } = fakeOps((c) => {
    if (c.path.startsWith("/products")) return [product(P1, 150)];
    if (c.path.startsWith("/orders/availability")) return [{ productId: P1, available: asked++ === 0 ? 2 : 0 }];
    if (c.method === "GET") return { items: [customer("c1", "Synthetic Asha")] };
    return new OpsError(409, "Not enough stock for Synthetic 80 g: 0 available");
  });
  assert.deepEqual(await placeOrder(ops, { bag: [{ productId: P1, quantity: 2 }], form }), { kind: "stock", lines: [{ productId: P1, available: 0 }] });
});

test("an invalid form never calls OPS", async () => {
  const { ops, calls } = shopOps();
  const r = await placeOrder(ops, { bag: [{ productId: P1, quantity: 1 }], form: { ...form, phone: "123" } });
  assert.equal(r.kind, "invalid");
  assert.equal(calls.length, 0);
});

// ---------- customers ----------
test("a known phone reuses the customer (same name first, else the oldest); a new phone creates one", async () => {
  const two = [customer("young", "Synthetic Asha", "9000000001", { createdAt: "2026-05-01T00:00:00Z" }), customer("old", "Synthetic Ravi")];
  const f = { ...form, method: "UPI" as const };
  assert.equal(await findOrCreateCustomer(shopOps({ customers: two }).ops, f), "young");
  assert.equal(await findOrCreateCustomer(shopOps({ customers: two }).ops, { ...f, name: "Someone Else" }), "old");
  // a search hit on another number, a merged or an inactive customer is not a match
  const noise = [customer("x", "Synthetic Asha", "9000000011"), customer("m", "Synthetic Asha", "9000000001", { mergedIntoId: "y" }), customer("i", "Synthetic Asha", "9000000001", { isActive: false })];
  const { ops, calls } = shopOps({ customers: noise });
  assert.equal(await findOrCreateCustomer(ops, f), "new-customer");
  assert.equal(calls.filter((c) => c.method === "POST").length, 1);
});

test("two checkouts with the same new phone at once: the second uses the first customer", async () => {
  let n = 0;
  const { ops } = fakeOps((c) => (c.method === "GET" ? { items: n++ === 0 ? [] : [customer("first", "Synthetic Asha")] } : new OpsError(409, "exists")));
  assert.equal(await findOrCreateCustomer(ops, { ...form, method: "UPI" }), "first");
});

// ---------- payments ----------
test("payment mode mapping and full OPS total; a paid order is not paid twice", async () => {
  assert.deepEqual([opsMode("UPI"), opsMode("CARD"), opsMode("NETBANKING")], ["UPI", "HDFC", "HDFC"]);
  const unpaid = fakeOps((c) => (c.method === "GET" ? { paymentStatus: "UNPAID", status: "PENDING", total: "385" } : {}));
  assert.equal(await recordPayment(unpaid.ops, ORDER, "CARD"), "paid");
  assert.deepEqual(unpaid.calls[1].body, { orderId: ORDER, mode: "HDFC", amount: 385 });
  const paid = fakeOps(() => ({ paymentStatus: "PAID", status: "PENDING", total: "385" }));
  assert.equal(await recordPayment(paid.ops, ORDER, "UPI"), "paid");
  assert.equal(paid.calls.length, 1);
  const cancelled = fakeOps(() => ({ paymentStatus: "UNPAID", status: "CANCELLED", total: "385" }));
  assert.equal(await recordPayment(cancelled.ops, ORDER, "UPI"), "cancelled");
  let g = 0;
  const raced = fakeOps((c) => (c.method === "GET" ? { paymentStatus: g++ ? "PAID" : "UNPAID", status: "PENDING", total: "385" } : new OpsError(409, "Payment already exists")));
  assert.equal(await recordPayment(raced.ops, ORDER, "UPI"), "paid");
});

test("providers: demo needs a local API and SHOP_DEMO; none by default; gateways are stubs", async () => {
  const local = "http://localhost:4000";
  assert.equal(paymentProvider({}).id, "none");
  assert.equal(paymentProvider({ SHOP_PAYMENT_PROVIDER: "demo", SHOP_OPS_API_URL: local, SHOP_DEMO: "1" }).id, "demo");
  assert.throws(() => paymentProvider({ SHOP_PAYMENT_PROVIDER: "demo", SHOP_OPS_API_URL: "https://ops.example.com", SHOP_DEMO: "1" }));
  assert.throws(() => paymentProvider({ SHOP_PAYMENT_PROVIDER: "demo", SHOP_OPS_API_URL: local }));
  // TASK-22 (D93): the staging site may use demo payments against its remote API, only with STAGING=1 and SHOP_DEMO=1.
  const remote = "https://bhini-staging-api.onrender.com";
  assert.equal(paymentProvider({ SHOP_PAYMENT_PROVIDER: "demo", SHOP_OPS_API_URL: remote, SHOP_DEMO: "1", STAGING: "1" }).id, "demo");
  assert.throws(() => paymentProvider({ SHOP_PAYMENT_PROVIDER: "demo", SHOP_OPS_API_URL: remote, STAGING: "1" }));
  assert.throws(() => paymentProvider({ SHOP_PAYMENT_PROVIDER: "demo", SHOP_OPS_API_URL: remote, SHOP_DEMO: "1", STAGING: "true" }));
  assert.throws(() => paymentProvider({ SHOP_PAYMENT_PROVIDER: "other" }));
  await assert.rejects(gatewayStub("razorpay").createPayment({ orderId: ORDER, total: 1, method: "UPI" }));
  const none = fakeOps(() => assert.fail("none must not call OPS"));
  assert.equal(await noneProvider.confirm(none.ops, { orderId: ORDER, total: 1, method: "UPI" }, "pay"), "unpaid");
  assert.equal(await demoProvider.confirm(none.ops, { orderId: ORDER, total: 1, method: "UPI" }, "fail"), "failed");
});

// ---------- track order ----------
const order = (more = {}): OpsOrder => ({ id: ORDER, customerId: "c1", orderType: "WEBSITE", status: "CONFIRMED", createdAt: "2026-11-25T04:00:00Z", items: [{ productId: P1, quantity: "2", unitPrice: "150", product: { productName: "Synthetic", variantOrSize: "80 g" } }], packaging: { status: "PACKED" }, dispatch: null, paymentStatus: "PAID", total: "300", ...more });
test("track order needs the right phone AND the right order number; the view holds no personal data", async () => {
  const full = { ...order(), customer: { customerName: "Synthetic Asha", phone: "9000000001", address: "1 Synthetic Lane" }, notes: "Deliver to: Synthetic Asha, 1 Synthetic Lane" };
  const make = (orders: unknown[] = [full]) => fakeOps((c) => (c.path.startsWith("/customers") ? { items: [customer("c1", "Synthetic Asha")] } : c.path.startsWith("/orders?") ? orders : full));
  const ok = await trackOrder(make().ops, { phone: "90000 00001", number: "#ABCDEF12" });
  assert.equal(ok?.number, "ABCDEF12");
  const text = JSON.stringify(ok);
  for (const secret of ["Asha", "9000000001", "Lane", "Deliver to", "c1"]) assert.ok(!text.includes(secret), secret);
  assert.deepEqual(ok?.steps.map((s) => s.done), [true, true, true, false, false]);
  assert.equal(await trackOrder(make().ops, { phone: "9000000001", number: "99999999" }), null);
  assert.equal(await trackOrder(make().ops, { phone: "9000000002", number: "ABCDEF12" }), null); // other phone
  assert.equal(await trackOrder(make([{ ...full, orderType: "DIRECT" }]).ops, { phone: "9000000001", number: "ABCDEF12" }), null);
  assert.equal(await trackOrder(make([{ ...full, customerId: "other" }]).ops, { phone: "9000000001", number: "ABCDEF12" }), null);
  const none = make();
  assert.equal(await trackOrder(none.ops, { phone: "9000000001", number: "ABCD" }), null); // too short: no prefix guessing
  assert.equal(none.calls.length, 0);
});

test("order timeline", () => {
  const steps = (m: object) => toOrderView(order({ packaging: null, ...m })).steps.map((s) => (s.done ? 1 : 0)).join("");
  assert.equal(steps({ status: "PENDING" }), "10000");
  assert.equal(steps({ status: "CONFIRMED" }), "11000");
  assert.equal(steps({ status: "CONFIRMED", packaging: { status: "PACKED" } }), "11100");
  assert.equal(steps({ status: "DISPATCHED", dispatch: { status: "DISPATCHED" } }), "11110");
  assert.equal(steps({ status: "DELIVERED", dispatch: { status: "DELIVERED" } }), "11111");
  assert.equal(toOrderView(order({ status: "CANCELLED" })).cancelled, true);
});

// ---------- OPS client: login, refresh, 401, errors ----------
const jwt = (secs: number, n = 0) => `h.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + secs, n })).toString("base64url")}.s`;
const reply = (status: number, body: unknown) => new Response(body === undefined ? "" : JSON.stringify(body), { status });
type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;
const fetchOf = (h: Handler) => ((url: string, init: RequestInit) => Promise.resolve(h(String(url).replace("http://ops", ""), init))) as unknown as typeof fetch;
const client = (h: Handler) => new OpsClient({ base: "http://ops", email: "svc@bhini.test", password: "pw", fetchImpl: fetchOf(h) });
const auth = (i: RequestInit) => (i.headers as Record<string, string>).Authorization;

test("the service account logs in once for parallel calls and unwraps data", async () => {
  let logins = 0;
  const t = jwt(900);
  const c = client((u, i) => (u === "/auth/login" ? (logins++, reply(200, { data: { accessToken: t, refreshToken: "r1" } })) : (assert.equal(auth(i), `Bearer ${t}`), reply(200, { data: [1] }))));
  assert.deepEqual(await Promise.all([c.get("/a"), c.get("/b"), c.get("/c")]), [[1], [1], [1]]);
  assert.equal(logins, 1);
});

test("the token is refreshed before it expires, and login is the fallback when refresh is refused", async () => {
  const log: string[] = [];
  let refreshOk = true;
  const c = client((u) => {
    log.push(u);
    if (u === "/auth/login") return reply(200, { data: { accessToken: jwt(5, log.length), refreshToken: "r1" } }); // about to expire
    if (u === "/auth/refresh") return refreshOk ? reply(200, { data: { accessToken: jwt(5, log.length), refreshToken: "r2" } }) : reply(401, { message: "no" });
    return reply(200, { data: 1 });
  });
  await c.get("/a");
  await c.get("/b");
  refreshOk = false;
  await c.get("/c");
  assert.deepEqual(log, ["/auth/login", "/a", "/auth/refresh", "/b", "/auth/refresh", "/auth/login", "/c"]);
});

test("a 401 is retried exactly once with a new token; a second 401 is returned", async () => {
  let hits = 0;
  let always = false;
  const c = client((u) => {
    if (u.startsWith("/auth/")) return reply(200, { data: { accessToken: jwt(900, ++hits), refreshToken: `r${hits}` } });
    return always || hits < 2 ? reply(401, { message: "expired" }) : reply(200, { data: "ok" });
  });
  assert.equal(await c.get("/a"), "ok");
  always = true;
  await assert.rejects(c.get("/a"), (e: OpsError) => e.status === 401);
});

test("errors are typed: 4xx with words, 429 busy, 5xx and network unreachable; a bad service password is not a customer error", async () => {
  const call = (h: Handler) => opsCall("http://ops", "GET", "/x", { fetchImpl: fetchOf(h) });
  await assert.rejects(call(() => reply(400, { message: ["a", "b"] })), (e: OpsError) => e instanceof OpsError && e.message === "a; b");
  await assert.rejects(call(() => reply(429, {})), OpsBusy);
  await assert.rejects(call(() => reply(503, {})), OpsUnreachable);
  await assert.rejects(call(() => new Response("<html>")), OpsUnreachable);
  await assert.rejects(call(() => { throw new Error("ECONNREFUSED"); }), OpsUnreachable);
  await assert.rejects(client(() => reply(401, { message: "Invalid email or password" })).get("/a"), OpsUnreachable);
});

test("TASK-22: a GET with no answer is tried once more, a POST never; the timeout comes from SHOP_OPS_TIMEOUT_MS", async () => {
  let n = 0;
  const flaky: Handler = () => (n++ === 0 ? (() => { throw new Error("timeout"); })() : reply(200, { data: "woke" }));
  assert.equal(await opsCall("http://ops", "GET", "/x", { fetchImpl: fetchOf(flaky) }), "woke");
  assert.equal(n, 2);
  n = 0;
  await assert.rejects(opsCall("http://ops", "GET", "/x", { fetchImpl: fetchOf(() => { n++; throw new Error("down"); }) }), OpsUnreachable);
  assert.equal(n, 2);
  n = 0;
  await assert.rejects(opsCall("http://ops", "POST", "/orders", { body: {}, fetchImpl: fetchOf(() => { n++; throw new Error("timeout"); }) }), OpsUnreachable);
  assert.equal(n, 1);
  assert.equal(opsTimeout({}), 10_000);
  assert.equal(opsTimeout({ SHOP_OPS_TIMEOUT_MS: "60000" }), 60_000);
  assert.equal(opsTimeout({ SHOP_OPS_TIMEOUT_MS: "abc" }), 10_000);
});

test("errors are recognised across bundles (by kind, not by class identity)", () => {
  const twin = Object.assign(new Error("x"), { opsKind: "unreachable" });
  assert.ok(twin instanceof OpsUnreachable && !(twin instanceof OpsError) && !(twin instanceof OpsBusy));
  assert.ok(new OpsBusy() instanceof OpsUnreachable && new OpsBusy() instanceof OpsBusy);
  assert.ok(new OpsError(409, "x") instanceof OpsError && !(new OpsError(409, "x") instanceof OpsUnreachable));
  assert.ok(!(new Error("x") instanceof OpsError) && !((null as unknown) instanceof OpsError));
});

test("sealed cookies: unreadable, tamper-proof, expire, and need a real secret", () => {
  const secret = "s".repeat(32);
  const v = seal({ at: "header.payload.sig" }, secret, 1000);
  assert.ok(!v.includes("header") && !Buffer.from(v, "base64url").toString("latin1").includes("payload"));
  assert.deepEqual(unseal(v, secret), { at: "header.payload.sig" });
  assert.equal(unseal(v, "t".repeat(32)), null);
  assert.equal(unseal(`${v.slice(0, -3)}AAA`, secret), null);
  assert.equal(unseal(v, secret, Date.now() + 2000), null);
  assert.equal(unseal(undefined, secret), null);
  assert.throws(() => seal(1, "short", 1000));
});

test("rate limit per address; the last X-Forwarded-For entry is the one our side wrote", () => {
  const k = `t:${Math.random()}`;
  assert.deepEqual([1, 2, 3].map(() => allow(k, 2, 1000, 0)), [true, true, false]);
  assert.equal(allow(k, 2, 1000, 1001), true);
  assert.equal(clientIp(new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" })), "2.2.2.2");
  assert.equal(clientIp(new Headers()), "local");
});

test("cache: one load in flight, reloads after the time or a drop, and a failure is not kept", async () => {
  let n = 0;
  let t = 0;
  let boom = false;
  const get = cached(100, async () => { if (boom) throw new Error("x"); return ++n; }, () => t);
  assert.deepEqual(await Promise.all([get(), get()]), [1, 1]);
  t = 50;
  assert.equal(await get(), 1);
  get.drop();
  assert.equal(await get(), 2);
  t = 500;
  boom = true;
  await assert.rejects(get());
  boom = false;
  assert.equal(await get(), 3);
});
