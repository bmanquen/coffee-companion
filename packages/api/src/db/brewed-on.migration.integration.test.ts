import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { eq, inArray, sql } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import { callerFor, createCoffeeFor, seedUsers, uniqFor } from '../../test/trpc'
import { ESPRESSO_DEVICE_TYPE } from '../lib/espresso'
import { brewingDeviceTypes, espressoShots } from './schema'
import { db } from '.'

const MIGRATION_SQL = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    '../../drizzle/20261230190207_brewed_on/migration.sql',
  ),
  'utf8',
)

const backfill = MIGRATION_SQL.split('--> statement-breakpoint')
  .map((statement) => statement.trim())
  .find((statement) => statement.startsWith('UPDATE "espresso_shots"'))

const USER = 'brewed-on-backfill-user'
const asUser = callerFor(USER)
const uniq = uniqFor(USER)

const createdTypeIds: Array<string> = []

seedUsers([USER], async () => {
  if (createdTypeIds.length) {
    await db
      .delete(brewingDeviceTypes)
      .where(inArray(brewingDeviceTypes.id, createdTypeIds))
  }
})

async function espressoTypeId() {
  const existing = await db
    .select()
    .from(brewingDeviceTypes)
    .where(eq(brewingDeviceTypes.name, ESPRESSO_DEVICE_TYPE))
  if (existing[0]) return existing[0].id
  const [row] = await db
    .insert(brewingDeviceTypes)
    .values({ name: ESPRESSO_DEVICE_TYPE })
    .returning()
  createdTypeIds.push(row.id)
  return row.id
}

const cases = [
  {
    name: 'no roast date',
    createdAt: '2026-12-29 03:00:00',
    roastDate: null,
    brewedOn: '2026-12-29',
  },
  {
    name: 'roasted the next day, still today in UTC+14',
    createdAt: '2026-12-29 20:00:00',
    roastDate: '2026-12-30',
    brewedOn: '2026-12-30',
  },
  {
    name: 'roasted the next day, past even UTC+14',
    createdAt: '2026-12-29 03:00:00',
    roastDate: '2026-12-30',
    brewedOn: '2026-12-29',
  },
  {
    name: 'roasted before the brew',
    createdAt: '2026-12-29 03:00:00',
    roastDate: '2026-12-20',
    brewedOn: '2026-12-29',
  },
]

const ids: Array<string> = []

beforeAll(async () => {
  const coffee = await createCoffeeFor(asUser, uniq)(uniq('Backfill'))
  const grinder = await asUser.grinder.create({
    name: uniq('Niche'),
    brand: 'Niche',
  })
  const device = await asUser.brewingDevice.create({
    name: uniq('Linea'),
    brand: 'La Marzocco',
    typeId: await espressoTypeId(),
  })
  for (const each of cases) {
    const shot = await asUser.espressoShot.create({
      coffeeId: coffee.id,
      grinderId: grinder.id,
      brewingDeviceId: device.id,
      dose: '18',
      yield: '36',
      time: 30,
      grindSetting: '10',
      idempotencyKey: crypto.randomUUID(),
    })
    await db
      .update(espressoShots)
      .set({
        createdAt: sql`${each.createdAt}::timestamp`,
        roastDate: each.roastDate,
      })
      .where(eq(espressoShots.id, shot.id))
    ids.push(shot.id)
  }
})

describe('brewed_on backfill', () => {
  it('uses the UTC day, raised to a roast date that was still allowed', async () => {
    expect(backfill).toBeDefined()
    const seen = await db
      .transaction(async (tx) => {
        await tx.execute(sql.raw(backfill ?? ''))
        const rows = await tx
          .select({ id: espressoShots.id, brewedOn: espressoShots.brewedOn })
          .from(espressoShots)
          .where(inArray(espressoShots.id, ids))
        throw new Rollback(rows)
      })
      .catch((error: unknown) => {
        if (error instanceof Rollback) return error.rows
        throw error
      })

    expect(
      cases.map((each, index) => ({
        name: each.name,
        brewedOn: seen.find((row) => row.id === ids[index])?.brewedOn,
      })),
    ).toEqual(cases.map(({ name, brewedOn }) => ({ name, brewedOn })))
  })
})

class Rollback extends Error {
  constructor(readonly rows: Array<{ id: string; brewedOn: string }>) {
    super('rollback')
  }
}
