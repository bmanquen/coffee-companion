import { and, count, eq, inArray } from 'drizzle-orm'
import { TRPCError } from '@trpc/server'
import z from 'zod'
import { db } from '../db'
import { coffees, pouroverBrews } from '../db/schema'
import {
  brewDayInput,
  insertPouroverBrewSchema,
  recentBrewsInput,
} from '../db/zod'
import { POUR_OVER_DEVICE_TYPE, isPourOverDevice } from '../lib/pourover'
import {
  brewIdsForMethod,
  coffeeIdsBrewedWith,
  sealBrewPageWithDialedIn,
  sealBrewWithDialedIn,
  sealBrewsWithDialedIn,
} from '../lib/dialed-in-brew'
import { sealedNow, withStampedShelf } from '../lib/shelf'
import {
  coffeeWithVisibleRoaster,
  onOwnCoffee,
  ownGear,
} from '../lib/brew-ownership'
import { brewDayFor, refuseInvalidEdit } from '../lib/edit-checks'
import { authedProcedure, createTRPCRouter } from './init'

const withRelations = (userId: string) =>
  ({
    ...coffeeWithVisibleRoaster(userId),
    ...ownGear(userId),
    method: true,
  }) as const

// Pour over brews must be brewed on a Pour Over-type device. Throws if the
// device is missing, owned by another user, or not a pour over device.
async function assertPourOverDevice(brewingDeviceId: string, userId: string) {
  const device = await db.query.brewingDevices.findFirst({
    where: { id: brewingDeviceId, userId },
    with: { type: true },
  })
  if (!device) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: 'Brewing device not found',
    })
  }
  if (!isPourOverDevice(device)) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Pour over brews require a ${POUR_OVER_DEVICE_TYPE} brewing device`,
    })
  }
}

export const pouroverBrewRouter = createTRPCRouter({
  getAll: authedProcedure.query(({ ctx }) =>
    sealBrewsWithDialedIn(ctx.session.user.id, ctx.shelf, () =>
      db.query.pouroverBrews.findMany({
        where: {
          userId: ctx.session.user.id,
          ...onOwnCoffee(ctx.session.user.id),
        },
        orderBy: { createdAt: 'desc' },
        with: withRelations(ctx.session.user.id),
      }),
    ),
  ),

  getRecent: authedProcedure.input(recentBrewsInput).query(({ ctx, input }) =>
    sealBrewPageWithDialedIn(ctx.session.user.id, ctx.shelf, () =>
      // One snapshot, so an edit between the reads cannot leave the
      // total out of step with the page.
      db.transaction(
        async (tx) => {
          const userId = ctx.session.user.id
          const dialedInIds = input.dialedIn
            ? await brewIdsForMethod(userId, 'pourover', tx)
            : null
          if (dialedInIds?.length === 0) return { items: [], total: 0 }
          const items = await tx.query.pouroverBrews.findMany({
            where: {
              userId,
              ...onOwnCoffee(userId),
              ...(input.coffeeId ? { coffeeId: input.coffeeId } : {}),
              ...(dialedInIds ? { id: { in: dialedInIds } } : {}),
            },
            orderBy: { createdAt: 'desc' },
            with: withRelations(userId),
            limit: input.limit,
            offset: input.offset,
          })
          const [{ total }] = await tx
            .select({ total: count() })
            .from(pouroverBrews)
            .innerJoin(
              coffees,
              and(
                eq(coffees.id, pouroverBrews.coffeeId),
                eq(coffees.userId, userId),
              ),
            )
            .where(
              and(
                eq(pouroverBrews.userId, userId),
                input.coffeeId
                  ? eq(pouroverBrews.coffeeId, input.coffeeId)
                  : undefined,
                dialedInIds ? inArray(pouroverBrews.id, dialedInIds) : undefined,
              ),
            )
          return { items, total }
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' },
      ),
    ),
  ),

  // The Coffees this method was brewed with, Sealed Brews included.
  getCoffeeIds: authedProcedure.query(({ ctx }) =>
    coffeeIdsBrewedWith(ctx.session.user.id, 'pourover'),
  ),

  // Dialed-in brews, most recent first. An optional limit caps the result;
  // omitting it returns every one. A Sealed one is blanked, not dropped.
  getDialedIn: authedProcedure
    .input(z.object({ limit: z.number().min(1).max(50).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const ids = await brewIdsForMethod(ctx.session.user.id, 'pourover')
      if (ids.length === 0) return []
      return sealBrewsWithDialedIn(ctx.session.user.id, ctx.shelf, () =>
        db.query.pouroverBrews.findMany({
          where: {
            userId: ctx.session.user.id,
            id: { in: ids },
            ...onOwnCoffee(ctx.session.user.id),
          },
          orderBy: { createdAt: 'desc' },
          with: withRelations(ctx.session.user.id),
          limit: input?.limit,
        }),
      )
    }),

  getById: authedProcedure.input(z.uuid()).query(({ ctx, input }) =>
    sealBrewWithDialedIn(ctx.session.user.id, ctx.shelf, async () => {
      const brew = await db.query.pouroverBrews.findFirst({
        where: {
          id: input,
          userId: ctx.session.user.id,
          ...onOwnCoffee(ctx.session.user.id),
        },
        with: withRelations(ctx.session.user.id),
      })
      if (!brew) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Brew not found' })
      }
      return brew
    }),
  ),

  create: authedProcedure
    .input(insertPouroverBrewSchema.extend(brewDayInput))
    .mutation(async ({ ctx, input }) => {
      const brewedOn = brewDayFor(input, new Date())
      await assertPourOverDevice(input.brewingDeviceId, ctx.session.user.id)

      const [brew] = await withStampedShelf(ctx.session.user.id, ctx.plan, (tx) =>
        tx
          .insert(pouroverBrews)
          .values({ ...input, brewedOn, userId: ctx.session.user.id })
          .returning(),
      )
      return brew
    }),

  update: authedProcedure
    .input(insertPouroverBrewSchema.extend({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      await assertPourOverDevice(data.brewingDeviceId, ctx.session.user.id)

      // Every edit stamps, not only a move, so a stale read of the Brew's
      // Coffee cannot skip the stamp (ADR-0004). A Sealed Brew reaches the
      // form with its settings withheld, so saving it would write those blanks
      // over what is stored; it is refused under the lock, since a write
      // queued ahead of this one can Seal it, and by returning rather than
      // throwing, so the stamps commit.
      const updated = await withStampedShelf(
        ctx.session.user.id,
        ctx.plan,
        async (tx, shelf) => {
          if (
            await sealedNow(tx, pouroverBrews, id, ctx.session.user.id, shelf)
          ) {
            return null
          }
          refuseInvalidEdit(
            data,
            await tx.query.pouroverBrews.findFirst({
              where: { id, userId: ctx.session.user.id },
              columns: { brewedOn: true, roastDate: true, notes: true },
            }),
          )
          return tx
            .update(pouroverBrews)
            .set(data)
            .where(
              and(
                eq(pouroverBrews.id, id),
                eq(pouroverBrews.userId, ctx.session.user.id),
              ),
            )
            .returning()
        },
      )
      if (updated === null) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'This Brew is Sealed. Subscribe to read and edit it again.',
        })
      }
      if (updated.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Brew not found' })
      }
      return updated[0]
    }),

  delete: authedProcedure.input(z.uuid()).mutation(async ({ ctx, input }) => {
    const deleted = await withStampedShelf(ctx.session.user.id, ctx.plan, (tx) =>
      tx
        .delete(pouroverBrews)
        .where(
          and(
            eq(pouroverBrews.id, input),
            eq(pouroverBrews.userId, ctx.session.user.id),
          ),
        )
        .returning({ id: pouroverBrews.id }),
    )
    if (deleted.length === 0) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Brew not found' })
    }
    return deleted[0]
  }),
})
