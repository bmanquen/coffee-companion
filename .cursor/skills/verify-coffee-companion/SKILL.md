---
name: verify-coffee-companion
description: Drive the Coffee Companion web UI the way a user does — launch a disposable test-database instance, exercise marketing and signed-in flows through Playwright, and capture proof. Use when you need to prove a UI change, reproduce a user-facing bug, or verify a mapped feature live.
---

# Verify Coffee Companion

Coffee Companion is a personal coffee-brewing tracker. The surface a user touches is the **web UI** (`apps/web`, TanStack Start). The API is tRPC inside that same process, not a separate service. There is no CLI product.

This skill is for the next agent, mid-task. Drive the running app. Do not substitute unit tests, tRPC calls, or direct database writes for a user-path proof.

Read `features/README.md` before driving. Use the matching feature file as the recipe.

## Launch

Start a dedicated verification instance. Never reuse a process already bound to port 3000 — that is a `pnpm dev` server on the development database, without the e2e auth bypass.

From the repo root:

```bash
.cursor/skills/verify-coffee-companion/helpers/control launch
```

Launch does all of this, in order:

1. Refuses if `.run/state.json` already records a live pid, or if `VERIFY_PORT` (default `3000`) is taken. A non-integer or out-of-range `VERIFY_PORT` / `VERIFY_BROWSER_PORT` fails immediately, before migrate/seed/build.
2. Runs `pnpm install --frozen-lockfile` when `node_modules` is missing.
3. Ensures a local Postgres database named `coffee_companion_test` via `helpers/ensure-postgres.sh`. That script is **verification scaffolding**: it may install Postgres and create the throwaway database. It starts whichever cluster `pg_lsclusters` lists (the Ubuntu `postgresql` package here is 16; CI's service container is 17 — majors may differ, the throwaway `*_test` database is what matters). Auth is `VERIFY_DATABASE_URL`, or `VERIFY_DB_PASSWORD`, or an ephemeral password generated at runtime. The connection string is written to `.run/database.url` (gitignored, mode 600). Stdout is only `ok host:port/db` — never a URI with a password. **Boundary (same as `packages/api/test/database.ts`):** host must be loopback (`127.0.0.1`, `localhost`, `::1`) and the database name must end with `_test`. `VERIFY_DATABASE_URL` and `VERIFY_DB_NAME` / `VERIFY_DB_HOST` are refused otherwise — a reachable non-test URL is not used.
4. Applies migrations with `pnpm db:migrate` against that URL.
5. Seeds the e2e bypass users (`e2e-user-with-data` on a Pro Grant, `e2e-user-free` on Free, same library, and `e2e-user-delete` with no library). The empty identity is left unseeded.
6. Always rebuilds `apps/web` with `pnpm --filter coffee-companion build` (production `NODE_ENV`, so the client bundle is the production one). Existence of `.output` is not enough: a leftover build from another branch would invalidate the proof. The production build is short (~15s here); launch does not reuse a stale artifact.
7. Starts `node apps/web/.output/server/index.mjs` with `DATABASE_URL`, `PORT`, `E2E_BYPASS_AUTH=true`, `NODE_ENV=test`, `NITRO_HOST`/`HOST` `127.0.0.1`, and `SITE_URL`/`BETTER_AUTH_URL` `http://127.0.0.1:$PORT` so the bypass server stays on loopback and marketing tags match the IPv4 origin. The server must run with `NODE_ENV=test` at runtime, or the bypass guard refuses every persona. The build stays on production `NODE_ENV`. `BETTER_AUTH_SECRET` and `GOOGLE_CLIENT_SECRET` come from the environment or are generated for this process; they are not literals in the skill. Billing stays off (`STRIPE_SECRET_KEY` is set empty so a shell export cannot enable Stripe or fail launch on an incomplete billing config).
8. Waits until `GET http://127.0.0.1:$PORT` answers. Writes `.cursor/skills/verify-coffee-companion/.run/state.json`.

Ready signal: launch prints JSON with `ok: true`, `baseUrl`, and `serverPid`. Default URL is `http://127.0.0.1:3000`.

Isolation:

- One verification instance at a time on a given port. A second `launch` must fail closed rather than attach to the first.
- Side-by-side runs need both `VERIFY_PORT` and a distinct `VERIFY_DB_NAME` (still ending in `_test`). Default is to refuse, not to share.
- Do not export a development `DATABASE_URL`. Launch refuses anything that is not loopback + `*_test`, matching `loadTestDatabaseUrl`.

Human-facing `pnpm dev` (turbo, Vite on port 3000, `.env.local`) is the wrong server for this skill: no auth bypass, development data.

macOS / Homebrew: `ensure-postgres.sh` starts `postgresql@18` (or `@17`/`@16`) via `brew services` and creates `coffee_companion_test` as your OS user. If you already have a loopback `*_test` database, export `VERIFY_DATABASE_URL` (password optional under trust) before `launch`. Do **not** point verify at `packages/api/.env.test` when that file is a remote Railway URL — launch refuses non-loopback hosts.

Teardown is `helpers/control cleanup` (see Cleanup). Run cleanup after every failed iteration too.

## Doctor

Read-only. Run this first whenever anything looks off, and again after a failed drive.

```bash
.cursor/skills/verify-coffee-companion/helpers/control doctor
```

Doctor is green only when all of these hold:

- The pid in `.run/state.json` is alive.
- That pid owns `VERIFY_PORT` (`lsof -t -iTCP:$PORT -sTCP:LISTEN`; `ss` is a fallback — some images have neither, in which case HTTP + a live pid is the check).
- `GET $baseUrl` returns 2xx/3xx and the body mentions `Coffee Companion`.

Doctor prints JSON (`ok`, `baseUrl`, `serverPid`, `portOwners`, `database`, `identity`, `httpStatus`, `appMarker`, `problems`). Exit code `2` means do not drive — relaunch, or stop: something else is on the port.

## Drive

Prefer this repo's Playwright harness. Selectors below are the same roles and names `apps/web/e2e/*.spec.ts` already uses. The control CLI talks to a headed-off Chromium daemon started on first browser command.

Identities (the `e2e_auth` cookie; server must have `E2E_BYPASS_AUTH=true`):

| `--as` / `browser as` | Cookie value | What you get |
| --- | --- | --- |
| `public` | none | Marketing site. `/` stays on the pitch. |
| `data` | `e2e-user-with-data` | Pro Grant, seeded library + Ethiopia Guji, Niche Zero, Linea Mini, Sey, AeroPress Go / Standard. |
| `empty` | `e2e-user-empty` | Signed in, no rows. |
| `free` | `e2e-user-free` | Same library as `data`, no Grant. Shelf is five; Sumatra Lintong and Brazil Cerrado are Sealed. |
| `delete` | `e2e-user-delete` | Signed in, no library. Dedicated to account deletion and restore — do not share it with other flows. |

```bash
.cursor/skills/verify-coffee-companion/helpers/control browser as public
.cursor/skills/verify-coffee-companion/helpers/control browser goto --path /
.cursor/skills/verify-coffee-companion/helpers/control browser click --role link --name Pricing --nav Marketing
.cursor/skills/verify-coffee-companion/helpers/control browser fill --placeholder Name --value "Kenya Nyeri"
.cursor/skills/verify-coffee-companion/helpers/control browser fill --label "Dose (g)" --value 18
.cursor/skills/verify-coffee-companion/helpers/control browser press --key Enter
.cursor/skills/verify-coffee-companion/helpers/control browser expect --role heading --name Dashboard
.cursor/skills/verify-coffee-companion/helpers/control browser expect --text Standard --first
.cursor/skills/verify-coffee-companion/helpers/control browser screenshot --path artifacts/<run>/page.png
.cursor/skills/verify-coffee-companion/helpers/control browser snapshot --aria --path artifacts/<run>/page.aria.txt
.cursor/skills/verify-coffee-companion/helpers/control browser tab new
.cursor/skills/verify-coffee-companion/helpers/control browser tab --index 0
```

Regex names are `/pattern/i` strings. `--first` applies to `click`, `expect`, and `fill` (including `--placeholder`) — use it whenever desktop table and mobile card both render the same name. `--label` is `getByLabel` (the same handle `apps/web/e2e` uses for recipe fields). Pass `--exact` when another control's name contains the label (`Clear Roast Date` vs `Roast Date`). Number fields are `spinbutton`s; `--label "Dose (g)"` matches them without naming the role. Scope a list-row action with `--row` and the unique name (`click --role button --name "Edit grinder" --row "<unique>"`) — never `--first` or list position when the list sorts by name. Scope a header click with `--nav Marketing` so `Pricing` does not also match the home `See pricing` link and the footer. Scope a privacy recipient expect with `--region Apple` so page-wide `--text` does not also match other sections.

Stable handles (use these, not CSS or coordinates):

- Marketing header: `navigation` named `Marketing`; links `Pricing`, brand `Coffee Companion`; button `Sign in`.
- Home CTA: button `/save your first brew/i` (use `--first` — hero and the closing section both render it).
- Home hero table: `role=table`, `getByLabel('Dialed in')` (use `--first` — desktop table and mobile card both render it), text `Ethiopia Guji`, columnheader `Ratio`.
- Pricing H1: `/keep your history/i`. Plan H2s: `Free`, `Pro`, `Pro+` (exact). Period toggle: button `Monthly` / default annual `$44.99`. Quote CLI price expects as `'$4.99'` — double quotes let the shell eat `$4`.
- Signed-in chrome: button `Open menu` (desktop sheet); `navigation` named `Primary` (mobile bottom nav). Links `Home` (`/dashboard`), `Coffee`, `Brews`, `Equipment`. Button `Account menu`. Button `Sign Out`.
- Dashboard H1 `Dashboard`. Method picker is the button whose exact name is the current method (`Espresso`, `AeroPress`, …). Options are `role=option`. Log links: `/Log Shot/i` → `/espresso/new`, `/Log Brew/i` → the method's `/…/new`.
- Brews H1 `Brews`. Method switcher: labelled `Brewing method` (button, not a tab). Closed trigger name is `Brewing method {Method}` (`Brewing method Espresso`). Open with `click --label "Brewing method"`; prove the selection with `expect --role button --name "Brewing method Espresso"` — `expect --label "Brewing method"` only waits for the label. Options `Espresso`, `Pour Over`, `French Press`, `AeroPress`, `Cold Brew`. Search placeholder `Search methods`. Default Espresso; `?method=` (espresso / pourover / frenchpress / aeropress / coldbrew) opens that log. Columnheader `Ratio` (computed 1:x from dose and yield/water). Row actions `Edit shot` / `Delete shot` (espresso) and `Edit brew` / `Delete brew` (other methods). Confirm `Delete` (exact) — this is not the coffee/gear cascade dialog. Dialed-in toggle: `Mark {coffee} as dialed in` or `Dialed in {coffee} — clear` (espresso seed: Sumatra Lintong). Roast date on `/espresso/new`: empty trigger text `Pick a date`, labelled `Roast Date`. After a pick the trigger shows month name, ordinal day, and year, and `Clear Roast Date` appears. Re-open with `click --label "Roast Date" --exact` (without `--exact`, `getByLabel` also matches Clear). The calendar caption must be that month's `{Month} {Year}` — not today's month.
- Coffees H1 `Coffees`. Link/button `Add Coffee`. Row actions `Edit coffee`, `Delete coffee`. Delete confirmation fetches this coffee's brew count on open: `No brews were made with it.` / confirm `Delete` when the count is 0; `Delete coffee and {N} brew(s)` (and copy that names that count, including dialed-in) when N>0. Until that fetch succeeds the confirm still says `Delete` and the copy warns that every brew goes — wait for the counted label or the zero-brew sentence before confirming. Do not confirm seeded deletes; Escape dismisses. Roaster (and other lookup) names are unique per user, ignoring case. A stale picker still offers Add; the alert is `You already have one called {saved}. Pick it there, or give this one a different name.` Two tabs: `browser tab new` / `browser tab --index 0` (`as` resets them). The Add row is `role=option` `/Add .+/` — not the form `Add` button.
- Equipment H1 `Equipment`. Tabs `Grinders` (default) and `Brewing Devices`. Actions `Edit grinder`, `Delete grinder`, `Edit brewing device`, `Delete brewing device`. Same brew-count confirmation as Coffees (`Delete grinder and {N} brew(s)` / `Delete brewing device and {N} brew(s)`, or `Delete` when none). Wait for this opening's count before confirming. Seeded gear (Niche Zero, Linea Mini): open, read, Escape — never confirm.
- Privacy H1 `/what we collect/i`. Recipient H2s `Sentry`, `PostHog`, `Google`, `Apple`, `Stripe`, `RevenueCat`, `Resend` (exact). The Apple section is checked by exact text against `features/privacy-apple.txt`; an intentional copy edit updates that fixture and `APPROVED_APPLE_REGION_TEXT`. Footer link `Privacy` in `navigation` named `Footer`.
- Account: heading `Account`, button `Export data`, button `Delete account`. Grant users have no `Manage subscription` and no `See plans`; their Subscription card says the Plan was added to the account. Free users have link `See plans`. Do not confirm account deletion against `data`, `free`, or `empty`. Identity `delete` is the one that may confirm. After that confirm, heading `Restore account` on `/restore-account`.

First click after a navigation can land before hydration (`apps/web/e2e/helpers.ts` `clickUntil`). The daemon retries clicks and waits for React's listener tag on the control and the layout `<main>` (the outlet host), then for that outlet's HostRoot to be the committed tree, before `fill`. When you write a one-off Playwright spec instead, use `clickUntil` / `waitForHydration` from that file. Pass `.first()` into `waitForHydration` when the locator may match more than one node, then assert uniqueness separately.

Only one one-shot recipe is wired: `drive marketing`. Dashboard, coffees, brews, plans-and-shelf, equipment, and privacy are mapped under `features/` and are driven with `browser as` / `goto` / `click` from those files — a missing `drive <name>` stub is not a skip and not a pass.

```bash
.cursor/skills/verify-coffee-companion/helpers/control drive marketing
```

Reseed after a mutation that dirties the shared library:

```bash
.cursor/skills/verify-coffee-companion/helpers/control seed
```

Seed deletes and re-inserts the `data`, `free`, and `delete` users. Do not seed against anything but the test database.

Existing specs remain valid: with this instance up, `E2E_BASE_URL=$baseUrl pnpm --filter coffee-companion exec playwright test e2e/marketing.spec.ts` runs the public project against it (Playwright will not start a second server when `E2E_BASE_URL` is set). Prefer the control CLI for evidence capture; use the specs when you want the suite's assertions.

## Evidence

Proof lives under `.cursor/skills/verify-coffee-companion/artifacts/<runId>/`. That directory is not deleted on cleanup. `.run/` is.

Standards:

- Exercise the real user path in the browser. Do not call tRPC mutations, do not insert rows, do not set Dialed-in in the database to "make the screenshot look right".
- Capture the action and the resulting state. A final screen alone is not enough: keep the screenshot from before the click when the click's effect is the claim.
- Every artifact set includes an ARIA snapshot and a full-page screenshot that shows Coffee Companion chrome (marketing header or the signed-in `Dashboard` / `Brews` / `Coffees` heading).
- Mutations need a second user-facing read (navigate away and back, or open the list) plus the visible value. Seeded names to look for: `Ethiopia Guji`, `Kenya Nyeri`, `Niche Zero`, `Linea Mini`, `Sey`, grind settings `21`–`27`.
- Side effects: a new Coffee appears on `/coffees`; a logged Shot lands on `/brews?method=espresso` with the grind you typed; Sealed rows show `Sealed` and hide grind/dose.
- Mocks: billing is already off without Stripe env. Do not press `Subscribe` expecting a Checkout session in this instance. Google sign-in is not the path — use the bypass cookie. Outbound mail is off without `RESEND_API_KEY`.
- Record the feature file and identity (`public` / `data` / `empty` / `free` / `delete`) with every artifact. `drive marketing` writes `proof.json` that does this.

`artifacts/` is gitignored. Leave it on disk for the human; do not commit binaries.

## Cleanup

```bash
.cursor/skills/verify-coffee-companion/helpers/control cleanup
```

Kills only the server pid and browser-daemon pid recorded in `.run/state.json`. Then deletes `.run/`. It does **not** kill by process name, does **not** drop `coffee_companion_test`, and does **not** delete `artifacts/`.

If launch failed part-way, run cleanup anyway so a half-written state file cannot mask a stray pid.

After cleanup, confirm the proof files still exist at the paths printed during Drive.

## Helpers

All scripts are executable. Run them from anywhere; they resolve the repo root themselves.

| Command | What it does |
| --- | --- |
| `helpers/control launch` | Postgres (test DB, loopback + `*_test`) → migrate → seed → always rebuild → `node .output/server/index.mjs` |
| `helpers/control doctor` | Pid, port ownership, HTTP + `Coffee Companion` marker |
| `helpers/control seed` | `helpers/seed.mjs` → `seedE2eUsers()` |
| `helpers/control browser …` | Playwright daemon (see Drive). `fill --label` / `expect --first` / `click --nav Marketing` are the form, list, and header handles. `tab new` / `tab --index 0` are a second tab in the same session |
| `helpers/control drive marketing` | The only wired one-shot recipe (public home + pricing). Other map entries use `browser` commands |
| `helpers/control cleanup` | Stop recorded pids; keep artifacts |
| `helpers/ensure-postgres.sh` | Create/start local `coffee_companion_test` (scaffolding) |
| `helpers/seed.mjs` | Seed runner imported by `control seed` |

```bash
.cursor/skills/verify-coffee-companion/helpers/control launch
.cursor/skills/verify-coffee-companion/helpers/control doctor
.cursor/skills/verify-coffee-companion/helpers/control drive marketing
ls .cursor/skills/verify-coffee-companion/artifacts/*/marketing/proof.json
.cursor/skills/verify-coffee-companion/helpers/control cleanup
ls .cursor/skills/verify-coffee-companion/artifacts/*/marketing/proof.json
```
