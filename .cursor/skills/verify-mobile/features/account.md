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
- The StoreKit test certificate from this Mac's Xcode is uploaded to RevenueCat (Apps → iOS app → In-app purchase key configuration → StoreKit test certificate). Each new Mac has its own certificate. Without it RevenueCat rejects the receipt and the buy fails.
- Copy `storekit/Pro.storekit` to `apps/mobile/ios/Pro.storekit`, add it to the Xcode project, and choose it under Edit Scheme → Run → Options → StoreKit Configuration. Its storefront is GBR; switch it to USA (Editor → Default Storefront) for `sell-pro-us-web`.
- Build and launch from Xcode (Product → Run), not with `xcodebuild` and `simctl install`: StoreKit testing only applies to a run Xcode starts. On a Mac satellite, AppleScript on Xcode's run destination hangs, so pick the simulator in the toolbar and trigger Product → Run through System Events. A rerun over a running copy asks `Replace "CoffeeCompanion"?` in a sheet; click `Replace` (`button "Replace" of sheet 1 of window 1`). A fresh install opens on the Expo dev launcher; open the dev-client URL as in step 5. Sign out before rerunning a flow, since a relaunch, and even an uninstall, keeps the session in the keychain, and bring the app to the front first if a flow left Safari there. Then hide the dev-menu gear as in step 5 and run the flow with `maestro --device $UDID test`.

Reset between runs: delete the transactions in Xcode (Debug → StoreKit → Manage Transactions) and the row with `DELETE FROM store_subscriptions WHERE user_id = 'e2e-user-free'`, or reseed (the e2e seed recreates the user, which cascades). Screenshots `sell-pro-offer`, `sell-pro-sheet`, `sell-pro-subscribed`, `sell-pro-delete-warning`, `sell-pro-us-see-plans` and `sell-pro-us-pricing` are the proof.

## Gotchas

- A delete that dies mid-flow leaves `e2e-user-delete` pending. Sign in as it and restore, or run `resetE2eDeleteUser` from `packages/api/src/db/seed-e2e.ts`.
- Delete and Confirm sit below the fold on a small phone; the flow scrolls to them.
- Handles live in `apps/mobile/src/account/copy.ts`.
