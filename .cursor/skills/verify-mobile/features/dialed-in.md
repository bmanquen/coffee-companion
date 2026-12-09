# Mark and filter Dialed-in Brews

A signed-in user marks a Brew as Dialed-in, the reference to reproduce for its Coffee, Brewing Method and Brewing Device, and narrows the Brews tab to Dialed-in Brews or to one Coffee. Marking another Brew of the same Coffee, method and device replaces the current one, as on web. A Sealed Brew shows no Dialed-in toggle anywhere; a Sealed Dialed-in Brew stays in the filtered list, with the Sealed copy in place of its recipe.

## Sub-features

- `dialed-in-mark` is the `Dial in` / `Dialed in` toggle on each readable Brew row: the Brews tab (every method) and a Coffee's Brews. Its label is `Mark <Coffee> as dialed in` or `Dialed in <Coffee> — clear`.
- `dialed-in-replace` marking a second Brew of the same Coffee, method and device clears the first.
- `brews-filter-dialed-in` the `Dialed-in only` button (`testID=filter-dialed-in-only`, `selected` when on) under the Brews tab's `Brew Method` keeps the selected method's Dialed-in Brews. Clearing a mark drops that Brew from the list.
- `brews-filter-coffee` the `Filter by Coffee` sheet (`select-trigger-filter-by-coffee`) lists `All coffees`, then only the Coffees brewed with the selected method, Sealed Brews included. Both filters apply together, on the server, for all five methods.
- `brews-filter-reset` switching `Brew Method` resets both filters.
- `brews-filter-empty` when no Brew matches, the list says `No brews match these filters.` with `Clear filters` (`testID=clear-filters`).
- `dialed-in-sealed` a Sealed Brew row has no toggle and shows `Sealed — upgrade to Pro to reopen history.`, filtered or not.
- `dialed-in-reference` Log Shot and Log Brew show `Dialed-in for <device>` and its recipe once the chosen Coffee and device have a Dialed-in Brew.
- `dialed-in-error` a failed mark or clear says `We couldn't change this dialed-in brew. Try again.` on that row and leaves the mark as it was.

## How to get to it (user POV)

- On the Brews tab, tap `Dialed-in only` or `Filter by Coffee` under `Brew Method`.
- Tap `Dial in` on a Brew row on the Brews tab or on a Coffee's detail.
- Tap `Log Shot` or `Log Brew`, then choose a Coffee and a Brewing Device.

## Driving it with control

Preconditions: the device flow starts signed out, because it signs in itself, with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-free` on a freshly seeded database (see [coffees.md](./coffees.md) for starting Metro as that persona).

- RNTL: `pnpm --filter @coffee-companion/mobile exec jest --ci src/dialed-in` drives both filters, the method switch reset, a cleared mark leaving the filtered list, `Clear filters`, marking from the Brews tab and a Coffee, replacing, a failed mark, and the reference on Log Shot and Log Cold Brew. Toggles are `testID=dialed-in-toggle-<brewId>`, scoped to the visible list, since native tabs keep every tab mounted.
- Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/dialed-in.yaml`. It turns on `Dialed-in only` and reads the Sealed Sumatra Lintong, marks Kenya Nyeri's Shot from the Coffee, finds it in the filtered Brews list, narrows to Kenya Nyeri, reads Log Shot's `Dialed-in for Flair 58`, clears the mark to reach `No brews match these filters.`, and taps `Clear filters`. Screenshots `dialed-in-01-sealed` through `dialed-in-07-cleared` are the proof.
- iOS Simulator: follow `SKILL.md` "Drive the iOS Simulator" with `<persona>` set to `e2e-user-free` and `<flow>` set to `dialed-in`.

## Gotchas

- `e2e-user-with-data` holds a Grant, so nothing is Sealed for it; the device flow expects the Free persona.
- On iOS a toggle's accessibility label replaces its visible `Dial in` title, so flows match the label, not the title.
- The flow clears its own mark at the end. A run stopped early leaves Kenya Nyeri marked; clear it on the Brews tab or reseed before rerunning.
- Match a `Filter by Coffee` option with `childOf: select-sheet-filter-by-coffee`: the list behind the sheet holds the same Coffee names.
- Handles live in `apps/mobile/src/dialed-in/copy.ts` and `apps/mobile/src/brew-filters/copy.ts`.
