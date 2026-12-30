# Coffee Companion mobile verification map

This directory is the maintained source for verifying the user-facing behavior of the Coffee Companion mobile app (`apps/mobile`, Expo). Read the index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Launch with `.cursor/skills/verify-mobile/helpers/control launch`.
- Require `helpers/control doctor` to report `ok: true`, a `baseUrl` using `127.0.0.1`, `[::1]`, or `localhost` on port `8081` (or the `VERIFY_METRO_PORT` you set), Metro marker `packager-status:running`, and app marker `Coffee Companion`.
- Never drive an instance that was not started by this verification run. A process already on `VERIFY_METRO_PORT` (default `8081`) is likely `pnpm --filter @coffee-companion/mobile start`.
- Signed-out identity is the sign-in screen. Signed-in identity is the welcome screen, with Sign Out on its Account tab. Drive mocks the session; it does not mint a real Google or Apple token.
- Drive uses React Native Testing Library in-process on every machine. That tier is the gate.
- On a machine that has the Android Studio SDK and an AVD, also run `launch-device` and `drive-device`. Default AVD name is `verify-pixel`; set `VERIFY_AVD` when that name is missing from `emulator -list-avds`. Homebrew/linuxbrew SDK trees are skipped; a complete Studio SDK is accepted even if an ancestor folder is named `android-commandlinetools`. The device web app listens on port `3910` (`VERIFY_PORT`) so it does not collide with `pnpm dev` on `3000`. Gradle needs Java 17–21. This VM has no SDK, so that tier is not available here.
- Coffee, brew, equipment, and shelf features are web-only today, except Espresso logging ([espresso.md](./espresso.md)), Pour Over logging ([pourover.md](./pourover.md)), French Press logging ([frenchpress.md](./frenchpress.md)), AeroPress logging ([aeropress.md](./aeropress.md)), Cold Brew logging ([coldbrew.md](./coldbrew.md)), browsing, adding, and editing Coffees ([coffees.md](./coffees.md)), managing Grinders and Brewing Devices ([equipment.md](./equipment.md)), the Account tab with delete and restore ([account.md](./account.md)), marking and filtering Dialed-in Brews ([dialed-in.md](./dialed-in.md)), searching Brews ([search-brews.md](./search-brews.md)), and opening a Brew ([brew-detail.md](./brew-detail.md)). Add a mobile feature file here when another surface ships.
- Do not remove proof artifacts during cleanup.

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Prefer `testID`, `accessibilityRole`, and `accessibilityLabel` over coordinates or tree position.
- Treat every command as literal. Keep quoted names and flags unchanged.
- Run screen assertions through `helpers/control drive welcome`, `helpers/control drive sign-in`, `helpers/control drive espresso`, or `helpers/control drive coffees` (or the same RNTL queries those tests use).
- Where an AVD exists, run `helpers/control verify-device` (cleanup → launch-device → doctor → drive-device). The default Maestro flow starts with `clearState`, so `verify-device` refuses it before Expo when the app was already on an attached emulator (`ownedPackage` is false). `drive-device` still refuses that case. Boot an isolated AVD (default `verify-pixel`) instead. Maestro selectors are `testID`s only, except `runFlow when visible` Continue / Close / Back that dismiss Expo developer-menu overlays whenever they appear while waiting for `sign-in-screen` (until a 60s wall-clock deadline).

## Proof and skip reporting

- Capture the user-visible tree after the render, not only a pass/fail.
- RNTL proof includes a host-tree dump (`tree.txt`). A welcome tree shows the `header` named `Brews` and must include `welcome-screen` and `welcome-heading`. A sign-in tree must include `sign-in-screen` and `sign-in-heading`. An espresso tree must include `shot-list` and the logged grind marker.
- Maestro proof from `drive-device` includes screenshots under `artifacts/<runId>/<flow>/` plus `proof.json` with harness `maestro`. RNTL cannot take a device screenshot; Maestro does not write `tree.txt`.
- Record the feature ID, harness (`rntl` or `maestro`), and entry point with every artifact.
- Report an unreachable path with the attempted command and the unmet precondition.
- Do not report a skipped platform (iOS simulator, Android emulator) as verified.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with control` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Welcome screen](./welcome.md) is the signed-in home: the `Brews` title and Espresso list. Shortcut: `helpers/control drive welcome`. Device: `helpers/control drive-device sign-in-and-out`.
- [Sign-in screen](./sign-in.md) is the signed-out home: Google, Apple on iOS, sign-up, the error copy, and the hidden E2E handle. Shortcut: `helpers/control drive sign-in`. Device: `helpers/control drive-device sign-in-and-out`.
- [Log an Espresso Shot](./espresso.md) is pick a Coffee, enter Shot settings, save, and see the Shot in the list. Shortcut: `helpers/control drive espresso`. Device: `helpers/control drive-device log-espresso` (opens `select-trigger-coffee` and chooses `select-option-00000000-0000-4000-8000-000000000001`).
- [Log a Pour Over brew](./pourover.md) is the Brews tab's `Pour Over` method: the list, `Log Brew`, and carrying a Coffee's setup forward. Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/log-pour-over.yaml` as `e2e-user-with-data`, after adding a Pour Over device (see the feature file).
- [Log a French Press brew](./frenchpress.md) is the Brews tab's `French Press` method, on the same screens as Pour Over. Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/log-french-press.yaml` as `e2e-user-with-data`, after adding a French Press device (see the feature file).
- [Log an AeroPress brew](./aeropress.md) is the Brews tab's `AeroPress` method, on the same screens as Pour Over, without Water Temp. Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/log-aeropress.yaml` as `e2e-user-with-data` (the seed has its AeroPress device).
- [Log a Cold Brew](./coldbrew.md) is the Brews tab's `Cold Brew` method, on the same screens as Pour Over, without Method or Water Temp and with Brew Environment. Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/log-cold-brew.yaml` as `e2e-user-with-data`, after adding a Cold Brew device (see the feature file).
- [Browse Coffees](./coffees.md) is the Coffees tab: search, open a Coffee, and read its Brews with Sealed ones withheld. Shortcut: `helpers/control drive coffees`. Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/browse-coffees.yaml` with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-free` (see the feature file).
- [Account](./account.md) is the Account tab: name, email, Plan, Subscription, Equipment, Sign Out, delete, and the restore screen for an account waiting to be deleted. Shortcut: `pnpm --filter @coffee-companion/mobile exec jest --ci src/account`. Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/account.yaml` with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-delete`.
- [Manage Grinders and Brewing Devices](./equipment.md) is Equipment, opened from Account: list, add, rename and delete gear, with the Plan's limit in place of Add once it is reached. Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/manage-equipment.yaml` with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-free` (see the feature file).
- [Mark and filter Dialed-in Brews](./dialed-in.md) is the `Dial in` toggle on Brew rows, the Brews tab's `Dialed-in only` and `Filter by Coffee` filters, and the Dialed-in reference on Log Shot and Log Brew. Shortcut: `pnpm --filter @coffee-companion/mobile exec jest --ci src/dialed-in`. Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/dialed-in.yaml` with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-free`.
- [Open a Brew](./brew-detail.md) is the Brew screen a brew card opens from the Brews tab or a Coffee's Brews, with every recorded detail. Shortcut: `pnpm --filter @coffee-companion/mobile exec jest --ci src/brew-detail`. Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/open-brew.yaml` with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-with-data`, after giving its AeroPress brew notes and a roast date (see the feature file).
- [Search Brews](./search-brews.md) is the Brews tab's `Search brews...` box for every method, with Sealed Brews matching only their Coffee. Shortcut: `pnpm --filter @coffee-companion/mobile exec jest --ci src/brew-filters`. Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/search-brews.yaml` with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-free`.
- [App navigation](./navigation.md) is the bottom tab bar, pushed screens with the iOS back-swipe, and `coffeecompanion://` links. Shortcut: `pnpm --filter @coffee-companion/mobile exec jest --ci src/navigation.test.tsx`.
