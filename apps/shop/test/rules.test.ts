import assert from "node:assert/strict";
import { test } from "node:test";

import { applyFilters, bestBeforeByProduct, buildCatalogue, carouselItems, carouselPick, defaultVariant, filterQuery, freshPicks, noFilters, packSizes, priceLines, readFilters, related, withPhotos, type OpsProduct } from "../src/lib/catalogue.ts";
import { photosFor } from "../src/lib/photos.ts";
import { bestBeforeText, inr, todayIst } from "../src/lib/format.ts";
import { deliveryFor, orderNumber, orderNumberKey, parseBag, phoneDigits, pincodeDigits, stockState, stockText, validateCheckout } from "../src/lib/rules.ts";

const uuid = (n: number) => `${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`;
let n = 0;
const p = (productName: string, variantOrSize: string, category: string, sellingPrice: number, more: Partial<OpsProduct> = {}): OpsProduct => ({ id: uuid(++n), sku: `S-${n}`, productName, variantOrSize, category, sellingPrice, isActive: true, isWebsiteAvailable: true, approvalStatus: "APPROVED", ...more });
const list = [
  p("Hair Oil", "180 g", "Hair Care", 410), p("Hair Oil", "45 g", "Hair Care", 145), p("Hair Oil", "90 g", "Hair Care", 235),
  p("Haldi Chandan", "80 g", "Soaps - Regular Cold Process", 115), p("Coconut Delight", "80 g", "Soaps - Premium", 150),
  p("Lip Balm - Rose", "stick", "Face & Body Care", 130), p("Lipstick - Nude", "stick", "Lipsticks", 300),
  p("Henna", "100 g", "Hair Dye", 360), p("Adult Bamboo Toothbrush", "piece", "Bamboo & Accessories", 70),
  p("Face & Body Lotion", "50 g", "Face & Body Care", 150),
  p("No price yet", "80 g", "Soaps", 0), p("Hidden", "80 g", "Soaps", 10, { isWebsiteAvailable: false }), p("Off", "80 g", "Soaps", 10, { isActive: false }), p("Draft", "80 g", "Soaps", 10, { approvalStatus: "PROVISIONAL" }),
];
const avail = list.map((x, i) => ({ productId: x.id, available: i === 1 ? 0 : i === 4 ? 6 : 20 }));
const cat = buildCatalogue(list, avail, [{ productId: list[0].id, expiryDate: "2027-08-01T00:00:00Z", currentQuantity: 5 }], "2026-11-25");
const find = (name: string) => cat.find((x) => x.name === name)!;

test("phone: exactly 10 digits starting 6–9; pincode: 6 digits", () => {
  assert.equal(phoneDigits("98765 43210"), "9876543210");
  for (const bad of ["987654321", "98765432100", "1234567890", "+919876543210", "98765abcde", "", null, 9876543210]) assert.equal(phoneDigits(bad), null, String(bad));
  assert.equal(pincodeDigits("411045"), "411045");
  for (const bad of ["41104", "4110456", "41104a", "", null]) assert.equal(pincodeDigits(bad), null);
});

test("delivery: only the configured areas, with the demo rule", () => {
  assert.deepEqual(deliveryFor("411045"), { ok: true, charge: 0, label: "Free delivery in Pune (demo rule)" });
  assert.equal(deliveryFor("560001").ok, false);
  assert.equal(deliveryFor("12").ok, false);
});

test("checkout form: every field, limits, control characters removed", () => {
  const ok = { phone: "9000000001", name: " Synthetic  Asha ", address: "1 Synthetic\nLane, Baner", pincode: "411045", city: "Pune", method: "CARD" };
  const r = validateCheckout(ok);
  assert.ok(r.ok && r.form.name === "Synthetic Asha" && r.form.address === "1 Synthetic Lane, Baner");
  const bad = validateCheckout({});
  assert.ok(!bad.ok);
  assert.deepEqual(Object.keys(bad.ok ? {} : bad.errors).sort(), ["address", "city", "method", "name", "phone", "pincode"]);
  for (const [k, v] of [["name", "x".repeat(101)], ["address", "x".repeat(201)], ["city", "x".repeat(51)], ["method", "CASH"], ["pincode", "560001"]] as const) {
    const x = validateCheckout({ ...ok, [k]: v });
    assert.ok(!x.ok && x.errors[k], k);
  }
});

test("bag: ids and whole quantities only; same product is added up", () => {
  assert.deepEqual(parseBag([{ productId: uuid(1), quantity: 2, price: 1 }, { productId: uuid(1), quantity: 1 }]), [{ productId: uuid(1), quantity: 3 }]);
  for (const bad of [null, [], {}, [{ productId: "x", quantity: 1 }], [{ productId: uuid(1), quantity: 0 }], [{ productId: uuid(1), quantity: 1.5 }], [{ productId: uuid(1), quantity: "2" }], [{ productId: uuid(1), quantity: 100 }], [null]]) assert.equal(parseBag(bad), null);
});

test("stock words: Only N left for 1–6, Sold out at 0", () => {
  assert.deepEqual([0, 1, 6, 7].map(stockState), ["out", "low", "low", "in"]);
  assert.deepEqual([0, 1, 6, 7].map(stockText), ["Sold out", "Only 1 left", "Only 6 left", "In stock"]);
});

test("order number is the first 8 characters, as OPS shows it", () => {
  assert.equal(orderNumber("abcdef12-3456-4789-8abc-def012345678"), "ABCDEF12");
  assert.equal(orderNumberKey(" #ABCDEF12 "), "abcdef12");
  for (const bad of ["abc", "abcdef123", "zzzzzzzz", "", null, "%"]) assert.equal(orderNumberKey(bad), null);
});

test("sizes of one product become one item, smallest first; price 0 and not-allowed products are left out", () => {
  assert.deepEqual(find("Hair Oil").variants.map((v) => v.size), ["45 g", "90 g", "180 g"]);
  assert.equal(cat.length, 8);
  for (const gone of ["No price yet", "Hidden", "Off", "Draft"]) assert.ok(!find(gone));
  assert.equal(new Set(cat.map((x) => x.slug)).size, cat.length);
});

test("categories: lips by name too, dye is not hair care", () => {
  assert.deepEqual(["Lip Balm - Rose", "Lipstick - Nude", "Henna", "Hair Oil", "Face & Body Lotion", "Adult Bamboo Toothbrush", "Haldi Chandan"].map((x) => find(x).cat), ["lips", "lips", "hair-dye", "hair-care", "face-body", "bamboo", "soaps"]);
});

test("card shows the first size in stock", () => {
  assert.equal(defaultVariant(find("Hair Oil")).size, "90 g"); // 45 g is sold out
});

test("best before: nearest batch with stock, not expired", () => {
  const b = (expiryDate: string, currentQuantity: number) => ({ productId: "a", expiryDate, currentQuantity });
  assert.equal(bestBeforeByProduct([b("2027-05-01T00:00:00Z", 3), b("2027-02-01T00:00:00Z", 1), b("2027-01-01T00:00:00Z", 0), b("2026-11-01T00:00:00Z", 9)], "2026-11-25").get("a"), "2027-02-01");
  assert.equal(bestBeforeText("2027-08-01"), "Best before 01-08-2027");
  assert.equal(bestBeforeText("2099-12-31"), "No expiry");
  assert.equal(bestBeforeText(null), "");
});

test("filters really filter, at size level", () => {
  const names = (f: object) => applyFilters(cat, { ...noFilters, ...f }, new Set(["hair-oil"])).map((s) => `${s.item.name} ${s.variant.size}`);
  assert.deepEqual(names({ cat: "hair-dye" }), ["Henna 100 g"]);
  assert.deepEqual(names({ q: "hair OIL" }), ["Hair Oil 90 g"]);
  assert.deepEqual(names({ q: "nothing" }), []);
  assert.deepEqual(names({ price: ["u150"], cat: "hair-care" }), ["Hair Oil 45 g"]); // the matching size is shown
  assert.deepEqual(names({ price: ["u150"], cat: "hair-care", stock: true }), []); // and it is sold out
  assert.deepEqual(names({ price: ["a300"] }).sort(), ["Hair Oil 180 g", "Henna 100 g"]);
  assert.deepEqual(names({ pack: ["180 g"] }), ["Hair Oil 180 g"]);
  assert.deepEqual(names({ routine: "natural-hair-colour" }), ["Henna 100 g"]);
  assert.deepEqual(names({ wish: true }), ["Hair Oil 90 g"]);
  const prices = (sort: "low" | "high") => applyFilters(cat, { ...noFilters, sort }).map((s) => s.variant.price);
  assert.deepEqual(prices("low"), [...prices("low")].sort((a, b) => a - b));
  assert.deepEqual(prices("high"), [...prices("high")].sort((a, b) => b - a));
});

test("filters in the address survive a round trip and ignore nonsense", () => {
  const f = { ...noFilters, cat: "soaps", q: "neem", sort: "low" as const, stock: true, price: ["u150" as const], pack: ["80 g"] };
  assert.deepEqual(readFilters(Object.fromEntries(new URLSearchParams(filterQuery(f)))), f);
  assert.deepEqual(readFilters({ cat: "x", sort: "y", price: "z", routine: "w" }), noFilters);
  assert.equal(filterQuery(noFilters), "");
});

test("the carousel has every product once, what is sold out last, and starts with what Fresh this week does not show", () => {
  const list = carouselItems(cat);
  assert.equal(list.length, cat.length);
  assert.equal(new Set(list.map((x) => x.slug)).size, cat.length);
  const stock = list.map((x) => x.variants.some((v) => v.available > 0));
  assert.deepEqual(stock, [...stock].sort((a, b) => Number(b) - Number(a)));
  if (cat.length >= 16) assert.ok(!freshPicks(cat, 8).some((x) => x.slug === list[0].slug));
  assert.equal(carouselItems(cat.slice(0, 1)).length, 1);
  assert.deepEqual(carouselItems([]), []);
});

test("photos: the product's own files only, in order", () => {
  const files = ["hair-oil-2.jpg", "hair-oil.webp", "hair-oil-pro.jpg", "README.md", "hair-oil-3.PNG"];
  assert.deepEqual(photosFor(files, "hair-oil"), ["/products/hair-oil.webp", "/products/hair-oil-2.jpg", "/products/hair-oil-3.PNG"]);
  assert.deepEqual(photosFor(files, "hair"), []);
  assert.deepEqual(photosFor([], "hair-oil"), []);
});

test("fresh picks take a turn per category; related stays in the category first; bag prices come from the list", () => {
  assert.equal(new Set(freshPicks(cat, 6).map((x) => x.cat)).size, 6);
  assert.equal(related(cat, find("Haldi Chandan"))[0].name, "Coconut Delight");
  assert.ok(!related(cat, find("Haldi Chandan")).some((x) => x.name === "Haldi Chandan"));
  assert.deepEqual(priceLines(cat, [list[4].id, uuid(9999)]).map((l) => [l.name, l.price, l.available]), [["Coconut Delight", 150, 6]]);
  assert.ok(packSizes(cat).includes("80 g"));
});

test("formats", () => {
  assert.deepEqual([inr(150), inr(1420), inr(99.5)], ["₹150", "₹1,420", "₹99.50"]);
  assert.equal(todayIst(Date.parse("2026-11-24T18:40:00Z")), "2026-11-25");
});

/** TASK-30: the Owner's photos and choice of moving products. */
test("photos: every size of a product together, main first, no repeats; else the files; else none", () => {
  const p = cat.find((x) => x.variants.length > 1)!;
  const [a, b] = p.variants;
  const got = withPhotos(cat, { [b.id]: [{ id: "2", alt: "two" }, { id: "1", alt: "again" }], [a.id]: [{ id: "1", alt: "one" }] }, (slug) => (slug === cat.find((x) => x !== p)!.slug ? ["/products/x.jpg", "/products/x-2.jpg"] : []));
  assert.deepEqual(got.find((x) => x.slug === p.slug)!.photos, [{ src: "/media/1", alt: "one" }, { src: "/media/2", alt: "two" }]);
  assert.equal(got.find((x) => x.slug === cat.find((y) => y !== p)!.slug)!.photos[1].alt, `${cat.find((y) => y !== p)!.name}, picture 2`);
  assert.ok(got.some((x) => x.photos.length === 0));
});
test("moving products: picked ones in her order, one per product; nothing picked or sold off = automatic; newest first", () => {
  const [a, b] = [cat[cat.length - 1], cat[0]];
  assert.deepEqual(carouselPick(cat, "featured", [a.variants[0].id, b.variants[0].id, a.variants[0].id, "gone"]).map((x) => x.slug), [a.slug, b.slug]);
  const auto = carouselPick(cat, "auto", []).map((x) => x.slug);
  assert.deepEqual(carouselPick(cat, "featured", ["gone"]).map((x) => x.slug), auto);
  const dated = cat.map((x, i) => ({ ...x, addedAt: `2026-01-${10 + i}`, variants: x.variants.map((v) => ({ ...v, available: 1 })) }));
  assert.equal(carouselPick(dated, "newest", [])[0].slug, dated[dated.length - 1].slug);
});
