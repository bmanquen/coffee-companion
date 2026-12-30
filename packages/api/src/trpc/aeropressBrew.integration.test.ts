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
import { aeropressBrews, brewingDeviceTypes } from '../db/schema'
import { AEROPRESS_DEVICE_TYPE } from '../lib/aeropress'
import {
  UNKNOWN_UUID,
  calendarDaysAgo,
  callerFor,
  createCoffeeFor,
  seedUsers,
  uniqFor,
} from '../../test/trpc'

const USER_A = 'aeropress-user-a'
const USER_B = 'aeropress-user-b'
const asA = callerFor(USER_A)
const asB = callerFor(USER_B)
const uniq = uniqFor(USER_A)
const createCoffee = createCoffeeFor(asA, uniq)

let aeropressDeviceId: string
let espressoDeviceId: string
let grinderId: string
let coffeeAId: string
let standardMethodId: string
let invertedMethodId: string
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
  const aeropressTypeId = await findOrCreateDeviceType(AEROPRESS_DEVICE_TYPE)
  const espressoTypeId = await findOrCreateDeviceType('Espresso')

  const aeropressDevice = await asA.brewingDevice.create({
    name: uniq('AeroPress Go'),
    brand: 'AeroPress',
    typeId: aeropressTypeId,
  })
  aeropressDeviceId = aeropressDevice.id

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
  const standard = await asA.aeropressMethod.create({ name: uniq('Standard') })
  standardMethodId = standard.id
  const inverted = await asA.aeropressMethod.create({ name: uniq('Inverted') })
  invertedMethodId = inverted.id
  const otherMethod = await asB.aeropressMethod.create({
    name: `Inverted ${USER_B} ${Math.random()}`,
  })
  otherUserMethodId = otherMethod.id
})

const baseBrew = () => ({
  coffeeId: coffeeAId,
  grinderId,
  brewingDeviceId: aeropressDeviceId,
  methodId: standardMethodId,
  dose: '15',
  water: '220',
  steepTime: 90,
  grindSetting: '18',
})

describe('aeropressBrew.create', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('stores the brew day the app sends and refuses a roast date after it', async () => {
    const { earliest, latest } = brewDayWindow(new Date())
    const brew = await asA.aeropressBrew.create({
      ...baseBrew(),
      brewedOn: earliest,
    })
    expect(brew.brewedOn).toBe(earliest)
    await expect(
      asA.aeropressBrew.create({
        ...baseBrew(),
        brewedOn: earliest,
        roastDate: latest,
      }),
    ).rejects.toThrow("Roast date can't be after the brew date")
  })

  it('creates a brew on an aeropress device', async () => {
    const brew = await asA.aeropressBrew.create(baseBrew())
    expect(brew.userId).toBe(USER_A)
    expect(brew.dose).toBe('15')
    expect(brew.water).toBe('220')
    expect(brew.methodId).toBe(standardMethodId)
  })

  it('rejects a non-aeropress brewing device', async () => {
    await expect(
      asA.aeropressBrew.create({
        ...baseBrew(),
        brewingDeviceId: espressoDeviceId,
      }),
    ).rejects.toThrow(/AeroPress/)
  })

  it('rejects an unknown brewing device', async () => {
    await expect(
      asA.aeropressBrew.create({
        ...baseBrew(),
        brewingDeviceId: UNKNOWN_UUID,
      }),
    ).rejects.toThrow(/not found/i)
  })

  it('rejects an unknown method', async () => {
    await expect(
      asA.aeropressBrew.create({ ...baseBrew(), methodId: UNKNOWN_UUID }),
    ).rejects.toThrow(/method not found/i)
  })

  it('rejects another user’s method', async () => {
    await expect(
      asA.aeropressBrew.create({ ...baseBrew(), methodId: otherUserMethodId }),
    ).rejects.toThrow(/method not found/i)
  })
})

describe('aeropressBrew.getById', () => {
  it('returns the user’s brew', async () => {
    const created = await asA.aeropressBrew.create(baseBrew())
    const brew = await asA.aeropressBrew.getById(created.id)
    expect(brew.id).toBe(created.id)
    expect(brew.userId).toBe(USER_A)
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(asA.aeropressBrew.getById(UNKNOWN_UUID)).rejects.toThrow(
      /not found/i,
    )
  })

  it('does not return another user’s brew', async () => {
    const created = await asA.aeropressBrew.create(baseBrew())
    await expect(asB.aeropressBrew.getById(created.id)).rejects.toThrow(
      /not found/i,
    )
  })
})

describe('aeropressBrew.update', () => {
  it('refuses an edit that leaves saved notes over the limit in place', async () => {
    const { id } = await asA.aeropressBrew.create(baseBrew())
    await db
      .update(aeropressBrews)
      .set({ notes: 'x'.repeat(2001) })
      .where(eq(aeropressBrews.id, id))

    await expect(
      asA.aeropressBrew.update({ ...baseBrew(), id }),
    ).rejects.toThrow('Use 2,000 characters or fewer')
    const cleared = await asA.aeropressBrew.update({
      ...baseBrew(),
      id,
      notes: null,
    })
    expect(cleared.notes).toBeNull()
  })

  it('refuses an edit that leaves a roast date after the brew day in place', async () => {
    const { id } = await asA.aeropressBrew.create(baseBrew())
    const afterBrew = calendarDaysAgo(5)
    await db
      .update(aeropressBrews)
      .set({ brewedOn: calendarDaysAgo(10), roastDate: afterBrew })
      .where(eq(aeropressBrews.id, id))
    const refused = "Roast date can't be after the brew date"

    await expect(
      asA.aeropressBrew.update({ ...baseBrew(), id, roastDate: afterBrew }),
    ).rejects.toThrow(refused)
    await expect(
      asA.aeropressBrew.update({ ...baseBrew(), id }),
    ).rejects.toThrow(refused)
    const cleared = await asA.aeropressBrew.update({
      ...baseBrew(),
      id,
      roastDate: null,
    })
    expect(cleared.roastDate).toBeNull()
  })

  it('updates fields on the user’s brew', async () => {
    const created = await asA.aeropressBrew.create(baseBrew())
    const updated = await asA.aeropressBrew.update({
      ...baseBrew(),
      id: created.id,
      dose: '17',
      water: '250',
    })
    expect(updated.dose).toBe('17')
    expect(updated.water).toBe('250')
  })

  it('rejects a non-aeropress brewing device', async () => {
    const created = await asA.aeropressBrew.create(baseBrew())
    await expect(
      asA.aeropressBrew.update({
        ...baseBrew(),
        id: created.id,
        brewingDeviceId: espressoDeviceId,
      }),
    ).rejects.toThrow(/AeroPress/)
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(
      asA.aeropressBrew.update({ ...baseBrew(), id: UNKNOWN_UUID }),
    ).rejects.toThrow(/not found/i)
  })

  it('will not update another user’s brew', async () => {
    const created = await asA.aeropressBrew.create(baseBrew())
    await expect(
      asB.aeropressBrew.update({ ...baseBrew(), id: created.id, dose: '99' }),
    ).rejects.toThrow(/not found/i)
  })
})

describe('aeropressBrew.delete', () => {
  it('deletes the user’s brew', async () => {
    const created = await asA.aeropressBrew.create(baseBrew())
    const deleted = await asA.aeropressBrew.delete(created.id)
    expect(deleted.id).toBe(created.id)
    await expect(asA.aeropressBrew.getById(created.id)).rejects.toThrow(
      /not found/i,
    )
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(asA.aeropressBrew.delete(UNKNOWN_UUID)).rejects.toThrow(
      /not found/i,
    )
  })

  it('will not delete another user’s brew', async () => {
    const created = await asA.aeropressBrew.create(baseBrew())
    await expect(asB.aeropressBrew.delete(created.id)).rejects.toThrow(
      /not found/i,
    )
    expect((await asA.aeropressBrew.getById(created.id)).id).toBe(created.id)
  })
})

describe('aeropressBrew.getAll / getRecent', () => {
  it('returns the user brews with relations', async () => {
    await asA.aeropressBrew.create(baseBrew())
    const brews = await asA.aeropressBrew.getAll()
    expect(brews.length).toBeGreaterThanOrEqual(1)
    expect(brews.every((b) => b.userId === USER_A)).toBe(true)
    expect(brews[0].coffee).toBeTruthy()
    expect(brews[0].method).toBeTruthy()
    expect(brews[0].brewingDevice?.type).toBeTruthy()
  })

  it('paginates with getRecent', async () => {
    for (let i = 0; i < 3; i++) {
      await asA.aeropressBrew.create(baseBrew())
    }
    const page1 = await asA.aeropressBrew.getRecent({ limit: 2, offset: 0 })
    expect(page1.items.length).toBe(2)
    expect(page1.total).toBeGreaterThanOrEqual(3)

    const page2 = await asA.aeropressBrew.getRecent({ limit: 2, offset: 2 })
    expect(page2.items.length).toBeGreaterThanOrEqual(1)
  })
})

describe('aeropressBrew.getDialedIn', () => {
  async function mark(brewId: string) {
    await asA.dialedInBrew.set({
      brewingMethod: 'aeropress',
      brewingDeviceId: aeropressDeviceId,
      brewId,
    })
  }

  it('returns every Dialed-in aeropress brew for the user', async () => {
    const coffeeA = await createCoffee(uniq('Dialed A'))
    const coffeeB = await createCoffee(uniq('Dialed B'))
    const first = await asA.aeropressBrew.create({
      ...baseBrew(),
      coffeeId: coffeeA.id,
      methodId: standardMethodId,
    })
    const second = await asA.aeropressBrew.create({
      ...baseBrew(),
      coffeeId: coffeeB.id,
      methodId: invertedMethodId,
    })
    await mark(first.id)
    await mark(second.id)

    const dialedIn = await asA.aeropressBrew.getDialedIn()
    const ids = dialedIn.map((b) => b.id)
    expect(ids).toContain(first.id)
    expect(ids).toContain(second.id)
    expect(dialedIn.every((b) => b.isDialedIn)).toBe(true)
  })

  it('does not return another user’s dialed-in brews', async () => {
    const dialedIn = await asB.aeropressBrew.getDialedIn()
    expect(dialedIn.every((b) => b.userId === USER_B)).toBe(true)
  })
})

describe('aeropressBrew.getRecent filters and getCoffeeIds', () => {
  it('getRecent keeps only the Dialed-in brew of the chosen Coffee', async () => {
    const kept = await createCoffee(uniq('Filter kept'))
    const older = await asA.aeropressBrew.create({ ...baseBrew(), coffeeId: kept.id })
    await asA.aeropressBrew.create({ ...baseBrew(), coffeeId: kept.id })
    await asA.aeropressBrew.create(baseBrew())
    await asA.dialedInBrew.set({
      brewingMethod: 'aeropress',
      brewingDeviceId: aeropressDeviceId,
      brewId: older.id,
    })

    const page = await asA.aeropressBrew.getRecent({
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
    await asA.aeropressBrew.create({ ...baseBrew(), coffeeId: used.id })
    await asA.aeropressBrew.create({ ...baseBrew(), coffeeId: used.id })

    const ids = await asA.aeropressBrew.getCoffeeIds()
    expect(ids.filter((id) => id === used.id)).toEqual([used.id])
    expect(ids).not.toContain(unused.id)
    expect(await asB.aeropressBrew.getCoffeeIds()).not.toContain(used.id)
  })
})
