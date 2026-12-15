---
name: verify-mobile
description: Drive the Coffee Companion mobile app (apps/mobile, Expo) the way a user does — launch a dedicated Metro bundler, exercise screens through React Native Testing Library, and on a machine with the Android SDK and an AVD (default verify-pixel, override with VERIFY_AVD), drive the same handles through Maestro, and on macOS with Xcode drive them on the iOS Simulator. Use when you need to prove a mobile UI change, reproduce a user-facing mobile bug, or verify a mapped mobile feature.
---

# Verify Coffee Companion mobile

Coffee Companion is a personal coffee-brewing tracker. The surface this skill drives is the **Expo mobile app** (`apps/mobile`, SDK 57). iOS and Android only — there is no Expo web target. The web UI has its own skill (`.cursor/skills/verify-coffee-companion`).

This skill is for the next agent, mid-task. Drive the running app. Do not substitute a `welcomeMessage()` unit assertion, a Metro log line, or a source-file read for a screen-tree or device proof. Native Google and Apple sheets are not this harness — those still need a development build and a real device or simulator.

Read `features/README.md` before driving. Use the matching feature file as the recipe.

## Platforms this skill can drive

| Platform | Where | Proven here? |
| --- | --- | --- |
| In-process host tree (React Native Testing Library) | Linux, macOS, CI | Yes. This is the gate everywhere. |
| Android emulator (AVD `verify-pixel` on `emulator-5554`, or `VERIFY_AVD`) | Machine with Android SDK and that AVD. Linux also needs usable `/dev/kvm` | Only on a machine that has that SDK and AVD. Required wherever the AVD exists. This VM has no Android SDK, so the device tier was not run here. |
| iOS Simulator | macOS + Xcode only. Manual recipe, no `helpers/control` support (see Drive the iOS Simulator) | `flows/browse-coffees.yaml`, `navigation.yaml`, `manage-equipment.yaml`, `add-edit-coffee.yaml` and `log-pour-over.yaml`, on an iPhone 17 Pro simulator (iOS 26.5). Not on this Linux VM |

The RNTL tier is the gate on every machine. If an Android AVD exists, also run the Maestro device tier before you call the change verified. Default AVD name is `verify-pixel`; set `VERIFY_AVD` to an installed name from `emulator -list-avds` when that default is missing. Do not claim an Android device run unless you attached `emulator-5554` and drove it.

```bash
# RNTL (every machine)
.cursor/skills/verify-mobile/helpers/control launch
.cursor/skills/verify-mobile/helpers/control doctor
.cursor/skills/verify-mobile/helpers/control drive welcome
.cursor/skills/verify-mobile/helpers/control drive sign-in
.cursor/skills/verify-mobile/helpers/control cleanup

# Device (only where SDK + an AVD exist; default name is verify-pixel)
# Dedicated web port is 3910 (VERIFY_PORT) so it does not collide with pnpm dev on 3000.
# One command: cleanup → launch-device → doctor → drive-device. Stays up if a later step fails.
.cursor/skills/verify-mobile/helpers/control verify-device
# If `verify-pixel` is missing from `emulator -list-avds`, name an installed AVD:
VERIFY_AVD=Pixel_7 .cursor/skills/verify-mobile/helpers/control verify-device
```

## Launch

Start a dedicated Metro. Never reuse a process already bound to `VERIFY_METRO_PORT` (default `8081`) — that is a human `expo start` / `pnpm --filter @coffee-companion/mobile start`.

From the repo root:

```bash
.cursor/skills/verify-mobile/helpers/control launch
```

Launch does all of this, in order:

1. Refuses if `.run/state.json` already records a live pid, or if `VERIFY_METRO_PORT` (default `8081`) is taken. Then claims `.run/` by creating `.run/owner.json` exclusively, with `VERIFY_OWNER` (or a generated token) and its own pid, before it starts anything; if another run's claim is already there it refuses. A claim left by a run whose processes are all gone also refuses until `cleanup`.
2. Runs `pnpm install --frozen-lockfile` when `node_modules` is missing.
3. Starts `pnpm exec expo start --port $PORT` from `apps/mobile` with `CI=1` (non-interactive). Stdout/stderr go to `.run/metro.log`. The Metro pid is written to `.run/state.json` as soon as the process is spawned, before the `/status` wait, so an interrupted launch can still be cleaned up.
4. Waits until `GET /status` on `127.0.0.1`, `::1`, or `localhost` is `packager-status:running`. Prints elapsed seconds while waiting. If Metro exits, fails with the tail of `metro.log`.
5. Fetches the app bundle (`/apps/mobile/index.bundle?platform=android&dev=true&minify=false&lazy=false` first — Expo's Metro server root in this pnpm workspace is the repo root, which is the path the dev client requests — then `/index.bundle` and `/.expo/.virtual-metro-entry.bundle`). Requires the body to mention `Coffee Companion`.
6. Completes `.cursor/skills/verify-mobile/.run/state.json` with `baseUrl` and `bundleUrl`.

Ready signal: launch prints JSON with `ok: true`, `baseUrl`, `metroPid`, and `bundleUrl`. `baseUrl` is whichever loopback answered `/status` (prefer `http://127.0.0.1:8081` so `adb reverse` can reach it).

Isolation:

- One verification instance at a time. A second `launch` or `launch-device` must fail closed rather than attach to the first.
- Side-by-side Metro runs need a distinct `VERIFY_METRO_PORT`. Default is to refuse, not to share.

Human-facing `pnpm --filter @coffee-companion/mobile start` is the wrong process: interactive, easy to confuse with another checkout.

If launch fails after Metro has started (timeout or a bundle that is not this app), it stops the process it spawned before exiting. Teardown for a recorded instance is `helpers/control cleanup` (see Cleanup). Run cleanup after every failed iteration too.

### Launch the Android device tier

Mac / Linux prerequisites:

- Android Studio SDK at `~/Library/Android/sdk` (macOS) or `~/Android/Sdk` (Linux). `ANDROID_HOME` / `ANDROID_SDK_ROOT` win when they point at that full SDK. Homebrew trees (`/opt/homebrew/...`, linuxbrew) are skipped — including `android-commandlinetools`, which has no AVD system images. A complete Studio SDK is accepted even if an ancestor folder uses that formula name.
- Create the AVD in Android Studio Device Manager (API 36 / arm64 is fine). Default name is `verify-pixel`.
- Java 17–21 for the Gradle build. Android Studio's bundled JBR (Java 25) crashes `compileKotlin`. `launch-device` uses `JAVA_HOME` when it is 17–21, otherwise `/usr/libexec/java_home -v 17` on macOS. Install with `brew install --cask temurin@17` if that lookup fails.

On a machine that already has that SDK and an AVD:

```bash
.cursor/skills/verify-mobile/helpers/control launch-device
# If `verify-pixel` is missing from `emulator -list-avds`, name an installed AVD:
VERIFY_AVD=Pixel_7 .cursor/skills/verify-mobile/helpers/control launch-device
```

The device tier starts its own web app on port `3910` so it does not collide with `pnpm dev` on `3000`. Override with `VERIFY_PORT` if that port is taken.

`helpers/control verify-device [flow]` is the one command: `cleanup` → `launch-device` → `doctor` → `drive-device` (default flow `sign-in-and-out`). After attach, if that flow sets `clearState` and the app was already on the emulator, it refuses before starting the web app or Expo — `drive-device` is not left to refuse after a Gradle install. Standalone `launch-device` and flows that do not clear state still run. If `doctor` or `drive-device` fails, the instance stays up for inspection. If `launch-device` fails, its own teardown runs (step 6). Do not insert manual waits between those steps.

`launch-device` does all of this, in order:

1. Refuses if `.run/state.json` already records a live pid. A non-integer or out-of-range `VERIFY_METRO_PORT` / `VERIFY_PORT` fails immediately. Ports `VERIFY_METRO_PORT` (default `8081`) and `VERIFY_PORT` (default `3910`) are waited on briefly after cleanup — a leftover listener is not an immediate error. If `emulator-5554` is `offline` / `unauthorized` / otherwise not `device`, launch waits for it to become `device` or leave `adb devices`, and `adb emu kill`s it if it stays stale (then waits for that pid/group to exit, escalating SIGTERM to SIGKILL, and for the AVD `*.lock` files to release). It never exits on a transient serial. If the serial is already `device`, launch attaches (and adopts its AVD name unless `VERIFY_AVD` disagrees). It does not refuse a healthy emulator that was started outside the script. Before booting a new emulator it waits for any leftover process on that AVD to exit; a still-running foreign instance fails with that pid named. If no emulator or qemu process still holds the AVD, leftover `*.lock` files under the AVD directory (`ANDROID_AVD_HOME`, else `$ANDROID_USER_HOME/avd`, else `~/.android/avd`) are removed and named on stderr before the lock wait. A live holder is left in place; a lock-wait timeout names its pid and command. It does not pass `-read-only`. Once both ports are free it claims `.run/` the same way `launch` does (step 1 of Launch) before touching the emulator.
2. Resolves the Studio SDK (never a Homebrew tree), prints the emulator binary, and requires Java 17–21 (or macOS `java_home -v 17`). When it must boot, it runs `emulator -list-avds` and dies immediately if the chosen AVD is missing, listing the installed names and telling you to set `VERIFY_AVD`. Before booting, compares JS-imported Expo native modules (including `@better-auth/expo`'s `import("expo-network")`) to `expo-modules-autolinking resolve -p android`. A module that JS can import but autolinking omitted fails closed — under pnpm that usually means it is not a direct `apps/mobile` dependency.
3. Boots that AVD on console port `5554` (serial `emulator-5554`) with `-no-boot-anim` and, on macOS, `-gpu host` (`VERIFY_EMULATOR_GPU` overrides), unless it attached in step 1. Waits up to five minutes (`EMULATOR_BOOT_TIMEOUT_MS`) and prints `booting…` elapsed seconds on stderr. If the emulator process exits early, it fails with the tail of `.run/emulator.log` instead of waiting out the timeout.
4. Starts the web app on that dedicated port (`VERIFY_PORT` / `BETTER_AUTH_URL` / `SITE_URL` pinned so a leftover `3000` from `pnpm dev` cannot leak through) with `E2E_BYPASS_AUTH=true` (same seed and bypass as `.cursor/skills/verify-coffee-companion`) and `STRIPE_SECRET_KEY` empty so a shell export cannot enable billing. `webLaunchEnv` does not set `NODE_ENV`. The web launch pins `NODE_ENV=production` on `pnpm build` so a shell `NODE_ENV=test` cannot leak into the client bundle. The spawned production *server* is then started with `NODE_ENV=test` so the bypass allow-list can fire.
5. Stamps `VERIFY_APK_VERSION=<git SHA>` into `apps/mobile/android/gradle.properties` and `versionName` in `app/build.gradle` (so `processDebugMainManifest` cannot stay UP-TO-DATE on a stale SHA), then runs `expo run:android --device <AVD name> --no-bundler` (Expo 57 matches `device.name`, not the adb serial; `--port` would start Metro without `--clear` and cannot combine with `--no-bundler`). If the installed APK `versionName` is present and not `git rev-parse --short=7 HEAD`, and this run owns that install (it was missing before attach, or this script booted the emulator), it uninstalls and passes `--no-build-cache`. An APK already on an attached emulator is left in place; `expo run:android` still runs on standalone `launch-device`. `verify-device` with a `clearState` flow refuses before Expo instead. A missing APK still runs `expo run:android` but keeps the Gradle cache. The install wait prints why it is still waiting. A matching HEAD SHA is not proof this Expo run installed: wait for `BUILD SUCCESSFUL`, then dumpsys. Expo failing (exit without `BUILD SUCCESSFUL`) is an error even if a leftover APK already matches HEAD. An attached preexisting APK (`ownedPackage` is false) may keep that matching SHA without this run installing. `BUILD SUCCESSFUL` with a stale `versionName` fails immediately. After `--no-bundler`, expo may exit once that confirmed install is in dumpsys, and doctor does not require the expo pid when our Metro pid is recorded. A timeout names the actual `versionName` versus the expected SHA. adb and Maestro still use `emulator-5554`. Env: `EXPO_PUBLIC_E2E_USER=e2e-user-with-data` and `EXPO_PUBLIC_API_URL=http://127.0.0.1:<port>` (left as 127.0.0.1 so the bundle uses `adb reverse`; `localhost` is the guest and would be rewritten to `10.0.2.2`).
6. After install: using the Metro-port pid snapshot taken before `expo run:android`, stop only a leftover that appeared on the port after that command (the process `--port` can leave). If another listener is still there, refuse and name its pids — do not kill an unowned Metro. Then stamp `EXPO_PUBLIC_API_URL` / `EXPO_PUBLIC_E2E_USER` into `apps/mobile/.env.development.local` (Expo's client `expo/virtual/env` merges `.env*` over `process.env`, so spawn env alone loses to a developer `.env`), then from `apps/mobile` start `pnpm exec expo start --port $VERIFY_METRO_PORT --dev-client --clear` (default `8081`) with `CI=1` and that same `EXPO_PUBLIC_*` env (Node `@expo/env` leaves existing process env in place; no `--localhost`: that flag binds only one of IPv4/IPv6 and hides the other from `adb reverse`). The Metro pid is written to `.run/state.json` as soon as the process is spawned, before the `/status` wait, so an interrupted launch can still be cleaned up. Wait until `/status` is `packager-status:running` on `127.0.0.1`, `::1`, or `localhost`, printing elapsed seconds; if Metro exits or never comes up, fail with the tail of `metro.log`. Then fetch `/apps/mobile/index.bundle?…&lazy=false` (the workspace-root entry the dev client requests) so doctor and the client share one bundle URL. Never reuse a Metro that `expo run:android --port` left running — Metro's transform cache and `.env` overlay keep `localhost:3000` (rewritten to `10.0.2.2:3000`, the human `pnpm dev`) and the 500 never hits the dedicated web log. Then `adb reverse` the Metro port and the web port, then `adb shell settings put secure stylus_handwriting_enabled 0` (on an attached emulator it first records the current value as `stylusHandwritingBefore` (and fails without changing it if that read fails), which failed-launch teardown and cleanup put back; Pixel images open Gboard's stylus onboarding on the first text-keyboard field otherwise; `settings get` must then read `0`), then `am start` `exp+<slug>://expo-development-client/?url=<encoded http://127.0.0.1:METRO_PORT>&disableAutoLaunch=1&disableOnboarding=1` — Expo 57's flags sit next to `url`, not inside it. The URL is single-quoted for `adb shell` so `/system/bin/sh` does not split on `&`. "Activity not started, intent has been delivered to currently running top-most instance" is success. The app config sets `expo-dev-client` `showMenuAtLaunch: false` / `skipOnboarding: true` (AndroidManifest `EXDevMenuShowsAtLaunch`), and launch-device stamps that into an existing `android/` tree. If the regular developer menu or the first-run Continue sheet still covers the app, `launch-device` dismisses Close / Continue via `adb input` (Back if Close is missing). Ready means `sign-in-screen` / `welcome-screen` or visible Sign in copy — the Expo "Development servers" launcher is not ready. A timeout writes `failure.png` and `window_dump.xml` under `artifacts/launch-wait-*`. Failed launch-device teardown stops pids, restores `.env.development.local`, and removes the `adb reverse` ports it recorded, then drops them from `.run/state.json` (with the stylus value once it is back; a failed restore keeps it for cleanup to retry) so a later cleanup does not remove mappings the developer adds on those ports; it does **not** uninstall the APK.
7. Records every started pid, the serial, the actual `avdName`, `attachedEmulator`, `ownedPackage`, Metro URL, and `webPort` in `.run/state.json`. Cleanup does not kill an emulator it did not start.

Package id: `dev.offbyonelabs.coffeecompanion`. Do not run `launch-device` on a machine that lacks the SDK or any AVD.

## Doctor

Read-only. Run this first whenever anything looks off, and again after a failed drive.

```bash
.cursor/skills/verify-mobile/helpers/control doctor
```

After `launch`, doctor is green only when all of these hold:

- The recorded `metroPid` in `.run/state.json` is alive.
- That instance owns `VERIFY_METRO_PORT` (`lsof -t -iTCP:$PORT -sTCP:LISTEN`; `ss` is a fallback). Process-group ownership only identifies the port listener.
- `GET $baseUrl/status` returns 2xx/3xx and the body is `packager-status:running`.
- The app bundle mentions `Coffee Companion`.

After `launch` or `launch-device`, doctor also compares JS-imported Expo native modules to `expo-modules-autolinking resolve -p android`. A missing autolink (the `ExpoNetwork` crash: `@better-auth/expo` imports `expo-network`, but pnpm only autolinks direct `apps/mobile` deps) fails closed. On Maestro or device runs, doctor requires `maestro check-syntax` on every file in `flows/` (CLI from `VERIFY_MAESTRO` or `~/.maestro/bin/maestro`) so an unknown property cannot wait for a device to fail. RNTL-only doctor skips that check when the CLI is absent.

After `launch-device`, doctor also checks:

- Recorded emulator / web pids are alive and `emulator-5554` is attached. An attached (not spawned) emulator has no `emulatorPid`. The expo pid may already be gone after `--no-bundler`; Metro pid is the one that must stay alive.
- `GET` on the recorded `webBaseUrl` (default `http://127.0.0.1:3910`) answers.
- Host Metro answers `/status` on `127.0.0.1`, `::1`, or `localhost` (`packager-status:running`) and the app bundle at `/apps/mobile/index.bundle?…&lazy=false` (Expo's Metro server root is the pnpm workspace) mentions `cc-api-url:` plus the client `EXPO_PUBLIC_API_URL` value `http://127.0.0.1:<web>` (serializer polyfill / `.env.development.local`, not `extra.apiUrl` alone) plus `e2e-user-with-data`. A miss prints whichever `EXPO_PUBLIC_API_URL` / `cc-api-url:` value is in the body. `adb reverse --list` maps the Metro and web ports (defaults `tcp:8081` and `tcp:3910`). That reverse list is the device-side reachability check. A device wget/curl/nc of Metro or get-session is optional: API 36 Google images often have no HTTP client.
- Host GET of `http://127.0.0.1:<web>/api/auth/get-session` with the same headers native E2E sign-in sends (`Cookie: e2e_auth=…`, `x-e2e-auth`, `expo-origin`, `x-skip-oauth-proxy`) must return a body that contains `e2e-user-with-data` (not merely HTTP 200). A missing device HTTP body prints `preflight device SKIP (no http client on device)` and does not block Maestro.
- The UI dump is the app (`sign-in-screen` or `welcome-screen`), not the Expo "Development servers" launcher and not the developer menu.
- `adb shell dumpsys package dev.offbyonelabs.coffeecompanion` `versionName` matches `git rev-parse --short=7 HEAD`.
- `adb shell settings get secure stylus_handwriting_enabled` is `0`. A `1` or unset value fails closed so a text field cannot open Gboard's stylus onboarding sheet.
- The Java recorded at launch is 17–21. Doctor does not re-resolve `JAVA_HOME` on the current shell.

Doctor prints `preflight host OK/FAIL (…)` and `preflight device OK/SKIP/WARN (…)` before JSON. Host preflight and missing `adb reverse` mappings fail closed (exit `2`). A device HTTP skip or warn does not. `verify-device` prints `Running Maestro flow …` after host preflight is OK and reverses are listed.

## Drive

The RNTL harness is the gate on every machine. Selectors below are the same `testID`s, `accessibilityRole`, and `accessibilityLabel` the screen modules export.

```bash
.cursor/skills/verify-mobile/helpers/control drive welcome
.cursor/skills/verify-mobile/helpers/control drive sign-in
.cursor/skills/verify-mobile/helpers/control drive espresso
.cursor/skills/verify-mobile/helpers/control drive coffees
```

Each drive first confirms the recorded Metro is up and answering — the same pid, port-ownership, `/status`, and bundle checks as `doctor`. A dead Metro or a leftover `.run/state.json` fails with exit `2` and does not run the screen test. When that check is green, drive renders the screen in-process and writes the host tree under `artifacts/<runId>/<feature>/`.

Stable handles (use these, not coordinates or visible text):

- Welcome (signed in): `testID=welcome-screen`, `accessibilityLabel=Welcome`. Large title `Brews` (`testID=welcome-heading`). Button `testID=sign-out`. Espresso list `testID=shot-list`.
- Sign-in (signed out): `testID=sign-in-screen`, `accessibilityLabel=Sign in`. Brand header `Coffee Companion`. Heading `Sign in` (`testID=sign-in-heading`). Buttons `testID=sign-in-google`, `testID=sign-in-apple` (iOS), `testID=sign-in-toggle`. Error `testID=sign-in-error`. Dev-only E2E handle `testID=e2e-sign-in` when `EXPO_PUBLIC_E2E_USER` is set.
- Espresso (signed in): `testID=shot-list`, button `testID=log-shot`. Form `testID=shot-form` heading `Log Espresso Shot`. Coffee / Grinder / Brewing Device are tap-to-open sheets (`testID=select-trigger-coffee`, `select-sheet-coffee`, `select-search-coffee`, `select-option-<id>`). Recipe fields `testID=field-dose-g`, `field-yield-g`, `field-time-s`, `field-grind-setting`. Submit `testID=shot-form-log`. Sealed row copy `Sealed — upgrade to Pro to reopen history.`.

The same queries as a raw Jest file. This renders in-process and does not check Metro — only `helpers/control drive <feature>` does:

```bash
VERIFY_MOBILE_ARTIFACTS="$PWD/.cursor/skills/verify-mobile/artifacts/manual-1/welcome" \
  pnpm --filter @coffee-companion/mobile exec jest --ci src/welcome.test.tsx
VERIFY_MOBILE_ARTIFACTS="$PWD/.cursor/skills/verify-mobile/artifacts/manual-1/sign-in" \
  pnpm --filter @coffee-companion/mobile exec jest --ci src/auth/sign-in.test.tsx
VERIFY_MOBILE_ARTIFACTS="$PWD/.cursor/skills/verify-mobile/artifacts/manual-1/espresso" \
  pnpm --filter @coffee-companion/mobile exec jest --ci src/espresso/espresso.test.tsx
```

One-shot RNTL recipes: `drive welcome`, `drive sign-in`, and `drive espresso`. A missing `drive <name>` stub is not a skip and not a pass.

CI runs those same screen tests without Metro (`pnpm --filter @coffee-companion/mobile test`). That is cheap and is wired in the unit job. CI does **not** launch Metro or an emulator.

### Drive the Android device tier

Where an AVD exists (default `verify-pixel`, or `VERIFY_AVD`), one command:

```bash
.cursor/skills/verify-mobile/helpers/control verify-device
# If `verify-pixel` is missing from `emulator -list-avds`, name an installed AVD:
VERIFY_AVD=Pixel_7 .cursor/skills/verify-mobile/helpers/control verify-device
```

That is `cleanup` → `launch-device` → `doctor` → `drive-device sign-in-and-out`. The instance stays up if a later step fails. To drive a launched instance again: `helpers/control drive-device sign-in-and-out`.

That first refuses (exit `2`) if `emulator-5554` is now a different AVD than the recorded one, or its AVD name cannot be read, before writing anything to it. Then it re-applies `adb reverse` for Metro and the web port, then re-runs the doctor preflight. Stdout names each stage: `preflight host OK/FAIL (e2e-user-with-data|null|empty)`, `preflight device OK/SKIP/WARN (…)`, then `Running Maestro flow sign-in-and-out` after host preflight is OK and `adb reverse --list` shows the Metro and web ports (defaults `tcp:8081` and `tcp:3910`), then `PASS artifacts at …` or `FAIL artifacts at …` (exit non-zero on fail). A device HTTP skip does not block Maestro; welcome-screen wait plus `web-server.log` / logcat / `window_dump.xml` are the proof. Failure logcat is `ReactNativeJS:V *:S` scoped to the app pid (`pidof -s`), so `[auth] api-url` and `[auth] request … status=` lines from a dev bundle show up. Selectors are `testID`s only, except Expo overlays: `runFlow when visible` for Continue / Close, and Back only while "Go home" is showing. Never use coordinates. A flow that sets `clearState: true` is refused when `ownedPackage` is false (the app was already on an attached emulator). Boot an isolated AVD (default `verify-pixel`) instead. The first flow is `flows/sign-in-and-out.yaml`: `launchApp` with `clearState` → wait for "Fetch development servers" → `openLink` the expo-development-client URL (with `disableAutoLaunch=1`) → `openLink` once more if the launcher is still showing → `extendedWaitUntil` `notVisible` "Fetch development servers" (30s; a timeout fails that step) → repeat: dismiss Continue / Close / Back whenever those overlays appear until `sign-in-screen` is visible → copy heading text and require it equals `Sign in` → tap `e2e-sign-in` → `extendedWaitUntil` `welcome-screen` (60s, not an immediate assert) → copy heading text and require it equals `Brews` → tap `Account` → tap `sign-out` → `extendedWaitUntil` `sign-in-screen` → copy heading text and require it equals `Sign in` → `launchApp` without `clearState` → wait for `sign-in-screen` and require heading `Sign in` again (session restore). Screenshots and `proof.json` (`harness: maestro`) land under `artifacts/<runId>/<flow>/`. On failure, `drive-device` prints the failing Maestro step, an auth-error summary (including `get-session 200 but null session` when the app stayed on `sign-in-screen` after a 200), and the log tail, and writes `maestro.log`, `failure.png`, `window_dump.xml`, `web-server.log`, and `logcat.txt` there.

### Drive the iOS Simulator

macOS + Xcode only. `helpers/control` has no iOS commands: it does not record, doctor, or clean up anything below, so you run each step and tear it down yourself. Proven end to end, as written below apart from the floating-gear save and restore in steps 5 and 7 (see the end of this paragraph), with `flows/browse-coffees.yaml` on Xcode 27.3, an iPhone 17 simulator (iOS 26.5) and Maestro 1.40.3 and 2.13.0. Those runs covered a fresh install (`had-app` 0), a rerun over an installed, signed-in copy (`had-app` 1), a failed `listapps`, and a failed uninstall that keeps the record. The later step 5 and 7 guards (reusing a record, refusing to switch simulators, a failed record write, a failed install) were checked only with a stubbed `xcrun`. The same flow, with these `childOf` and text-only selectors, also passed all 28 steps on Android (AVD `verify-pixel`, API 36, Maestro 2.12.1). `navigation.yaml`, `manage-equipment.yaml`, `add-edit-coffee.yaml` and `log-pour-over.yaml` also passed this way on an iPhone 17 Pro simulator (iOS 26.5) with Maestro 2.13.0, at commit 15a5e24. The floating-gear save and restore in steps 5 and 7 came after those runs and were checked only with a stubbed `xcrun`. The other flows start with Android-specific steps (`clearState`, the Expo launcher text, Back) and have not been run on iOS. Do not claim them for iOS.

Run every step from the repository root, and run Metro (step 4) in its own terminal. Steps 3, 5, 6 and 7 keep their state in files under `/tmp/cc-ios`, so each can run in a fresh shell. `<persona>` is the e2e user the flow expects: `browse-coffees.yaml` needs `e2e-user-free`, since `e2e-user-with-data` holds a Grant and nothing is Sealed for it.

1. **Web API.** Start it as `launch-device` does, but with the web skill directly. The simulator shares the Mac's loopback, so `127.0.0.1:3910` needs no `adb reverse`:

   ```bash
   VERIFY_PORT=3910 BETTER_AUTH_URL=http://127.0.0.1:3910 SITE_URL=http://127.0.0.1:3910 \
     HOST=127.0.0.1 NITRO_HOST=127.0.0.1 E2E_BYPASS_AUTH=true STRIPE_SECRET_KEY= \
     .cursor/skills/verify-coffee-companion/helpers/control launch
   ```

   The API can also run on another machine (such as a Linux orb with its Postgres) with port 3910 forwarded to the Mac's loopback. Check the persona before driving: `curl -s -H 'Cookie: e2e_auth=<persona>' -H 'x-e2e-auth: <persona>' http://127.0.0.1:3910/api/auth/get-session` must name that persona.

2. **Native project.** `pnpm install --frozen-lockfile`, then `(cd apps/mobile && CI=1 pnpm exec expo prebuild --platform ios)`, which writes the gitignored `apps/mobile/ios/` and installs CocoaPods. The step is done when prebuild exits `0`, its log ends with `✔ Installed CocoaPods`, and `apps/mobile/ios/CoffeeCompanion.xcworkspace` exists. Do not use `expo run:ios --device <simulator>`: on Xcode 27.3 it takes the simulator for a physical device and stops with `No code signing certificates are available to use`, whether you pass a UDID or a name.
3. **Build with ad-hoc signing.** Pick a simulator from `xcrun simctl list devices available`, then:

   ```bash
   mkdir -p /tmp/cc-ios && echo <its id> > /tmp/cc-ios/udid
   UDID=$(cat /tmp/cc-ios/udid)
   (cd apps/mobile/ios && xcodebuild -workspace CoffeeCompanion.xcworkspace -scheme CoffeeCompanion \
     -configuration Debug -sdk iphonesimulator -destination "id=$UDID" \
     -derivedDataPath /tmp/cc-ios-build \
     CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= PROVISIONING_PROFILE_SPECIFIER= \
     build)
   ```

   The step is done when the log ends with `** BUILD SUCCEEDED **` and `/tmp/cc-ios-build/Build/Products/Debug-iphonesimulator/CoffeeCompanion.app` exists. Sign ad hoc (`CODE_SIGN_IDENTITY=-`). Do not turn signing off: a `CODE_SIGNING_ALLOWED=NO` build installs and launches, but tapping `e2e-sign-in` fails with `ERR_KEY_CHAIN … A required entitlement isn't present` in the Metro log, because `expo-secure-store` needs the keychain entitlement that signing embeds.

4. **Metro as the persona.** In its own terminal: `cd apps/mobile && CI=1 EXPO_PUBLIC_API_URL=http://127.0.0.1:3910 EXPO_PUBLIC_E2E_USER=<persona> pnpm exec expo start --dev-client --port 8081 --clear`. A `.env.development.local` setting another `EXPO_PUBLIC_E2E_USER` wins over the shell (see Launch the Android device tier). Confirm that `/apps/mobile/index.bundle?platform=ios&dev=true&minify=false&lazy=false` mentions both `http://127.0.0.1:3910` and the persona.
5. **Install and open.** If the simulator already has the app, this replaces its build; its data stays. To keep a developer's build, pick another simulator in step 3 before running this. From here until step 7 finishes, the run holds this simulator: install nothing else on it, and if a run stopped early, run step 7 before anyone reuses the simulator. Teardown trusts the record step 5 wrote, so it would uninstall a build installed in between.

   ```bash
   UDID=$(cat /tmp/cc-ios/udid)
   # Boots only if needed, and waits until the simulator is ready.
   xcrun simctl bootstatus "$UDID" -b
   # Record whether the app was already here, so teardown leaves a developer's copy alone.
   # listapps quotes each bundle ID, so the quotes keep a .debug variant from matching.
   # Rerunning this step before teardown keeps the first record. A record for
   # another simulator means its teardown is still owed, so this step refuses to
   # switch. HAD_APP stays unset if listapps fails, so nothing is installed.
   unset HAD_APP REC_UDID REC_HAD
   if [ -f /tmp/cc-ios/had-app ] && read -r REC_UDID REC_HAD < /tmp/cc-ios/had-app; then
     if [ "$REC_UDID" = "$UDID" ]; then HAD_APP=$REC_HAD
     else echo "Step 5 last ran on $REC_UDID; run step 7 before switching simulators." >&2; fi
   else
     apps=$(xcrun simctl listapps "$UDID") &&
       { grep -qF '"dev.offbyonelabs.coffeecompanion"' <<<"$apps" && HAD_APP=1 || HAD_APP=0; }
     # Keep the simulator with the flag, so teardown acts on the one checked here.
     # Without that record teardown could not undo the install, so skip it.
     [ -z "${HAD_APP-}" ] || echo "$UDID $HAD_APP" > /tmp/cc-ios/had-app || unset HAD_APP
   fi
   if [ -n "${HAD_APP-}" ]; then
     # A running copy would be brought forward instead of the new build.
     xcrun simctl terminate "$UDID" dev.offbyonelabs.coffeecompanion 2>/dev/null || true
     # Save the dev menu's floating-gear setting once, so teardown can restore a
     # developer's copy. Only a confirmed missing key counts as unset; any other
     # failed read or write leaves no record, so nothing is installed.
     if [ ! -f /tmp/cc-ios/fab ]; then
       unset FAB
       if FAB=$(xcrun simctl spawn "$UDID" defaults read dev.offbyonelabs.coffeecompanion EXDevMenuShowFloatingActionButton 2>/tmp/cc-ios/fab.err); then :
       elif grep -qE 'does not exist|Domain .* not found' /tmp/cc-ios/fab.err; then FAB=unset
       else unset FAB; fi
       [ -z "${FAB-}" ] || { echo "$FAB" > /tmp/cc-ios/fab.tmp && mv /tmp/cc-ios/fab.tmp /tmp/cc-ios/fab; } || rm -f /tmp/cc-ios/fab.tmp
     fi
   fi
   if [ -n "${HAD_APP-}" ] && [ -f /tmp/cc-ios/fab ]; then
     # After install, hide the gear: it sits over the top-right header button (Edit Coffee).
     xcrun simctl install "$UDID" /tmp/cc-ios-build/Build/Products/Debug-iphonesimulator/CoffeeCompanion.app &&
       xcrun simctl spawn "$UDID" defaults write dev.offbyonelabs.coffeecompanion EXDevMenuShowFloatingActionButton -bool false &&
       xcrun simctl launch "$UDID" dev.offbyonelabs.coffeecompanion &&
       xcrun simctl openurl "$UDID" 'exp+coffee-companion://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081&disableAutoLaunch=1&disableOnboarding=1'
   else
     echo "Not installing. Stop here." >&2
   fi
   ```

   The block installs nothing unless `listapps` succeeded or an earlier run of this step already recorded this simulator. It also installs nothing while a record for another simulator is waiting for teardown. Nor does it install when it cannot read or record the floating-gear setting. A missing setting reads as `does not exist`, or as `Domain … not found` on Xcode 27 for a fresh simulator; both count as unset. On a fresh install iOS asks `Open in "Coffee Companion"?` once. Tap `Open` (Maestro: `runFlow` `when: visible: "Open"` → `tapOn: "Open"`), then wait for `sign-in-screen`. The flows start on `sign-in-screen`, so if a copy that was already there opens signed in on `welcome-screen`, tap `Sign Out` (`testID=sign-out`) first. That clears only the session, not the rest of its data.

6. **Maestro.** It needs Java 17–21 (`brew install openjdk@17`). Run it from a scratch directory: Maestro 1.x (the Android tier assumes 1.40.3) writes `takeScreenshot` files to the directory it runs in, and newer versions write them under `--debug-output`. The `find` below covers both. On iOS, Maestro 1.40.3 does not reliably match `id:` combined with `text:`, even with that text on screen, so flows match by `text:` with `childOf:` or by `text:` alone. The recording is optional.

   ```bash
   UDID=$(cat /tmp/cc-ios/udid)
   export JAVA_HOME=$(brew --prefix openjdk@17)
   export PATH=$JAVA_HOME/bin:$PATH
   rm -rf /tmp/cc-ios/maestro && mkdir -p /tmp/cc-ios/maestro
   xcrun simctl io "$UDID" recordVideo --codec=h264 --force /tmp/cc-ios/maestro/<flow>.mp4 & VIDEO_PID=$!
   (cd /tmp/cc-ios/maestro && maestro --device "$UDID" test --debug-output debug "$OLDPWD/.cursor/skills/verify-mobile/flows/<flow>.yaml")
   echo "maestro exit $?"
   kill -INT "$VIDEO_PID"; wait "$VIDEO_PID"
   find /tmp/cc-ios/maestro/ -name '*.png'
   ```

   The flow passes only when `maestro exit 0` prints. A failed flow still writes a log and screenshots, so do not treat them as proof. Copy the PNGs, `maestro.log` from under `debug/` and the video into `.cursor/skills/verify-mobile/artifacts/<runId>/<flow>/`, because nothing does that on iOS. Write `proof.json` there as well, with the fields `drive-device` records: `feature` (the flow), `runId`, `harness: "maestro"`, `identity` (the persona), `platformsDriven: ["ios"]`, `simulator` (the UDID), `capturedAt`, and `artifacts` (the copied files).

7. **Teardown.** Stop that Metro, run `.cursor/skills/verify-coffee-companion/helpers/control cleanup`, give a copy that was already there back its floating-gear setting, and uninstall the app only if step 5 confirmed it was absent. Either failure keeps the records so teardown can be retried: `unset REC_UDID REC_HAD FAB; read -r REC_UDID REC_HAD < /tmp/cc-ios/had-app; { [ "$REC_HAD" != 1 ] || [ ! -f /tmp/cc-ios/fab ] || { read -r FAB < /tmp/cc-ios/fab && if [ "$FAB" = unset ]; then if xcrun simctl spawn "$REC_UDID" defaults read dev.offbyonelabs.coffeecompanion EXDevMenuShowFloatingActionButton >/dev/null 2>/tmp/cc-ios/fab.err; then xcrun simctl spawn "$REC_UDID" defaults delete dev.offbyonelabs.coffeecompanion EXDevMenuShowFloatingActionButton; else grep -qE 'does not exist|Domain .* not found' /tmp/cc-ios/fab.err; fi; else xcrun simctl spawn "$REC_UDID" defaults write dev.offbyonelabs.coffeecompanion EXDevMenuShowFloatingActionButton -bool "$FAB"; fi; }; } && { [ "$REC_HAD" != 0 ] || xcrun simctl uninstall "$REC_UDID" dev.offbyonelabs.coffeecompanion || { apps=$(xcrun simctl listapps "$REC_UDID") && ! grep -qF '"dev.offbyonelabs.coffeecompanion"' <<<"$apps"; }; } && rm -rf /tmp/cc-ios`. It uninstalls from the simulator step 5 checked, even if `udid` changed since. A failed uninstall still clears the record when `listapps` confirms the app is gone, as after a failed install in step 5. A copy that was already there keeps its data, but step 5 replaced its build. If step 1 used an API on another machine, run that cleanup there instead, and stop any port forward this run started. The web build can regenerate `apps/web/src/routeTree.gen.ts`. Revert it if you did not change routes.

## Evidence

Proof lives under `.cursor/skills/verify-mobile/artifacts/<runId>/`. That directory is not deleted on cleanup. `.run/` is.

Standards:

- Exercise the real user path through the screen tree or the device. Do not assert `welcomeMessage()` in isolation and call it a screen proof.
- Capture the action and the resulting state. Opening signed-out is the sign-in screen; opening signed-in is the welcome heading, Espresso list, and Sign Out. Logging a Shot ends on the list with the new row. `tree.txt` is that RNTL state.
- RNTL artifact sets include a host-tree dump that shows the screen's heading (`Brews` when signed in, `Sign in` and the `Coffee Companion` brand when signed out) and the screen `testID`s. Maestro artifact sets include screenshots plus `proof.json`.
- Side effects: session tokens belong in `expo-secure-store` and are cleared on Sign Out. The device tier writes `e2e_auth` through that same cookie store, then `get-session` resolves the persona. The espresso RNTL drive proves the create payload the screen submitted.
- Mocks: RNTL uses Test Renderer in Node. Native Google/Apple sheets and the status bar are not a device. Do not mock the heading to "make the tree look right".
- Record the feature file and harness (`rntl` or `maestro`) with every artifact. `drive welcome`, `drive sign-in`, and `drive espresso` write RNTL `proof.json`.

`artifacts/` is gitignored. Leave it on disk for the human; do not commit binaries.

## Cleanup

```bash
.cursor/skills/verify-mobile/helpers/control cleanup
```

With `VERIFY_OWNER` set, cleanup first checks `.run/owner.json`: unless it holds that same token, it prints `skipped` and touches nothing (another run's instance, or a launch that refused before claiming). Without `VERIFY_OWNER` it cleans whatever is recorded, but first claims `.run/` itself: it creates `owner.json` when there is none, and takes over a claim whose pid is gone (moving it aside, so only one cleanup wins). It refuses while the pid in `.run/owner.json` is still alive (a launch still starting, or another cleanup); if that pid was reused by something else, run cleanup with `VERIFY_OWNER` set to the claim's owner, which the refusal prints. Cleanup deletes its own claim last. Kills the pids recorded in `.run/state.json` (Metro, expo, web, emulator). Leftover listeners on those ports are stopped only when they still belong to the recorded Metro or web process (the recorded pid or a helper in its process group). A later process on the same port is reported and left running. When `.run/state.json` is missing, cleanup does not touch listeners on `VERIFY_METRO_PORT` or `VERIFY_PORT`. An emulator this script started is stopped with `adb -s <serial> emu kill`, then SIGTERM on the process group, then a bounded wait that escalates to SIGKILL if the pid is still alive. Cleanup then waits until that serial leaves `adb devices` and until AVD `*.lock` files are gone (stale locks are removed when no emulator or qemu still holds the AVD; a live holder is not deleted). If a different AVD now holds the recorded serial (this run's emulator went away and another took its place), or the AVD name there cannot be read, cleanup and failed-launch teardown leave that emulator alone: no uninstall, reverse clearing, setting restore, or `emu kill` — only the recorded emulator pid is signalled. It removes only the `adb reverse` ports the run recorded in `reversedPorts` (launch-device and drive-device record each port once its `adb reverse` succeeds, so a failed reverse is never removed), never `--remove-all`, so an attached emulator keeps the developer's own mappings; a run that reversed none removes none. A `.run/state.json` written before the helper recorded `reversedPorts` has none, so cleanup leaves that run's reverses in place: before running cleanup on it, check `adb -s emulator-5554 reverse --list` and remove that run's Metro and web ports (defaults `tcp:8081` and `tcp:3910`) with `adb -s emulator-5554 reverse --remove tcp:<port>`. On an attached emulator it puts `stylus_handwriting_enabled` back to the recorded `stylusHandwritingBefore` (deleting it if it was unset). If that write fails, cleanup still stops everything else, then leaves a `.run/state.json` holding only the serial, AVD, and `stylusHandwritingBefore` (with `ownedPackage: false`, so nothing to uninstall or stop) and exits non-zero; run cleanup again to retry the restore. The same happens when cleanup leaves a different or unreadable AVD on the serial alone while a restore is still owed. Once no `owner.json` claim remains (an unscoped cleanup), a `launch-device` on that serial reuses the kept value instead of reading the setting this run left at `0`, and refuses to launch a different AVD until the owed restore is done. Run cleanup first: deleting `.run/state.json` instead gives up that restore and, after a failed `launch-device`, anything cleanup would still stop, uninstall, or un-reverse (recorded emulator, Metro, web and expo pids, an owned package, and `reversedPorts`). The record a failed cleanup keeps holds only the restore, so deleting that one gives up only the restore. The kept value also carries through when `launch-device` boots that AVD again instead of attaching. The RNTL `launch` refuses while a restore is owed, since its state would replace the record. With `VERIFY_OWNER` set, the kept record keeps that owner's `owner.json`, so the same owner can retry and another owner's cleanup still skips it; that claim also makes `launch-device` refuse, even for the same owner, so that owner runs `cleanup` again to retry the restore. If a serial is recorded and this run owns the package (explicit `ownedPackage: true`, or missing `ownedPackage` when this script booted the emulator), uninstalls `dev.offbyonelabs.coffeecompanion`. Missing `ownedPackage` on an attached emulator is treated as not owned. A package that was already on an attached emulator is left in place, including its data. `drive-device` also refuses a flow that sets `clearState: true` when `ownedPackage` is false or missing on an attached emulator, so Maestro cannot wipe that leftover data. Restores `apps/mobile/.env.development.local` from the first backup when that file already existed, or deletes it only when this helper created it. Then deletes the files it wrote under `.run/` (state, claim, logs, Maestro scratch, env backup) and removes the directory only if nothing else is left in it. It does **not** kill by process name, does **not** touch other emulators, does **not** pass `-read-only`, and does **not** delete `artifacts/`.

If launch failed part-way, run cleanup anyway so a half-written state file cannot mask a stray pid.

After cleanup, confirm the proof files still exist at the paths printed during Drive.

## Helpers

All scripts are executable. Run them from anywhere; they resolve the repo root themselves.

| Command | What it does |
| --- | --- |
| `helpers/control launch` | Dedicated Expo Metro → wait for `/status` → require `Coffee Companion` in the bundle |
| `helpers/control launch-device` | Attach or boot `emulator-5554` (AVD `verify-pixel` unless `VERIFY_AVD` is set), start the web app on `VERIFY_PORT` (default `3910`), rebuild if `versionName` ≠ git HEAD (uninstall a stale APK only when this run owns it), `expo run:android --no-bundler`, start `expo start --dev-client --clear` from `apps/mobile`, wait for `/status`, reverse Metro/web, set `stylus_handwriting_enabled` to `0`, open the expo-development-client deep link with `disableAutoLaunch=1`, dismiss a leftover developer menu, wait for `sign-in-screen` |
| `helpers/control doctor` | Metro checks after `launch`; `maestro check-syntax` on `flows/`; after `launch-device` also APK SHA, bundle `cc-api-url:http://127.0.0.1:<web>`, `adb reverse --list` for the Metro and web ports (defaults 8081 and 3910), host `get-session` with native E2E headers whose body contains the e2e user, `stylus_handwriting_enabled` is `0`, and no Expo launcher or developer menu in the foreground |
| `helpers/control drive welcome` | Confirm Metro is answering, then the signed-in welcome screen |
| `helpers/control drive sign-in` | Confirm Metro is answering, then the signed-out sign-in screen |
| `helpers/control drive espresso` | Confirm Metro is answering, then open the Coffee picker, choose an option, log a Shot, and read it on the list |
| `helpers/control drive coffees` | Confirm Metro is answering, then search Coffees, open one, and read its Brews with a Sealed one withheld |
| `helpers/control drive-device <flow>` | Re-apply adb reverse, set `stylus_handwriting_enabled` to `0`, refuse a `clearState` flow when `ownedPackage` is false, print host preflight OK/FAIL and device OK/SKIP/WARN, then `Running Maestro flow <flow>` on `emulator-5554`; copy screenshots to `artifacts/`; print `PASS`/`FAIL artifacts at …` (exit non-zero on fail) |
| `helpers/control verify-device [flow]` | One shot: cleanup → launch-device → doctor → drive-device. Refuses a `clearState` flow on an attached preexisting install before Expo. Leaves the instance up if doctor or drive-device fails. |
| `helpers/control cleanup` | Stop recorded pids and leftover listeners that still belong to this helper; report a later process on those ports without signalling it; `emu kill`, wait for the pid/group (SIGTERM then SIGKILL), wait for the serial and AVD locks; uninstall the package only when this run owns it; keep artifacts |
| `helpers/metro.test.mjs` | Node tests for the Metro / bundle markers |
| `helpers/run-claim.test.mjs` | Node tests that only one racing launch claims `.run/`, and that cleanup with `VERIFY_OWNER` leaves another run's instance alone but stops its own half-launched one |
| `helpers/device.test.mjs` | Node tests for adb / dumpsys / AVD list / boot-wait / pid / screenshot helpers and `maestro check-syntax` on `flows/` |

```bash
set -euo pipefail
control=.cursor/skills/verify-mobile/helpers/control
artifacts=.cursor/skills/verify-mobile/artifacts
# Launch claims .run/ for this token before it starts anything, and cleanup
# with the token stops only the instance that claim names. So the trap cleans
# up after any failed step (a half-done launch included), but leaves another
# run's instance alone when launch refuses it, even one launched since.
export VERIFY_OWNER="verify-$$-$RANDOM"
trap '$control cleanup' EXIT
$control launch
$control doctor
# Drive writes under this launch's run ID and exits non-zero on failure, so
# these checks never pass on an older run's proof.
run=$(node -p 'require(require("path").resolve(process.env.VERIFY_RUN_DIR || ".cursor/skills/verify-mobile/.run", "state.json")).runId')
$control drive welcome
$control drive sign-in
$control drive espresso
test -f "$artifacts/$run/welcome/proof.json"
test -f "$artifacts/$run/sign-in/proof.json"
test -f "$artifacts/$run/espresso/proof.json"
$control cleanup
trap - EXIT
test -f "$artifacts/$run/welcome/proof.json"
test -f "$artifacts/$run/sign-in/proof.json"
test -f "$artifacts/$run/espresso/proof.json"
```
