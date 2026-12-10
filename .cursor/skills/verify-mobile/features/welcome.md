# Welcome screen

Opening the Coffee Companion mobile app while signed in shows the Brews tab, titled `Brews`, and the Espresso shot list. Sign Out is on the [Account](./account.md) tab. Signed-out users land on [Sign-in](./sign-in.md) instead. Logging a Shot is [Log an Espresso Shot](./espresso.md).

## Sub-features

- `welcome-name` shows the large title `Brews` on the welcome screen. No signed-in screen shows the app name.
- `welcome-sign-out` offers `Sign Out` on the Account tab, which returns the user to the sign-in screen.
- `welcome-shots` shows the Brews tab: a `Brew Method` select (`testID=select-trigger-brew-method`, default `Espresso`) above the Espresso list (`testID=shot-list`).

## How to get to it (user POV)

- Open the app with a stored session.
- Sign in with Google or Apple from the sign-in screen.
- On a device launch, press the hidden E2E handle on the sign-in screen.

## Driving it with control

Preconditions:

- Coffee Companion Metro is healthy: `doctor` reports a `baseUrl` using `127.0.0.1`, `[::1]`, or `localhost` on port `8081` (or the `VERIFY_METRO_PORT` you set).
- `helpers/control doctor` reports `ok: true`, that `baseUrl`, `packager-status:running`, and app marker `Coffee Companion`.
- `drive welcome` re-checks that Metro is answering before it renders. A state file alone is not enough.
- Drive is React Native Testing Library in-process unless you also ran `launch-device`.

- **Read the heading.** Run `helpers/control drive welcome`. The host tree contains a `header` whose name is `Brews`, on a view labelled `Welcome` with `testID=welcome-screen`. The heading node has `testID=welcome-heading`. After the drive opens Account, button `testID=sign-out` is present.
- **Proof.** `drive welcome` writes `artifacts/<run>/welcome/tree.txt`, `tree.json`, and `proof.json`. `tree.txt` must show `Brews` and `welcome-heading`.
- **Device (where an AVD exists).** Run `helpers/control verify-device`. The flow keeps dismissing Expo Continue / Close overlays while waiting for `sign-in-screen` (until a 60s wall-clock deadline), then `extendedWaitUntil` `welcome-screen` after `e2e-sign-in`, then the Account tab and Sign Out, then relaunches without `clearState` and reopens the Metro deep link / dismisses those overlays if the Expo launcher or developer menu appears, and still requires Sign in. `verify-device` refuses this flow before Expo when `ownedPackage` is false; `drive-device` still refuses that case. Screenshots plus `proof.json` (`harness: maestro`) land under `artifacts/`.

## Gotchas

- `drive welcome` is not an iOS Simulator or Android emulator run. A green `drive welcome` does not prove pixels on a phone. `verify-device` is the Android tier.
- iOS requires macOS + Xcode. This Linux verification environment cannot start `expo start --ios`.
- Android needs the SDK and an AVD. `launch-device` boots `verify-pixel` on `emulator-5554` unless `VERIFY_AVD` names another installed AVD. This skill does not install the SDK.
- `testID` and `accessibilityLabel` live in `apps/mobile/src/welcome.ts`. Drive those handles, not coordinates or visible text.
- Icon and adaptive-icon files under `apps/mobile/assets/` are Expo template artwork. `android.adaptiveIcon.backgroundColor` is `#FFFFFF` (neutral, same as the welcome screen). Do not treat them as brand. Real artwork comes before any store build.
- Metro on `VERIFY_METRO_PORT` (default `8081`) that you did not launch is the wrong instance. `launch` refuses a busy port rather than attaching.
