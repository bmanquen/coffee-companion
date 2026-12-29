# Open a Brew

Tapping a brew card on the Brews tab (Espresso and each method) or in a Coffee's Brews opens the Brew screen. It shows the coffee, the method and when the brew was logged, the Dialed-in toggle, and every recorded value as a `Label: value` row: Method, Grinder, Grind, Device, Dose, Yield (Espresso) or Water, Ratio, Time or the method's Brew Time or Steep Time, Water Temp, Brew Environment, Roast Date, Days Off Roast, and Notes. Missing values are left off. A Sealed brew shows the Sealed notice instead of its settings.

## Sub-features

- `open-from-brews`: a card on the Brews tab opens its Brew screen.
- `open-from-coffee`: a card in a Coffee's Brews opens its Brew screen.
- `every-detail`: every recorded value shows as a labeled row, and nothing that wasn't recorded shows.
- `sealed`: a Sealed brew shows `Sealed — upgrade to Pro to reopen history.` and no settings.
- `back`: Back, the iOS back swipe and Android Back return to the list.

## How to get to it (user POV)

- Brews tab → tap a brew card (`open-brew-<id>`, the part above the Dialed-in toggle).
- Brews tab → Brew Method → Pour Over, French Press, AeroPress or Cold Brew → tap a brew card.
- Coffees tab → open a Coffee → tap a brew under Brews.

## Driving it with control

Preconditions: the API runs with the e2e seed as in the iOS recipe in `SKILL.md`, Metro runs as `EXPO_PUBLIC_E2E_USER=e2e-user-with-data`, and the seeded AeroPress brew has notes and a roast date 12 days before it was logged: `psql "$DATABASE_URL" -c "UPDATE aeropress_brews SET notes='Sweet and round, a touch of bergamot. Try 1 click finer next time.', roast_date=(created_at::date - 12) WHERE user_id='e2e-user-with-data'"` against the test database only.

- RNTL: `pnpm --filter @coffee-companion/mobile exec jest --ci src/brew-detail` opens a Pour Over, an Espresso shot and a Cold Brew from a Coffee, checks every row and the rows left off, the Sealed notice, the retry and both ways back.
- Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/open-brew.yaml` opens the newest Shot (`Device: Linea Mini (La Marzocco)`, `Yield: 36g`), the AeroPress brew (`Method: Standard`, `Steep Time: 1m 30s`, `Days Off Roast: 12 days`, `Notes: Sweet and round…`), and the same AeroPress brew from Ethiopia Guji's Brews, going back each time.

## Gotchas

- The Dialed-in toggle sits outside `open-brew-<id>`, so tapping it marks the brew and doesn't open it.
- Rows match by the whole `Label: value` text (`Grinder: Niche Zero (Niche)`), which iOS and Android both expose. Escape parentheses in Maestro text regexes.
- Notes sit at the bottom. On a small simulator, scroll to them before asserting.
- After scrolling down, Back is partly above the top edge. Maestro taps its centre, which on iOS lands on the status bar and only scrolls to the top, so the flow swipes down before tapping Back.
- The flow taps the first `open-brew-.*` on each list, which is the newest brew.
- Without the database update, the AeroPress brew has no notes, roast date or days off roast, and the flow fails at the scroll to Notes.
