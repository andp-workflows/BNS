import { dmy, dmyTime } from "@bhini/ui";

/** TASK-29: the words people read for the codes and field names the system stores. */
const CODES: Record<string, string> = {
  PENDING: "Draft", CONFIRMED: "Confirmed", DISPATCHED: "Dispatched", DELIVERED: "Delivered", CANCELLED: "Cancelled", READY: "Ready", PACKED: "Packed",
  DRAFT: "Planning", LOCKED: "Market is on", CLOSED: "Closed", OPEN: "Open", COMPLETED: "Handed over",
  DIRECT: "Direct", WEBSITE: "Website", FARMER_MARKET: "Farmers market", PRE_ORDER: "Pre-order", WALK_IN: "Walk-in",
  IN: "Came in", OUT: "Went out", GIFT: "Gift", SAMPLE: "Sample", DAMAGE: "Damaged", RETURN: "Came back", ADJUSTMENT: "Correction",
  UPI: "UPI", CASH: "Cash", CARD: "Card", HDFC: "Card", BANK_TRANSFER: "Bank transfer", PAY_LATER: "Pay later", PAID: "Paid",
  ADMIN: "Owner", EMPLOYEE: "Staff", PROVISIONAL: "Waiting for approval", APPROVED: "Approved",
  G: "g", KG: "kg", ML: "ml", L: "litre", PCS: "pieces", ORDER: "For orders", EXTRA: "Extra", NEW: "New", UPDATE: "Update", SAME: "No change", ERROR: "Problem", OK: "Ready", SKIP: "Skipped",
};
/** "PRE_ORDER" → "Pre-order". Text that is not a code stays as it is. */
export function word(value: unknown): string {
  const s = String(value ?? "");
  return CODES[s] ?? (/^[A-Z]+(_[A-Z]+)+$/.test(s) ? s[0] + s.slice(1).toLowerCase().replace(/_/g, " ") : s);
}

const FIELDS: Record<string, string> = {
  sku: "SKU", isActive: "In use", isWebsiteAvailable: "On the website", variantOrSize: "Size", packWeightValue: "Weight of one packet", packWeightUnit: "Weight unit",
  sellingPrice: "Price", formulationName: "What was made", manufacturedAt: "Made on", manufacturedQuantity: "Quantity made", shippingCharge: "Shipping", orderType: "Kind of order",
  expected: "Amount expected", expectedMode: "Expected by", received: "Received", receivedOn: "Received on", mode: "How it was paid", fullName: "Name", name: "Name",
  phone: "Mobile", customerPhone: "Mobile", customerName: "Customer", productName: "Product", materialName: "Material", approvalStatus: "Approval", code: "Code",
  orderCrate: "Loaded for orders", extraCrate: "Extra loaded", returned: "Came back", uncollected: "Pre-orders not collected", uncollectedTo: "Not collected, moved to",
  unaccounted: "Not accounted for", invoiceNumber: "Invoice number", pendingAmount: "Still to pay", createdAt: "Date", movementType: "What happened", bulkConsumed: "Taken from the bulk batch",
  lastLogin: "Last sign-in", sessionsRevoked: "Signed out everywhere", walkInSales: "Walk-in sales", businessGstin: "GSTIN", paysAfterDelivery: "Pays after delivery",
};
/** "shippingCharge" → "Shipping"; "batchNumber" → "Batch number". */
export function fieldName(key: string): string {
  if (FIELDS[key]) return FIELDS[key];
  const s = key.replace(/_/g, " ").replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Internal ids mean nothing to people: the screens leave them out. */
export const isInternal = (key: string, ...values: unknown[]) => /^id$|Ids?$|^password/.test(key) || values.some((v) => typeof v === "string" && ID.test(v));

/** Any stored value as people read it. */
export function show(value: unknown, key = ""): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/.test(value)) return dmy(value);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return dmyTime(value);
    // A payment that is "pending" has not arrived; an order that is "pending" is a draft.
    return value === "PENDING" && /mode|payment/i.test(key) ? "Not received yet" : word(value);
  }
  if (Array.isArray(value)) return value.length ? value.map((v) => show(v)).join("; ") : "—";
  if (typeof value === "object")
    return Object.entries(value)
      .filter(([k, v]) => !isInternal(k, v) && v !== null && v !== "")
      .map(([k, v]) => `${fieldName(k)}: ${show(v, k)}`)
      .join(", ") || "—";
  return String(value);
}

/** The server's technical sentences in plain words, each with what to do next. Its plain sentences stay. */
export function plainError(status: number | undefined, message: unknown): string {
  if (status === undefined) return "No connection to the server. Check the internet, then try again.";
  if (status === 429) return "Too many tries in a short time. Wait a minute, then try again.";
  if (status === 413) return "This file is too big. Choose a smaller one, or split it into two.";
  if (status >= 500) return "The system could not do this just now. Nothing was saved. Try again in a minute; if it happens again, tell Guru what you were doing.";
  const list = (Array.isArray(message) ? message : [message]).filter((m): m is string => typeof m === "string" && m.trim() !== "");
  const plain = list.map((m) => {
    let r: RegExpExecArray | null;
    if (/^(Forbidden( resource)?)$/i.test(m)) return "Only the Owner can do this. Ask the Owner, or sign in as the Owner.";
    if (/^Unauthorized$|refresh token/i.test(m)) return "Your sign-in has ended. Sign in again.";
    if (/^User account is inactive$/.test(m)) return "This account is switched off. Ask the Owner to switch it on in Users & Roles.";
    if ((r = /^Cannot (GET|POST|PATCH|PUT|DELETE) /.exec(m))) return "This page is not available. Refresh it and try again.";
    if ((r = /^(?:property )?([A-Za-z_.\d]+) (should not exist|should not be empty|must |should )/.exec(m)) && /^[a-z]/.test(r[1]))
      return /should not be empty/.test(m) ? `${fieldName(r[1].split(".").pop()!)} is missing. Fill it in, then save again.` : `Check “${fieldName(r[1].split(".").pop()!)}”: ${tail(m)}. Correct it, then save again.`;
    if ((r = /^(?:The )?(.+?)(?: with ID \S+)? not found$/i.exec(m))) return `${/[0-9a-f]{8}-/i.test(r[1]) ? "This record" : r[1].replace(/^Farmer market order$/, "This market order")} was not found. Someone may have changed it. Refresh the page and choose again.`;
    if (/already exists for this order/.test(m)) return `${m.replace(/^(Packaging|Dispatch|Invoice) already exists for this order$/, "This order already has $1").replace("has Packaging", "has a packing record").replace("has Dispatch", "has a dispatch record").replace("has Invoice", "has an invoice")}. Refresh the page and open it from the list.`;
    if (/^User with this email already exists$/.test(m)) return "Somebody already uses this email. Choose another email, or edit that person in the list.";
    if (/^Batch with this batch number already exists$/.test(m)) return "This batch number is already used. Write another one, for example with -2 at the end.";
    if (/^Insufficient stock or batch is invalid$|^Batch is invalid$/.test(m)) return "There is not enough left in this batch. Choose a smaller quantity or another batch.";
    if (/^Batch does not belong/.test(m)) return "This batch is of another product. Choose the product again, then its batch.";
    if (/expiryDate must be after manufacturedAt/.test(m)) return "The expiry date must be later than the day it was made. Correct one of them.";
    if (/^manufacturedQuantity cannot be below/.test(m)) return m.replace("manufacturedQuantity cannot be below packed + wasted", "The quantity made can’t be less than what is already packed and wasted") + ". Write a bigger number.";
    if (/^Invalid dispatch status transition: /.test(m)) return "This dispatch can’t change to that step. Refresh the page and choose the next step.";
    if (/ADJUSTMENT movements|stock IN\b/.test(m)) return m.replace(/^ADJUSTMENT movements.*$/, "Use “Came in” (Owner, with a note) or “Damaged” to correct the stock.").replace("stock IN", "stock that came in");
    if (/^A (DRAFT|LOCKED|CLOSED) market day/.test(m)) return "The market day can’t change to that step. Refresh the page.";
    if (/changed concurrently|^Please retry$/.test(m)) return "Somebody else changed this at the same moment. Try again.";
    if (/^Internal server error$/.test(m)) return "The system could not do this just now. Try again in a minute.";
    return m.replace(/\b(PENDING|CONFIRMED|DISPATCHED|DELIVERED|CANCELLED|DRAFT|LOCKED|CLOSED|PROVISIONAL)\b/g, (c) => word(c)).replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3-$2-$1");
  });
  return [...new Set(plain)].join(" ") || "That did not work. Refresh the page and try again.";
}
function tail(m: string) {
  if (/email/i.test(m)) return "write an email address, like name@example.com";
  if (/longer than or equal to (\d+)/.test(m)) return `at least ${/equal to (\d+)/.exec(m)![1]} letters or numbers`;
  if (/shorter than or equal to (\d+)/.test(m)) return `at most ${/equal to (\d+)/.exec(m)![1]} letters or numbers`;
  if (/positive|not be less than|greater/.test(m)) return "write a number that is big enough";
  if (/number|integer|decimal/.test(m)) return "write a number";
  if (/date/i.test(m)) return "choose a date";
  return "this value can’t be used";
}
