# TASK-19 progress (26 Nov 2026; updated 29 Nov by TASK-20)
Brief: `docs/design/task-19/brief.md`. Branch `task/19-ui-ux` from `in-progress` df546ba (= a336bd9 + the Farmers Market rename 4cc8314 + the Staff dashboard, both asked for by Guru on 26 Nov).

- [x] WP-19.0 branch, assets copied. Baseline = the TASK-18 results at a336bd9 (no code change since besides the rename and the Staff dashboard).
- [x] WP-19.A official logo: `BhiniLogo` in `@bhini/ui` (65adf21); shop and OPS chrome, icons, share image, invoice PDF, print sheets (9b9c078). D58 superseded by D81.
- [x] WP-19.B website from Amrita's sketch: header, tab bar, footer, fixed dock, About, Contact, FAQs, Testimonials, T&C, Refund (a23ec37, 6fd4017, c6dd61c). Sketch parity 17/17 (`sketch-parity.md`).
- [x] WP-19.C OPS: Farmers Market screens (send stock, pre-orders, gift/sample/damage/return, state guide) (1180749); View website / Open staff system; doubled ₹ fixed (c5b7ee7). Not built, need API changes: customer on a market gift (D83), edit/cancel pre-order (D84). K1 left (D85).
- [x] WP-19.D tests at 82f42fe (`shop-checks/chain.txt`): shop unit 43/43, shop e2e 33/33 (axe 54 + 33 screens), OPS 17/17 suites 136/136 + TASK18 5/5, API unit 229, typecheck/lint/builds, OPS sweep 120 views 0 differences in the measured checks. Market-day e2e: 7/7 on c5b7ee7, 6/7 in the chain (M7 hit the OPS login limit; the test was fixed in c6dd61c to wait it out, not yet rerun). Crawler: 2 kinds of findings, both handled in c6dd61c (old /policies/returns link; billing picker after the failed M7).
- [ ] Rerun at c6dd61c: market-day e2e and crawler (the run on 26 Nov stopped after the 59 screenshots in `screens/`).
- [ ] WP-19.E (optional, parked OPS polish): not started.
- [ ] WP-19.F: docs done (ddfdc0b); not merged into `in-progress`, not pushed until TASK-20 backed the branch up; demo not reset at this code; `REPORT.md` not written.
