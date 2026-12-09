# Mark and view Dialed-in Brews

A signed-in user marks a Brew as Dialed-in, the reference to reproduce for its Coffee, Brewing Method and Brewing Device, and reads every Dialed-in Brew on the Dialed-in tab. Marking another Brew of the same Coffee, method and device replaces the current one, as on web. A Sealed Brew shows no Dialed-in toggle anywhere; a Sealed Dialed-in Brew is still listed on the tab, with the Sealed copy in place of its recipe.

## Sub-features

- `dialed-in-tab` lists every Dialed-in Brew of every method: Coffee, `<method> · <device>`, and the recipe, or `No dialed-in brews yet. Mark a brew as dialed in to keep its recipe here.` when there are none.
- `dialed-in-mark` is the `Dial in` / `Dialed in` toggle on each readable Brew row: the Brews tab (every method), a Coffee's Brews, and the Dialed-in tab. Its label is `Mark <Coffee> as dialed in` or `Dialed in <Coffee> — clear`.
- `dialed-in-replace` marking a second Brew of the same Coffee, method and device clears the first.
- `dialed-in-sealed` a Sealed Brew row has no toggle; on the tab it shows `Sealed — upgrade to Pro to reopen history.`.
- `dialed-in-reference` Log Shot and Log Brew show `Dialed-in for <device>` and its recipe once the chosen Coffee and device have a Dialed-in Brew.
- `dialed-in-error` a failed mark or clear says `We couldn't change this dialed-in brew. Try again.` on that row and leaves the mark as it was.

## How to get to it (user POV)

- Tap `Dialed-in` in the tab bar.
- Tap `Dial in` on a Brew row on the Brews tab or on a Coffee's detail.
- Tap `Log Shot` or `Log Brew`, then choose a Coffee and a Brewing Device.

## Driving it with control

Preconditions: the device flow starts signed out, because it signs in itself, with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-free` on a freshly seeded database (see [coffees.md](./coffees.md) for starting Metro as that persona).

- RNTL: `pnpm --filter @coffee-companion/mobile exec jest --ci src/dialed-in` drives the tab, marking from the Brews tab and a Coffee, replacing, clearing, a failed mark, and the reference on Log Shot and Log Cold Brew. Toggles are `testID=dialed-in-toggle-<brewId>`, scoped to the visible list, since native tabs keep every tab mounted.
- Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/dialed-in.yaml`. It reads the Sealed Sumatra Lintong on the tab, marks Kenya Nyeri's Shot from the Coffee, reads it on the Dialed-in tab, the Brews tab and Log Shot (`Dialed-in for Flair 58`), then clears it. Screenshots `dialed-in-01-sealed` through `dialed-in-06-cleared` are the proof.
- iOS Simulator: follow `SKILL.md` "Drive the iOS Simulator" with `<persona>` set to `e2e-user-free` and `<flow>` set to `dialed-in`.

## Gotchas

- `e2e-user-with-data` holds a Grant, so nothing is Sealed for it; the device flow expects the Free persona.
- On iOS a toggle's accessibility label replaces its visible `Dial in` title, so flows match the label, not the title.
- The flow clears its own mark at the end. A run stopped early leaves Kenya Nyeri marked; clear it on the tab or reseed before rerunning.
- Handles live in `apps/mobile/src/dialed-in/copy.ts`.
