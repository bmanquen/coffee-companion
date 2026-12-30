import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { eq, inArray } from 'drizzle-orm'
import { db } from '../db'
import { brewDayWindow } from '../lib/calendar-date'
import { brewingDeviceTypes, coldBrewBrews } from '../db/schema'
import { COLD_BREW_DEVICE_TYPE } from '../lib/cold-brew'
import { FRENCH_PRESS_DEVICE_TYPE } from '../lib/frenchpress'
import {
  UNKNOWN_UUID,
  calendarDaysAgo,
  callerFor,
  createCoffeeFor,
  seedUsers,
  uniqFor,
} from '../../test/trpc'

const USER_A = 'coldbrew-user-a'
const USER_B = 'coldbrew-user-b'
const asA = callerFor(USER_A)
const asB = callerFor(USER_B)
const uniq = uniqFor(USER_A)
const createCoffee = createCoffeeFor(asA, uniq)

let coldBrewDeviceId: string
let espressoDeviceId: string
let grinderId: string
let coffeeAId: string
// French press fixtures, used only to prove cross-method dial-in independence.
let frenchpressDeviceId: string
let frenchpressMethodId: string

// Device types are globally unique; reuse existing rows or create-and-track new
// ones so cleanup never deletes seeded data on a shared database.
const createdTypeIds: Array<string> = []
async function findOrCreateDeviceType(name: string): Promise<string> {
  const existing = await db
    .select()
    .from(brewingDeviceTypes)
    .where(eq(brewingDeviceTypes.name, name))
  if (existing[0]) return existing[0].id
  const [row] = await db.insert(brewingDeviceTypes).values({ name }).returning()
  createdTypeIds.push(row.id)
  return row.id
}

seedUsers([USER_A, USER_B], async () => {
  if (createdTypeIds.length) {
    await db
      .delete(brewingDeviceTypes)
      .where(inArray(brewingDeviceTypes.id, createdTypeIds))
  }
})

beforeAll(async () => {
  const coldBrewTypeId = await findOrCreateDeviceType(COLD_BREW_DEVICE_TYPE)
  const espressoTypeId = await findOrCreateDeviceType('Espresso')

  const coldBrewDevice = await asA.brewingDevice.create({
    name: uniq('Toddy'),
    brand: 'Toddy',
    typeId: coldBrewTypeId,
  })
  coldBrewDeviceId = coldBrewDevice.id

  const espressoDevice = await asA.brewingDevice.create({
    name: uniq('Linea Mini'),
    brand: 'La Marzocco',
    typeId: espressoTypeId,
  })
  espressoDeviceId = espressoDevice.id

  const grinder = await asA.grinder.create({ name: uniq('Ode'), brand: 'Fellow' })
  grinderId = grinder.id

  const coffee = await createCoffee(uniq('Ethiopia Guji'))
  coffeeAId = coffee.id

  // A French Press device + method so a coffee can also have a dialed-in french
  // press brew alongside its dialed-in cold brew.
  const frenchpressTypeId = await findOrCreateDeviceType(FRENCH_PRESS_DEVICE_TYPE)
  const frenchpressDevice = await asA.brewingDevice.create({
    name: uniq('Chambord'),
    brand: 'Bodum',
    typeId: frenchpressTypeId,
  })
  frenchpressDeviceId = frenchpressDevice.id
  const frenchpressMethod = await asA.frenchpressMethod.create({
    name: uniq('Standard'),
  })
  frenchpressMethodId = frenchpressMethod.id
})

const baseBrew = () => ({
  coffeeId: coffeeAId,
  grinderId,
  brewingDeviceId: coldBrewDeviceId,
  dose: '50',
  water: '500',
  // 18 hours, stored as whole minutes (not seconds like the hot methods).
  steepTime: 1080,
  brewEnvironment: 'Fridge' as const,
  grindSetting: 'coarse',
})

describe('coldBrewBrew.create', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('stores the brew day the app sends and refuses a roast date after it', async () => {
    const { earliest, latest } = brewDayWindow(new Date())
    const brew = await asA.coldBrewBrew.create({
      ...baseBrew(),
      brewedOn: earliest,
    })
    expect(brew.brewedOn).toBe(earliest)
    await expect(
      asA.coldBrewBrew.create({
        ...baseBrew(),
        brewedOn: earliest,
        roastDate: latest,
      }),
    ).rejects.toThrow("Roast date can't be after the brew date")
  })

  it('creates a brew on a cold brew device', async () => {
    const brew = await asA.coldBrewBrew.create(baseBrew())
    expect(brew.userId).toBe(USER_A)
    expect(brew.dose).toBe('50')
    expect(brew.water).toBe('500')
    expect(brew.steepTime).toBe(1080)
    expect(brew.brewEnvironment).toBe('Fridge')
  })

  it('rejects a brew without a brew environment', async () => {
    const { brewEnvironment: _, ...withoutEnvironment } = baseBrew()
    await expect(
      // @ts-expect-error -- the input deliberately omits a required field
      asA.coldBrewBrew.create(withoutEnvironment),
    ).rejects.toThrow()
  })

  it('rejects a non-cold brew brewing device', async () => {
    await expect(
      asA.coldBrewBrew.create({
        ...baseBrew(),
        brewingDeviceId: espressoDeviceId,
      }),
    ).rejects.toThrow(/Cold Brew/)
  })

  it('rejects an unknown brewing device', async () => {
    await expect(
      asA.coldBrewBrew.create({
        ...baseBrew(),
        brewingDeviceId: UNKNOWN_UUID,
      }),
    ).rejects.toThrow(/not found/i)
  })

  it('rejects another user’s brewing device', async () => {
    const otherDevice = await asB.brewingDevice.create({
      name: `Toddy ${USER_B} ${Math.random()}`,
      brand: 'Toddy',
      typeId: (
        await db
          .select()
          .from(brewingDeviceTypes)
          .where(eq(brewingDeviceTypes.name, COLD_BREW_DEVICE_TYPE))
      )[0].id,
    })
    await expect(
      asA.coldBrewBrew.create({
        ...baseBrew(),
        brewingDeviceId: otherDevice.id,
      }),
    ).rejects.toThrow(/not found/i)
  })
})

describe('coldBrewBrew.getById', () => {
  it('returns the user’s brew', async () => {
    const created = await asA.coldBrewBrew.create(baseBrew())
    const brew = await asA.coldBrewBrew.getById(created.id)
    expect(brew.id).toBe(created.id)
    expect(brew.userId).toBe(USER_A)
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(asA.coldBrewBrew.getById(UNKNOWN_UUID)).rejects.toThrow(
      /not found/i,
    )
  })

  it('does not return another user’s brew', async () => {
    const created = await asA.coldBrewBrew.create(baseBrew())
    await expect(asB.coldBrewBrew.getById(created.id)).rejects.toThrow(
      /not found/i,
    )
  })
})

describe('coldBrewBrew.update', () => {
  it('refuses an edit that leaves saved notes over the limit in place', async () => {
    const { id } = await asA.coldBrewBrew.create(baseBrew())
    await db
      .update(coldBrewBrews)
      .set({ notes: 'x'.repeat(2001) })
      .where(eq(coldBrewBrews.id, id))

    await expect(
      asA.coldBrewBrew.update({ ...baseBrew(), id }),
    ).rejects.toThrow('Use 2,000 characters or fewer')
    const cleared = await asA.coldBrewBrew.update({
      ...baseBrew(),
      id,
      notes: null,
    })
    expect(cleared.notes).toBeNull()
  })

  it('refuses an edit that leaves a roast date after the brew day in place', async () => {
    const { id } = await asA.coldBrewBrew.create(baseBrew())
    const afterBrew = calendarDaysAgo(5)
    await db
      .update(coldBrewBrews)
      .set({ brewedOn: calendarDaysAgo(10), roastDate: afterBrew })
      .where(eq(coldBrewBrews.id, id))
    const refused = "Roast date can't be after the brew date"

    await expect(
      asA.coldBrewBrew.update({ ...baseBrew(), id, roastDate: afterBrew }),
    ).rejects.toThrow(refused)
    await expect(
      asA.coldBrewBrew.update({ ...baseBrew(), id }),
    ).rejects.toThrow(refused)
    const cleared = await asA.coldBrewBrew.update({
      ...baseBrew(),
      id,
      roastDate: null,
    })
    expect(cleared.roastDate).toBeNull()
  })

  it('updates fields on the user’s brew', async () => {
    const created = await asA.coldBrewBrew.create(baseBrew())
    const updated = await asA.coldBrewBrew.update({
      ...baseBrew(),
      id: created.id,
      dose: '55',
      water: '520',
      steepTime: 1200,
      brewEnvironment: 'Counter',
    })
    expect(updated.dose).toBe('55')
    expect(updated.water).toBe('520')
    expect(updated.steepTime).toBe(1200)
    expect(updated.brewEnvironment).toBe('Counter')
  })

  it('rejects a non-cold brew brewing device', async () => {
    const created = await asA.coldBrewBrew.create(baseBrew())
    await expect(
      asA.coldBrewBrew.update({
        ...baseBrew(),
        id: created.id,
        brewingDeviceId: espressoDeviceId,
      }),
    ).rejects.toThrow(/Cold Brew/)
  })

  it('rejects an unknown brewing device', async () => {
    const created = await asA.coldBrewBrew.create(baseBrew())
    await expect(
      asA.coldBrewBrew.update({
        ...baseBrew(),
        id: created.id,
        brewingDeviceId: UNKNOWN_UUID,
      }),
    ).rejects.toThrow(/not found/i)
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(
      asA.coldBrewBrew.update({ ...baseBrew(), id: UNKNOWN_UUID }),
    ).rejects.toThrow(/not found/i)
  })

  it('will not update another user’s brew', async () => {
    const created = await asA.coldBrewBrew.create(baseBrew())
    await expect(
      asB.coldBrewBrew.update({ ...baseBrew(), id: created.id, dose: '99' }),
    ).rejects.toThrow(/not found/i)
  })
})

describe('coldBrewBrew.delete', () => {
  it('deletes the user’s brew', async () => {
    const created = await asA.coldBrewBrew.create(baseBrew())
    const deleted = await asA.coldBrewBrew.delete(created.id)
    expect(deleted.id).toBe(created.id)
    await expect(asA.coldBrewBrew.getById(created.id)).rejects.toThrow(
      /not found/i,
    )
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(asA.coldBrewBrew.delete(UNKNOWN_UUID)).rejects.toThrow(
      /not found/i,
    )
  })

  it('will not delete another user’s brew', async () => {
    const created = await asA.coldBrewBrew.create(baseBrew())
    await expect(asB.coldBrewBrew.delete(created.id)).rejects.toThrow(
      /not found/i,
    )
    expect((await asA.coldBrewBrew.getById(created.id)).id).toBe(created.id)
  })
})

describe('coldBrewBrew.getAll', () => {
  it('returns the user brews with relations, scoped to the user', async () => {
    await asA.coldBrewBrew.create(baseBrew())
    const brews = await asA.coldBrewBrew.getAll()
    expect(brews.length).toBeGreaterThanOrEqual(1)
    expect(brews.every((b) => b.userId === USER_A)).toBe(true)
    expect(brews[0].coffee).toBeTruthy()
    expect(brews[0].grinder).toBeTruthy()
    expect(brews[0].brewingDevice?.type).toBeTruthy()
  })

  it('returns brews most recent first', async () => {
    const older = await asA.coldBrewBrew.create(baseBrew())
    const newer = await asA.coldBrewBrew.create(baseBrew())
    const brews = await asA.coldBrewBrew.getAll()
    const olderIdx = brews.findIndex((b) => b.id === older.id)
    const newerIdx = brews.findIndex((b) => b.id === newer.id)
    expect(newerIdx).toBeGreaterThanOrEqual(0)
    expect(newerIdx).toBeLessThan(olderIdx)
  })

  it('does not return another user’s brews', async () => {
    const brews = await asB.coldBrewBrew.getAll()
    expect(brews.every((b) => b.userId === USER_B)).toBe(true)
  })
})

describe('coldBrewBrew.getRecent', () => {
  it('paginates with a limit/offset window and a total count', async () => {
    for (let i = 0; i < 3; i++) {
      await asA.coldBrewBrew.create(baseBrew())
    }
    const page1 = await asA.coldBrewBrew.getRecent({ limit: 2, offset: 0 })
    expect(page1.items.length).toBe(2)
    expect(page1.total).toBeGreaterThanOrEqual(3)

    const page2 = await asA.coldBrewBrew.getRecent({ limit: 2, offset: 2 })
    expect(page2.items.length).toBeGreaterThanOrEqual(1)
    // Same total regardless of the page window.
    expect(page2.total).toBe(page1.total)
    // The offset window advances: the two pages share no brews.
    const page1Ids = new Set(page1.items.map((b) => b.id))
    expect(page2.items.some((b) => page1Ids.has(b.id))).toBe(false)
  })

  it('scopes both items and total to the user', async () => {
    // USER_A has several brews from the other tests; USER_B has none.
    const aPage = await asA.coldBrewBrew.getRecent({ limit: 5, offset: 0 })
    const bPage = await asB.coldBrewBrew.getRecent({ limit: 5, offset: 0 })
    expect(bPage.items.every((b) => b.userId === USER_B)).toBe(true)
    // total is per-user, not a global row count, so B's is strictly smaller.
    expect(aPage.total).toBeGreaterThan(0)
    expect(bPage.total).toBeLessThan(aPage.total)
  })
})

describe('coldBrewBrew.getDialedIn', () => {
  async function mark(brewId: string, brewingDeviceId = coldBrewDeviceId) {
    await asA.dialedInBrew.set({
      brewingMethod: 'coldBrew',
      brewingDeviceId,
      brewId,
    })
  }

  it('returns every Dialed-in cold brew for the user', async () => {
    const coffeeA = await createCoffee(uniq('Dialed A'))
    const coffeeB = await createCoffee(uniq('Dialed B'))
    const first = await asA.coldBrewBrew.create({
      ...baseBrew(),
      coffeeId: coffeeA.id,
    })
    const second = await asA.coldBrewBrew.create({
      ...baseBrew(),
      coffeeId: coffeeB.id,
    })
    await mark(first.id)
    await mark(second.id)
    expect((await asA.coldBrewBrew.getById(first.id)).isDialedIn).toBe(true)
    expect((await asA.coldBrewBrew.getById(second.id)).isDialedIn).toBe(true)
  })

  it('does not touch another method’s Dialed-in brew for the same coffee', async () => {
    const coffee = await createCoffee(uniq('Cross Method'))
    const fpBrew = await asA.frenchpressBrew.create({
      coffeeId: coffee.id,
      grinderId,
      brewingDeviceId: frenchpressDeviceId,
      methodId: frenchpressMethodId,
      dose: '30',
      water: '500',
      steepTime: 240,
      waterTemp: 95,
      grindSetting: '28',
    })
    await asA.dialedInBrew.set({
      brewingMethod: 'frenchpress',
      brewingDeviceId: frenchpressDeviceId,
      brewId: fpBrew.id,
    })
    const cbBrew = await asA.coldBrewBrew.create({
      ...baseBrew(),
      coffeeId: coffee.id,
    })
    await mark(cbBrew.id)
    expect((await asA.frenchpressBrew.getById(fpBrew.id)).isDialedIn).toBe(true)
    expect((await asA.coldBrewBrew.getById(cbBrew.id)).isDialedIn).toBe(true)
  })

  it('returns only the user’s Dialed-in cold brews', async () => {
    const coffee = await createCoffee(uniq('Dialed List'))
    const brew = await asA.coldBrewBrew.create({
      ...baseBrew(),
      coffeeId: coffee.id,
    })
    await mark(brew.id)

    const dialedIn = await asA.coldBrewBrew.getDialedIn()
    expect(dialedIn.some((b) => b.id === brew.id)).toBe(true)
    expect(dialedIn.every((b) => b.isDialedIn && b.userId === USER_A)).toBe(true)

    const bDialed = await asB.coldBrewBrew.getDialedIn()
    expect(bDialed.every((b) => b.userId === USER_B)).toBe(true)
  })
})

describe('coldBrewBrew.getRecent filters and getCoffeeIds', () => {
  it('getRecent keeps only the Dialed-in brew of the chosen Coffee', async () => {
    const kept = await createCoffee(uniq('Filter kept'))
    const older = await asA.coldBrewBrew.create({ ...baseBrew(), coffeeId: kept.id })
    await asA.coldBrewBrew.create({ ...baseBrew(), coffeeId: kept.id })
    await asA.coldBrewBrew.create(baseBrew())
    await asA.dialedInBrew.set({
      brewingMethod: 'coldBrew',
      brewingDeviceId: coldBrewDeviceId,
      brewId: older.id,
    })

    const page = await asA.coldBrewBrew.getRecent({
      limit: 50,
      offset: 0,
      coffeeId: kept.id,
      dialedIn: true,
    })
    expect(page.items.map((b) => b.id)).toEqual([older.id])
    expect(page.total).toBe(1)
  })

  it('getCoffeeIds lists only the Coffees this user brewed with it', async () => {
    const used = await createCoffee(uniq('Ids used'))
    const unused = await createCoffee(uniq('Ids unused'))
    await asA.coldBrewBrew.create({ ...baseBrew(), coffeeId: used.id })
    await asA.coldBrewBrew.create({ ...baseBrew(), coffeeId: used.id })

    const ids = await asA.coldBrewBrew.getCoffeeIds()
    expect(ids.filter((id) => id === used.id)).toEqual([used.id])
    expect(ids).not.toContain(unused.id)
    expect(await asB.coldBrewBrew.getCoffeeIds()).not.toContain(used.id)
  })
})
