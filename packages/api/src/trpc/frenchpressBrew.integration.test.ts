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
import { brewingDeviceTypes, frenchpressBrews } from '../db/schema'
import { FRENCH_PRESS_DEVICE_TYPE } from '../lib/frenchpress'
import {
  UNKNOWN_UUID,
  calendarDaysAgo,
  callerFor,
  createCoffeeFor,
  seedUsers,
  uniqFor,
} from '../../test/trpc'

const USER_A = 'frenchpress-user-a'
const USER_B = 'frenchpress-user-b'
const asA = callerFor(USER_A)
const asB = callerFor(USER_B)
const uniq = uniqFor(USER_A)
const createCoffee = createCoffeeFor(asA, uniq)

let frenchpressDeviceId: string
let espressoDeviceId: string
let grinderId: string
let coffeeAId: string
let standardMethodId: string
let hoffmannMethodId: string
// A method owned by USER_B, to prove cross-user methods are rejected.
let otherUserMethodId: string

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
  const frenchpressTypeId = await findOrCreateDeviceType(FRENCH_PRESS_DEVICE_TYPE)
  const espressoTypeId = await findOrCreateDeviceType('Espresso')

  const frenchpressDevice = await asA.brewingDevice.create({
    name: uniq('Chambord'),
    brand: 'Bodum',
    typeId: frenchpressTypeId,
  })
  frenchpressDeviceId = frenchpressDevice.id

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

  // Methods are user-scoped (they cascade-delete with the user), so unique names
  // sidestep the globally-unique name index.
  const standard = await asA.frenchpressMethod.create({ name: uniq('Standard') })
  standardMethodId = standard.id
  const hoffmann = await asA.frenchpressMethod.create({ name: uniq('Hoffmann') })
  hoffmannMethodId = hoffmann.id
  const otherMethod = await asB.frenchpressMethod.create({
    name: `Hoffmann ${USER_B} ${Math.random()}`,
  })
  otherUserMethodId = otherMethod.id
})

const baseBrew = () => ({
  coffeeId: coffeeAId,
  grinderId,
  brewingDeviceId: frenchpressDeviceId,
  methodId: standardMethodId,
  dose: '30',
  water: '500',
  steepTime: 240,
  waterTemp: 95,
  grindSetting: '28',
})

describe('frenchpressBrew.create', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('stores the brew day the app sends and refuses a roast date after it', async () => {
    const { earliest, latest } = brewDayWindow(new Date())
    const brew = await asA.frenchpressBrew.create({
      ...baseBrew(),
      brewedOn: earliest,
    })
    expect(brew.brewedOn).toBe(earliest)
    await expect(
      asA.frenchpressBrew.create({
        ...baseBrew(),
        brewedOn: earliest,
        roastDate: latest,
      }),
    ).rejects.toThrow("Roast date can't be after the brew date")
  })

  it('creates a brew on a french press device', async () => {
    const brew = await asA.frenchpressBrew.create(baseBrew())
    expect(brew.userId).toBe(USER_A)
    expect(brew.dose).toBe('30')
    expect(brew.water).toBe('500')
    expect(brew.steepTime).toBe(240)
    expect(brew.waterTemp).toBe(95)
    expect(brew.methodId).toBe(standardMethodId)
  })

  it('rejects a non-french press brewing device', async () => {
    await expect(
      asA.frenchpressBrew.create({
        ...baseBrew(),
        brewingDeviceId: espressoDeviceId,
      }),
    ).rejects.toThrow(/French Press/)
  })

  it('rejects an unknown brewing device', async () => {
    await expect(
      asA.frenchpressBrew.create({
        ...baseBrew(),
        brewingDeviceId: UNKNOWN_UUID,
      }),
    ).rejects.toThrow(/not found/i)
  })

  it('rejects an unknown method', async () => {
    await expect(
      asA.frenchpressBrew.create({ ...baseBrew(), methodId: UNKNOWN_UUID }),
    ).rejects.toThrow(/method not found/i)
  })

  it('rejects another user’s method', async () => {
    await expect(
      asA.frenchpressBrew.create({ ...baseBrew(), methodId: otherUserMethodId }),
    ).rejects.toThrow(/method not found/i)
  })
})

describe('frenchpressBrew.getById', () => {
  it('returns the user’s brew', async () => {
    const created = await asA.frenchpressBrew.create(baseBrew())
    const brew = await asA.frenchpressBrew.getById(created.id)
    expect(brew.id).toBe(created.id)
    expect(brew.userId).toBe(USER_A)
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(asA.frenchpressBrew.getById(UNKNOWN_UUID)).rejects.toThrow(
      /not found/i,
    )
  })

  it('does not return another user’s brew', async () => {
    const created = await asA.frenchpressBrew.create(baseBrew())
    await expect(asB.frenchpressBrew.getById(created.id)).rejects.toThrow(
      /not found/i,
    )
  })
})

describe('frenchpressBrew.update', () => {
  it('refuses an edit that leaves saved notes over the limit in place', async () => {
    const { id } = await asA.frenchpressBrew.create(baseBrew())
    await db
      .update(frenchpressBrews)
      .set({ notes: 'x'.repeat(2001) })
      .where(eq(frenchpressBrews.id, id))

    await expect(
      asA.frenchpressBrew.update({ ...baseBrew(), id }),
    ).rejects.toThrow('Use 2,000 characters or fewer')
    const cleared = await asA.frenchpressBrew.update({
      ...baseBrew(),
      id,
      notes: null,
    })
    expect(cleared.notes).toBeNull()
  })

  it('refuses an edit that leaves a roast date after the brew day in place', async () => {
    const { id } = await asA.frenchpressBrew.create(baseBrew())
    const afterBrew = calendarDaysAgo(5)
    await db
      .update(frenchpressBrews)
      .set({ brewedOn: calendarDaysAgo(10), roastDate: afterBrew })
      .where(eq(frenchpressBrews.id, id))
    const refused = "Roast date can't be after the brew date"

    await expect(
      asA.frenchpressBrew.update({ ...baseBrew(), id, roastDate: afterBrew }),
    ).rejects.toThrow(refused)
    await expect(
      asA.frenchpressBrew.update({ ...baseBrew(), id }),
    ).rejects.toThrow(refused)
    const cleared = await asA.frenchpressBrew.update({
      ...baseBrew(),
      id,
      roastDate: null,
    })
    expect(cleared.roastDate).toBeNull()
  })

  it('updates fields on the user’s brew', async () => {
    const created = await asA.frenchpressBrew.create(baseBrew())
    const updated = await asA.frenchpressBrew.update({
      ...baseBrew(),
      id: created.id,
      dose: '32',
      water: '520',
      waterTemp: 96,
    })
    expect(updated.dose).toBe('32')
    expect(updated.water).toBe('520')
    expect(updated.waterTemp).toBe(96)
  })

  it('rejects a non-french press brewing device', async () => {
    const created = await asA.frenchpressBrew.create(baseBrew())
    await expect(
      asA.frenchpressBrew.update({
        ...baseBrew(),
        id: created.id,
        brewingDeviceId: espressoDeviceId,
      }),
    ).rejects.toThrow(/French Press/)
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(
      asA.frenchpressBrew.update({ ...baseBrew(), id: UNKNOWN_UUID }),
    ).rejects.toThrow(/not found/i)
  })

  it('will not update another user’s brew', async () => {
    const created = await asA.frenchpressBrew.create(baseBrew())
    await expect(
      asB.frenchpressBrew.update({ ...baseBrew(), id: created.id, dose: '99' }),
    ).rejects.toThrow(/not found/i)
  })
})

describe('frenchpressBrew.delete', () => {
  it('deletes the user’s brew', async () => {
    const created = await asA.frenchpressBrew.create(baseBrew())
    const deleted = await asA.frenchpressBrew.delete(created.id)
    expect(deleted.id).toBe(created.id)
    await expect(asA.frenchpressBrew.getById(created.id)).rejects.toThrow(
      /not found/i,
    )
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(asA.frenchpressBrew.delete(UNKNOWN_UUID)).rejects.toThrow(
      /not found/i,
    )
  })

  it('will not delete another user’s brew', async () => {
    const created = await asA.frenchpressBrew.create(baseBrew())
    await expect(asB.frenchpressBrew.delete(created.id)).rejects.toThrow(
      /not found/i,
    )
    expect((await asA.frenchpressBrew.getById(created.id)).id).toBe(created.id)
  })
})

describe('frenchpressBrew.getAll / getRecent', () => {
  it('returns the user brews with relations', async () => {
    await asA.frenchpressBrew.create(baseBrew())
    const brews = await asA.frenchpressBrew.getAll()
    expect(brews.length).toBeGreaterThanOrEqual(1)
    expect(brews.every((b) => b.userId === USER_A)).toBe(true)
    expect(brews[0].coffee).toBeTruthy()
    expect(brews[0].method).toBeTruthy()
    expect(brews[0].brewingDevice?.type).toBeTruthy()
  })

  it('paginates with getRecent', async () => {
    for (let i = 0; i < 3; i++) {
      await asA.frenchpressBrew.create(baseBrew())
    }
    const page1 = await asA.frenchpressBrew.getRecent({ limit: 2, offset: 0 })
    expect(page1.items.length).toBe(2)
    expect(page1.total).toBeGreaterThanOrEqual(3)

    const page2 = await asA.frenchpressBrew.getRecent({ limit: 2, offset: 2 })
    expect(page2.items.length).toBeGreaterThanOrEqual(1)
  })
})

describe('frenchpressBrew.getDialedIn', () => {
  async function mark(brewId: string) {
    await asA.dialedInBrew.set({
      brewingMethod: 'frenchpress',
      brewingDeviceId: frenchpressDeviceId,
      brewId,
    })
  }

  it('returns every Dialed-in french press brew for the user', async () => {
    const coffeeA = await createCoffee(uniq('Dialed A'))
    const coffeeB = await createCoffee(uniq('Dialed B'))
    const first = await asA.frenchpressBrew.create({
      ...baseBrew(),
      coffeeId: coffeeA.id,
      methodId: standardMethodId,
    })
    const second = await asA.frenchpressBrew.create({
      ...baseBrew(),
      coffeeId: coffeeB.id,
      methodId: hoffmannMethodId,
    })
    await mark(first.id)
    await mark(second.id)

    const dialedIn = await asA.frenchpressBrew.getDialedIn()
    const ids = dialedIn.map((b) => b.id)
    expect(ids).toContain(first.id)
    expect(ids).toContain(second.id)
    expect(dialedIn.every((b) => b.isDialedIn)).toBe(true)
  })

  it('does not return another user’s dialed-in brews', async () => {
    const dialedIn = await asB.frenchpressBrew.getDialedIn()
    expect(dialedIn.every((b) => b.userId === USER_B)).toBe(true)
  })
})

describe('frenchpressBrew.getRecent filters and getCoffeeIds', () => {
  it('getRecent keeps only the Dialed-in brew of the chosen Coffee', async () => {
    const kept = await createCoffee(uniq('Filter kept'))
    const older = await asA.frenchpressBrew.create({ ...baseBrew(), coffeeId: kept.id })
    await asA.frenchpressBrew.create({ ...baseBrew(), coffeeId: kept.id })
    await asA.frenchpressBrew.create(baseBrew())
    await asA.dialedInBrew.set({
      brewingMethod: 'frenchpress',
      brewingDeviceId: frenchpressDeviceId,
      brewId: older.id,
    })

    const page = await asA.frenchpressBrew.getRecent({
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
    await asA.frenchpressBrew.create({ ...baseBrew(), coffeeId: used.id })
    await asA.frenchpressBrew.create({ ...baseBrew(), coffeeId: used.id })

    const ids = await asA.frenchpressBrew.getCoffeeIds()
    expect(ids.filter((id) => id === used.id)).toEqual([used.id])
    expect(ids).not.toContain(unused.id)
    expect(await asB.frenchpressBrew.getCoffeeIds()).not.toContain(used.id)
  })
})
