import {

  boolean,
  date,
  foreignKey,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid
} from 'drizzle-orm/pg-core'
import { defineRelations, sql } from 'drizzle-orm'
import { account, session, subscription, user } from './auth-schema'
import type { PgColumn } from 'drizzle-orm/pg-core'

export * from './auth-schema'

const timestamps = {
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .notNull()
    // Use the database clock (not the app's JS clock) so updatedAt stays
    // consistent with createdAt's defaultNow() and never lands before it.
    .$onUpdate(() => sql`now()`),
}

const lookupColumns = {
  id: uuid().primaryKey().defaultRandom(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  // lookup_name_guard() repeats lower(name) because a BEFORE trigger cannot read a generated column.
  nameKey: text('name_key').notNull().generatedAlwaysAs(sql`lower(name)`),
  ...timestamps,
}

function lookupNameKey(
  table: { userId: PgColumn; nameKey: PgColumn },
  scope?: PgColumn,
) {
  return unique()
    .on(table.userId, table.nameKey, ...(scope ? [scope] : []))
    .nullsNotDistinct()
}

export const countries = pgTable(
  'countries',
  { ...lookupColumns },
  (t) => [lookupNameKey(t)],
)

export const regions = pgTable(
  'regions',
  {
    ...lookupColumns,
    countryId: uuid('country_id').references(() => countries.id),
  },
  (t) => [lookupNameKey(t, t.countryId)],
)

export const roastLevels = pgTable(
  'roast_levels',
  { ...lookupColumns },
  (t) => [lookupNameKey(t)],
)

export const farms = pgTable(
  'farms',
  {
    ...lookupColumns,
    regionId: uuid('region_id').references(() => regions.id),
  },
  (t) => [lookupNameKey(t, t.regionId)],
)

export const greenCoffees = pgTable(
  'green_coffees',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text('user_id')
      .references(() => user.id, { onDelete: 'cascade' })
      .notNull(),
    name: text().notNull(),
    countryId: uuid('country_id').references(() => countries.id),
    regionId: uuid('region_id').references(() => regions.id),
    farmId: uuid('farm_id').references(() => farms.id),
    processId: uuid('process_id').references(() => coffeeProcesses.id),
    altitude: integer(),
    notes: text(),
    ...timestamps,
  },
  (table) => [
    index('green_coffees_user_idx').on(table.userId),
    uniqueIndex('green_coffees_user_name_idx').on(table.name, table.userId),
    index('green_coffees_user_process_id_idx').on(
      table.processId,
      table.userId,
    ),
    index('green_coffees_user_country_idx').on(table.countryId, table.userId),
  ],
)

export const roasters = pgTable(
  'roasters',
  { ...lookupColumns },
  (t) => [lookupNameKey(t)],
)

export const coffees = pgTable(
  'coffees',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text('user_id')
      .references(() => user.id, { onDelete: 'cascade' })
      .notNull(),
    name: text().notNull(),
    roasterId: uuid('roaster_id').references(() => roasters.id),
    roastLevelId: uuid('roast_level_id').references(() => roastLevels.id),
    notes: text(),
    isActive: boolean('is_active'),
    ...timestamps,
  },
  (table) => [
    index('coffees_user_idx').on(table.userId),
    index('coffees_user_name_idx').on(table.name, table.userId),
    uniqueIndex('coffees_user_roaster_name_idx').on(
      table.userId,
      table.roasterId,
      table.name,
    ),
    unique('coffees_id_user_id_key').on(table.id, table.userId),
  ],
)

export const varieties = pgTable(
  'varieties',
  { ...lookupColumns },
  (t) => [lookupNameKey(t)],
)

export const coffeesVarieties = pgTable(
  'coffees_varieties',
  {
    varietyId: uuid('variety_id')
      .references(() => varieties.id, { onDelete: 'cascade' })
      .notNull(),
    coffeeId: uuid('coffee_id')
      .references(() => coffees.id, { onDelete: 'cascade' })
      .notNull(),
    ...timestamps,
  },
  (table) => [
    primaryKey({
      columns: [table.coffeeId, table.varietyId],
    }),
  ],
)

export const coffeeOrigins = pgTable(
  'coffee_origins',
  {
    coffeeId: uuid('coffee_id')
      .references(() => coffees.id, { onDelete: 'cascade' })
      .notNull(),
    countryId: uuid('country_id')
      .references(() => countries.id)
      .notNull(),
    regionId: uuid('region_id').references(() => regions.id),
    // SET NULL so a user delete can drop their process lookups without
    // racing coffee_origins rows that still point at them.
    processId: uuid('process_id').references(() => coffeeProcesses.id, {
      onDelete: 'set null',
    }),
    ...timestamps,
  },
  (table) => [
    primaryKey({
      columns: [table.coffeeId, table.countryId],
    }),
  ],
)

export const greenCoffeesVarieties = pgTable(
  'green_coffees_varieties',
  {
    varietyId: uuid('variety_id')
      .references(() => varieties.id, { onDelete: 'cascade' })
      .notNull(),
    greenCoffeeId: uuid('green_coffee_id')
      .references(() => greenCoffees.id, { onDelete: 'cascade' })
      .notNull(),
    ...timestamps,
  },
  (table) => [
    primaryKey({
      columns: [table.greenCoffeeId, table.varietyId],
    }),
  ],
)

export const coffeeProcesses = pgTable(
  'coffee_processes',
  { ...lookupColumns },
  (t) => [lookupNameKey(t)],
)

export const grinders = pgTable(
  'grinders',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text('user_id')
      .references(() => user.id, { onDelete: 'cascade' })
      .notNull(),
    name: text().notNull(),
    brand: text().notNull(),
    ...timestamps,
  },
  (table) => [
    index().on(table.userId),
    uniqueIndex().on(table.name, table.userId),
    unique('grinders_id_user_id_key').on(table.id, table.userId),
  ],
)

export const brewingDeviceTypes = pgTable(
  'brewing_device_types',
  { ...lookupColumns },
  (t) => [lookupNameKey(t)],
)

export const brewingDevices = pgTable(
  'brewing_devices',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text('user_id')
      .references(() => user.id, { onDelete: 'cascade' })
      .notNull(),
    name: text().notNull(),
    brand: text().notNull(),
    typeId: uuid('type_id')
      .references(() => brewingDeviceTypes.id)
      .notNull(),
    ...timestamps,
  },
  (table) => [
    index().on(table.userId),
    uniqueIndex().on(table.name, table.userId),
    unique('brewing_devices_id_user_id_key').on(table.id, table.userId),
  ],
)

// Columns shared by every brewing-method table. Each method gets its own table
// (espresso_shots, and future pour_over_brews, etc.) so it can store its own
// typed settings; these base columns are spread in like `timestamps`.
const brewBase = {
  id: uuid().primaryKey().defaultRandom(),
  userId: text('user_id')
    .references(() => user.id, { onDelete: 'cascade' })
    .notNull(),
  // Foreign keys in ownedBy(), paired with user_id.
  coffeeId: uuid('coffee_id').notNull(),
  roastDate: date('roast_date', { mode: 'string' }),
  brewedOn: date('brewed_on', { mode: 'string' })
    .notNull()
    .default(sql`(now() at time zone 'utc')::date`),
  grinderId: uuid('grinder_id').notNull(),
  brewingDeviceId: uuid('brewing_device_id').notNull(),
  grindSetting: text('grind_setting'),
  notes: text(),
  // Timezone-aware for the same reason plan_grants.expires_at is: the app
  // writes it and compares it against now().
  sealedAt: timestamp('sealed_at', { withTimezone: true }),
  ...timestamps,
}

// Each key includes user_id, so a row can only point at its own owner's
// Coffee, grinder or brewing device, which are never shared.
function ownedBy(
  name: string,
  table: {
    userId: PgColumn
    coffeeId: PgColumn
    brewingDeviceId: PgColumn
    grinderId?: PgColumn
  },
) {
  return [
    foreignKey({
      name: `${name}_coffee_owner_fk`,
      columns: [table.coffeeId, table.userId],
      foreignColumns: [coffees.id, coffees.userId],
    }).onDelete('cascade'),
    foreignKey({
      name: `${name}_brewing_device_owner_fk`,
      columns: [table.brewingDeviceId, table.userId],
      foreignColumns: [brewingDevices.id, brewingDevices.userId],
    }).onDelete('cascade'),
    ...(table.grinderId
      ? [
          foreignKey({
            name: `${name}_grinder_owner_fk`,
            columns: [table.grinderId, table.userId],
            foreignColumns: [grinders.id, grinders.userId],
          }).onDelete('cascade'),
        ]
      : []),
  ]
}

export const espressoShots = pgTable(
  'espresso_shots',
  {
    ...brewBase,
    dose: numeric(),
    yield: numeric(),
    time: integer(),
  },
  (table) => [
    ...ownedBy('espresso_shots', table),
    index('espresso_shots_user_created_id_idx').on(
      table.userId,
      table.createdAt,
      table.id,
    ),
    index('espresso_shots_user_coffee_created_id_idx').on(
      table.userId,
      table.coffeeId,
      table.createdAt,
      table.id,
    ),
  ],
)

// Lives past shot deletion so a delayed retry of the same key cannot recreate
// a shot the user already removed.
export const espressoShotIdempotencyKeys = pgTable(
  'espresso_shot_idempotency_keys',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    idempotencyKey: uuid('idempotency_key').notNull(),
    shotId: uuid('shot_id').references(() => espressoShots.id, {
      onDelete: 'set null',
    }),
    // Hash of the create request that claimed the key, so a retry still
    // matches after the shot is edited. Null on keys claimed before it existed.
    requestFingerprint: text('request_fingerprint'),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.idempotencyKey],
    }),
    index('espresso_shot_idempotency_keys_shot_id_idx').on(table.shotId),
  ],
)

// AeroPress brew method (e.g. Standard, Inverted). A system-defaults + user
// lookup, mirroring brewingDeviceTypes: rows with a null userId are shared
// defaults; users can add their own. Kept as a lookup (not an enum) so it stays
// user-extensible.
export const aeropressMethods = pgTable(
  'aeropress_methods',
  { ...lookupColumns },
  (t) => [lookupNameKey(t)],
)

export const aeropressBrews = pgTable(
  'aeropress_brews',
  {
    ...brewBase,
    methodId: uuid('method_id')
      .references(() => aeropressMethods.id)
      .notNull(),
    // Weights are grams, stored as numeric (decimal strings) like espresso
    // dose/yield. water is the brew water weight; ratio (water / dose) is
    // derived in the app, not stored.
    dose: numeric(),
    water: numeric(),
    steepTime: integer('steep_time'),
  },
  (table) => [
    ...ownedBy('aeropress_brews', table),
    index('aeropress_brews_user_idx').on(table.userId),
    index('aeropress_brews_user_coffee_idx').on(table.userId, table.coffeeId),
  ],
)

// Pour Over brew method (e.g. Standard). Same system-defaults + user lookup as
// aeropressMethods: rows with a null userId are shared defaults; users can add
// their own. Kept as a lookup (not an enum) so it stays user-extensible.
export const pouroverMethods = pgTable(
  'pourover_methods',
  { ...lookupColumns },
  (t) => [lookupNameKey(t)],
)

export const pouroverBrews = pgTable(
  'pourover_brews',
  {
    ...brewBase,
    methodId: uuid('method_id')
      .references(() => pouroverMethods.id)
      .notNull(),
    // Weights are grams, stored as numeric (decimal strings) like aeropress
    // dose/water; ratio (water / dose) is derived in the app, not stored.
    dose: numeric(),
    water: numeric(),
    // brewTime is total drawdown in whole seconds (the pour-over analogue of
    // aeropress steep time). waterTemp is whole degrees Celsius.
    brewTime: integer('brew_time'),
    waterTemp: integer('water_temp'),
  },
  (table) => [
    ...ownedBy('pourover_brews', table),
    index('pourover_brews_user_idx').on(table.userId),
    index('pourover_brews_user_coffee_idx').on(table.userId, table.coffeeId),
  ],
)

// French Press brew method (e.g. Standard), same system-defaults + user lookup
// as aeropressMethods/pouroverMethods.
export const frenchpressMethods = pgTable(
  'frenchpress_methods',
  { ...lookupColumns },
  (t) => [lookupNameKey(t)],
)

export const frenchpressBrews = pgTable(
  'frenchpress_brews',
  {
    ...brewBase,
    methodId: uuid('method_id')
      .references(() => frenchpressMethods.id)
      .notNull(),
    dose: numeric(),
    water: numeric(),
    // Immersion brew: steepTime is whole seconds, waterTemp whole degrees C.
    steepTime: integer('steep_time'),
    waterTemp: integer('water_temp'),
  },
  (table) => [
    ...ownedBy('frenchpress_brews', table),
    index('frenchpress_brews_user_idx').on(table.userId),
    index('frenchpress_brews_user_coffee_idx').on(table.userId, table.coffeeId),
  ],
)

// Where a cold brew steeps. Room temperature (counter) vs. refrigerated
// (fridge) is the real extraction choice for cold brew, in place of a hot
// method's water temperature. A fixed, non-user-extensible set, so it is a
// Postgres enum rather than a lookup table.
export const brewEnvironmentEnum = pgEnum('brew_environment', [
  'Counter',
  'Fridge',
])

// Cold Brew brew method. Unlike every other method, Cold Brew has no method
// lookup and no methodId — it has one real technique (immersion), so a variant
// lookup would be ceremony (see docs/adr/0001-cold-brew-is-methodless.md).
export const coldBrewBrews = pgTable(
  'cold_brew_brews',
  {
    ...brewBase,
    dose: numeric(),
    water: numeric(),
    // Immersion cold brew steeps for hours, so steepTime is whole MINUTES
    // (e.g. 1080 = 18h) — unlike the other immersion methods' seconds, for
    // which hour-scale steeps would be impractical. brewEnvironment is optional.
    steepTime: integer('steep_time'),
    brewEnvironment: brewEnvironmentEnum('brew_environment'),
  },
  (table) => [
    ...ownedBy('cold_brew_brews', table),
    index('cold_brew_brews_user_idx').on(table.userId),
    index('cold_brew_brews_user_coffee_idx').on(table.userId, table.coffeeId),
  ],
)

// The five Brewing Methods. Distinct from Method Variants (aeropress_methods
// etc.): this is the method a Brew belongs to, used to key Dialed-in membership
// with Coffee and Brewing Device.
export const brewingMethodEnum = pgEnum('brewing_method', [
  'espresso',
  'aeropress',
  'pourover',
  'frenchpress',
  'coldBrew',
])

// One Dialed-in Brew per (user × Coffee × Brewing Method × Brewing Device).
// Unique on brew_id so a brew occupies at most one triple. brew_id points at
// the method's brew table; a delete trigger on each brew table removes only
// that brew's membership.
export const dialedInBrews = pgTable(
  'dialed_in_brews',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text('user_id')
      .references(() => user.id, { onDelete: 'cascade' })
      .notNull(),
    coffeeId: uuid('coffee_id').notNull(),
    brewingMethod: brewingMethodEnum('brewing_method').notNull(),
    brewingDeviceId: uuid('brewing_device_id').notNull(),
    brewId: uuid('brew_id').notNull(),
    ...timestamps,
  },
  (table) => [
    ...ownedBy('dialed_in_brews', table),
    uniqueIndex('dialed_in_brews_brew_idx').on(table.brewId),
    index('dialed_in_brews_user_idx').on(table.userId),
    uniqueIndex('dialed_in_brews_triple_idx').on(
      table.userId,
      table.coffeeId,
      table.brewingMethod,
      table.brewingDeviceId,
    ),
  ],
)

export const planIdEnum = pgEnum('plan_id', ['free', 'pro', 'proPlus'])

export const planGrants = pgTable(
  'plan_grants',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text('user_id')
      .references(() => user.id, { onDelete: 'cascade' })
      .notNull(),
    planId: planIdEnum('plan_id').notNull(),
    reason: text().notNull(),
    // Timezone-aware, unlike the DB-written timestamps above: this one is
    // written by the app and compared against now(), so a naive column would
    // read a UTC value back as local wall time and expire on the wrong day.
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index('plan_grants_user_idx').on(table.userId)],
)

export const storeEnum = pgEnum('store', ['appStore', 'playStore'])

export const storeSubscriptions = pgTable(
  'store_subscriptions',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text('user_id')
      .references(() => user.id, { onDelete: 'cascade' })
      .notNull(),
    store: storeEnum().notNull(),
    productId: text('product_id').notNull(),
    planId: planIdEnum('plan_id').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    willRenew: boolean('will_renew').notNull(),
    ...timestamps,
  },
  (table) => [index('store_subscriptions_user_idx').on(table.userId)],
)

export const planInterests = pgTable(
  'plan_interests',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text('user_id')
      .references(() => user.id, { onDelete: 'cascade' })
      .notNull(),
    planId: planIdEnum('plan_id').notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('plan_interests_user_plan_idx').on(table.userId, table.planId),
  ],
)

// The user row is already gone. Kept so a PostHog outage can be retried on
// the next purge without bringing the account back.
export const pendingPersonErasure = pgTable('pending_person_erasure', {
  accountId: text('account_id').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
})

// Relations

export const relations = defineRelations(
  { user, session, account, countries, regions, farms, roasters, roastLevels, coffeeProcesses, varieties, greenCoffees, coffees, coffeesVarieties, coffeeOrigins, greenCoffeesVarieties, grinders, brewingDeviceTypes, brewingDevices, espressoShots, espressoShotIdempotencyKeys, aeropressMethods, aeropressBrews, pouroverMethods, pouroverBrews, frenchpressMethods, frenchpressBrews, coldBrewBrews, dialedInBrews, planGrants, planInterests, subscription },
  (r) => ({
    user: {
      sessions: r.many.session(),
      accounts: r.many.account(),
      greenCoffees: r.many.greenCoffees(),
      coffees: r.many.coffees(),
      countries: r.many.countries(),
      regions: r.many.regions(),
      farms: r.many.farms(),
      roasters: r.many.roasters(),
      roastLevels: r.many.roastLevels(),
      coffeeProcesses: r.many.coffeeProcesses(),
      varieties: r.many.varieties(),
      grinders: r.many.grinders(),
      brewingDeviceTypes: r.many.brewingDeviceTypes(),
      brewingDevices: r.many.brewingDevices(),
      espressoShots: r.many.espressoShots(),
      espressoShotIdempotencyKeys: r.many.espressoShotIdempotencyKeys(),
      aeropressMethods: r.many.aeropressMethods(),
      aeropressBrews: r.many.aeropressBrews(),
      pouroverMethods: r.many.pouroverMethods(),
      pouroverBrews: r.many.pouroverBrews(),
      frenchpressMethods: r.many.frenchpressMethods(),
      frenchpressBrews: r.many.frenchpressBrews(),
      coldBrewBrews: r.many.coldBrewBrews(),
      dialedInBrews: r.many.dialedInBrews(),
      planGrants: r.many.planGrants(),
      planInterests: r.many.planInterests(),
      subscriptions: r.many.subscription(),
    },
    subscription: {
      user: r.one.user({
        from: r.subscription.referenceId,
        to: r.user.id,
        optional: false,
      }),
    },
    planGrants: {
      user: r.one.user({
        from: r.planGrants.userId,
        to: r.user.id,
        optional: false,
      }),
    },
    planInterests: {
      user: r.one.user({
        from: r.planInterests.userId,
        to: r.user.id,
        optional: false,
      }),
    },
    countries: {
      user: r.one.user({ from: r.countries.userId, to: r.user.id }),
      regions: r.many.regions(),
      greenCoffees: r.many.greenCoffees(),
      coffeeOrigins: r.many.coffeeOrigins(),
    },
    regions: {
      user: r.one.user({ from: r.regions.userId, to: r.user.id }),
      country: r.one.countries({ from: r.regions.countryId, to: r.countries.id }),
      farms: r.many.farms(),
      greenCoffees: r.many.greenCoffees(),
      coffeeOrigins: r.many.coffeeOrigins(),
    },
    farms: {
      user: r.one.user({ from: r.farms.userId, to: r.user.id }),
      region: r.one.regions({ from: r.farms.regionId, to: r.regions.id }),
      greenCoffees: r.many.greenCoffees(),
    },
    roasters: {
      user: r.one.user({ from: r.roasters.userId, to: r.user.id }),
      coffees: r.many.coffees(),
    },
    roastLevels: {
      user: r.one.user({ from: r.roastLevels.userId, to: r.user.id }),
      coffees: r.many.coffees(),
    },
    coffeeProcesses: {
      user: r.one.user({ from: r.coffeeProcesses.userId, to: r.user.id }),
      greenCoffees: r.many.greenCoffees(),
      coffeeOrigins: r.many.coffeeOrigins(),
    },
    varieties: {
      user: r.one.user({ from: r.varieties.userId, to: r.user.id }),
      coffeesVarieties: r.many.coffeesVarieties(),
      greenCoffeesVarieties: r.many.greenCoffeesVarieties(),
    },
    greenCoffees: {
      user: r.one.user({ from: r.greenCoffees.userId, to: r.user.id }),
      country: r.one.countries({ from: r.greenCoffees.countryId, to: r.countries.id }),
      region: r.one.regions({ from: r.greenCoffees.regionId, to: r.regions.id }),
      farm: r.one.farms({ from: r.greenCoffees.farmId, to: r.farms.id }),
      process: r.one.coffeeProcesses({ from: r.greenCoffees.processId, to: r.coffeeProcesses.id }),
      greenCoffeesVarieties: r.many.greenCoffeesVarieties(),
    },
    coffees: {
      user: r.one.user({ from: r.coffees.userId, to: r.user.id }),
      roaster: r.one.roasters({ from: r.coffees.roasterId, to: r.roasters.id }),
      roastLevel: r.one.roastLevels({ from: r.coffees.roastLevelId, to: r.roastLevels.id }),
      origins: r.many.coffeeOrigins(),
      coffeesVarieties: r.many.coffeesVarieties(),
      espressoShots: r.many.espressoShots(),
      aeropressBrews: r.many.aeropressBrews(),
      pouroverBrews: r.many.pouroverBrews(),
      frenchpressBrews: r.many.frenchpressBrews(),
      coldBrewBrews: r.many.coldBrewBrews(),
      dialedInBrews: r.many.dialedInBrews(),
    },
    coffeeOrigins: {
      coffee: r.one.coffees({
        from: r.coffeeOrigins.coffeeId,
        to: r.coffees.id,
        optional: false,
      }),
      country: r.one.countries({
        from: r.coffeeOrigins.countryId,
        to: r.countries.id,
        optional: false,
      }),
      region: r.one.regions({
        from: r.coffeeOrigins.regionId,
        to: r.regions.id,
      }),
      process: r.one.coffeeProcesses({
        from: r.coffeeOrigins.processId,
        to: r.coffeeProcesses.id,
      }),
    },
    coffeesVarieties: {
      coffee: r.one.coffees({ from: r.coffeesVarieties.coffeeId, to: r.coffees.id }),
      variety: r.one.varieties({ from: r.coffeesVarieties.varietyId, to: r.varieties.id }),
    },
    greenCoffeesVarieties: {
      greenCoffee: r.one.greenCoffees({ from: r.greenCoffeesVarieties.greenCoffeeId, to: r.greenCoffees.id }),
      variety: r.one.varieties({ from: r.greenCoffeesVarieties.varietyId, to: r.varieties.id }),
    },
    grinders: {
      user: r.one.user({ from: r.grinders.userId, to: r.user.id, optional: false }),
      espressoShots: r.many.espressoShots(),
      aeropressBrews: r.many.aeropressBrews(),
      pouroverBrews: r.many.pouroverBrews(),
      frenchpressBrews: r.many.frenchpressBrews(),
      coldBrewBrews: r.many.coldBrewBrews(),
    },
    brewingDeviceTypes: {
      user: r.one.user({ from: r.brewingDeviceTypes.userId, to: r.user.id }),
      brewingDevices: r.many.brewingDevices(),
    },
    brewingDevices: {
      user: r.one.user({ from: r.brewingDevices.userId, to: r.user.id, optional: false }),
      type: r.one.brewingDeviceTypes({ from: r.brewingDevices.typeId, to: r.brewingDeviceTypes.id, optional: false }),
      espressoShots: r.many.espressoShots(),
      aeropressBrews: r.many.aeropressBrews(),
      pouroverBrews: r.many.pouroverBrews(),
      frenchpressBrews: r.many.frenchpressBrews(),
      coldBrewBrews: r.many.coldBrewBrews(),
      dialedInBrews: r.many.dialedInBrews(),
    },
    dialedInBrews: {
      user: r.one.user({
        from: r.dialedInBrews.userId,
        to: r.user.id,
        optional: false,
      }),
      coffee: r.one.coffees({
        from: r.dialedInBrews.coffeeId,
        to: r.coffees.id,
        optional: false,
      }),
      brewingDevice: r.one.brewingDevices({
        from: r.dialedInBrews.brewingDeviceId,
        to: r.brewingDevices.id,
        optional: false,
      }),
    },
    espressoShots: {
      user: r.one.user({ from: r.espressoShots.userId, to: r.user.id, optional: false }),
      coffee: r.one.coffees({ from: r.espressoShots.coffeeId, to: r.coffees.id, optional: false }),
      grinder: r.one.grinders({ from: r.espressoShots.grinderId, to: r.grinders.id, optional: false }),
      brewingDevice: r.one.brewingDevices({ from: r.espressoShots.brewingDeviceId, to: r.brewingDevices.id, optional: false }),
    },
    espressoShotIdempotencyKeys: {
      user: r.one.user({
        from: r.espressoShotIdempotencyKeys.userId,
        to: r.user.id,
        optional: false,
      }),
      shot: r.one.espressoShots({
        from: r.espressoShotIdempotencyKeys.shotId,
        to: r.espressoShots.id,
      }),
    },
    aeropressMethods: {
      user: r.one.user({ from: r.aeropressMethods.userId, to: r.user.id }),
      aeropressBrews: r.many.aeropressBrews(),
    },
    aeropressBrews: {
      user: r.one.user({ from: r.aeropressBrews.userId, to: r.user.id, optional: false }),
      coffee: r.one.coffees({ from: r.aeropressBrews.coffeeId, to: r.coffees.id, optional: false }),
      grinder: r.one.grinders({ from: r.aeropressBrews.grinderId, to: r.grinders.id, optional: false }),
      brewingDevice: r.one.brewingDevices({ from: r.aeropressBrews.brewingDeviceId, to: r.brewingDevices.id, optional: false }),
      method: r.one.aeropressMethods({ from: r.aeropressBrews.methodId, to: r.aeropressMethods.id, optional: false }),
    },
    pouroverMethods: {
      user: r.one.user({ from: r.pouroverMethods.userId, to: r.user.id }),
      pouroverBrews: r.many.pouroverBrews(),
    },
    pouroverBrews: {
      user: r.one.user({ from: r.pouroverBrews.userId, to: r.user.id, optional: false }),
      coffee: r.one.coffees({ from: r.pouroverBrews.coffeeId, to: r.coffees.id, optional: false }),
      grinder: r.one.grinders({ from: r.pouroverBrews.grinderId, to: r.grinders.id, optional: false }),
      brewingDevice: r.one.brewingDevices({ from: r.pouroverBrews.brewingDeviceId, to: r.brewingDevices.id, optional: false }),
      method: r.one.pouroverMethods({ from: r.pouroverBrews.methodId, to: r.pouroverMethods.id, optional: false }),
    },
    frenchpressMethods: {
      user: r.one.user({ from: r.frenchpressMethods.userId, to: r.user.id }),
      frenchpressBrews: r.many.frenchpressBrews(),
    },
    frenchpressBrews: {
      user: r.one.user({ from: r.frenchpressBrews.userId, to: r.user.id, optional: false }),
      coffee: r.one.coffees({ from: r.frenchpressBrews.coffeeId, to: r.coffees.id, optional: false }),
      grinder: r.one.grinders({ from: r.frenchpressBrews.grinderId, to: r.grinders.id, optional: false }),
      brewingDevice: r.one.brewingDevices({ from: r.frenchpressBrews.brewingDeviceId, to: r.brewingDevices.id, optional: false }),
      method: r.one.frenchpressMethods({ from: r.frenchpressBrews.methodId, to: r.frenchpressMethods.id, optional: false }),
    },
    coldBrewBrews: {
      user: r.one.user({ from: r.coldBrewBrews.userId, to: r.user.id, optional: false }),
      coffee: r.one.coffees({ from: r.coldBrewBrews.coffeeId, to: r.coffees.id, optional: false }),
      grinder: r.one.grinders({ from: r.coldBrewBrews.grinderId, to: r.grinders.id, optional: false }),
      brewingDevice: r.one.brewingDevices({ from: r.coldBrewBrews.brewingDeviceId, to: r.brewingDevices.id, optional: false }),
    },
    session: {
      user: r.one.user({ from: r.session.userId, to: r.user.id }),
    },
    account: {
      user: r.one.user({ from: r.account.userId, to: r.user.id }),
    },
  }),
)
