import assert from "node:assert/strict";
import { test } from "node:test";

import { faqs, policies, site } from "../content/shop.config.ts";
import { BAND_ROTATE_MS, BAND_SECONDS, completeSite, fallbackSite, foundersHeading, mediaSrc, ratingText } from "../src/lib/site.ts";

/** TASK-23: when OPS cannot be reached, the website shows the config defaults (the same values OPS was seeded with). */
test("the fallback is the config copy: band, story, founder, FAQs and policies", () => {
  const f = fallbackSite();
  assert.equal(f.fallback, true);
  assert.deepEqual(f.band.messages, site.promo);
  assert.equal(f.band.speed, "normal");
  assert.equal(f.founders.people.length, 1);
  assert.equal(f.faqs.length, faqs.length);
  for (const k of ["shipping", "refund", "privacy", "terms"] as const) {
    assert.equal(f.policies[k].title, policies[k].title);
    assert.equal(f.policies[k].body.split("\n\n").length, policies[k].body.length, `${k}: one paragraph per config line`);
  }
  assert.deepEqual(f.reviews, { count: 0, average: null, featured: [] }, "no invented rating");
  assert.equal(f.gallery.images.length, 0);
});

test("founders heading: one, many, or the Owner's own", () => {
  const p = fallbackSite().founders.people[0];
  assert.equal(foundersHeading({ heading: "", people: [p] }), "Meet the founder");
  assert.equal(foundersHeading({ heading: "", people: [p, p] }), "Meet the founders");
  assert.equal(foundersHeading({ heading: "  Our team ", people: [p, p] }), "Our team");
});

test("band speeds, rotation, media path and rating words", () => {
  assert.ok(BAND_SECONDS.slow > BAND_SECONDS.normal && BAND_SECONDS.normal > BAND_SECONDS.fast);
  assert.equal(BAND_ROTATE_MS, 4000);
  assert.equal(mediaSrc("abc"), "/media/abc");
  assert.equal(ratingText(4.5), "4.5");
  assert.equal(ratingText(5), "5");
});

/** TASK-30: an OPS one version behind (or a half-filled section) never breaks a page. */
test("what OPS sends is completed with the defaults", () => {
  const got = completeSite({ brand: { ...fallbackSite().brand, displayName: "X" }, hero: { headline: "H" } } as never);
  assert.equal(got.brand.displayName, "X");
  assert.equal(got.hero.headline, "H");
  assert.equal(got.hero.link1, "/shop");
  assert.equal(got.footer.trust.length, 4);
  assert.deepEqual(got.productPhotos, {});
  assert.equal(got.fallback, undefined);
  assert.deepEqual(completeSite({ gallery: { onStory: true, onHome: true, images: [] } }).gallery.images, []);
});
