# Coffee Companion

A personal coffee-brewing tracker. Users record how they brew a given coffee across
several brewing methods so they can reproduce the results they like.

## Language

Capitals mark defined terms. In the app and in these docs the whole language is
capitalised; in public marketing prose only the invented terms — Dialed-in, Shelf,
Sealed — keep their capitals, and the ordinary words (brew, coffee, brewing method,
grinder, brewing device) are lowercased. A visitor has not read this glossary, so a
capital there has to mean "this word has a definition" rather than "this word is ours".
UI labels keep their casing either way. See ADR-0005.

**Coffee**:
A roaster's product — a named offering, not a single bag. Buying the same offering
twice is the same Coffee, so a Coffee is unique per user by roaster and name.
A Coffee may be a single origin or a blend; that is a property of the offering,
not a second kind of Coffee, and a blend still occupies that same uniqueness.
Zero or one Origin is a single origin; more than one is a blend.
_Avoid_: Bean, bag, lot

**Origin**:
A country on a Coffee, optionally with a region and a Process. A Coffee lists
a country at most once.
_Avoid_: Lot, bag, bean

**Process**:
How an Origin of a Coffee was processed after harvest (Washed, Natural, Honey).
Optional; each Origin on a Coffee can have its own.
_Avoid_: Method

**Brewing Method**:
A distinct way of brewing coffee (Espresso, Pour Over, French Press, AeroPress, Cold
Brew). Each method captures its own typed brew settings.
_Avoid_: Recipe, technique

**Brew**:
A single logged attempt at brewing a coffee with a method, holding the settings used
(dose, water, times, etc.). Espresso's brew is called a Shot.
_Avoid_: Log, entry

**Brew Day**:
The calendar day a Brew was made, as the phone or browser that logged it saw it. It
never changes, and it is what a Roast Date and Days Off Roast are measured against,
not the moment the Brew was saved (see ADR-0017).
_Avoid_: Brew date, logged date

**Method Variant**:
A named sub-technique within a brewing method (e.g. AeroPress Standard vs. Inverted),
stored in that method's lookup table. Not every method has meaningful variants —
Cold Brew has none and is modelled without a variant lookup (see ADR-0001).
_Avoid_: Style, mode

**Dialed-in**:
A Brew marked as a reference to reproduce, for a Coffee, a Brewing Method, and a
Brewing Device. There is exactly one such Brew per Coffee, method, and device;
marking another replaces it. A Coffee is Dialed-in when it has at least one such
Brew.
_Avoid_: Favorite, saved recipe

## Plans

**Plan**:
The tier of access a user has — Free, Pro, or Pro+. It governs how much of the user's
own past stays readable, and how many Grinders, Brewing Devices, and AI calls they may
use. It never limits how much they may log.
_Avoid_: Tier, subscription level, membership

**Subscription**:
The recurring paid arrangement that grants a paid Plan for as long as it is paid. Not a
synonym for Plan: the Plan is the tier of access, the Subscription is what pays for one,
and a user can hold a paid Plan without a Subscription (see Grant).
_Avoid_: Membership, billing, plan

**Grant**:
A paid Plan given without payment — a comp, a beta tester, a goodwill gesture after a
support failure, a developer's own account. It carries the reason it was given and,
optionally, when it ends. A Grant and a Subscription may both apply to one user, and the
more generous of the two is that user's Plan.
_Avoid_: Override, freebie, coupon, discount

**Interest**:
A signed-in user's record that they want a Plan they cannot buy yet. Only an
unsellable Plan can receive one — the way to have a Plan that is on sale is to
subscribe to it — and it is held once per user per Plan: pressing the call to
action again is not a second answer, and once it is on record the Plan reads as
Registered rather than offering the press again. It confers no Plan and charges
nothing. Recording one sends a confirmation email, and only that first recording
does; nothing is sent when the Plan later ships. That email's wording lives in a
published Resend template, not in this repo — the code passes it only who was
written to — so the template is what has to say that nothing was charged, and
what must not promise contact the system never makes. The call to action that
records one is worded "Join Waitlist", but the record itself is an Interest
everywhere else — in the schema, the API and these docs.
_Avoid_: Signup, lead

**Shelf**:
The Coffees whose Brews a user can read. Free holds five, ordered by most recently
brewed; paid Plans hold the whole library. Its size is therefore a function of the Plan,
so gaining or losing a paid Plan resizes it — and the Coffees that fall off a shrinking
Shelf Seal (see ADR-0008). A Coffee off the Shelf is still fully usable — only its past
is out of reach.
_Avoid_: Active coffees, viewable coffees, library

**Sealed Brew**:
A Brew made unreadable because its Coffee fell off the Shelf. Falling off is what Seals
it — nothing has to be written first. A stamp is recorded separately, before anything
that could give a Coffee its slot back, and its only job is making Sealing permanent on
Free: a Coffee can return to the Shelf and record new, readable Brews, but the old ones
never reopen — only upgrading does. Nothing is ever deleted (see ADR-0004).
_Avoid_: Archived, hidden, locked, expired

## Cold Brew

**Cold Brew**:
Coffee brewed by steeping coarse grounds in ambient-temperature water for many hours
(typically 12–24), then filtering. Distinct from the hot immersion methods: hour-scale
steep, no hot water, and it usually yields a Concentrate.

**Concentrate**:
The strong brewed liquid a Cold Brew produces before any dilution. A Cold Brew's
recorded settings describe how the concentrate was made — this is what gets dialed in
and repeated.
_Avoid_: Extract, base

**Dilution**:
Water or milk added to a Concentrate at serving time to reach drinking strength. A
serving-time choice that varies cup-to-cup, **not** a property of the brew — so it is
deliberately not modelled on the Cold Brew brew (v1).
_Avoid_: Cut, mix

**Brew Environment**:
Where a Cold Brew steeps — on the counter (room temperature) or in the fridge — which
is the real extraction variable people choose, in place of a hot method's water
temperature. Optional.
_Avoid_: Location, temperature
