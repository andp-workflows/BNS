# TASK-26 progress: Definition of done (§9)

Details: `REPORT.md`. Screenshots: `live/`.

- [x] 1. **Invoice.** Causes in REPORT.md; `fa3db16`; tests `client-issues.e2e.mjs`; live: INV-2026-0003 from Invoices, INV-2026-0004 from the order (`live/owner-01` to `05`)
- [x] 2. **Bulk → packets.** `fa3db16`, `d4312c1`; live: BULK-HO-26 into 60 g (new size) and 45 g, both in Stock (`live/owner-06` to `10`)
- [x] 3. **Raw materials.** `d4312c1`, `b6199f8`; `task26.e2e.spec.ts`, `client-issues.e2e.mjs`; migration live; sample data imported; on hand 25 → 23 kg (`live/owner-11` to `13`)
- [x] 4. **Font.** `0ed5b46`, `04bda42`; live at 390, 834, 1440 (`live/font/`), no page overflow
- [x] 5. **Landing.** `LANDING_PARITY.md`; `landing/home-1440.png` and `home-390.png` taken from live staging
- [x] 6. **Manual.** `docs/USER_GUIDE.md`, `MANUAL_UPDATES.md`
- [x] 7. **Full regression.** One clean run on `b6199f8`, all green; table in REPORT.md
- [x] 8. **Merged, pushed, synced, deployed.** First merge `935d11c` pushed (local, origin and ls-remote equal), BNS `main` `8546823`, both hosts deployed, `/health` UP. The fix `b6199f8` and this evidence follow in the second `--no-ff` merge; its hashes are in the closing message
- [x] 9. **Staging smoke.** REPORT.md, "Live staging"
- [x] 10. **Report and messages.** REPORT.md; messages in the closing message
