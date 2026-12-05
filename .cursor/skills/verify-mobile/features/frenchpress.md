# Log a French Press brew

A signed-in user picks `French Press` in the Brews tab's `Brew Method` select, sees their French Press brews newest first, and logs one: Coffee, method, grinder, a French Press-type device, roast date, dose, water, steep time (minutes and seconds), water temp, grind and notes. It shares Pour Over's screens ([pourover.md](./pourover.md)), so the same limits and gotchas apply. A Sealed brew shows `Sealed — upgrade to Pro to reopen history.` instead of its settings.

## Sub-features

- `frenchpress-list` shows the French Press log (`testID=french-press-list`), 20 at a time with `Load more`, or `No french press brews yet.` when empty. Rows end with `Steep`, as on web.
- `frenchpress-log` opens `Log French Press Brew` (`testID=french-press-form`), refuses an incomplete form with per-field errors, saves with `Log` (`testID=french-press-form-log`) and returns to the list.
- `frenchpress-prefill` fills method, grinder, device and roast date from the Coffee's latest unsealed French Press brew, leaving any field the user already chose.

## How to get to it (user POV)

- Open the app while signed in. On the Brews tab, open `Brew Method` and choose `French Press`.
- Choose `Log Brew`.

## Driving it with control

Preconditions:

- The API and Metro run as for [Log an Espresso Shot](./espresso.md), with `EXPO_PUBLIC_E2E_USER=e2e-user-with-data`.
- The e2e seed gives that user no French Press device. Add one as that user before the flow: read the `French Press` id from `brewingDeviceType.list`, then `POST /api/trpc/brewingDevice.create` with `{"json":{"name":"Chambord","brand":"Bodum","typeId":"<id>"}}` and the e2e persona headers.

- **In-process.** `cd apps/mobile && pnpm exec jest src/method-brew/frenchpress` drives the real screens with an injected API.
- **Device.** `maestro --device <device> test .cursor/skills/verify-mobile/flows/log-french-press.yaml`. It enters a grind no earlier run used and ends on the list row `Standard · Grind <that grind> · Dose 30g · Water 500g · Ratio 1:16.67 · Steep 4m 30s`, then reopens the form and checks Ethiopia Guji brings back Standard, Niche Zero and Chambord.

## Gotchas

- Brewing Device options are French Press-type only; the seeded espresso machine must not appear.
- The same iOS select-sheet and keyboard traps as [pourover.md](./pourover.md) apply.
