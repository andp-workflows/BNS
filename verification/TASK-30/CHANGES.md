# TASK-30 §6b: what changed since the old staging version

## Visible to Amrita
The 17 items in `WHATS_NEW.md` (one line each in `WHATS_NEW_SHORT.md`). Small ones that have no page of their own:
- dates are written the same way everywhere (31-12-2027); best-before shows the full date on the website;
- raw materials: every delivery is entered as its own receipt;
- Reviews button on the edge of every website page.

## Behind the scenes
- New tables and fields, added only: routes, cars and pickup points, shipping, website content.
- Website keeps its last good page when the server is slow; pages load the content once a minute.
- Uploads are checked by content (JPG, PNG, WebP; no SVG), limited in size, and shrunk.
- Stock for pre-orders is held in one place for all markets and the website.
- Removed six old market files; tests for every new screen; crawler, sweep and live checks.
- The report tabs no longer draw a tiny scrollbar (found on staging in this task).

## Asked for, not visible yet
| What | Waiting for |
|---|---|
| Her real story, founder text, photos, Instagram, Facebook, email, phone, address, reviews (R29d–f) | Amrita. The places are there: Settings → Website |
| Her product photos (R29i) | Amrita. Settings → Website → Product photos |
| Prices per market and courier (R32) | Amrita's list, then Parth (D124) |
| SKU and batch number structure (R13) | Parth (D125) |
| Tax lines on the invoice (P2) | Amrita: GST registered or not, which rates; then Parth (D129) |
| Customer on a gift (T19b) | Parth (D83). Today the name goes in the note |
| Resellers with their own rates (R31) | Later, as agreed in the meeting |
| Real payments and messages | Parth: accounts. Staging takes demo payments only |
