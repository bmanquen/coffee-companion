import { and, count, eq, inArray, isNull, or } from 'drizzle-orm'
import { TRPCError } from '@trpc/server'
import z from 'zod'
import { db } from '../db'
import { coffeeOrigins, coffees, regions } from '../db/schema'
import { insertCoffeeSchema } from '../db/zod'
import { coffeeIdsWithDialedIn } from '../lib/dialed-in-brew'
import { refuseLongNotes } from '../lib/edit-checks'
import { isPgUniqueViolation } from '../lib/pg-error'
import { shelfSizes } from '../lib/plan'
import { countBrewsUsing, withStampedShelf } from '../lib/shelf'
import { authedProcedure, createTRPCRouter } from './init'
import type { CoffeeOriginInput, InsertCoffee } from '../db/zod'

const originWithPlace = {
  country: true,
  region: true,
  process: true,
} as const

function sortedOrigins<T extends { country?: { name: string } | null }>(
  origins: Array<T>,
) {
  return [...origins].sort((a, b) =>
    (a.country?.name ?? '').localeCompare(b.country?.name ?? ''),
  )
}

function coffeeColumnValues(input: InsertCoffee) {
  const { origins: _origins, ...columns } = input
  return columns
}

function rethrowUniqueCoffeeConflict(err: unknown): never {
  if (isPgUniqueViolation(err)) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: 'A coffee with this name already exists for this roaster',
    })
  }
  throw err
}

function originRows(coffeeId: string, origins: Array<CoffeeOriginInput>) {
  const seen = new Set<string>()
  return origins.map((origin) => {
    if (seen.has(origin.countryId)) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'A coffee can list a country only once',
      })
    }
    seen.add(origin.countryId)
    return {
      coffeeId,
      countryId: origin.countryId,
      regionId: origin.regionId || null,
      processId: origin.processId || null,
    }
  })
}

function regionVisibleTo(userId: string) {
  return or(isNull(regions.userId), eq(regions.userId, userId))
}

// The database refuses a lookup the user may not use. Whether a region sits
// in its origin's country is the router's to say.
async function assertRegionsInCountries(
  userId: string,
  origins: Array<CoffeeOriginInput>,
) {
  const regionIds = [
    ...new Set(
      origins.flatMap((origin) => (origin.regionId ? [origin.regionId] : [])),
    ),
  ]
  if (regionIds.length === 0) return
  const found = await db
    .select({ id: regions.id, countryId: regions.countryId })
    .from(regions)
    .where(and(inArray(regions.id, regionIds), regionVisibleTo(userId)))
  const countryByRegion = new Map(found.map((row) => [row.id, row.countryId]))
  for (const origin of origins) {
    if (!origin.regionId) continue
    const regionCountryId = countryByRegion.get(origin.regionId)
    // Missing or not the user's: the insert refuses it as not found.
    if (regionCountryId === undefined) continue
    if (regionCountryId !== origin.countryId) {
      // Another user's private country: the insert refuses it as not found.
      const country = await db.query.countries.findFirst({
        where: {
          id: origin.countryId,
          OR: [{ userId: { isNull: true } }, { userId }],
        },
        columns: { id: true },
      })
      if (!country) continue
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Region must belong to its origin country',
      })
    }
  }
}

async function replaceOrigins(
  tx: Pick<typeof db, 'delete' | 'insert'>,
  coffeeId: string,
  origins: Array<CoffeeOriginInput>,
) {
  const rows = originRows(coffeeId, origins)
  await tx.delete(coffeeOrigins).where(eq(coffeeOrigins.coffeeId, coffeeId))
  if (rows.length > 0) {
    await tx.insert(coffeeOrigins).values(rows)
  }
}

export const coffeeRouter = createTRPCRouter({
  getAll: authedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id
    // A legacy Coffee may reference another user's private lookup; show it as
    // missing rather than leak it.
    const visible = { OR: [{ userId: { isNull: true as const } }, { userId }] }
    const [rows, dialedInCoffeeIds] = await Promise.all([
      db.query.coffees.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        with: {
          roaster: { where: visible },
          roastLevel: { where: visible },
          origins: { with: originWithPlace },
          // Varieties are a many-to-many via the join table; flatten below.
          coffeesVarieties: { with: { variety: true } },
        },
      }),
      coffeeIdsWithDialedIn(ctx.session.user.id),
    ])
    return rows.map(({ coffeesVarieties, origins, ...coffee }) => ({
      ...coffee,
      origins: sortedOrigins(origins),
      varieties: coffeesVarieties.map((cv) => cv.variety),
      isDialedIn: dialedInCoffeeIds.has(coffee.id),
    }))
  }),

  // What the app says about the Shelf: how full it is, and which Coffees are
  // on it. null when the Plan holds the whole library.
  shelf: authedProcedure.query(async ({ ctx }) => {
    const size = shelfSizes[ctx.plan]
    if (size === null) return null
    const [shelf, total] = await Promise.all([
      ctx.shelf(),
      db.$count(coffees, eq(coffees.userId, ctx.session.user.id)),
    ])
    return { size, coffeeIds: [...shelf!], total }
  }),

  getById: authedProcedure.input(z.uuid()).query(async ({ ctx, input }) => {
    const coffee = await db.query.coffees.findFirst({
      where: { id: input, userId: ctx.session.user.id },
      with: { origins: { with: originWithPlace } },
    })
    if (!coffee) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Coffee not found' })
    }
    return { ...coffee, origins: sortedOrigins(coffee.origins) }
  }),

  getRecent: authedProcedure
    .input(
      z.object({ limit: z.number().min(1).max(50), offset: z.number().min(0) }),
    )
    .query(async ({ ctx, input }) => {
      const [items, [{ total }]] = await Promise.all([
        db.query.coffees.findMany({
          where: { userId: ctx.session.user.id },
          orderBy: { createdAt: 'desc' },
          limit: input.limit,
          offset: input.offset,
        }),
        db
          .select({ total: count() })
          .from(coffees)
          .where(eq(coffees.userId, ctx.session.user.id)),
      ])
      return { items, total }
    }),

  create: authedProcedure
    .input(insertCoffeeSchema)
    .mutation(async ({ ctx, input }) => {
      const origins = input.origins ?? []
      await assertRegionsInCountries(ctx.session.user.id, origins)
      try {
        return await db.transaction(async (tx) => {
          const [coffee] = await tx
            .insert(coffees)
            .values({
              ...coffeeColumnValues(input),
              userId: ctx.session.user.id,
            })
            .returning()
          await replaceOrigins(tx, coffee.id, origins)
          return coffee
        })
      } catch (err) {
        rethrowUniqueCoffeeConflict(err)
      }
    }),

  update: authedProcedure
    .input(insertCoffeeSchema.extend({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input
      const existing = await db.query.coffees.findFirst({
        where: { id, userId: ctx.session.user.id },
        columns: { id: true, notes: true },
      })
      if (!existing) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Coffee not found' })
      }
      refuseLongNotes(data.notes, existing.notes)
      if (data.origins) {
        await assertRegionsInCountries(ctx.session.user.id, data.origins)
      }
      try {
        return await db.transaction(async (tx) => {
          const updated = await tx
            .update(coffees)
            .set(coffeeColumnValues(data))
            .where(
              and(eq(coffees.id, id), eq(coffees.userId, ctx.session.user.id)),
            )
            .returning()
          if (updated.length === 0) {
            throw new TRPCError({
              code: 'NOT_FOUND',
              message: 'Coffee not found',
            })
          }
          if (data.origins) {
            await replaceOrigins(tx, id, data.origins)
          }
          return updated[0]
        })
      } catch (err) {
        if (err instanceof TRPCError) throw err
        rethrowUniqueCoffeeConflict(err)
      }
    }),

  // What deleting it would cascade to, so the confirmation can say so.
  brewCount: authedProcedure
    .input(z.uuid())
    .query(({ ctx, input }) =>
      countBrewsUsing(ctx.session.user.id, 'coffeeId', input),
    ),

  delete: authedProcedure
    .input(z.uuid())
    .mutation(async ({ ctx, input }) => {
      const deleted = await withStampedShelf(ctx.session.user.id, ctx.plan, (tx) =>
        tx
          .delete(coffees)
          .where(
            and(eq(coffees.id, input), eq(coffees.userId, ctx.session.user.id)),
          )
          .returning(),
      )
      if (deleted.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Coffee not found' })
      }
      return deleted[0]
    }),
})
