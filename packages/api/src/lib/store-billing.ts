import { eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { storeSubscriptions, user } from '../db/schema'
import { planIdFrom } from './plan'
import type { Store } from './plan'
import type { StoreEvent } from './store-event'

const REVENUECAT_API = 'https://api.revenuecat.com/v1/subscribers/'

const storeOf: Partial<Record<string, Store>> = {
  app_store: 'appStore',
  play_store: 'playStore',
}

const subscriberSchema = z.object({
  subscriber: z.object({
    entitlements: z.record(
      z.string(),
      z.object({
        expires_date: z.string().nullable(),
        grace_period_expires_date: z.string().nullable().optional(),
        product_identifier: z.string(),
      }),
    ),
    subscriptions: z.record(
      z.string(),
      z.object({
        store: z.string(),
        unsubscribe_detected_at: z.string().nullable().optional(),
      }),
    ),
  }),
})

export type ReadSubscriber = (appUserId: string) => Promise<unknown>

export function revenueCatConfigured(): boolean {
  return Boolean(process.env.REVENUECAT_SECRET_API_KEY)
}

export async function readRevenueCatSubscriber(
  appUserId: string,
): Promise<unknown> {
  const response = await fetch(
    `${REVENUECAT_API}${encodeURIComponent(appUserId)}`,
    {
      headers: {
        authorization: `Bearer ${process.env.REVENUECAT_SECRET_API_KEY ?? ''}`,
        'x-is-sandbox': 'true',
      },
      signal: AbortSignal.timeout(10_000),
    },
  )
  if (!response.ok) {
    throw new Error(`RevenueCat answered ${response.status}`)
  }
  return response.json()
}

function accessEndsAt(
  expires: string | null,
  grace: string | null | undefined,
): Date | null {
  if (!expires) return null
  const paidUntil = new Date(expires)
  const graceUntil = grace ? new Date(grace) : null
  return graceUntil && graceUntil > paidUntil ? graceUntil : paidUntil
}

function storeRows(userId: string, body: unknown) {
  const { subscriber } = subscriberSchema.parse(body)
  const subscriptions = new Map(Object.entries(subscriber.subscriptions))
  return Object.entries(subscriber.entitlements).flatMap(
    ([entitlement, granted]) => {
      const planId = planIdFrom(entitlement)
      const bought = subscriptions.get(granted.product_identifier)
      const store = bought ? storeOf[bought.store] : undefined
      if (!planId || planId === 'free' || !bought || !store) return []
      return [
        {
          userId,
          store,
          productId: granted.product_identifier,
          planId,
          expiresAt: accessEndsAt(
            granted.expires_date,
            granted.grace_period_expires_date,
          ),
          willRenew: !bought.unsubscribe_detected_at,
        },
      ]
    },
  )
}

export async function syncStoreSubscriber(
  event: StoreEvent,
  read: ReadSubscriber = readRevenueCatSubscriber,
): Promise<void> {
  const named = [
    ...(event.app_user_id ? [event.app_user_id] : []),
    ...(event.transferred_from ?? []),
    ...(event.transferred_to ?? []),
  ]
  const known = await db
    .select({ id: user.id })
    .from(user)
    .where(inArray(user.id, [...new Set(named)]))

  for (const { id } of known) {
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`store:${id}`}, 0))`,
      )
      const rows = storeRows(id, await read(id))
      await tx
        .delete(storeSubscriptions)
        .where(eq(storeSubscriptions.userId, id))
      if (rows.length > 0) await tx.insert(storeSubscriptions).values(rows)
    })
  }
}
