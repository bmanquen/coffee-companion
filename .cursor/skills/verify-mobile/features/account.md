# Account

A signed-in user opens the Account tab and sees their name, email, Plan, and Subscription, as on web `/account`. Account holds Equipment and Sign Out, and starts the 30-day recoverable delete Apple requires inside the app. Signing back in to an account waiting to be deleted shows only the restore screen until the user restores it or signs out. There is no upgrade or manage button yet: those come with store purchases (#181, #182).

## Sub-features

- `account-details` shows the name, email, and `Plan <name>` (`account-plan`).
- `account-subscription` says `Pro, renewing`, `Pro until <date>`, a Grant's line (`You're on Pro+ until <date>. After that, you'll be on Pro. …`), `Your Pro plan ended on <date>.`, or `You don't have a subscription.`.
- `account-equipment` opens [Equipment](./equipment.md) over the tabs.
- `account-sign-out` is `Sign Out` (`sign-out`), disabled while a Shot, Brew, or delete is saving.
- `account-delete` opens a confirmation with web's wording (`account-confirm-delete`, `account-cancel-delete`). A Subscription adds that it is cancelled now; a Grant adds when it comes back on restore. Delete signs the user out. A refusal, such as a Subscription that could not be cancelled, shows the server's reason and keeps the account.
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

## Gotchas

- A delete that dies mid-flow leaves `e2e-user-delete` pending. Sign in as it and restore, or run `resetE2eDeleteUser` from `packages/api/src/db/seed-e2e.ts`.
- Delete and Confirm sit below the fold on a small phone; the flow scrolls to them.
- Handles live in `apps/mobile/src/account/copy.ts`.
