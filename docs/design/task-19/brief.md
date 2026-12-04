# TASK-19: UI/UX updates for the website (shop) and the staff system (OPS)

## 0. Operating mode

- **Fully autonomous. Don't ask questions.** Where something is unclear, use the built default given here, record it in `docs/DECISIONS_PENDING.md` as the next D-number ("Built default (TASK-19), awaiting confirmation"), and continue.
- Keep `verification/TASK-19/PROGRESS.md` updated after every step, so you can resume after any interruption.
- Order: WP-19.0 → A → B → C → D → E → F. **WP-19.E is optional**: do it only if everything before it is green.
- The files for this task sit next to this prompt in `assets/`:
  - `bhini-logo-provided.png`: **the official Bhini Naturals logo** (black on transparent, 187×77)
  - `landing-page-sketch-amrita.jpg`: Amrita's hand-drawn landing-page input (14 Oct 2026, forwarded by Parth on 22 Nov)

### 0.1 Rules that are never broken
1. Never write to `bhini_naturals`. The DB guard blocks this; never set `BHINI_ALLOW_LIVE_DB=1`. Use fresh disposable DBs for tests and `bhini_demo` for the demo.
2. Synthetic data only. No real names or phone numbers anywhere.
3. **No API behaviour changes.** No changes to existing endpoints, DTOs, guards, roles or migrations. The work here is UI only, using endpoints that already exist and are tested. If a screen truly can't be built without an API change, don't build it: report it with an estimate.
4. **Palette lock stays on.** Only the approved colours: sand, leaf, paper, plus ink, white and grey. No red. The logo is **ink (#1F1D1A)** on light backgrounds and **white** on dark backgrounds; never another colour.
5. **Git:**
   - Branch `task/19-ui-ux` from `in-progress` (currently `a336bd9`).
   - Merge back with `--no-ff` and push `in-progress` only.
   - Never touch `main`. Never force-push.
6. **The demo must still work at the end** (see WP-19.F).

---

## WP-19.0 Setup (15 min)
- Create the branch and PROGRESS.md.
- Copy `assets/` to `docs/design/task-19/`.
- Baseline: shop unit and e2e, the OPS e2e suites, and the OPS sweep. Record the numbers.

## WP-19.A The official logo, everywhere

1. **Make a clean vector.**
   - Trace `bhini-logo-provided.png` into an SVG: the leaf-and-"h" mark, the word "bhini", and the spaced word "NATURALS".
   - Match the proportions and letter shapes exactly. Compare them side by side at 4× zoom.
   - Make three files:
     - `logo-full.svg`: mark and wordmark, `fill="currentColor"`
     - `logo-mark.svg`: the mark only, for small spaces and icons
     - `logo-full-white.svg`
   - Put them in `@bhini/ui` as an additive export, `<BhiniLogo variant="full|mark" />`, so both apps use the same file.
   - If tracing can't match the original closely, use the PNG at 2× and 3× (upscaled carefully) with explicit width and height, and record it as a decision.
2. **Replace the old logo** (the TASK-15 traced mark, D58) in:
   - **Shop:** header (see WP-19.B, centred), footer (white on ink), the staff billing header, the checkout header, favicon, PWA icons (mark on paper, plus a maskable version), and the OpenGraph image.
   - **OPS:** login page, sidebar, tablet rail (mark only), phone top bar, favicon, and PWA icons if there are any.
   - **Prints and invoice PDF:** the four print sheets and the invoice PDF header. It must still be readable in black and white. Rerun the TASK-15 print checks.
3. Mark D58 as superseded by the official logo.

## WP-19.B Website changes from Amrita's landing-page sketch

Follow `assets/landing-page-sketch-amrita.jpg`. **Keep everything else in the approved design.** She wrote "what u have shared" for the main content, which approves our hero and home sections.

### B1 Header (all shop pages except checkout)
- **Logo centred** at the top. Use the full logo on desktop and tablet; on phones use the full logo at a smaller size, or the mark if it doesn't fit.
- **Cart** icon with its count, and a **Login** icon (person), both at the **top right**. Login goes to `/account`: track order, plus the staff sign-in link. Keep the sandal bag pill styling for the cart count.
- **Main menu:** **Home · Shop · About Us · Contact**, centred below the logo on desktop. This replaces the category menu. Categories stay inside the Shop page as chips and filters, as now.
- **Search** stays. On desktop put it at the top left, mirroring the cart and login. On phones it gets its own row, as now.
- **Phone and tablet:** the bottom tab bar becomes **Home · Shop · About · Contact**. Cart and login stay in the top bar.
- The promo strip stays above the header.

### B2 Fixed (floating) elements
These stay in place while scrolling, on every shop page except checkout, payment and staff billing:
- **Reviews tab:** a vertical tab fixed on the **left edge**, vertically centred, reading "Reviews". Use leaf-700 with white text, or sand-500 with ink text; check the contrast. It opens the **Testimonials** section or page (B4).
- **Instagram and Facebook:** two round icon buttons fixed at the **bottom left**, stacked. Use ink or leaf-700 icons on white, with a line border. Links come from config, open in a new tab, and have `rel="noopener"`.
- **Chat:** a round button fixed at the **bottom right**, labelled "Chat", that opens `https://wa.me/<number>` (number from config). This is a plain link, **not** a WhatsApp integration.
- **Placement rules:**
  - Nothing may cover content or other controls.
  - On phones and tablets, raise the floating buttons above the bottom tab bar **and** the floating bag bar. Use one shared offset variable, and include the safe area.
  - On phones, make the Reviews tab smaller (or show it as an icon), and hide the social buttons while the bag bar shows, if they would overlap.
  - All of them: at least 44px, labelled for screen readers, visible focus, and no animation under reduced motion.
- **Decisions:**
  - "D-next: Chat = WhatsApp link (no integration), Parth to confirm against the BRD exclusion of WhatsApp."
  - "D-next: Reviews = static testimonials + an external 'Review us' link (BRD excludes ratings/reviews)."

### B3 New pages
- **About Us** (`/about`): the brand story. Use the hero style with the leaf pattern, then text sections. Content comes from config, with `[From Bhini: …]` placeholders.
- **Contact** (`/contact`): phone, email, address, WhatsApp, Instagram and Facebook from config, plus a simple **map link**; don't embed a map. Also show the market days, live from OPS as on Home.
- Don't add a contact form. It would need a backend; record it as a later option.

### B4 Footer quick links
- Footer links: **Shipping & Returns · Privacy Policy · Terms & Conditions · Refund Policy · Testimonials · Review Us · FAQs**.
- Split the current "Privacy & terms" into two separate pages.
- New pages, using the existing `/policies/[slug]` pattern:
  - **Terms & Conditions**
  - **Refund Policy**
  - **FAQs:** an accordion, with the questions in config
  - **Testimonials:** quote cards in the paper, leaf and sandal style, from config. Clearly synthetic placeholders until Amrita sends real ones; never invent real-sounding customer quotes.
- **Review Us:** an external link (a Google review URL from config). If it's empty, hide the link.
- Keep the Shop and Contact columns. Keep "Staff sign in →".
- Add the Instagram and Facebook icons in the footer too.

### B5 Config
In `apps/shop/content/shop.config.ts`, add:
- `social.instagram`, `social.facebook`
- `chat.whatsapp` (a number, used as `wa.me`)
- `reviews.googleUrl`
- `about`
- `contact` (phone, email, address, mapUrl)
- `faqs[]`, `testimonials[]`
- `policies.terms`, `policies.refund`

Demo values are neutral placeholders: `example` links, and the 90000 test number style.

Record: "D-next: content Amrita needs to send: Instagram/Facebook links, WhatsApp number, Google review link, About text, contact details, FAQs, testimonials, T&C, refund policy."

## WP-19.C Staff system (OPS) UI/UX

### C1 Links between the two apps
- **OPS → shop:** a "View website" link in the sidebar and the More sheet, for both roles. The URL comes from `NEXT_PUBLIC_SHOP_URL`; hide the link if it's unset.
- **Shop billing → OPS:** an "Open staff system" link in the billing header, for Staff and Owner only. The URL comes from `SHOP_OPS_WEB_URL`.
- Add both variables to the `.env.example` files, the RUNBOOK and the demo scripts.

### C2 Missing market-day screens (the TASK-18 finding; the backend exists)
Build these as OPS screens inside **Market events**, on the **existing, tested endpoints**. Find them in `apps/api` (farmer-market module) and in the demo loader that already uses them.
1. **Send stock to a market:** choose a market day → add product + batch + quantity lines (staff choose the batch, per D57) → save. This creates the stock lines the billing tiles use. Show the market-preparation figures from TASK-13 WP-B (pre-ordered / sent / extra / short) alongside.
2. **Pre-orders:** enter pre-orders for a market day (customer, product, quantity), list them, and edit or cancel within the rules the API already enforces.
3. **Gifts, samples, damage and returns:** record each against the market day's stock lines, choosing the **customer for gifts**, as the API requires.
4. **Lock and close the market day:** use the existing actions, following D72 (the stall sells while LOCKED). Show clearly what each state allows.

UI rules for these screens:
- Same `@bhini/ui` components and patterns as the other OPS screens.
- Phone, tablet and desktop layouts.
- With the phone keyboard open, the field and Save stay visible.
- Error and status patterns without red.
- Owner and Staff permissions exactly as the API allows; hide what the role can't do.

**Test it end to end:** create a market day → send stock → it appears as billing tiles on the shop and in OPS → sell → record a gift and a damage → lock and close → the figures reconcile. Add these as e2e tests.

Remove "Avoid creating a new market day" from `docs/DEMO.md`, and update USER_GUIDE.

If any piece needs an API change, skip that piece only, and report it with an estimate.

### C3 Small fixes from TASK-18
- Fix "₹ ₹410.00" on the shop product page, and check every price format in both apps is `₹410` (or `₹410.00` where OPS uses decimals) with no doubled symbol.
- K1 console noise (the expected 401 on token refresh): silence it only if that's possible **without** changing login behaviour. Otherwise leave it and note it.

## WP-19.D Tests and QC (loop until clean)
1. **Unit and e2e:**
   - shop unit and e2e (existing, plus new tests for the header, floating elements, the new pages and the config fallbacks)
   - OPS e2e for all 17 existing suites plus the new market-day screen tests
   - API unit tests
2. **Visual checks:** screenshots of every changed page at **390, 834 and 1440**, plus the installed-app (standalone) view at 390.
   - **Overlap check:** on every shop page, at every width, with the bag bar showing and hidden, nothing overlaps: the floating buttons, the Reviews tab, the tab bar, the bag bar, the sticky checkout and product bars, and the cookie or keyboard areas.
   - Compare the header and footer to Amrita's sketch. Write `verification/TASK-19/sketch-parity.md` with one line per sketch item: present, plus a screenshot path.
3. **Logo check:** a screenshot of every place the logo appears, plus the prints and invoice PDF in grayscale.
4. **Accessibility:** axe with 0 serious or critical issues; contrast checked for the new pairings; keyboard reach to the floating elements; reduced motion respected.
5. **Palette lock, typecheck, lint and build** for api, web, shop and ui.
6. **OPS sweep:** the only differences allowed are the expected logo, link and new-screen changes. List each one.
7. Fix whatever fails, then rerun everything.

## WP-19.E (optional, only if A–D are green) Parked OPS polish
- Review branch `task/15c2-route-components` (2d7d40c: Orders filter and detail panels, Customers tabs, Dispatch board, skeletons).
- If it merges cleanly into `task/19-ui-ux` and every test and the OPS sweep stay green, keep it. Otherwise drop it and note why.
- Don't spend more than 1 hour on this.

## WP-19.F Docs, demo, merge, push
- **Docs:** update `PROJECT_STATE.md`, `DECISIONS_PENDING.md` (the new decisions; D58 superseded), `USER_GUIDE.md`, `UAT_CHECKLIST.md`, `DEMO.md` (add the new market-day flow to the walkthrough, and the links between the apps) and the RUNBOOK (new env vars).
- **Demo:** `demo.ps1 stop` → `reset` → `start`. Run the rehearsal; it must pass with no console errors. Leave the demo running and clean.
- **Merge and push:**
  ```bash
  git checkout in-progress
  git merge --no-ff task/19-ui-ux -m "Merge TASK-19 UI/UX updates into in-progress"
  git push origin in-progress     # never main, never --force
  git fetch origin
  git rev-parse in-progress; git rev-parse origin/in-progress; git ls-remote origin in-progress   # all identical
  ```
- **Report:** write `verification/TASK-19/REPORT.md` and print it, covering:
  1. Done or not done, and the pushed hash.
  2. What changed, as a list with before and after screenshots.
  3. Sketch parity: N of N.
  4. Test numbers.
  5. New decisions.
  6. Content still needed from Amrita.
  7. Anything skipped, and why.
