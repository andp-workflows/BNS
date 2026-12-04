# Bhini Naturals UI reference (approved design, 21 Nov 2026)

Source: design canvas "Bhini Naturals – Website & 3-tap Market Billing"
https://claude.ai/artifact/PfQ5uyHHaM2iZyX4t8Wdip

- `design-tokens.json` – the only colours, fonts, radii, touch sizes and breakpoints allowed.
- `bhini-ui-reference.css` – the reference stylesheet the canvas uses: paper texture, leaf / sandalwood-grain / triangle patterns (inline SVG), phone / tablet / desktop rules, touch and installed-app rules.
- `screens/*.dc.html` – each screen of the canvas. They are canvas files (markup with `{{ }}` holes and a small logic class), NOT production code. Read them as the visual and behavioural spec: layout, copy, sizes, states, interactions.
  - `Main` home · `Shop` shop page (customer view AND salesperson billing view, switched by role) · `Product` · `Checkout`
  - `*Phone` (390×844), `*Tablet` (834×1112), `BillingDesk` (1280×800) are frames that show the same page at that width.
- `screens/canvas.json` – frame layout and the sticky notes (RBAC, OPS data map, palette, device rules).
