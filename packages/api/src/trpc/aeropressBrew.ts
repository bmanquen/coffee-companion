import { and, count, eq, inArray } from 'drizzle-orm'
import { TRPCError } from '@trpc/server'
import z from 'zod'
import { db } from '../db'
import { aeropressBrews, coffees } from '../db/schema'
import {
  brewDayInput,
  insertAeropressBrewSchema,
  recentBrewsInput,
} from '../db/zod'
import { AEROPRESS_DEVICE_TYPE, isAeropressDevice } from '../lib/aeropress'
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

// AeroPress brews must be brewed on an AeroPress-type device. Throws if the
// device is missing, owned by another user, or not an aeropress device.
async function assertAeropressDevice(brewingDeviceId: string, userId: string) {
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
  if (!isAeropressDevice(device)) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `AeroPress brews require an ${AEROPRESS_DEVICE_TYPE} brewing device`,
    })
  }
}

export const aeropressBrewRouter = createTRPCRouter({
  getAll: authedProcedure.query(({ ctx }) =>
    sealBrewsWithDialedIn(ctx.session.user.id, ctx.shelf, () =>
      db.query.aeropressBrews.findMany({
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
            ? await brewIdsForMethod(userId, 'aeropress', tx)
            : null
          if (dialedInIds?.length === 0) return { items: [], total: 0 }
          const items = await tx.query.aeropressBrews.findMany({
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
            .from(aeropressBrews)
            .innerJoin(
              coffees,
              and(
                eq(coffees.id, aeropressBrews.coffeeId),
                eq(coffees.userId, userId),
              ),
            )
            .where(
              and(
                eq(aeropressBrews.userId, userId),
                input.coffeeId
                  ? eq(aeropressBrews.coffeeId, input.coffeeId)
                  : undefined,
                dialedInIds ? inArray(aeropressBrews.id, dialedInIds) : undefined,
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
    coffeeIdsBrewedWith(ctx.session.user.id, 'aeropress'),
  ),

  // Dialed-in brews, most recent first. An optional limit caps the result;
  // omitting it returns every one. A Sealed one is blanked, not dropped.
  getDialedIn: authedProcedure
    .input(z.object({ limit: z.number().min(1).max(50).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const ids = await brewIdsForMethod(ctx.session.user.id, 'aeropress')
      if (ids.length === 0) return []
      return sealBrewsWithDialedIn(ctx.session.user.id, ctx.shelf, () =>
        db.query.aeropressBrews.findMany({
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
      const brew = await db.query.aeropressBrews.findFirst({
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
    .input(insertAeropressBrewSchema.extend(brewDayInput))
    .mutation(async ({ ctx, input }) => {
      const brewedOn = brewDayFor(input, new Date())
      await assertAeropressDevice(input.brewingDeviceId, ctx.session.user.id)

      const [brew] = await withStampedShelf(ctx.session.user.id, ctx.plan, (tx) =>
        tx
          .insert(aeropressBrews)
          .values({ ...input, brewedOn, userId: ctx.session.user.id })
          .returning(),
      )
      return brew
    }),

  update: authedProcedure
    .input(insertAeropressBrewSchema.extend({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      await assertAeropressDevice(data.brewingDeviceId, ctx.session.user.id)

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
            await sealedNow(tx, aeropressBrews, id, ctx.session.user.id, shelf)
          ) {
            return null
          }
          refuseInvalidEdit(
            data,
            await tx.query.aeropressBrews.findFirst({
              where: { id, userId: ctx.session.user.id },
              columns: { brewedOn: true, roastDate: true, notes: true },
            }),
          )
          return tx
            .update(aeropressBrews)
            .set(data)
            .where(
              and(
                eq(aeropressBrews.id, id),
                eq(aeropressBrews.userId, ctx.session.user.id),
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
        .delete(aeropressBrews)
        .where(
          and(
            eq(aeropressBrews.id, input),
            eq(aeropressBrews.userId, ctx.session.user.id),
          ),
        )
        .returning({ id: aeropressBrews.id }),
    )
    if (deleted.length === 0) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Brew not found' })
    }
    return deleted[0]
  }),
})
