# Browse, add, and edit Coffees

A signed-in user opens the Coffees tab, searches their Coffees, opens one to read its details and its Brews of every method, and adds or edits a Coffee. Search matches the same fields as the web Coffees page (name, roaster, roast level, origin country, region and process, varieties, notes) on every Plan. It never reads a Coffee's Brews, so a Sealed Brew's settings cannot surface a Coffee. On the detail screen a Sealed Brew shows `Sealed — upgrade to Pro to reopen history.` instead of its settings.

## Sub-features

- `coffees-list` lists the user's Coffees with roaster and origin, or `No coffees yet.` when empty.
- `coffees-search` narrows the list as the user types; `No coffees match your search.` when nothing matches.
- `coffees-detail` shows roaster, roast level, origins, varieties, notes, `Dialed in`, and every Brew of that Coffee, newest first, each readable one with its `Dial in` toggle (see [dialed-in.md](./dialed-in.md)).
- `coffees-add` saves a new Coffee from `Add Coffee`: name, roaster, roast level, origins (country, region, process) and notes. Each pick-list can add a name it lacks (`Add "<name>"`); a name already listed in any case is picked, not added. Saving returns to the list.
- `coffees-edit` opens the same form from `Edit Coffee` on the detail screen, filled with the Coffee's values. Changing an origin's country clears its region.
- `coffees-sealed` shows the Sealed copy on a Sealed Brew row instead of grind, dose, output, ratio and time.

## How to get to it (user POV)

- Open the app while signed in and tap `Coffees` above the list.
- Type in `Search coffees...`.
- Tap a Coffee to open it. `Back`, Android hardware back, or the iOS back-swipe returns to the list with the search kept.
- Tap `Add Coffee` beside the Coffees heading, or `Edit Coffee` on a Coffee's detail.
- Tap `Brews` to return to the brew log (Espresso unless another method was picked).

## Driving it with control

Preconditions:

- Coffee Companion Metro is healthy at `http://localhost:8081` (or the `VERIFY_METRO_PORT` you set), and `helpers/control doctor` is green.
- Drive is React Native Testing Library in-process with an injected session and a fake Coffees API. It does not call the live API.

- **Search and open a Coffee.** Run `helpers/control drive coffees`. The drive opens the Coffees tab with `openTab('/coffees')` (native tab items are not pressable in Jest), types each searchable field into `testID=coffee-search`, opens `testID=coffee-row-coffee-lintong`, and reads the Brews on `testID=coffee-detail`. `tree.txt` must show `Sumatra Lintong`, `Indonesia, Lintong, Wet-Hulled`, `Grind 24 · Dose 15g · Water 250g · Ratio 1:16.67 · Time 2m 45s`, and the Sealed copy.
- **Add and edit (RNTL).** `pnpm --filter @coffee-companion/mobile exec jest --ci src/coffees/coffee-form.test.tsx` drives `testID=add-coffee`, the `select-add-<label>` rows, `testID=edit-coffee` and `testID=coffee-form-save`, and checks the payload each save sends.
- **Add and edit (device).** `flows/add-edit-coffee.yaml`, signed in as `e2e-user-with-data`, from `sign-in-screen`. Screenshots `coffee-form-filled`, `coffee-added`, `coffee-detail-added` and `coffee-edited` are the proof. It adds `Maestro Roasters`, `Medium-Light` and `Maestro Ridge` for that persona, so a rerun on the same database needs a reseed. It passes on the iOS Simulator (iPhone 17 Pro, iOS 26.5) and on Android (`verify-pixel`, API 36).
- **iOS Simulator.** Follow `SKILL.md` "Drive the iOS Simulator" from start to finish with `<persona>` set to `e2e-user-free` and `<flow>` set to `browse-coffees`. That recipe starts the web app and Metro itself. The flow checks what the Android bullet below describes.
- **Android emulator.** Start the web app on `VERIFY_PORT` with the e2e seed (as `launch-device` does), then start Metro as the Free persona and run the flow from the sign-in screen:
  - `cd apps/mobile && CI=1 EXPO_PUBLIC_API_URL=http://127.0.0.1:3910 EXPO_PUBLIC_E2E_USER=e2e-user-free pnpm exec expo start --dev-client --port 8081 --clear`
  - `maestro --device emulator-5554 test .cursor/skills/verify-mobile/flows/browse-coffees.yaml`
  - It searches `wet-hulled`, opens Sumatra Lintong, and expects its seeded Shot to be Sealed, since that Coffee is off Free's Shelf. Back keeps the search; searching `kenya` and opening Kenya Nyeri shows a readable Shot. Screenshots `coffees-list`, `coffees-search`, `coffee-detail-sealed` and `coffee-detail-readable` are the proof.

## Gotchas

- Search reads only the Coffee's own fields, never its Brews.
- `launch-device` and `verify-device` always sign in as `e2e-user-with-data`, which holds a Grant, so nothing is Sealed for it, and the device recipe above fails on purpose there. Start Metro yourself as shown. `launch-device` also writes `apps/mobile/.env.development.local`, which wins over the shell's `EXPO_PUBLIC_E2E_USER`; run `helpers/control cleanup` first. Cleanup restores a developer's own copy of that file, so then check that `apps/mobile/.env.development.local` is absent or sets no `EXPO_PUBLIC_E2E_USER` other than `e2e-user-free`.
- On iOS, a tap on a row under the keyboard types a letter, and Maestro's `hideKeyboard` can open another row. Narrow the search so the row sits above the keyboard.
- On iOS, React Native can reuse a dimmed full-screen view that still reports itself as an accessibility modal ([react/react-native#58361](https://github.com/react/react-native/issues/58361)). That hid a `SelectField` sheet opened after another one from VoiceOver and XCTest. The `KeyboardAvoidingView` that wraps the sheet and its dimmed backdrop (`select-keyboard-<label>`) now sets `accessibilityViewIsModal`, which prevents it; keep it on that wrapper.
- Opening a `SelectField` dismisses the keyboard first. Otherwise iOS puts the keyboard back on the last text field when the sheet closes, and it covers the fields below.
- Handles live in `apps/mobile/src/coffees/copy.ts`.
