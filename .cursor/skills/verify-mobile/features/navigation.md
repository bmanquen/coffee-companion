# App navigation

The signed-in app has a bottom tab bar with Brews, Coffees, and Account. Log Shot, Log Brew, a Coffee, the Coffee form, Equipment, and the Equipment form open as pushed screens over the tabs. They go back with their `Back` button, Android hardware back, or the iOS back-swipe. Every screen also opens from a `coffeecompanion://` link.

## Sub-features

- `tabs`: the bottom tab bar switches between Brews, Coffees, and Account, each showing its label, with the selected tab highlighted.
- `push`: a form or detail covers the tabs and the header, and Back returns to the tab it came from as it was left.
- `save-lock`: while a Shot or Brew save is pending, the form keeps the user: Back and the iOS back-swipe do nothing, and Sign Out on Account stays disabled.
- `deep-link`: `/coffees/<id>`, `/coffees/<id>/edit`, `/coffees/new`, `/log-shot`, `/log-brew/<method>`, `/account`, `/equipment`, `/equipment?kind=<kind>`, `/equipment/<kind>/new`, and `/equipment/<kind>/<id>` open that screen over the tabs. A link to a Coffee the user does not own or an unknown method lands on that screen's tab; missing gear or an unknown kind lands on Equipment.
- `signed-out-link`: any link opened while signed out shows the sign-in screen.

## How to get to it (user POV)

- Sign in; the tab bar is at the bottom of the welcome screen.
- Tap a Coffee, `Add Coffee`, `Log Shot`, `Log Brew`, Account's `Equipment` row, or a gear row to push a screen.
- Open a link, such as `xcrun simctl openurl <udid> coffeecompanion://coffees/<id>` or `adb shell am start -a android.intent.action.VIEW -d coffeecompanion://coffees/<id>`.

## Driving it with control

Preconditions: the device flow starts signed out, because it signs in itself. The manual checks below start signed in as an e2e persona (see [sign-in.md](./sign-in.md)).

- Device: `maestro --device <device> test .cursor/skills/verify-mobile/flows/navigation.yaml` on iOS, with Metro started as `EXPO_PUBLIC_E2E_USER=e2e-user-free`. It switches tabs, searches Coffees, opens Kenya Nyeri, swipes back from the left edge, taps Account, opens Equipment, and swipes back to Account.
- Tabs: tap the `Coffees`, `Account` and `Brews` tab labels by text. Each shows `coffee-list`, `account-equipment`, or `shot-list`. The tabs are native, and on Android Maestro cannot read their `tab-*` test ids, so flows match the label.
- Push and back: on Coffees tap a `coffee-row-<id>`, see `coffee-detail`, then swipe from the left edge on iOS or press Back on Android. `coffee-list` shows again with the search kept.
- Deep link: open `coffeecompanion://coffees/<id>` for a Coffee in the persona's library. `coffee-detail` shows that Coffee. A made-up id shows `coffee-list`.
- RNTL: `pnpm --filter @coffee-companion/mobile exec jest --ci src/navigation.test.tsx`.

## Gotchas

- Sign Out is on the Account tab only, so it is hidden while a pushed screen is open.
- On iOS, Maestro does not expose `equipment-list`; wait for an Equipment row or the Plan's limit sentence instead.
- Opening a `coffeecompanion://` link on iOS asks `Open in "Coffee Companion"?` first; tap `Open`.
- Coffee ids are random per seed, so deep-link checks read the id from the test database first.
