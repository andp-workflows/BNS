# TASK-23 report: website settings in OPS (4 Dec 2026)

Brief: `TASK-23_Website_Settings.md`. Branch `task/23-website-settings`, from `in-progress` `f016ea1`. Synthetic data only: `bhini_naturals` was never touched (disposable `bhini_t*` databases and `bhini_demo` only). Defaults chosen while building are recorded as **D95–D104** in `docs/DECISIONS_PENDING.md`.

**Not merged and not pushed.** On the user's instruction the branch stays local on `task/23-website-settings` until they say so. The brief's last step (merge into `in-progress`, push, check the 3 hashes, staging redeploy, staging content step) is waiting; see §7.

## 1. What was built

The Owner can now change the customer website from **OPS → Settings → Website** without a developer. Staff do not see the tab, and the API refuses their calls (403).

| # | Section in OPS | Shows on the website |
|---|---|---|
| 1 | **Brand and contact**: business name, phone, email, WhatsApp, address, map link | Contact page, Contact dialog, footer, Chat button. An empty line hides that item. |
| 2 | **Social and review links**: Instagram, Facebook, Google reviews, YouTube (optional) | Footer, the fixed dock, "Write a review on Google ↗" |
| 3 | **Top band**: 1 to 8 messages (80 characters), order by drag or arrows, show/hide, speed slow/normal/fast | The scrolling band on every page (stops on hover or focus; pause button; reduced motion shows one message at a time, D97) |
| 4 | **Our Story**: title, intro line, story, how we make it, with a live preview | `/about` |
| 5 | **Founders**: 0 to 6 people, photo, role, bio, quote, order, show/hide, own heading | `/about#founders` (one alone and large, more side by side, stacked on phones, D98) |
| 6 | **Gallery**: up to 30 pictures (JPG/PNG/WebP, 5 MB, alt text required), order, on Our Story and/or Home | "From our workshop" on Our Story and Home |
| 7 | **Reviews**: typed or imported from Excel (template, check, import; export), stars, product, date, source, show/hide, up to 6 featured | Reviews panel from the fixed Reviews tab, Home strip (featured), product pages, the Testimonials page; rating line only from visible reviews (D96, D100, D104) |
| 8 | **FAQs**: questions and answers, order, show/hide | `/policies/faqs` |
| 9 | **Policies**: Shipping & Returns, Refund, Privacy, Terms: title, text, last updated, preview | `/policies/<slug>` |

- Every card saves on its own, says "All changes saved", warns about farmers-market words without blocking (D101), and has "View on website ↗". Text formatting is limited to paragraphs, `**bold**`, `*italic*` and links. HTML is never rendered (D102).
- Every save is in the audit log as `website.update` with the area, and Activity shows "Website → Founders".
- The website shows a change within about a minute. If OPS does not answer, the website keeps the last good copy, or the `shop.config.ts` defaults, so it never breaks (D103).
- Pictures are stored in PostgreSQL and served cached for a year through the shop's own `/media/<id>` (D95).

**Code:**
- API: `apps/api/src/website/` (`eef146e`).
- OPS: `apps/web/src/components/website/`, `settings/page.tsx` (`95701ad`).
- Shop: `apps/shop/src/lib/site.ts`, `lib/server/site.ts`, `components/site.tsx`, pages (`d01ac77`).
- Fixes from testing: `9834309`, `f36d48c`, `3d2f18e`, `bd65fd9`, `2f795cc`.

**Seeds:**
- `scripts/demo/website.mjs`: two "Synthetic Founder" people with generated portraits, three generated pattern pictures, and nine reviews from "Synthetic …" people (four featured). It is used by the demo seed and the staging seed.
- New `node scripts/staging/seed.mjs --content-only`.

**Docs:**
- USER_GUIDE Part 4 "Managing the website"
- UAT_CHECKLIST TASK-23
- DEMO step 11 (now a 14-minute walkthrough)
- STAGING content step
- RUNBOOK §13b

## 2. Migration

Migration 26 is `20261204000000_website_content`, additive only:
- It creates `site_content`, `media_assets`, `founders`, `gallery_images`, `reviews` and `faqs`.
- It inserts today's `shop.config.ts` text, keeping its `[From Bhini: …]` placeholders, plus one placeholder founder and four FAQs. The website looks the same until the Owner edits it.
- No existing table or row changes.
- Steps are in RUNBOOK §13b. Backups now include the pictures.

## 3. Screenshots

`verification/TASK-23/screens/`:
- **OPS:** `ops-website-{top,brand,social,band,story,founders,gallery,reviews,faqs,policies}-1440.png` and `ops-website-brand-390.png`. The USER_GUIDE uses these.
- **OPS editors:** `ops-website-founder-editor-*`, `ops-website-review-editor-*`, `ops-website-band-dirty-*` (unsaved changes), all at 390 and 1440.
- **Shop (390 and 1440):**
  - `shop-home-top-*` (band)
  - `shop-band-reduced-motion-*`
  - `shop-about-*` (story, two founders, gallery)
  - `shop-home-reviews-*`, `shop-home-workshop-*`
  - `shop-reviews-panel-*` (side panel / bottom sheet)
  - `shop-product-reviews-*`
- **Checks:** `screens/screens23.txt` (axe and overflow on each) and `screens/band23.txt`.

Demo rehearsal: `verification/TASK-23/demo/`.

## 4. Test numbers

Full chain on `fe4a0cd`, then the shop parts again on the final code (`bd65fd9`, `2f795cc`). Logs: `C:\temp\bhini-t18\chain23.log`, `t23shop.log`, `regress23\summary.txt`.

| Check | Result |
|---|---|
| Install, Prisma generate, API / OPS / shop builds | all exit 0 |
| Shop typecheck, lint and palette | 0 |
| Shop unit | **41/41** (new `test/site.test.ts`) |
| Market e2e | 7/7 |
| Shop e2e | **38/38**. `fe4a0cd`: 35/38 (E01 expected one founder, E26 band pause button under 44 px, E44 OPS-down check on the wrong page), fixed in `bd65fd9`. `bd65fd9`: 37/38 (E26: the tap area was 42 px, measured inside the 1 px border), fixed in `2f795cc`, E26 rerun 1/1. New tests: E38–E44 (band and reduced motion, Reviews panel and focus, product reviews, founders and gallery, FAQs/policies, edits from OPS show on the website, OPS down → last good copy / defaults) |
| Click crawler | `fe4a0cd`: 9 findings, all 503 from `/api/reviews` under load (OPS throttle), fixed in `3d2f18e` (review pages kept 60 s). `2f795cc`: **180 visits, 785 clicks, 86 links, 0 findings** |
| OPS sweep (21 routes incl. `/settings#website`, 390/834/1440, Owner and Staff) | 126 views, **0 problems**. Compared with the TASK-18 baseline: 0 differences on the 120 old views; the 6 new are `/settings#website` (no baseline; overflow 0, axe 0, touch targets ok). Console: only K1 401 (D85) |
| API e2e | **21/21 suites** (TASK01–TASK21D unchanged, new **TASK23 9/9**: Owner-only, Staff 403, public read, pictures, reviews + Excel, FAQs, policies, audit, cache) |
| API unit | 240 passed |
| API, OPS and UI typecheck, lint (incl. palette), builds | all exit 0 |
| OPS Website tab (`screens/screens23.txt`) | axe 0 serious/critical at 390 and 1440 (tab, founder editor, review editor); overflow 0 |
| Top band (`screens/band23.txt`) | Chrome and Edge, 390 and 1440: scrolls about 69 px/s; with reduced motion one message at a time that changes, no scrolling track: **8/8 OK** |
| Demo rehearsal (`demo/`) | __WALK__ |

## 5. Decisions (D95–D104, `docs/DECISIONS_PENDING.md`)

| | Decision | Who confirms |
|---|---|---|
| D95 | Pictures stored in PostgreSQL, served cached a year; move to object storage if the volume grows | Parth |
| D96 | **Reviews typed by the Owner: a BRD scope change** (the BRD excludes ratings and reviews; D79). Built because Amrita asked. Only reviews customers really gave, with their OK to quote | **Amrita and Parth** |
| D97 | Reduced motion: the band shows one message at a time (changes every 4 s) instead of scrolling | Amrita |
| D98 | 0 to 6 founders; heading by count or the Owner's own | Amrita |
| D99 | JPG/PNG/WebP, 5 MB, 30 in the gallery, alt text required, no resizing | Parth |
| D100 | Up to 6 featured reviews; no placeholder reviews outside demo/staging; Excel import rules | Amrita |
| D101 | Farmers-market words: warn, never block | Amrita |
| D102 | Simple formatting only, never HTML | Amrita |
| D103 | Changes show within about a minute; last good copy or defaults when OPS is down | Parth |
| D104 | Reviews tab opens a panel; Testimonials page lists the reviews | Amrita |

## 6. Known limits

- **Safari / iPhone not verified.** WebKit is not installed on this laptop, and downloading it needs the user's OK. Chrome and Edge were checked at 390 and 1440. Safari is a UAT item in `docs/UAT_CHECKLIST.md`.
- **K1 401:** the known 401 on a full OPS reload (D85) still appears in the sweep. It is unchanged from TASK-18 and not caused by this task.
- **Placeholders:** the real website text, photos and reviews must come from Bhini. Every placeholder still reads `[From Bhini: …]`.

## 7. What Amrita should fill in first (in OPS → Settings → Website)

1. **Brand and contact, Social links**: phone, email, WhatsApp, address, map link; Instagram, Facebook and the Google reviews link. Until these are filled, the Contact page and footer show placeholders or hide the item.
2. **Our Story**: title, intro line, the story, how the products are made.
3. **Founders**: real names, roles, bios and **photos** (JPG/PNG/WebP up to 5 MB), replacing the placeholder founder.
4. **First reviews**: only reviews customers really gave, **with each customer's OK to quote them** (D96). Feature up to 6 for Home.
5. **Gallery**: workshop photos with a short description each (alt text).

Then the policies (shipping, refund, privacy, terms) and the FAQs.

## 8. After the merge (waiting for the user's go-ahead)

1. Merge `task/23-website-settings` into `in-progress` (`--no-ff`), push `in-progress` (never `main`), and check that `git rev-parse in-progress`, `origin/in-progress` and `git ls-remote origin in-progress` agree.
2. Staging redeploys from `in-progress`. The API runs migration 26 on start.
3. Run once against staging, as in `docs/STAGING.md`:

   ```
   node scripts/staging/seed.mjs --content-only
   ```

   It adds the synthetic founders, pictures and reviews to staging's website content. Never run it against production.
4. TASK-22 (staging hosting) is still waiting on Parth to install the Vercel and Render GitHub apps.
