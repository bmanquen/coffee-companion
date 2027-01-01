import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { AEROPRESS_DEVICE_TYPE } from '../lib/aeropress'
import { E2E_USER_DELETE, E2E_USER_FREE, E2E_USER_WITH_DATA } from '../lib/e2e-auth'
import {
  E2E_ETHIOPIA_GUJI_ID,
  E2E_LIBRARY,
  FREE_GEAR,
  OFF_SHELF_DIALED_IN_COFFEE,
} from './e2e-library'
import {
  aeropressBrews,
  aeropressMethods,
  brewingDeviceTypes,
  brewingDevices,
  coffeeOrigins,
  coffeeProcesses,
  coffees,
  countries,
  dialedInBrews,
  espressoShots,
  grinders,
  planGrants,
  regions,
  roastLevels,
  roasters,
  user,
} from './schema'
import { db } from './index'

// Database clock, not `new Date()`. node-pg writes a Date as Node local wall
// into timestamp-without-time-zone (offset dropped), while defaultNow() writes
// the session TimeZone wall. Mixed writers invert recency when those walls
// disagree — the e2e "brewed now" row sorted above a shot logged a minute later.
export const daysAgo = (days: number) =>
  sql`now() - (${days}::int * interval '1 day')`

const brewDayDaysAgo = (days: number) =>
  sql`((now() at time zone 'utc') - (${days}::int * interval '1 day'))::date`

// Shared defaults (null userId); reuse or create so repeated runs don't
// collide on the per-user unique name.
async function roastLevelId(name: string) {
  const existing = await db
    .select()
    .from(roastLevels)
    .where(and(eq(roastLevels.name, name), isNull(roastLevels.userId)))
  if (existing[0]) return existing[0].id

  const [created] = await db
    .insert(roastLevels)
    .values({ name })
    .returning()
  return created.id
}

async function deviceTypeId(name: string) {
  const existing = await db
    .select()
    .from(brewingDeviceTypes)
    .where(
      and(eq(brewingDeviceTypes.name, name), isNull(brewingDeviceTypes.userId)),
    )
  if (existing[0]) return existing[0].id

  const [created] = await db
    .insert(brewingDeviceTypes)
    .values({ name })
    .returning()
  return created.id
}

async function countryIdNamed(name: string) {
  const existing = await db
    .select()
    .from(countries)
    .where(and(eq(countries.name, name), isNull(countries.userId)))
  if (existing[0]) return existing[0].id

  const [created] = await db.insert(countries).values({ name }).returning()
  return created.id
}

async function regionIdNamed(name: string, countryId: string) {
  const existing = await db
    .select()
    .from(regions)
    .where(
      and(
        eq(regions.name, name),
        eq(regions.countryId, countryId),
        isNull(regions.userId),
      ),
    )
  if (existing[0]) return existing[0].id

  const [created] = await db
    .insert(regions)
    .values({ name, countryId })
    .returning()
  return created.id
}

async function processIdNamed(name: string) {
  const existing = await db
    .select()
    .from(coffeeProcesses)
    .where(
      and(eq(coffeeProcesses.name, name), isNull(coffeeProcesses.userId)),
    )
  if (existing[0]) return existing[0].id

  const [created] = await db
    .insert(coffeeProcesses)
    .values({ name })
    .returning()
  return created.id
}

async function attachOrigin(
  coffeeId: string,
  country: string,
  region: string,
  process?: string,
) {
  const countryId = await countryIdNamed(country)
  const regionId = await regionIdNamed(region, countryId)
  await db.insert(coffeeOrigins).values({
    coffeeId,
    countryId,
    regionId,
    processId: process ? await processIdNamed(process) : null,
  })
}

// Every Coffee in E2E_LIBRARY with one Espresso Shot, brewed a day apart in the
// order listed, so the Shelf's five are the first five listed rather than
// whatever order the inserts happen to land in.
async function seedLibrary(
  userId: string,
  grinderId: string,
  brewingDeviceId: string,
) {
  for (const [index, entry] of E2E_LIBRARY.entries()) {
    const [coffee] = await db
      .insert(coffees)
      .values({ userId, name: entry.name })
      .returning()

    await attachOrigin(coffee.id, entry.country, entry.region, entry.process)

    const [shot] = await db
      .insert(espressoShots)
      .values({
        userId,
        coffeeId: coffee.id,
        grinderId,
        brewingDeviceId,
        dose: '18',
        yield: '36',
        time: 30,
        grindSetting: entry.grindSetting,
        createdAt: daysAgo(index + 1),
        brewedOn: brewDayDaysAgo(index + 1),
      })
      .returning()
    if (entry.name === OFF_SHELF_DIALED_IN_COFFEE.name) {
      await db.insert(dialedInBrews).values({
        userId,
        coffeeId: coffee.id,
        brewingMethod: 'espresso',
        brewingDeviceId,
        brewId: shot.id,
      })
    }
  }
}

// The granted identity: seeded with a little data so authenticated pages render
// real content, plus the shared library its Grant lets it read in full.
async function seedGrantedUser() {
  await db.delete(user).where(eq(user.id, E2E_USER_WITH_DATA))
  await db.insert(user).values({
    id: E2E_USER_WITH_DATA,
    name: 'E2E Tester',
    email: 'e2e@example.com',
  })

  // This user exercises equipment CRUD past what Free allows, and reads a
  // library past what the Free Shelf holds.
  await db.insert(planGrants).values({
    userId: E2E_USER_WITH_DATA,
    planId: 'pro',
    reason: 'e2e fixture',
  })

  const typeId = await deviceTypeId('Espresso')

  const [grinder] = await db
    .insert(grinders)
    .values({ userId: E2E_USER_WITH_DATA, name: 'Niche Zero', brand: 'Niche' })
    .returning()

  const [device] = await db
    .insert(brewingDevices)
    .values({
      userId: E2E_USER_WITH_DATA,
      name: 'Linea Mini',
      brand: 'La Marzocco',
      typeId,
    })
    .returning()

  await seedLibrary(E2E_USER_WITH_DATA, grinder.id, device.id)

  const [roaster] = await db
    .insert(roasters)
    .values({ userId: E2E_USER_WITH_DATA, name: 'Sey' })
    .returning()
  await db
    .update(coffees)
    .set({ roasterId: roaster.id })
    .where(
      and(
        eq(coffees.userId, E2E_USER_WITH_DATA),
        eq(coffees.name, 'Guatemala Huehuetenango'),
      ),
    )
  await roastLevelId('Medium')
  await db
    .insert(countries)
    .values([{ name: 'Ethiopia' }, { name: 'Colombia' }])
    .onConflictDoNothing()

  // Brewed now, against a library brewed days ago, so this stays the most
  // recent Shot. The other `.data` specs read it as the log's first row, so
  // anything added to the library has to stay older than this.
  const [coffee] = await db
    .insert(coffees)
    .values({
      id: E2E_ETHIOPIA_GUJI_ID,
      userId: E2E_USER_WITH_DATA,
      name: 'Ethiopia Guji',
    })
    .returning()

  await attachOrigin(coffee.id, 'Ethiopia', 'Guji', 'Washed')

  await db.insert(espressoShots).values({
    userId: E2E_USER_WITH_DATA,
    coffeeId: coffee.id,
    grinderId: grinder.id,
    brewingDeviceId: device.id,
    dose: '18',
    yield: '36',
    createdAt: daysAgo(0),
    brewedOn: brewDayDaysAgo(0),
  })

  // AeroPress method + device + a dialed-in brew, so the Brews page's AeroPress
  // tab and the dashboard's dialed-in section render real content.
  const aeropressTypeId = await deviceTypeId(AEROPRESS_DEVICE_TYPE)

  const [aeropressDevice] = await db
    .insert(brewingDevices)
    .values({
      userId: E2E_USER_WITH_DATA,
      name: 'AeroPress Go',
      brand: 'AeroPress',
      typeId: aeropressTypeId,
    })
    .returning()

  // Methods are shared defaults (null userId); reuse or create.
  const existingMethod = await db
    .select()
    .from(aeropressMethods)
    .where(
      and(
        eq(aeropressMethods.name, 'Standard'),
        isNull(aeropressMethods.userId),
      ),
    )
  const methodId =
    existingMethod[0]?.id ??
    (
      await db.insert(aeropressMethods).values({ name: 'Standard' }).returning()
    )[0].id

  const [aeropressBrew] = await db
    .insert(aeropressBrews)
    .values({
      userId: E2E_USER_WITH_DATA,
      coffeeId: coffee.id,
      grinderId: grinder.id,
      brewingDeviceId: aeropressDevice.id,
      methodId,
      dose: '15',
      water: '220',
      steepTime: 90,
      grindSetting: '18',
      roastDate: brewDayDaysAgo(9),
      notes: [
        'Bloom 30s',
        'Stir three times',
        'Steep to 1:30',
        'Press slowly',
        'Sweet, round finish',
      ].join('\n'),
    })
    .returning()
  await db.insert(dialedInBrews).values({
    userId: E2E_USER_WITH_DATA,
    coffeeId: coffee.id,
    brewingMethod: 'aeropress',
    brewingDeviceId: aeropressDevice.id,
    brewId: aeropressBrew.id,
  })
}

// The Free identity: the same library, no Grant. Its equipment stays inside
// what Free allows, so nothing it owns predates a limit.
async function seedFreeUser() {
  await db.delete(user).where(eq(user.id, E2E_USER_FREE))
  await db.insert(user).values({
    id: E2E_USER_FREE,
    name: 'E2E Free Tester',
    email: 'e2e-free@example.com',
  })

  const typeId = await deviceTypeId('Espresso')

  const [grinder] = await db
    .insert(grinders)
    .values({
      userId: E2E_USER_FREE,
      name: FREE_GEAR.grinder,
      brand: 'Comandante',
    })
    .returning()

  const [device] = await db
    .insert(brewingDevices)
    .values({
      userId: E2E_USER_FREE,
      name: FREE_GEAR.brewingDevice,
      brand: 'Flair',
      typeId,
    })
    .returning()

  await seedLibrary(E2E_USER_FREE, grinder.id, device.id)
}

const FREE_EXTRA_DEVICES = ['Bambino Plus', 'Gaggia Classic']

export async function clearFreeBrewingDevices() {
  await db
    .delete(brewingDevices)
    .where(
      and(
        eq(brewingDevices.userId, E2E_USER_FREE),
        inArray(brewingDevices.name, FREE_EXTRA_DEVICES),
      ),
    )
}

export async function fillFreeBrewingDevices() {
  await clearFreeBrewingDevices()
  const typeId = await deviceTypeId('Espresso')
  await db.insert(brewingDevices).values(
    FREE_EXTRA_DEVICES.map((name) => ({
      userId: E2E_USER_FREE,
      name,
      brand: 'Espresso',
      typeId,
    })),
  )
}

export async function resetE2eDeleteUser() {
  await db.delete(user).where(eq(user.id, E2E_USER_DELETE))
  await db.insert(user).values({
    id: E2E_USER_DELETE,
    name: 'E2E Delete Tester',
    email: 'e2e-delete@example.com',
  })
}

async function seedDeleteUser() {
  await resetE2eDeleteUser()
}

// Seeds the auth-bypass test users so authenticated pages render real content
// during e2e. Idempotent — resets each user's rows every run. Closes the
// connection pool when done (intended for one-shot test setup).
export async function seedE2eUsers() {
  await seedGrantedUser()
  await seedFreeUser()
  await seedDeleteUser()
  await db.execute(sql`SELECT * FROM lookup_fold()`)

  await db.$client.end()
}
