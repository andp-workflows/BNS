# TASK-30 §1b: every piece of website content and where the Owner changes it

"Before" is what TASK-23 had; everything marked partial or no was built in TASK-30, so every row now exists.
"Tested" names the check: **S** = `apps/shop/e2e/controls.e2e.mjs` (on the real screen as Owner: change, website shows it within 60 s, put back),
**A** = `apps/api/src/website/task30.e2e.spec.ts` and `task23.e2e.spec.ts` (saving, limits, Staff refused), **U** = shop unit tests, **W** = the website suites E38–E44.
All cards are in **Settings → Website** unless another screen is named.

| Website element | Where it shows on the website | Where the Owner changes it in OPS (card and field) | Before | Now | Tested |
|---|---|---|---|---|---|
| Shop name | Header, footer, Contact, page titles | 1. Brand and contact → Business name on the website | yes | yes | A |
| Tagline | Footer, under the logo | 1. Brand and contact → Tagline | no | yes | S, A |
| Email | Footer, Contact, Contact us window | 1. Brand and contact → Email | yes | yes | S, A |
| Phone | Footer, Contact, Contact us window | 1. Brand and contact → Phone | yes | yes | A |
| WhatsApp | Chat button | 1. Brand and contact → WhatsApp number | yes | yes | A |
| Address | Footer, Contact | 1. Brand and contact → Address | yes | yes | A |
| Map link | Contact, Contact us window | 1. Brand and contact → Map link | yes | yes | A |
| Instagram, Facebook | Side buttons, footer | 2. Social and review links | yes | yes | S, A |
| Google review link | Review Us, Reviews panel | 2. Social and review links | yes | yes | A, W |
| Top band: messages, order, speed | Green band on Home | 3. Top band → messages, arrows, Speed | yes | yes | S, A, W |
| Top band: on or off | Home | 3. Top band → Show the band on the website | no | yes | S, A |
| Hero: small label, headline, text | Top of Home | 4. Hero → Small label, Headline, Text under the headline | no | yes | S, A |
| Hero: picture or pictures | Top of Home, fading every 6 s | 4. Hero → Hero pictures (up to 5) | no | yes | S, A |
| Hero: buttons and where they go | Top of Home | 4. Hero → Button 1 and 2: words, opens | no | yes | S, A |
| Hero: the three side boxes | Top of Home | 4. Hero → Product in the first box, Story box, Feature box | no | yes | S, A |
| Moving products: title, on or off, which, speed | Home | 5. Moving products on Home | no | yes | S, A, U |
| Product photos: several, main first, words | Moving products, product cards, product page, bag, Google | 6. Product photos, or **Products** → Edit → Photos | no | yes | S, A, U |
| Product name, price, description | Product pages | **Products** → Edit | yes | yes | API suites |
| Ingredients, How to use | Product page | **Products** → Edit → Ingredients, How to use | no | yes | S, A |
| Section titles on Home | Home | 7. Titles on Home | no | yes | S, A |
| Shop story: text, intro | Our Story | 8. Our Story → The story, Short intro line, How we make our products | yes | yes | S, A |
| Shop story: headings, pictures | Our Story | 8. Our Story → headings, Pictures in the story (up to 4) | no | yes | S, A |
| Founders: name, role, bio, quote, show, order (1 to 6) | Our Story | 9. Founders | yes | yes | S, A, W |
| Founders: photo, more photos | Our Story | 9. Founders → Edit → Photo, Add another photo (3 more) | partial (one) | yes | S, A |
| Gallery with captions | Our Story, "From our workshop" on Home | 10. Gallery | yes | yes | S, A, W |
| Reviews: add, edit, hide, feature, Excel | Reviews panel, Home, Testimonials | 11. Reviews | yes | yes | S, A, W |
| FAQs | FAQs page | 12. Questions and answers (FAQs) | yes | yes | S, A |
| Trust boxes | Home | 13. Trust boxes and footer → Box 1 to 4 | no | yes | S, A |
| Footer: last line | Bottom of every page | 13. Trust boxes and footer → Last line, on the right | no | yes | S, A |
| Policies (4) | Policy pages | 14. Policies | yes | yes | S, A |
| Page title, description, sharing picture | Google, WhatsApp and Facebook previews | 15. Google and sharing | no | yes | S, A |

**Not in Settings, on purpose:** category names (**Products**), the delivery charge and the free-delivery line (a business rule, D69), button words such as "Add to bag",
and the notice on the test website.

## Rules that hold for every card
- Its own **Save**, **Unsaved changes**, **Undo changes** and **View on website ↗**; every save is in **Activity**.
- Owner only: Staff do not see Settings, and the server refuses them (S, A).
- Pictures: JPG, PNG or WebP, up to 5 MB, described in words. Another kind of file is refused with a sentence that says what to do (S, A).
- An empty field shows an example of what to type.
- The website mentions no farmers market; such words give **Check the wording** (D86).
- If the staff system cannot be reached, the website keeps showing the last good copy (E44).

## Found while testing
Every picture and Excel upload in Settings → Website failed from the real screen: the browser sent the file as text. The API tests did not see it because
they do not use the screen. Fixed in `apps/web/src/lib/api.ts` for all uploads, and now tested by uploading on the screen.
