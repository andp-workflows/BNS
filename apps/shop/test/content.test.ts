import assert from "node:assert/strict";
import { test } from "node:test";

import { about, chat, contact, contactRows, faqs, policies, quickLinksFor, reviews, social, testimonials, waLink } from "../content/shop.config.ts";

/** TASK-19: config fallbacks and the content Amrita still has to send (D80). */
test("quick links follow the sketch; Review Us only when a review link is set", () => {
  assert.deepEqual(quickLinksFor("https://g.page/r/example/review").map((l) => l.label), ["Shipping & Returns", "Privacy Policy", "Terms & Conditions", "Refund Policy", "Testimonials", "Review Us", "FAQs"]);
  assert.deepEqual(quickLinksFor("").map((l) => l.label), ["Shipping & Returns", "Privacy Policy", "Terms & Conditions", "Refund Policy", "Testimonials", "FAQs"]);
  for (const l of quickLinksFor("")) if (l.href.startsWith("/policies/")) assert.ok(policies[l.href.split("/").pop()!], `${l.href} has a page`);
});

test("chat is a plain wa.me link from the number; no number hides it", () => {
  assert.equal(waLink("+91 90000 00000"), "https://wa.me/919000000000");
  assert.equal(waLink(""), "");
  assert.equal(waLink(chat.whatsapp), "https://wa.me/919000000000");
});

test("demo content is placeholders only: example links, a 90000 number, no real-sounding quotes", () => {
  for (const u of [social.instagram, social.facebook, reviews.googleUrl, contact.mapUrl]) assert.match(u, /example/);
  assert.match(chat.whatsapp, /^9190000/);
  for (const t of testimonials) {
    assert.match(t.quote, /^\[From Bhini:/);
    assert.match(t.name, /^Placeholder/);
  }
  assert.ok(faqs.length >= 3 && faqs.every((f) => f.q && f.a));
  assert.ok(about.story.length >= 1);
  for (const v of Object.values(about.founder).filter(Boolean)) assert.match(v, /^\[From Bhini:/,"founder text is a placeholder until Amrita sends it");
  assert.match(contact.phone, /^\[From Bhini/);
});

test("contact dialog: mailto/tel/map links only for real-looking values (TASK-21 B2)", () => {
  const ph = contactRows(contact);
  assert.deepEqual(ph.map((r) => r.label), ["Email", "Phone", "Address"]);
  assert.deepEqual(ph.map((r) => r.href), [undefined, undefined, contact.mapUrl], "placeholders get no mailto:/tel:");
  const real = contactRows({ email: "hello@example.com", phone: "+91 90000 00000", address: "Synthetic Lane, Pune", mapUrl: "https://maps.example.com/?q=x" });
  assert.deepEqual(real.map((r) => r.href), ["mailto:hello@example.com", "tel:+919000000000", "https://maps.example.com/?q=x"]);
  assert.equal(contactRows({ ...contact, mapUrl: "javascript:alert(1)" })[2].href, undefined);
});
