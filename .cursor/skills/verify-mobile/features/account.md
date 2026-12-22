# Account

A signed-in user opens the Account tab and sees their name, email, Plan, and Subscription, as on web `/account`. Account holds Equipment and Sign Out, and starts the 30-day recoverable delete Apple requires inside the app. Signing back in to an account waiting to be deleted shows only the restore screen until the user restores it or signs out. Subscription also sells Pro in the app through RevenueCat: Apple in-app purchase on iOS (#181) and Google Play Billing on Android (#182). A US App Store account gets `See plans` instead, which opens web pricing. Android sells through Google Play in the US too, since linking out needs Google's external content links program.

## Sub-features

- `account-details` shows the name, email, and `Plan <name>` (`account-plan`).
- `account-subscription` says `Pro, renewing`, `Pro until <date>`, a Grant's line (`You're on Pro+ until <date>. After that, you'll be on Pro. …`), `Your Pro plan ended on <date>.`, or `You don't have a subscription.`.
- `account-equipment` opens [Equipment](./equipment.md) over the tabs.
- `account-sign-out` is `Sign Out` (`sign-out`), disabled while a Shot, Brew, or delete is saving.
- `account-delete` opens a confirmation with web's wording (`account-confirm-delete`, `account-cancel-delete`). A Subscription adds that it is cancelled now; a Grant adds when it comes back on restore. Delete signs the user out. A refusal, such as a Subscription that could not be cancelled, shows the server's reason and keeps the account.
- `account-see-plans` is `See plans`, shown to a user without a Subscription on a US App Store account, above `Restore purchases`. It opens web `/pricing`. Without the platform's RevenueCat key (`EXPO_PUBLIC_REVENUECAT_IOS_KEY` or `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`), a storefront, or an offer, Subscription shows neither `See plans` nor buy rows.
- `account-buy-<package>` rows read `Pro monthly · <price>` and `Pro yearly · <price>`, with the renewal terms (cancel in your App Store or Google Play subscriptions), Apple's Terms of Use on iOS only, Privacy Policy, and `Restore purchases` (`account-restore-purchases`). A cancelled store sheet changes nothing. A payment the store still has to collect, or a sync that fails, shows `Your purchase is being processed. Pro shows here once it's confirmed.` After a buy or restore the app calls `plan.syncStore`, so the line turns to `Pro, renewing` with `Billed through the App Store.` or `Billed through Google Play.`
- `account-manage-subscription` is `Manage subscription`: Apple's or Google Play's subscriptions page for a store Subscription, web `/account` for a web Subscription on a US App Store account. Elsewhere, and on Android, a web Subscription shows `This Subscription is billed on the web, so you manage it there.` with no link.
- A store Subscription changes the delete confirmation: deleting doesn't cancel it with the App Store or Google Play.
- `account-restore` is the restore screen (`restore-account-screen`): the deadline (`Restore your account before <date> to keep it. …`), that the Subscription stays cancelled, `Restore account` (`restore-account`), and Sign Out.

## How to get to it (user POV)

- Tap the `Account` tab, or open `coffeecompanion://account`.
- Tap `Delete account`, then `Cancel` or the red `Delete account`.
- After a delete, sign in again with the same account to see the restore screen.

## Driving it with control

Preconditions:

- The API and Metro run as for [Browse Coffees](./coffees.md), with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-delete`. That persona exists to be deleted and has no Subscription.

- **In-process.** `cd apps/mobile && pnpm exec jest --ci src/account` drives the real screens with an injected API: every Subscription line, Equipment and Back, Sign Out, delete with its wording, a refused delete, and restore.
- **iOS Simulator.** Follow `SKILL.md` "Drive the iOS Simulator" with `<persona>` set to `e2e-user-delete` and `<flow>` set to `account`.
- **Android emulator.** As in [coffees.md](./coffees.md), with Metro started as `e2e-user-delete`: `maestro --device emulator-5554 test .cursor/skills/verify-mobile/flows/account.yaml`.
- The flow reads `You don't have a subscription.`, deletes the account, signs back in to the restore screen, and restores it, so it leaves the database as it started. Screenshots `account`, `account-delete-confirm`, `account-deleted`, `account-restore` and `account-restored` are the proof.

## Driving store purchases (iOS)

`flows/sell-pro-in-app.yaml` buys Pro yearly on a non-US storefront and reads the App Store billing line and delete warning. `flows/sell-pro-us-web.yaml` checks that a US store account gets `See plans` and web pricing instead. Both sign in as `e2e-user-free`.

Preconditions, on top of "Drive the iOS Simulator" steps 1 to 4:

- The API runs with `REVENUECAT_SECRET_API_KEY` (the project's V1 secret key), and Metro with `EXPO_PUBLIC_REVENUECAT_IOS_KEY` (the `appl_` public key). Without the public key Subscription offers nothing to buy; without the secret key `syncStore` does nothing and the line stays `You don't have a subscription.`
- Copy `storekit/Pro.storekit` to `apps/mobile/ios/Pro.storekit`, add it to the Xcode project, and choose it under Edit Scheme → Run → Options → StoreKit Configuration. Its storefront is GBR; switch it to USA (Editor → Default Storefront) for `sell-pro-us-web`.
- Build and launch from Xcode (Product → Run), not with `xcodebuild` and `simctl install`: StoreKit testing only applies to a run Xcode starts. On a Mac satellite, AppleScript on Xcode's run destination hangs, so pick the simulator in the toolbar and trigger Product → Run through System Events. A rerun over a running copy asks `Replace "CoffeeCompanion"?` in a sheet; click `Replace` (`button "Replace" of sheet 1 of window 1`). A fresh install opens on the Expo dev launcher; open the dev-client URL as in step 5. Sign out before rerunning a flow, since a relaunch, and even an uninstall, keeps the session in the keychain, and bring the app to the front first if a flow left Safari there. Then hide the dev-menu gear as in step 5 and run the flow with `maestro --device $UDID test`.

Reset between runs: delete the transactions in Xcode (Debug → StoreKit → Manage Transactions) and the row with `DELETE FROM store_subscriptions WHERE user_id = 'e2e-user-free'`, or reseed (the e2e seed recreates the user, which cascades). Screenshots `sell-pro-offer`, `sell-pro-sheet`, `sell-pro-subscribed`, `sell-pro-delete-warning`, `sell-pro-us-see-plans` and `sell-pro-us-pricing` are the proof.

## Driving store purchases (Android)

`flows/sell-pro-android.yaml` buys Pro yearly through the Google Play sheet as `e2e-user-free`, then reads `Pro, renewing` with `Billed through Google Play.`, the delete warning that names Google Play, and `Manage subscription` opening Play's Subscriptions page at the app's entry. Android has no `See plans`, US included.

Preconditions:

- The emulator is the Play Store image (`verify-pixel`), signed in to Google Play as a license tester and with a screen lock. Check before building: `adb -s emulator-5554 shell dumpsys account` lists the account, and `adb -s emulator-5554 shell locksettings get-disabled` prints `false`. Signed out, RevenueCat logs `BILLING_UNAVAILABLE` and Account offers nothing to buy. Shut the emulator down with `adb -s emulator-5554 emu kill` so its quickboot snapshot keeps the sign-in.
- The API runs as in "Drive the iOS Simulator" step 1, with `REVENUECAT_SECRET_API_KEY` exported. Build with `expo run:android --device verify-pixel --no-bundler` (`ANDROID_HOME` and Java 17 set), then start Metro as in [coffees.md](./coffees.md) with `EXPO_PUBLIC_E2E_USER=e2e-user-free` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` (the `goog_` public key). `launch-device` does not fit: it signs in as `e2e-user-with-data`, which holds a Grant and is never offered Pro.
- `adb reverse` ports 8081 and 3910, then open `exp+coffee-companion://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081&disableFab=1&disableAutoLaunch=1&disableOnboarding=1`. `disableFab=1` saves the dev-menu gear as hidden.
- Run `maestro --device emulator-5554 test .cursor/skills/verify-mobile/flows/sell-pro-android.yaml` from `sign-in-screen`. Then `SELECT store, product_id, plan_id, will_renew FROM store_subscriptions WHERE user_id = 'e2e-user-free'` reads `playStore`, `pro_yearly`, `pro`, `t`.

The Play sheet reads `Pro Yearly`, `$44.99/30 min` and `Test card, always approves`, with `Subscribe`. A test year renews every 30 minutes. The first purchase on a device can stop on `Payment successful` with `Require authentication for purchases?` (the flow answers `No, thanks`, which leaves the setting as it is), then a Google Play Points offer (`Not now`), and Account updates only once those are gone. Later purchases skip them and Account updates straight away. Back on the sheet cancels it, sometimes after a `You'll get these benefits if you subscribe` prompt (`No thanks`), and Account is unchanged. Play's Subscriptions page also lists the account's other subscriptions, so the flow scrolls to `Test: dev.offbyonelabs.coffeecompanion (unreviewed)` before its screenshot.

Reset between runs: in Play, open that entry and tap `Cancel subscription` twice (the second is the confirm button under `Select a reason for canceling`). Play keeps it until the 30-minute period ends; a rerun before then can still buy, and the sheet adds `Your first charge will occur on <time>`. Then delete the RevenueCat sandbox customer `e2e-user-free` (`DELETE https://api.revenuecat.com/v1/subscribers/e2e-user-free` with the secret key, or Customers → Delete customer) and the row with `DELETE FROM store_subscriptions WHERE user_id = 'e2e-user-free'`. Screenshots `sell-pro-android-offer`, `sell-pro-android-sheet`, `sell-pro-android-subscribed`, `sell-pro-android-delete-warning` and `sell-pro-android-manage` are the proof.

## Gotchas

- A delete that dies mid-flow leaves `e2e-user-delete` pending. Sign in as it and restore, or run `resetE2eDeleteUser` from `packages/api/src/db/seed-e2e.ts`.
- Delete and Confirm sit below the fold on a small phone; the flow scrolls to them.
- Handles live in `apps/mobile/src/account/copy.ts`.
