# Phone test, 10 minutes

For Guru. One Android phone and, if there is one, an iPhone. Same Wi-Fi as the laptop. Everything on it is made up.

## Start (on the laptop)
1. Open PowerShell in the project folder of this branch (`C:\temp\bhini-src`). Choose the demo that is running there, then start it for the phone:
   ```powershell
   $env:DEMO_DB='bhini_t17_t27'; $env:DEMO_API_PORT='4270'; $env:DEMO_WEB_PORT='5270'; $env:DEMO_SHOP_PORT='5370'
   ```
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\demo\lan.ps1 -Start
   ```
   It needs about 2 minutes and prints the two addresses.
2. Open the website address on the phone. Does it not open? The script prints one line for PowerShell **as administrator**, and the line that removes it afterwards. I did not change your firewall.
3. Logins: `docs/DEMO.md`.

Write ✓ or what went wrong.

## Website (3 minutes)
| | Do this | Expect | Android | iPhone |
|---|---|---|---|---|
| 1 | Open the home page | Green band moves below the menu; no jump | [ ] | [ ] |
| 2 | Tap the pause button of the band | It stops; tap again, it moves | [ ] | [ ] |
| 3 | **Our products**: swipe left twice | One product per swipe, no sideways page | [ ] | [ ] |
| 4 | Tap **Add to bag** on a card | The bag shows 1 | [ ] | [ ] |
| 5 | Open a product, choose another size | Price changes; the Reviews tab covers nothing | [ ] | [ ] |
| 6 | Bag → checkout: 90000 00950, a made-up name, address, 411045 | The keyboard hides no field; the pay button stays visible | [ ] | [ ] |
| 7 | Choose **UPI**, pay (demo) | An order number | [ ] | [ ] |

## Staff: market day (4 minutes, sign in as Staff)
| | Do this | Expect | Android | iPhone |
|---|---|---|---|---|
| 8 | **Market** → the market of today → tap the pickup point | "You are at …" with your car | [ ] | [ ] |
| 9 | **Walk-in sale** → a product → **Charge** → **Cash** | **Sale saved** | [ ] | [ ] |
| 10 | **Gift, sample, damage** → one sample → **Save** | One less in the car | [ ] | [ ] |
| 11 | **Close day** → count → **Close Car 1** | The car is closed | [ ] | [ ] |

Handing over a pre-order (needs the Saturday market; sign in as Owner first: **Load cars** for both cars → **Start market**):
| | Do this | Expect | Android | iPhone |
|---|---|---|---|---|
| 12 | Staff: Saturday market → Aundh → tap a name → **Handed over** → **UPI** | It waits as UPI pending | [ ] | [ ] |
| 13 | **Payment received** | It is paid | [ ] | [ ] |
| 14 | Lock the phone for a minute, open it again | Still signed in, same pickup point | [ ] | [ ] |

## Owner: an order (3 minutes, sign in as Owner)
| | Do this | Expect | Android | iPhone |
|---|---|---|---|---|
| 15 | **Orders** → customer, product, shipping 60 → **Save and confirm** | The order opens | [ ] | [ ] |
| 16 | **Create invoice** → **Send invoice (PDF)** | The PDF is saved or opens. The share list with WhatsApp needs https, so it comes only on the real address | [ ] | [ ] |
| 17 | **Record payment** → **Not received yet (Pending)** → **UPI** → **Save as not received** | Not paid, expected by UPI | [ ] | [ ] |
| 18 | **Mark received** → **Save payment** | **Paid in full** | [ ] | [ ] |

## Afterwards
Run the "remove it again" line if you used the firewall line, then the last two lines of the script in the same window to start the demo the normal way.

Notes:
