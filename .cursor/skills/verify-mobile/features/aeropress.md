# Log an AeroPress brew

A signed-in user picks `AeroPress` in the Brews tab's `Brew Method` select, sees their AeroPress brews newest first, and logs one: Coffee, method, grinder, an AeroPress-type device, roast date, dose, water, steep time (minutes and seconds), grind and notes. AeroPress has no water temp, so the form has no Water Temp field. It shares Pour Over's screens ([pourover.md](./pourover.md)), so the same limits and gotchas apply. A Sealed brew shows `Sealed — upgrade to Pro to reopen history.` instead of its settings.

## Sub-features

- `aeropress-list` shows the AeroPress log (`testID=aeropress-list`), 20 at a time with `Load more`, or `No aeropress brews yet.` when empty. Rows end with `Steep`, as on web.
- `aeropress-log` opens `Log AeroPress Brew` (`testID=aeropress-form`) with no Water Temp field, refuses an incomplete form with per-field errors, saves with `Log` (`testID=aeropress-form-log`) and returns to the list.
- `aeropress-prefill` fills method, grinder, device and roast date from the Coffee's latest unsealed AeroPress brew, leaving any field the user already chose.

## How to get to it (user POV)

- Open the app while signed in. On the Brews tab, open `Brew Method` and choose `AeroPress`.
- Choose `Log Brew`.

## Driving it with control

Preconditions:

- The API and Metro run as for [Log an Espresso Shot](./espresso.md), with `EXPO_PUBLIC_E2E_USER=e2e-user-with-data`.
- The e2e seed gives that user an `AeroPress Go` and one Standard AeroPress brew of Ethiopia Guji, so the flow needs no setup.

- **In-process.** `cd apps/mobile && pnpm exec jest src/method-brew/aeropress` drives the real screens with an injected API.
- **Device.** `maestro --device <device> test .cursor/skills/verify-mobile/flows/log-aeropress.yaml`. It checks the form has no Water Temp field, enters a grind no earlier run used and ends on the list row `Standard · Grind <that grind> · Dose 15g · Water 220g · Ratio 1:14.67 · Steep 1m 30s`, then reopens the form and checks Ethiopia Guji brings back Standard, Niche Zero and AeroPress Go.

## Gotchas

- Brewing Device options are AeroPress-type only; the seeded espresso machine must not appear.
- The seeded brew already carries Ethiopia Guji's setup, so the prefill check passes before the first run's brew too. The list row check is what proves the save.
- The same iOS select-sheet and keyboard traps as [pourover.md](./pourover.md) apply.
