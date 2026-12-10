# Manage Grinders and Brewing Devices

A signed-in user opens Account, then Equipment, sees their Grinders and Brewing Devices, and adds, renames, or deletes one. A Brewing Device also has a type, which can be one the app ships or one the user adds. Plan limits match web: once the user owns as many as their Plan holds, `Add` gives way to the limit sentence (`Free holds 1 Grinder. Subscribe to add more.`), and the server refuses an add past the limit with the same words. Deleting says how many brews go with it before it deletes anything. The Log Shot and Log Brew forms pick up every change.

## Sub-features

- `equipment-list` shows `Grinders` then `Brewing Devices`, each row as brand and name (a device also shows its type), or `No grinders yet.` / `No brewing devices yet.`.
- `equipment-limit` replaces `Add Grinder` / `Add Brewing Device` with the Plan's limit sentence when the user is at the limit. Pro and Pro+ have no limit.
- `equipment-add` opens `Add Grinder` / `Add Brewing Device` with Name, Brand and, for a device, Type. An empty Save shows `Enter a name`, `Enter a brand` and `Select a type`. The Type sheet can add a type it lacks (`Add "<name>"`). Save returns to the list.
- `equipment-edit` opens the same form filled in, as `Edit Grinder` / `Edit Brewing Device`. A refusal from the server (a duplicate name, a Plan limit) shows on the form, and the form stays open.
- `equipment-delete` shows `Delete` on the edit form. It opens a confirmation with web's wording and brew count, for example `Delete grinder and 3 brews`, or `No brews were made with it.`. If the count can't be read, it warns without a number.

## How to get to it (user POV)

- Open the app while signed in, tap the `Account` tab, then the `Equipment` row (`account-equipment`). `coffeecompanion://equipment` opens it directly.
- Tap `Add Grinder` or `Add Brewing Device` beside its heading.
- Tap a row to edit it. `Back`, Android hardware back, or the iOS back-swipe returns to the list, and once more to Account.
- On the edit form, tap `Delete`, then `Cancel` or the red delete button.

## Driving it with control

Preconditions:

- The API and Metro run as for [Browse Coffees](./coffees.md), with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-free`. That persona's one grinder fills Free's allowance, and its one device leaves room for two more.

- **In-process.** `cd apps/mobile && pnpm exec jest --ci src/equipment` drives the real screens with an injected API: the limit sentence, add with a new type, rename, a server refusal, and delete with and without a count.
- **iOS Simulator.** Follow `SKILL.md` "Drive the iOS Simulator" with `<persona>` set to `e2e-user-free` and `<flow>` set to `manage-equipment`.
- **Android emulator.** As in [coffees.md](./coffees.md), with Metro started as `e2e-user-free`: `maestro --device emulator-5554 test .cursor/skills/verify-mobile/flows/manage-equipment.yaml`.
- The flow checks the Free limit on Grinders, refuses an empty device, and adds `Cafelat Maestro Lever` (type Espresso). It renames it to `Maestro Robot`, then deletes it after reading `No brews were made with it.`. It ends with the database as it started, so it can run again without a reseed. Screenshots `equipment-grinders`, `equipment-list`, `equipment-form-filled`, `equipment-added`, `equipment-renamed`, `equipment-delete-confirm` and `equipment-deleted` are the proof.

## Gotchas

- Equipment shows one kind at a time. A Grinders / Brewing Devices switch at the top (`equipment-tab-grinder`, `equipment-tab-device`) picks it, and the kind lives in the URL as `/equipment?kind=device`, so a save or a link lands on that kind. It opens on Grinders. The list is one grouped card. A row shows the name, then the brand underneath (with the type for a device), as web's separate Brand and Name columns do. The seeded grinder reads `Comandante C40` over `Comandante`. On iOS the two lines merge into one row label, so flows match rows by a name prefix such as `Flair 58.*`. After each save the flow waits for `equipment-form-save` to disappear, so the prefix cannot match the Name field instead.
- The app-wide device types (`Espresso`, `Pour Over`, `Siphon` and the rest) come from the migrations, so every test database has them. The flow searches the Type sheet for `Espresso` and picks it; it adds no type.
- Deleting gear also deletes its brews and can change which Coffees are on a Free Shelf. The flow deletes only the device it added.
- Handles live in `apps/mobile/src/equipment/copy.ts`.
