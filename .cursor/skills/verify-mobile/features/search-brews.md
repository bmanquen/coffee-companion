# Search Brews

A signed-in user types in `Search brews...` on the Brews tab to narrow the selected method's Brews, as web's Brews search does. Espresso searches on the server (grind, notes, dose, yield, time, ratio, Coffee and roaster). Pour Over, French Press, AeroPress and Cold Brew match web's fields: Coffee, grind, dose, water, notes, grinder, device, method, ratio and time. A Sealed Brew never matches on what it withholds, but still matches its Coffee. Search works on every Plan and applies together with `Filter by Coffee` and `Dialed-in only`.

## Sub-features

- `brews-search` the `Search brews...` box (`testID=brew-search`) above `Filter by Coffee` searches once typing pauses (300 ms), from the first page.
- `brews-search-sealed` a Sealed Brew matches its Coffee's name, never its withheld grind, recipe or notes.
- `brews-search-filters` search, `Filter by Coffee` and `Dialed-in only` apply together; no match shows `No brews match these filters.`.
- `brews-search-clear` `Clear filters` empties the box and shows every Brew again; switching `Brew Method` empties it too.
- `brews-search-stale` an older search's page never replaces a newer one's.

## How to get to it (user POV)

- On the Brews tab, tap `Search brews...` under `Brew Method` and type.

## Driving it with control

Preconditions: the device flow starts signed out, because it signs in itself, with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-free` on a freshly seeded database (see [coffees.md](./coffees.md) for starting Metro as that persona).

- RNTL: `pnpm --filter @coffee-companion/mobile exec jest --ci src/brew-filters src/api.test.ts` drives typing and clearing, the debounce, a late stale page, the method switch reset, and which fields each method's search matches, a Sealed Brew included.
- Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/search-brews.yaml`. It searches `21` (Kenya Nyeri only), `26` (Sumatra Lintong's Sealed grind finds nothing), `lintong` (the Sealed row by its Coffee), adds `Dialed-in only` with `kenya` to reach `No brews match these filters.`, and taps `Clear filters`. Screenshots `search-brews-01-all` through `search-brews-06-cleared` are the proof.
- iOS Simulator: follow `SKILL.md` "Drive the iOS Simulator" with `<persona>` set to `e2e-user-free` and `<flow>` set to `search-brews`.

## Gotchas

- `e2e-user-with-data` holds a Grant, so nothing is Sealed for it; the device flow expects the Free persona.
- The box sits in the Brews tab's filters, outside the list, so match rows with `childOf: shot-list`.
- Handles live in `apps/mobile/src/brew-filters/copy.ts`.
