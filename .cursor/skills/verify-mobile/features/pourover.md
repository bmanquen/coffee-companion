# Log a Pour Over brew

A signed-in user picks `Pour Over` in the Brews tab's `Brew Method` select, sees their Pour Over brews newest first, and logs one: Coffee, method, grinder, a Pour Over-type device, roast date, dose, water, brew time (minutes and seconds), water temp, grind and notes. Plan limits stay on the shared API, so a Sealed brew shows `Sealed — upgrade to Pro to reopen history.` instead of its settings.

## Sub-features

- `pourover-list` shows the Pour Over log (`testID=pour-over-list`), 20 at a time with `Load more`, or `No pour over brews yet.` when empty.
- `pourover-log` opens `Log Pour Over Brew` (`testID=pour-over-form`), refuses an incomplete form with per-field errors, saves with `Log` (`testID=pour-over-form-log`) and returns to the list.
- `pourover-prefill` fills method, grinder, device and roast date from the Coffee's latest unsealed Pour Over brew, leaving any field the user already chose.
- `pourover-add-method` adds a method the list lacks from the Method sheet's `Add "…"` row.

## How to get to it (user POV)

- Open the app while signed in. On the Brews tab, open `Brew Method` and choose `Pour Over`.
- Choose `Log Brew`.

## Driving it with control

Preconditions:

- The API and Metro run as for [Log an Espresso Shot](./espresso.md), with `EXPO_PUBLIC_E2E_USER=e2e-user-with-data`.
- The e2e seed gives that user no Pour Over device. Add one as that user before the flow: read the `Pour Over` id from `brewingDeviceType.list`, then `POST /api/trpc/brewingDevice.create` with `{"json":{"name":"V60","brand":"Hario","typeId":"<id>"}}` and the e2e persona headers.

- **In-process.** `cd apps/mobile && pnpm exec jest src/method-brew/pourover` drives the real screens with an injected API.
- **Device.** `maestro --device <device> test .cursor/skills/verify-mobile/flows/log-pour-over.yaml`. It ends on the list row `Standard · Grind 24 · Dose 15g · Water 250g · Ratio 1:16.67 · Time 2m 45s`, then reopens the form and checks Ethiopia Guji brings back Standard, Niche Zero and V60.

## Gotchas

- Brewing Device options are Pour Over-type only; the seeded espresso machine must not appear.
- Logging has no idempotency key (as on web), so `Log` stays disabled from the first press until the form closes.
- On iOS, XCTest cannot see inside a select sheet opened after another sheet has closed (see [coffees.md](./coffees.md)), so the Method, Grinder and Device sheets in this flow fail there. Drive those by screen position on iOS; do not commit coordinates.
- On iOS, the decimal keyboard can cover the next field. The flow scrolls each field to center before tapping it.
