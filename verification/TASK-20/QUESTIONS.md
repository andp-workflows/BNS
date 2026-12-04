# TASK-20 · Questions for Amrita and Parth

One line each, with why it matters. A = Amrita, P = Parth.

| # | Who | Question | Why it matters |
|---|---|---|---|
| 1 | A | Do the meeting notes (C1–C6) say what you want? Anything to add or drop? | Nothing in C1–C6 is confirmed yet; we build defaults only |
| 2 | A | The three prices (Vendor, Farmers Market, Website) for every product, or a rule (e.g. vendor = market − 20%) | C6 can't go live without them; until then all three equal today's price |
| 3 | A | Do vendors order through OPS? As a new order type, or as direct orders with the vendor price? | Decides whether a `VENDOR` order type is added (C6) |
| 4 | A | Should direct orders use the market or the website price by default? | One default per flow, so staff don't choose wrongly (C6) |
| 5 | P | When can we migrate the live product table (backup, rehearsal on a copy)? | C6 changes money columns in `bhini_naturals` |
| 6 | P | Is changing one price per product into three a change of scope for the contract? | BRD 10.2 has one selling price |
| 7 | A | Founder: name, role, a short bio (80–120 words), a quote, and a photo you allow us to publish | C1 "Meet the founder" |
| 8 | A | Brand story text for "Our Story" | C1, today it's a placeholder |
| 9 | A | The first reviews to show: name as shown, product, stars 1–5, text, date; and do those customers agree to be quoted? | C2 starts empty without them; quoting people needs their OK |
| 10 | A + P | Reviews with stars are excluded by the BRD (8.2, 18). OK to add Owner-entered reviews as a change of scope? | C2 is against a BRD exclusion without this OK |
| 11 | A | Show the product on each review, or only the text? | C2 panel design |
| 12 | A | The consent wording for email sign-ups, and which email handles unsubscribe requests | C3: we store consent with each email |
| 13 | P | Is an email list a change of scope? Any rules on where personal data may be stored? | C3 stores customers' emails |
| 14 | A | Contact details for the website: phone, email, address, map link, WhatsApp number, Instagram, Facebook, Google review link | C3 contact button, Contact page, Chat, Reviews; all are placeholders today |
| 15 | A | Confirm: nothing about the farmers market anywhere on the website (no market days, venues, "meet us at the market") | C4 removes it all, including where customers can meet you |
| 16 | A | OK that staff sell only from OPS (Farmers Market → billing) and website billing is removed? | C4 recommended default; staff need a short note |
| 17 | A | Which imports will you really use: opening stock, products, customers, pre-orders, reviews? | C5 order of work |
| 18 | P | Upload size limit, and can the old CSV opening-stock route go after go-live? | C5 transport change |
| 19 | A | How long may an unpaid website order hold stock (D62: 30 min, or never)? | C7, stock held forever today |
| 20 | A + P | Online card and netbanking: record as HDFC, add an ONLINE mode, or UPI only (D60/D67)? | C7, reports mix online and machine payments |
| 21 | A | Where do you deliver and what do you charge (D63, D69, D74)? | C7, the shop rule and the config disagree; OPS can't store a charge |
| 22 | P | Website account role: accept Staff for launch, or a narrower role (D66)? | C7 security |
| 23 | P | Customer on a market gift (D83) and editing / cancelling pre-orders (D84): approve the small API changes? | C7, both need a migration or new endpoint |
| 24 | P | Merge TASK-19 into `in-progress` now (it merges cleanly)? | P1; the later packages build on it |
