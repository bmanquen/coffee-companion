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
import { brewingDeviceTypes, pouroverBrews } from '../db/schema'
import { brewDayWindow } from '../lib/calendar-date'
import { POUR_OVER_DEVICE_TYPE } from '../lib/pourover'
import {
  UNKNOWN_UUID,
  calendarDaysAgo,
  callerFor,
  createCoffeeFor,
  seedUsers,
  uniqFor,
} from '../../test/trpc'

const USER_A = 'pourover-user-a'
const USER_B = 'pourover-user-b'
const asA = callerFor(USER_A)
const asB = callerFor(USER_B)
const uniq = uniqFor(USER_A)
const createCoffee = createCoffeeFor(asA, uniq)

let pouroverDeviceId: string
let espressoDeviceId: string
let grinderId: string
let coffeeAId: string
let standardMethodId: string
let pulseMethodId: string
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
  const pouroverTypeId = await findOrCreateDeviceType(POUR_OVER_DEVICE_TYPE)
  const espressoTypeId = await findOrCreateDeviceType('Espresso')

  const pouroverDevice = await asA.brewingDevice.create({
    name: uniq('V60'),
    brand: 'Hario',
    typeId: pouroverTypeId,
  })
  pouroverDeviceId = pouroverDevice.id

  const espressoDevice = await asA.brewingDevice.create({
    name: uniq('Linea Mini'),
    brand: 'La Marzocco',
    typeId: espressoTypeId,
  })
  espressoDeviceId = espressoDevice.id

  const grinder = await asA.grinder.create({
    name: uniq('Ode'),
    brand: 'Fellow',
  })
  grinderId = grinder.id

  const coffee = await createCoffee(uniq('Ethiopia Guji'))
  coffeeAId = coffee.id

  // Methods are user-scoped (they cascade-delete with the user), so unique names
  // sidestep the globally-unique name index.
  const standard = await asA.pouroverMethod.create({ name: uniq('Standard') })
  standardMethodId = standard.id
  const pulse = await asA.pouroverMethod.create({ name: uniq('Pulse') })
  pulseMethodId = pulse.id
  const otherMethod = await asB.pouroverMethod.create({
    name: `Pulse ${USER_B} ${Math.random()}`,
  })
  otherUserMethodId = otherMethod.id
})

const baseBrew = () => ({
  coffeeId: coffeeAId,
  grinderId,
  brewingDeviceId: pouroverDeviceId,
  methodId: standardMethodId,
  dose: '18',
  water: '300',
  brewTime: 165,
  waterTemp: 94,
  grindSetting: '22',
})

describe('pouroverBrew.create', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('creates a brew on a pour over device', async () => {
    const brew = await asA.pouroverBrew.create(baseBrew())
    expect(brew.userId).toBe(USER_A)
    expect(brew.dose).toBe('18')
    expect(brew.water).toBe('300')
    expect(brew.brewTime).toBe(165)
    expect(brew.waterTemp).toBe(94)
    expect(brew.methodId).toBe(standardMethodId)
  })

  it('stores the brew day the app sends', async () => {
    const { earliest } = brewDayWindow(new Date())
    const brew = await asA.pouroverBrew.create({
      ...baseBrew(),
      brewedOn: earliest,
    })
    expect(brew.brewedOn).toBe(earliest)
  })

  it('refuses a brew day outside the days it could be anywhere now', async () => {
    const { earliest, latest } = brewDayWindow(new Date())
    const dayBefore = new Date(`${earliest}T00:00:00Z`)
    dayBefore.setUTCDate(dayBefore.getUTCDate() - 1)
    const dayAfter = new Date(`${latest}T00:00:00Z`)
    dayAfter.setUTCDate(dayAfter.getUTCDate() + 1)

    for (const brewedOn of [dayBefore, dayAfter]) {
      await expect(
        asA.pouroverBrew.create({
          ...baseBrew(),
          brewedOn: brewedOn.toISOString().slice(0, 10),
        }),
      ).rejects.toThrow("Check your device's date and try again")
    }
  })

  it('refuses a roast date after the brew day the app sends', async () => {
    const { earliest, latest } = brewDayWindow(new Date())
    await expect(
      asA.pouroverBrew.create({
        ...baseBrew(),
        brewedOn: earliest,
        roastDate: latest,
      }),
    ).rejects.toThrow("Roast date can't be after the brew date")
  })

  it('gives a brew from an app that sends no brew day the UTC day, or its roast date when later', async () => {
    vi.setSystemTime(new Date('2026-12-29T15:30:00Z'))
    const plain = await asA.pouroverBrew.create(baseBrew())
    expect(plain.brewedOn).toBe('2026-12-29')

    const roastedLater = await asA.pouroverBrew.create({
      ...baseBrew(),
      roastDate: '2026-12-30',
    })
    expect(roastedLater.brewedOn).toBe('2026-12-30')

    await expect(
      asA.pouroverBrew.create({ ...baseBrew(), roastDate: '2026-12-31' }),
    ).rejects.toThrow("Roast date can't be after the brew date")
  })

  it('rejects a non-pour over brewing device', async () => {
    await expect(
      asA.pouroverBrew.create({
        ...baseBrew(),
        brewingDeviceId: espressoDeviceId,
      }),
    ).rejects.toThrow(/Pour Over/)
  })

  it('rejects an unknown brewing device', async () => {
    await expect(
      asA.pouroverBrew.create({
        ...baseBrew(),
        brewingDeviceId: UNKNOWN_UUID,
      }),
    ).rejects.toThrow(/not found/i)
  })

  it('rejects an unknown method', async () => {
    await expect(
      asA.pouroverBrew.create({ ...baseBrew(), methodId: UNKNOWN_UUID }),
    ).rejects.toThrow(/method not found/i)
  })

  it('rejects another user’s method', async () => {
    await expect(
      asA.pouroverBrew.create({ ...baseBrew(), methodId: otherUserMethodId }),
    ).rejects.toThrow(/method not found/i)
  })
})

describe('pouroverBrew.getById', () => {
  it('returns the user’s brew', async () => {
    const created = await asA.pouroverBrew.create(baseBrew())
    const brew = await asA.pouroverBrew.getById(created.id)
    expect(brew.id).toBe(created.id)
    expect(brew.userId).toBe(USER_A)
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(asA.pouroverBrew.getById(UNKNOWN_UUID)).rejects.toThrow(
      /not found/i,
    )
  })

  it('does not return another user’s brew', async () => {
    const created = await asA.pouroverBrew.create(baseBrew())
    await expect(asB.pouroverBrew.getById(created.id)).rejects.toThrow(
      /not found/i,
    )
  })
})

describe('pouroverBrew.update', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('refuses an edit that leaves saved notes over the limit in place', async () => {
    const { id } = await asA.pouroverBrew.create(baseBrew())
    await db
      .update(pouroverBrews)
      .set({ notes: 'x'.repeat(2001) })
      .where(eq(pouroverBrews.id, id))

    await expect(
      asA.pouroverBrew.update({ ...baseBrew(), id }),
    ).rejects.toThrow('Use 2,000 characters or fewer')
    const cleared = await asA.pouroverBrew.update({
      ...baseBrew(),
      id,
      notes: null,
    })
    expect(cleared.notes).toBeNull()
  })

  it('refuses an edit that leaves a roast date after the brew day in place', async () => {
    const { id } = await asA.pouroverBrew.create(baseBrew())
    await db
      .update(pouroverBrews)
      .set({ brewedOn: calendarDaysAgo(10), roastDate: calendarDaysAgo(5) })
      .where(eq(pouroverBrews.id, id))

    await expect(
      asA.pouroverBrew.update({ ...baseBrew(), id }),
    ).rejects.toThrow("Roast date can't be after the brew date")
    expect(
      (await asA.pouroverBrew.update({ ...baseBrew(), id, roastDate: null }))
        .roastDate,
    ).toBeNull()
  })

  it('refuses an edit that puts the roast date after the day it was brewed', async () => {
    const created = await asA.pouroverBrew.create(baseBrew())
    await db
      .update(pouroverBrews)
      .set({ brewedOn: calendarDaysAgo(10) })
      .where(eq(pouroverBrews.id, created.id))
    const edit = (roastDate: string) =>
      asA.pouroverBrew.update({ ...baseBrew(), id: created.id, roastDate })

    await expect(edit(calendarDaysAgo(5))).rejects.toThrow(
      "Roast date can't be after the brew date",
    )
    const beforeBrew = calendarDaysAgo(11)
    expect((await edit(beforeBrew)).roastDate).toBe(beforeBrew)
  })

  it('checks an edit against the brew day, not the moment it was logged', async () => {
    const { earliest, latest } = brewDayWindow(new Date())
    const created = await asA.pouroverBrew.create({
      ...baseBrew(),
      brewedOn: earliest,
    })
    const edit = (roastDate: string) =>
      asA.pouroverBrew.update({ ...baseBrew(), id: created.id, roastDate })

    await expect(edit(latest)).rejects.toThrow(
      "Roast date can't be after the brew date",
    )
    expect((await edit(earliest)).roastDate).toBe(earliest)
  })

  it('keeps the brew day when an edit sends one', async () => {
    const created = await asA.pouroverBrew.create({
      ...baseBrew(),
      brewedOn: calendarDaysAgo(0),
    })
    const edit = {
      ...baseBrew(),
      id: created.id,
      brewedOn: calendarDaysAgo(30),
    }
    const updated = await asA.pouroverBrew.update(edit)
    expect(updated.brewedOn).toBe(created.brewedOn)
  })

  it('updates fields on the user’s brew', async () => {
    const created = await asA.pouroverBrew.create(baseBrew())
    const updated = await asA.pouroverBrew.update({
      ...baseBrew(),
      id: created.id,
      dose: '20',
      water: '340',
      waterTemp: 96,
    })
    expect(updated.dose).toBe('20')
    expect(updated.water).toBe('340')
    expect(updated.waterTemp).toBe(96)
  })

  it('rejects a non-pour over brewing device', async () => {
    const created = await asA.pouroverBrew.create(baseBrew())
    await expect(
      asA.pouroverBrew.update({
        ...baseBrew(),
        id: created.id,
        brewingDeviceId: espressoDeviceId,
      }),
    ).rejects.toThrow(/Pour Over/)
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(
      asA.pouroverBrew.update({ ...baseBrew(), id: UNKNOWN_UUID }),
    ).rejects.toThrow(/not found/i)
  })

  it('will not update another user’s brew', async () => {
    const created = await asA.pouroverBrew.create(baseBrew())
    await expect(
      asB.pouroverBrew.update({ ...baseBrew(), id: created.id, dose: '99' }),
    ).rejects.toThrow(/not found/i)
  })
})

describe('pouroverBrew.delete', () => {
  it('deletes the user’s brew', async () => {
    const created = await asA.pouroverBrew.create(baseBrew())
    const deleted = await asA.pouroverBrew.delete(created.id)
    expect(deleted.id).toBe(created.id)
    await expect(asA.pouroverBrew.getById(created.id)).rejects.toThrow(
      /not found/i,
    )
  })

  it('throws NOT_FOUND for an unknown id', async () => {
    await expect(asA.pouroverBrew.delete(UNKNOWN_UUID)).rejects.toThrow(
      /not found/i,
    )
  })

  it('will not delete another user’s brew', async () => {
    const created = await asA.pouroverBrew.create(baseBrew())
    await expect(asB.pouroverBrew.delete(created.id)).rejects.toThrow(
      /not found/i,
    )
    expect((await asA.pouroverBrew.getById(created.id)).id).toBe(created.id)
  })
})

describe('pouroverBrew.getAll / getRecent', () => {
  it('returns the user brews with relations', async () => {
    await asA.pouroverBrew.create(baseBrew())
    const brews = await asA.pouroverBrew.getAll()
    expect(brews.length).toBeGreaterThanOrEqual(1)
    expect(brews.every((b) => b.userId === USER_A)).toBe(true)
    expect(brews[0].coffee).toBeTruthy()
    expect(brews[0].method).toBeTruthy()
    expect(brews[0].brewingDevice?.type).toBeTruthy()
  })

  it('paginates with getRecent', async () => {
    for (let i = 0; i < 3; i++) {
      await asA.pouroverBrew.create(baseBrew())
    }
    const page1 = await asA.pouroverBrew.getRecent({ limit: 2, offset: 0 })
    expect(page1.items.length).toBe(2)
    expect(page1.total).toBeGreaterThanOrEqual(3)

    const page2 = await asA.pouroverBrew.getRecent({ limit: 2, offset: 2 })
    expect(page2.items.length).toBeGreaterThanOrEqual(1)
  })

  it('filters getRecent by Coffee and by Dialed-in, with a matching total', async () => {
    const kept = await createCoffee(uniq('Filter kept'))
    const other = await createCoffee(uniq('Filter other'))
    const keptOld = await asA.pouroverBrew.create({
      ...baseBrew(),
      coffeeId: kept.id,
    })
    const keptNew = await asA.pouroverBrew.create({
      ...baseBrew(),
      coffeeId: kept.id,
    })
    const otherBrew = await asA.pouroverBrew.create({
      ...baseBrew(),
      coffeeId: other.id,
    })
    await asA.dialedInBrew.set({
      brewingMethod: 'pourover',
      brewingDeviceId: pouroverDeviceId,
      brewId: keptOld.id,
    })
    await asA.dialedInBrew.set({
      brewingMethod: 'pourover',
      brewingDeviceId: pouroverDeviceId,
      brewId: otherBrew.id,
    })

    const byCoffee = await asA.pouroverBrew.getRecent({
      limit: 1,
      offset: 0,
      coffeeId: kept.id,
    })
    expect(byCoffee.items.map((b) => b.id)).toEqual([keptNew.id])
    expect(byCoffee.total).toBe(2)

    const dialedIn = await asA.pouroverBrew.getRecent({
      limit: 50,
      offset: 0,
      dialedIn: true,
    })
    expect(dialedIn.items.map((b) => b.id)).toEqual(
      expect.arrayContaining([keptOld.id, otherBrew.id]),
    )
    expect(dialedIn.items.every((b) => b.isDialedIn)).toBe(true)
    expect(dialedIn.total).toBe(dialedIn.items.length)

    const both = await asA.pouroverBrew.getRecent({
      limit: 50,
      offset: 0,
      coffeeId: kept.id,
      dialedIn: true,
    })
    expect(both.items.map((b) => b.id)).toEqual([keptOld.id])
    expect(both.total).toBe(1)

    const otherUser = await asB.pouroverBrew.getRecent({
      limit: 50,
      offset: 0,
      coffeeId: kept.id,
    })
    expect(otherUser.items).toEqual([])
    expect(otherUser.total).toBe(0)
  })
})

describe('pouroverBrew.getDialedIn', () => {
  async function mark(brewId: string) {
    await asA.dialedInBrew.set({
      brewingMethod: 'pourover',
      brewingDeviceId: pouroverDeviceId,
      brewId,
    })
  }

  it('returns every Dialed-in pour over brew for the user', async () => {
    const coffeeA = await createCoffee(uniq('Dialed A'))
    const coffeeB = await createCoffee(uniq('Dialed B'))
    const first = await asA.pouroverBrew.create({
      ...baseBrew(),
      coffeeId: coffeeA.id,
      methodId: standardMethodId,
    })
    const second = await asA.pouroverBrew.create({
      ...baseBrew(),
      coffeeId: coffeeB.id,
      methodId: pulseMethodId,
    })
    await mark(first.id)
    await mark(second.id)

    const dialedIn = await asA.pouroverBrew.getDialedIn()
    const ids = dialedIn.map((b) => b.id)
    expect(ids).toContain(first.id)
    expect(ids).toContain(second.id)
    expect(dialedIn.every((b) => b.isDialedIn)).toBe(true)
  })

  it('does not return another user’s dialed-in brews', async () => {
    const dialedIn = await asB.pouroverBrew.getDialedIn()
    expect(dialedIn.every((b) => b.userId === USER_B)).toBe(true)
  })
})

describe('pouroverBrew.getRecent filters and getCoffeeIds', () => {
  it('getCoffeeIds lists only the Coffees this user brewed with it', async () => {
    const used = await createCoffee(uniq('Ids used'))
    const unused = await createCoffee(uniq('Ids unused'))
    await asA.pouroverBrew.create({ ...baseBrew(), coffeeId: used.id })
    await asA.pouroverBrew.create({ ...baseBrew(), coffeeId: used.id })

    const ids = await asA.pouroverBrew.getCoffeeIds()
    expect(ids.filter((id) => id === used.id)).toEqual([used.id])
    expect(ids).not.toContain(unused.id)
    expect(await asB.pouroverBrew.getCoffeeIds()).not.toContain(used.id)
  })
})
