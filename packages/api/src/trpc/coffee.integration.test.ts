import { beforeAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '../db'
import {
  brewingDeviceTypes,
  coffees,
  coldBrewBrews,
  countries,
  espressoShots,
  roastLevels,
} from '../db/schema'
import { ESPRESSO_DEVICE_TYPE } from '../lib/espresso'
import {
  UNKNOWN_UUID,
  callerFor,
  createCoffeeFor,
  grantPlan,
  seedUsers,
  uniqFor,
  writeLegacy,
} from '../../test/trpc'

const USER_A = 'coffee-user-a'
const USER_B = 'coffee-user-b'
// Their own libraries, so the Shelf counts only what these tests create.
const SHELF_FREE = 'coffee-shelf-free'
const SHELF_PRO = 'coffee-shelf-pro'
const asA = callerFor(USER_A)
const asB = callerFor(USER_B)
const uniq = uniqFor(USER_A)
const createCoffee = createCoffeeFor(asA, uniq)

// An espresso device + grinder are needed to mark a Dialed-in shot so
// coffee.getAll can derive isDialedIn. Device types are globally unique, so
// reuse an existing "Espresso" row or create one and remember to drop it.
let espressoDeviceId: string
let grinderId: string
let createdDeviceTypeId: string | null = null
let coffeeAId: string

seedUsers([USER_A, USER_B, SHELF_FREE, SHELF_PRO], async () => {
  if (createdDeviceTypeId) {
    await db
      .delete(brewingDeviceTypes)
      .where(eq(brewingDeviceTypes.id, createdDeviceTypeId))
  }
})

beforeAll(async () => {
  const existingType = await db
    .select()
    .from(brewingDeviceTypes)
    .where(eq(brewingDeviceTypes.name, ESPRESSO_DEVICE_TYPE))
  if (!existingType[0]) {
    const [row] = await db
      .insert(brewingDeviceTypes)
      .values({ name: ESPRESSO_DEVICE_TYPE })
      .returning()
    createdDeviceTypeId = row.id
  }
  const typeId = existingType[0]?.id ?? createdDeviceTypeId!

  const device = await asA.brewingDevice.create({
    name: uniq('Linea Mini'),
    brand: 'La Marzocco',
    typeId,
  })
  espressoDeviceId = device.id

  const grinder = await asA.grinder.create({
    name: uniq('Niche'),
    brand: 'Niche',
  })
  grinderId = grinder.id

  const coffee = await createCoffee(uniq('Owned by A'))
  coffeeAId = coffee.id
})

describe('coffee.getById', () => {
  it('returns the user’s coffee', async () => {
    const created = await createCoffee(uniq('GetById'))
    const found = await asA.coffee.getById(created.id)
    expect(found.id).toBe(created.id)
    expect(found.userId).toBe(USER_A)
    expect(found.origins).toEqual([])
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(asA.coffee.getById(UNKNOWN_UUID)).rejects.toThrow(/not found/i)
  })

  it('does not return another user’s coffee', async () => {
    await expect(asB.coffee.getById(coffeeAId)).rejects.toThrow(/not found/i)
  })
})

describe('coffee.create', () => {
  it('stores a different process on each origin of a blend', async () => {
    const brazil = await asA.country.create({ name: uniq('Brazil') })
    const guatemala = await asA.country.create({ name: uniq('Guatemala') })
    const natural = await asA.coffeeProcess.create({ name: uniq('Natural') })
    const washed = await asA.coffeeProcess.create({ name: uniq('Washed') })
    const created = await createCoffee(uniq('House Blend'), {
      origins: [
        { countryId: brazil.id, processId: natural.id },
        { countryId: guatemala.id, processId: washed.id },
      ],
    })
    const found = await asA.coffee.getById(created.id)
    expect(found).not.toHaveProperty('processId')
    const byCountry = new Map(
      found.origins.map((origin) => [origin.countryId, origin.processId]),
    )
    expect(byCountry.get(brazil.id)).toBe(natural.id)
    expect(byCountry.get(guatemala.id)).toBe(washed.id)
    expect(found.origins.map((origin) => origin.process?.name).sort()).toEqual(
      [natural.name, washed.name].sort(),
    )
  })

  it('rejects another user’s private process', async () => {
    const country = await asA.country.create({ name: uniq('Brazil') })
    const hidden = await asB.coffeeProcess.create({ name: uniq('Secret') })
    await expect(
      createCoffee(uniq('Stolen process'), {
        origins: [{ countryId: country.id, processId: hidden.id }],
      }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Process not found',
    })
  })

  it('rejects another user’s private roaster', async () => {
    const hidden = await asB.roaster.create({ name: uniq('Secret roaster') })
    await expect(
      createCoffee(uniq('Stolen roaster'), { roasterId: hidden.id }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Roaster not found',
    })
  })

  it('rejects another user’s private roast level', async () => {
    const hidden = await asB.roastLevel.create({ name: uniq('Secret level') })
    await expect(
      createCoffee(uniq('Stolen level'), { roastLevelId: hidden.id }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Roast level not found',
    })
  })

  it('lists a legacy coffee without another user’s private roaster or level', async () => {
    const coffee = await createCoffee(uniq('Legacy lookups'))
    const [roaster, level] = await Promise.all([
      asB.roaster.create({ name: uniq('Secret roaster') }),
      asB.roastLevel.create({ name: uniq('Secret level') }),
    ])
    // Only a row written before the coffee router checked lookups can do this.
    await writeLegacy((tx) =>
      tx
        .update(coffees)
        .set({ roasterId: roaster.id, roastLevelId: level.id })
        .where(eq(coffees.id, coffee.id)),
    )

    // A shared (userId null) level does not cascade with the test users.
    const [shared] = await db
      .insert(roastLevels)
      .values({ name: uniq('Shared level') })
      .returning()
    let ownId: string | undefined
    try {
      const own = await createCoffee(uniq('Own lookups'), {
        roastLevelId: shared.id,
      })
      ownId = own.id

      const all = await asA.coffee.getAll()
      const listed = all.find((c) => c.id === coffee.id)
      expect(listed).toBeDefined()
      expect(listed?.roaster).toBeNull()
      expect(listed?.roastLevel).toBeNull()
      // The user's own roaster and a shared level still come through.
      const visible = all.find((c) => c.id === own.id)
      expect(visible?.roaster).toEqual(
        expect.objectContaining({ id: own.roasterId }),
      )
      expect(visible?.roastLevel).toEqual(
        expect.objectContaining({ id: shared.id }),
      )
    } finally {
      // Only this test's Coffee: another session's may use the shared level,
      // and then the level stays rather than take that Coffee with it.
      if (ownId) await db.delete(coffees).where(eq(coffees.id, ownId))
      await db
        .delete(roastLevels)
        .where(eq(roastLevels.id, shared.id))
        .catch(() => {})
    }
  })

  it('stores multiple origin countries on a blend, one region each', async () => {
    const ethiopia = await asA.country.create({ name: uniq('Ethiopia') })
    const colombia = await asA.country.create({ name: uniq('Colombia') })
    const guji = await asA.region.create({
      name: uniq('Guji'),
      countryId: ethiopia.id,
    })
    const huila = await asA.region.create({
      name: uniq('Huila'),
      countryId: colombia.id,
    })
    const created = await createCoffee(uniq('House Blend'), {
      origins: [
        { countryId: ethiopia.id, regionId: guji.id },
        { countryId: colombia.id, regionId: huila.id },
      ],
    })
    const found = await asA.coffee.getById(created.id)
    expect(found.origins).toHaveLength(2)
    const byCountry = new Map(
      found.origins.map((origin) => [origin.countryId, origin.regionId]),
    )
    expect(byCountry.get(ethiopia.id)).toBe(guji.id)
    expect(byCountry.get(colombia.id)).toBe(huila.id)
  })

  it('stores a single origin country on a coffee that is not a blend', async () => {
    const country = await asA.country.create({ name: uniq('Ethiopia') })
    const created = await createCoffee(uniq('Ethiopia Guji'), {
      origins: [{ countryId: country.id }],
    })
    const found = await asA.coffee.getById(created.id)
    expect(found.origins).toEqual([
      expect.objectContaining({ countryId: country.id, regionId: null }),
    ])
  })

  it('rejects listing the same country twice', async () => {
    const country = await asA.country.create({ name: uniq('Ethiopia') })
    await expect(
      createCoffee(uniq('Twice'), {
        origins: [{ countryId: country.id }, { countryId: country.id }],
      }),
    ).rejects.toThrow(/country only once/i)
  })

  it('creates a coffee with no origin countries', async () => {
    const created = await createCoffee(uniq('Ethiopia Guji'))
    const found = await asA.coffee.getById(created.id)
    expect(found.origins).toEqual([])
  })

  it('rejects another user’s private country', async () => {
    const hidden = await asB.country.create({ name: uniq('Hidden Land') })
    await expect(
      createCoffee(uniq('Stolen origin'), {
        origins: [{ countryId: hidden.id }],
      }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Country not found',
    })
  })

  it('rejects another user’s private region', async () => {
    const country = await asA.country.create({ name: uniq('Ethiopia') })
    const otherCountry = await asB.country.create({ name: uniq('Colombia') })
    const hiddenRegion = await asB.region.create({
      name: uniq('Secret'),
      countryId: otherCountry.id,
    })
    await expect(
      createCoffee(uniq('Stolen region'), {
        origins: [{ countryId: country.id, regionId: hiddenRegion.id }],
      }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Region not found',
    })
  })

  it('rejects a region that belongs to a different country', async () => {
    const ethiopia = await asA.country.create({ name: uniq('Ethiopia') })
    const colombia = await asA.country.create({ name: uniq('Colombia') })
    const huila = await asA.region.create({
      name: uniq('Huila'),
      countryId: colombia.id,
    })
    await expect(
      createCoffee(uniq('Mismatched region'), {
        origins: [{ countryId: ethiopia.id, regionId: huila.id }],
      }),
    ).rejects.toThrow(/belong to its origin country/i)
  })

  it('reports another user’s private country before a region mismatch', async () => {
    const hidden = await asB.country.create({ name: uniq('Hidden') })
    const colombia = await asA.country.create({ name: uniq('Colombia') })
    const huila = await asA.region.create({
      name: uniq('Huila'),
      countryId: colombia.id,
    })
    await expect(
      createCoffee(uniq('Hidden with region'), {
        origins: [{ countryId: hidden.id, regionId: huila.id }],
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Country not found' })
  })

  it('accepts a shared country', async () => {
    const [shared] = await db
      .insert(countries)
      .values({ name: uniq('Shared Land') })
      .returning()
    let createdId: string | undefined
    try {
      const created = await createCoffee(uniq('Shared origin'), {
        origins: [{ countryId: shared.id }],
      })
      createdId = created.id
      const found = await asA.coffee.getById(created.id)
      expect(found.origins).toEqual([
        expect.objectContaining({ countryId: shared.id, regionId: null }),
      ])
    } finally {
      if (createdId) await asA.coffee.delete(createdId)
      await db.delete(countries).where(eq(countries.id, shared.id))
    }
  })

  it('rejects a second coffee with the same roaster and name', async () => {
    const name = uniq('House Blend')
    const first = await createCoffee(name)
    await expect(
      asA.coffee.create({
        name,
        roasterId: first.roasterId!,
        roastLevelId: first.roastLevelId!,
      }),
    ).rejects.toThrow(/already exists/i)
  })

  it('allows the same name from a different roaster', async () => {
    const name = uniq('House Blend')
    const first = await createCoffee(name)
    const otherRoaster = await asA.roaster.create({ name: uniq('Other') })
    const second = await asA.coffee.create({
      name,
      roasterId: otherRoaster.id,
      roastLevelId: first.roastLevelId!,
    })
    expect(second.id).not.toBe(first.id)
    expect(second.name).toBe(name)
  })

  it('returns CONFLICT when two creates race on the same roaster and name', async () => {
    const seed = await createCoffee(uniq('Race seed'))
    const name = uniq('Raced Blend')
    const payload = {
      name,
      roasterId: seed.roasterId!,
      roastLevelId: seed.roastLevelId!,
    }
    const results = await Promise.allSettled([
      asA.coffee.create(payload),
      asA.coffee.create(payload),
    ])
    const fulfilled = results.filter((r) => r.status === 'fulfilled')
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    )
    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
    expect(rejected[0].reason).toMatchObject({
      code: 'CONFLICT',
      message: expect.stringMatching(/already exists/i),
    })
  })
})

describe('coffee.update', () => {
  it('refuses an edit that leaves saved notes over the limit in place', async () => {
    const created = await createCoffee(uniq('Long notes'))
    await db
      .update(coffees)
      .set({ notes: 'x'.repeat(2001) })
      .where(eq(coffees.id, created.id))
    const { roasterId, roastLevelId } = created
    if (!roasterId || !roastLevelId) {
      throw new Error('coffee has no roaster or roast level')
    }
    const edit = { id: created.id, name: created.name, roasterId, roastLevelId }

    await expect(asA.coffee.update(edit)).rejects.toThrow(
      'Use 2,000 characters or fewer',
    )
    expect((await asA.coffee.update({ ...edit, notes: null })).notes).toBeNull()
  })

  it('updates fields and never moves updatedAt before createdAt', async () => {
    const created = await createCoffee(uniq('Before'))
    // On creation updatedAt defaults to the creation time.
    expect(new Date(created.updatedAt).getTime()).toBe(
      new Date(created.createdAt).getTime(),
    )

    const newName = uniq('After')
    const updated = await asA.coffee.update({
      id: created.id,
      name: newName,
      roasterId: created.roasterId!,
      roastLevelId: created.roastLevelId!,
    })
    expect(updated.name).toBe(newName)
    // A JS Date truncates to milliseconds, which a fast update shares with createdAt.
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(updated.createdAt).getTime(),
    )
  })

  it('rejects moving a coffee onto another user’s private roaster', async () => {
    const created = await createCoffee(uniq('Moved roaster'))
    const hidden = await asB.roaster.create({ name: uniq('Secret target') })
    await expect(
      asA.coffee.update({
        id: created.id,
        name: created.name,
        roasterId: hidden.id,
        roastLevelId: created.roastLevelId!,
      }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Roaster not found',
    })
  })

  it('keeps stored origins when origins are omitted', async () => {
    const ethiopia = await asA.country.create({ name: uniq('Ethiopia') })
    const colombia = await asA.country.create({ name: uniq('Colombia') })
    const created = await createCoffee(uniq('Stay Origins'), {
      origins: [{ countryId: ethiopia.id }, { countryId: colombia.id }],
    })

    await asA.coffee.update({
      id: created.id,
      name: uniq('Renamed Origins'),
      roasterId: created.roasterId!,
      roastLevelId: created.roastLevelId!,
    })
    const found = await asA.coffee.getById(created.id)
    expect(found.origins.map((origin) => origin.countryId).sort()).toEqual(
      [ethiopia.id, colombia.id].sort(),
    )
  })

  it('replaces origins when they are provided', async () => {
    const ethiopia = await asA.country.create({ name: uniq('Ethiopia') })
    const colombia = await asA.country.create({ name: uniq('Colombia') })
    const created = await createCoffee(uniq('Swap Origins'), {
      origins: [{ countryId: ethiopia.id }],
    })

    await asA.coffee.update({
      id: created.id,
      name: created.name,
      roasterId: created.roasterId!,
      roastLevelId: created.roastLevelId!,
      origins: [{ countryId: colombia.id }],
    })
    const found = await asA.coffee.getById(created.id)
    expect(found.origins).toEqual([
      expect.objectContaining({
        countryId: colombia.id,
        regionId: null,
        processId: null,
      }),
    ])
  })

  it('replaces origin processes when origins are provided', async () => {
    const brazil = await asA.country.create({ name: uniq('Brazil') })
    const guatemala = await asA.country.create({ name: uniq('Guatemala') })
    const natural = await asA.coffeeProcess.create({ name: uniq('Natural') })
    const washed = await asA.coffeeProcess.create({ name: uniq('Washed') })
    const created = await createCoffee(uniq('Swap Processes'), {
      origins: [{ countryId: brazil.id, processId: natural.id }],
    })

    await asA.coffee.update({
      id: created.id,
      name: created.name,
      roasterId: created.roasterId!,
      roastLevelId: created.roastLevelId!,
      origins: [
        { countryId: brazil.id, processId: washed.id },
        { countryId: guatemala.id, processId: natural.id },
      ],
    })
    const found = await asA.coffee.getById(created.id)
    const byCountry = new Map(
      found.origins.map((origin) => [origin.countryId, origin.processId]),
    )
    expect(byCountry.get(brazil.id)).toBe(washed.id)
    expect(byCountry.get(guatemala.id)).toBe(natural.id)
  })

  it('rejects renaming onto another coffee of the same roaster', async () => {
    const taken = await createCoffee(uniq('Taken'))
    const other = await createCoffee(uniq('Other'))
    await expect(
      asA.coffee.update({
        id: other.id,
        name: taken.name,
        roasterId: taken.roasterId!,
        roastLevelId: other.roastLevelId!,
      }),
    ).rejects.toThrow(/already exists/i)
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(
      asA.coffee.update({
        id: UNKNOWN_UUID,
        name: uniq('Nope'),
        roasterId: UNKNOWN_UUID,
        roastLevelId: UNKNOWN_UUID,
      }),
    ).rejects.toThrow(/not found/i)
  })

  it('will not update another user’s coffee', async () => {
    await expect(
      asB.coffee.update({
        id: coffeeAId,
        name: uniq('Hijack'),
        roasterId: UNKNOWN_UUID,
        roastLevelId: UNKNOWN_UUID,
      }),
    ).rejects.toThrow(/not found/i)
  })
})

describe('coffee.delete', () => {
  it('deletes the user’s coffee', async () => {
    const created = await createCoffee(uniq('ToDelete'))
    const deleted = await asA.coffee.delete(created.id)
    expect(deleted.id).toBe(created.id)
    await expect(asA.coffee.getById(created.id)).rejects.toThrow(/not found/i)
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(asA.coffee.delete(UNKNOWN_UUID)).rejects.toThrow(/not found/i)
  })

  it('will not delete another user’s coffee', async () => {
    await expect(asB.coffee.delete(coffeeAId)).rejects.toThrow(/not found/i)
    // The owner can still retrieve it afterward.
    expect((await asA.coffee.getById(coffeeAId)).id).toBe(coffeeAId)
  })
})

// The grinder and device are shared with other tests' shots, so their counts are
// checked as a change across this test's inserts.
describe('brewCount for coffee, grinder and brewing device', () => {
  it('counts the caller’s brews across methods, and never another user’s', async () => {
    const coffee = await createCoffee(uniq('Counted'))
    const counts = () =>
      Promise.all([
        asA.coffee.brewCount(coffee.id),
        asA.grinder.brewCount(grinderId),
        asA.brewingDevice.brewCount(espressoDeviceId),
      ])
    const [coffeeBefore, grinderBefore, deviceBefore] = await counts()
    expect(coffeeBefore).toBe(0)

    const gear = {
      coffeeId: coffee.id,
      grinderId,
      brewingDeviceId: espressoDeviceId,
    }
    await writeLegacy((tx) =>
      tx.insert(espressoShots).values([
        { ...gear, userId: USER_A },
        { ...gear, userId: USER_A },
        // Another user's row on A's gear: deleting A's coffee cascades to it, but
        // A must never learn it exists.
        { ...gear, userId: USER_B },
      ]),
    )
    await db.insert(coldBrewBrews).values({ ...gear, userId: USER_A })

    expect(await counts()).toEqual([3, grinderBefore + 3, deviceBefore + 3])
    // B can't delete A's coffee or gear, so nothing of B's would go with them,
    // even though B's own brew points at them.
    expect(
      await Promise.all([
        asB.coffee.brewCount(coffee.id),
        asB.grinder.brewCount(grinderId),
        asB.brewingDevice.brewCount(espressoDeviceId),
      ]),
    ).toEqual([0, 0, 0])
  })

  it('is zero for an id the caller does not own', async () => {
    expect(await asB.coffee.brewCount(coffeeAId)).toBe(0)
    expect(await asA.grinder.brewCount(UNKNOWN_UUID)).toBe(0)
    expect(await asA.brewingDevice.brewCount(UNKNOWN_UUID)).toBe(0)
  })
})

describe('coffee.getAll', () => {
  it('orders coffees by updatedAt, most recently updated first', async () => {
    const first = await createCoffee(uniq('Order First'))
    const second = await createCoffee(uniq('Order Second'))
    // Touch `first` so it becomes the most recently updated of the pair.
    await asA.coffee.update({
      id: first.id,
      name: uniq('Order First Updated'),
      roasterId: first.roasterId!,
      roastLevelId: first.roastLevelId!,
    })

    const all = await asA.coffee.getAll()
    const firstIdx = all.findIndex((c) => c.id === first.id)
    const secondIdx = all.findIndex((c) => c.id === second.id)
    expect(firstIdx).toBeGreaterThanOrEqual(0)
    expect(secondIdx).toBeGreaterThanOrEqual(0)
    expect(firstIdx).toBeLessThan(secondIdx)

    // The whole list is non-increasing by updatedAt.
    const times = all.map((c) => new Date(c.updatedAt).getTime())
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })

  it('scopes results to the requesting user', async () => {
    const all = await asB.coffee.getAll()
    expect(all.every((c) => c.userId === USER_B)).toBe(true)
    expect(all.some((c) => c.id === coffeeAId)).toBe(false)
  })

  it('returns nested origin countries and regions on the list', async () => {
    const ethiopia = await asA.country.create({ name: uniq('Ethiopia') })
    const guji = await asA.region.create({
      name: uniq('Guji'),
      countryId: ethiopia.id,
    })
    const created = await createCoffee(uniq('Listed origin'), {
      origins: [{ countryId: ethiopia.id, regionId: guji.id }],
    })

    const row = (await asA.coffee.getAll()).find(
      (coffee) => coffee.id === created.id,
    )
    expect(row?.origins).toEqual([
      expect.objectContaining({
        countryId: ethiopia.id,
        regionId: guji.id,
        country: expect.objectContaining({ name: ethiopia.name }),
        region: expect.objectContaining({ name: guji.name }),
      }),
    ])
  })

  it('returns each origin process on a blend in the list', async () => {
    const brazil = await asA.country.create({ name: uniq('Brazil') })
    const guatemala = await asA.country.create({ name: uniq('Guatemala') })
    const natural = await asA.coffeeProcess.create({ name: uniq('Natural') })
    const washed = await asA.coffeeProcess.create({ name: uniq('Washed') })
    const created = await createCoffee(uniq('Listed processes'), {
      origins: [
        { countryId: brazil.id, processId: natural.id },
        { countryId: guatemala.id, processId: washed.id },
      ],
    })

    const row = (await asA.coffee.getAll()).find(
      (coffee) => coffee.id === created.id,
    )
    expect(row).not.toHaveProperty('process')
    const byCountry = new Map(
      (row?.origins ?? []).map((origin) => [
        origin.countryId,
        origin.process?.name,
      ]),
    )
    expect(byCountry.get(brazil.id)).toBe(natural.name)
    expect(byCountry.get(guatemala.id)).toBe(washed.name)
  })
})

describe('coffee.getRecent', () => {
  it('paginates the user’s coffees', async () => {
    for (let i = 0; i < 3; i++) {
      await createCoffee(uniq(`Recent ${i}`))
    }
    const page1 = await asA.coffee.getRecent({ limit: 2, offset: 0 })
    expect(page1.items.length).toBe(2)
    expect(page1.total).toBeGreaterThanOrEqual(3)

    const page2 = await asA.coffee.getRecent({ limit: 2, offset: 2 })
    expect(page2.items.length).toBeGreaterThanOrEqual(1)
  })
})

describe('coffee.getAll dialed-in', () => {
  it('is true when the coffee has a Dialed-in Brew, and false after unmarking', async () => {
    const coffee = await createCoffee(uniq('Dial-in'))
    const shot = await asA.espressoShot.create({
      coffeeId: coffee.id,
      grinderId,
      brewingDeviceId: espressoDeviceId,
      dose: '18',
      yield: '36',
      time: 30,
      grindSetting: '1.5',
      idempotencyKey: crypto.randomUUID(),
    })

    await asA.dialedInBrew.set({
      brewingMethod: 'espresso',
      brewingDeviceId: espressoDeviceId,
      brewId: shot.id,
    })
    const afterSet = await asA.coffee.getAll()
    expect(afterSet.find((c) => c.id === coffee.id)?.isDialedIn).toBe(true)

    await asA.dialedInBrew.unset({ brewId: shot.id })
    const afterClear = await asA.coffee.getAll()
    expect(afterClear.find((c) => c.id === coffee.id)?.isDialedIn).toBe(false)
  })
})

describe('coffee.shelf', () => {
  it('names the Coffees on a Free Shelf and how many the library holds', async () => {
    const asFree = callerFor(SHELF_FREE)
    const create = createCoffeeFor(asFree, uniqFor(SHELF_FREE))
    const made = []
    for (let i = 0; i < 6; i++) made.push(await create(`Shelf ${i}`))

    const shelf = await asFree.coffee.shelf()

    // None brewed yet, so the oldest-created is the one off the Shelf.
    expect(shelf).toEqual({
      size: 5,
      total: 6,
      coffeeIds: expect.arrayContaining(made.slice(1).map((c) => c.id)),
    })
    expect(shelf?.coffeeIds).toHaveLength(5)
  })

  it('is null on a Plan that holds the whole library', async () => {
    const asPro = callerFor(SHELF_PRO)
    await createCoffeeFor(asPro, uniqFor(SHELF_PRO))('Pro Shelf')
    await grantPlan(SHELF_PRO, 'pro')

    expect(await asPro.coffee.shelf()).toBeNull()
  })
})
