# Log a Cold Brew

A signed-in user picks `Cold Brew` in the Brews tab's `Brew Method` select, sees their cold brews newest first, and logs one: Coffee, grinder, a Cold Brew-type device, roast date, dose, water, steep time (hours and minutes), brew environment (`Counter` or `Fridge`), grind and notes. Cold Brew has no method and no water temp, so the form has neither. It shares Pour Over's screens ([pourover.md](./pourover.md)), so the same limits and gotchas apply. A Sealed brew shows `Sealed — upgrade to Pro to reopen history.` instead of its settings.

## Sub-features

- `coldbrew-list` shows the Cold Brew log (`testID=cold-brew-list`), 20 at a time with `Load more`, or `No cold brews yet.` when empty. Rows have no method and end with `Steep` in hours and minutes, as on web (`Steep 18h 30m`).
- `coldbrew-log` opens `Log Cold Brew` (`testID=cold-brew-form`) with no Method or Water Temp field and a `Brew Environment` select, refuses an incomplete form with per-field errors (`Select Counter or Fridge` for the environment), saves with `Log` (`testID=cold-brew-form-log`) and returns to the list.
- `coldbrew-prefill` fills grinder, device and roast date from the Coffee's latest unsealed cold brew, leaving any field the user already chose. The environment is entered fresh, as on web.

## How to get to it (user POV)

- Open the app while signed in. On the Brews tab, open `Brew Method` and choose `Cold Brew`.
- Choose `Log Brew`.

## Driving it with control

Preconditions:

- The API and Metro run as for [Log an Espresso Shot](./espresso.md), with `EXPO_PUBLIC_E2E_USER=e2e-user-with-data`.
- The e2e seed gives that user no Cold Brew device. Add one as that user before the flow: read the `Cold Brew` id from `brewingDeviceType.list`, then `POST /api/trpc/brewingDevice.create` with `{"json":{"name":"Toddy","brand":"Toddy","typeId":"<id>"}}` and the e2e persona headers.

- **In-process.** `cd apps/mobile && pnpm exec jest src/method-brew/coldbrew` drives the real screens with an injected API.
- **Device.** `maestro --device <device> test .cursor/skills/verify-mobile/flows/log-cold-brew.yaml`. It checks the form asks for no method or water temp, enters 18 h 30 min, `Fridge` and a grind no earlier run used, and ends on the list row `Grind <that grind> · Dose 100g · Water 1000g · Ratio 1:10 · Steep 18h 30m`. Then it reopens the form and checks Ethiopia Guji brings back Niche Zero and Toddy.

## Gotchas

- Brewing Device options are Cold Brew-type only; the seeded espresso machine must not appear.
- Steep time is stored in whole minutes, unlike the other methods' seconds: 18 h 30 min saves as `steep_time` 1110.
- The same iOS select-sheet and keyboard traps as [pourover.md](./pourover.md) apply.
