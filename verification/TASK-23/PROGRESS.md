# TASK-23 progress (4 Dec 2026)
Brief: Downloads/TASK-23_Website_Settings.md. Branch `task/23-website-settings` from `in-progress` `f016ea1`.

## Design (decided while building; recorded as D95–D104)
- API module `apps/api/src/website/`: Owner-only `/website/*` (sections, founders, gallery, media, reviews, FAQs, policies), public `/public/site-content`, `/public/reviews`, `/public/media/:id`.
- Tables (migration 26, additive): `site_content` (one JSON row per section), `media_assets` (bytes in Postgres), `founders`, `gallery_images`, `reviews`, `faqs`. The migration inserts today's `shop.config.ts` placeholders, so nothing changes on first run.
- Shop: the root layout loads the site content (60 s cache) and passes it to a client context; config defaults when OPS is down. Images go through the shop's own `/media/<id>` route (CSP stays `'self'`).
- OPS: Settings gets tabs "General" and "Website" (Owner only), one card per section.

## Steps
- [x] API: schema, migration, module, public read, Excel reviews, audit (`eef146e`; e2e W1–W9 9/9, unit 6/6)
- [x] OPS: Website tab (`95701ad`): nine cards, General/Website tabs, activity "Website → area", img-src API origin
- [x] Shop: content context, band, Our Story, Home strips, reviews panel, product reviews, FAQs and policies (`d01ac77`)
- [x] Seeds: demo + staging (synthetic reviews, two founders, three pattern images); staging `--content-only` step
- [x] Tests: API e2e task23 9/9; shop e2e 38/38 (E38–E44 new); crawler 0 findings; sweep 0 problems; OPS screenshots, axe, band check (Chrome, Edge)
- [x] Docs, decisions D95–D104 (USER_GUIDE Part 4, UAT, DEMO step 11, STAGING content step, RUNBOOK 13b)
- [x] Full regression (`fe4a0cd`, shop parts again on `2f795cc`), demo rehearsal, REPORT.md
- [ ] Merge into `in-progress`, push, staging `--content-only`: waiting for the user (do not merge or push until they say so)
