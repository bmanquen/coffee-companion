import { describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '../db'
import { storeSubscriptions } from '../db/schema'
import { callerFor, seedUsers } from '../../test/trpc'
import { hasLiveStoreSubscription } from './allowance'
import { syncStoreSubscriber } from './store-billing'

const USER_BUYER = 'store-billing-buyer'
const USER_CANCELLED = 'store-billing-cancelled'
const USER_OTHER = 'store-billing-other'
const USER_TRANSFER_FROM = 'store-billing-transfer-from'
const USER_STORE_LIVE = 'store-billing-live'
const USER_STORE_LAPSED = 'store-billing-lapsed'
const USER_GRACE = 'store-billing-grace'
const USER_RACE = 'store-billing-race'

seedUsers([
  USER_BUYER,
  USER_CANCELLED,
  USER_OTHER,
  USER_TRANSFER_FROM,
  USER_STORE_LIVE,
  USER_STORE_LAPSED,
  USER_GRACE,
  USER_RACE,
])

const future = '2099-01-01T00:00:00Z'
const past = '2020-01-01T00:00:00Z'

function subscriber({
  expires = future,
  grace = null,
  store = 'app_store',
  unsubscribed = null,
}: {
  expires?: string | null
  grace?: string | null
  store?: string
  unsubscribed?: string | null
} = {}) {
  return {
    subscriber: {
      entitlements: {
        pro: {
          expires_date: expires,
          grace_period_expires_date: grace,
          product_identifier: 'pro_monthly',
        },
      },
      subscriptions: {
        pro_monthly: {
          store,
          expires_date: expires,
          unsubscribe_detected_at: unsubscribed,
        },
      },
    },
  }
}

const reading =
  (bodies: Record<string, unknown>) =>
  (appUserId: string): Promise<unknown> =>
    Promise.resolve(
      bodies[appUserId] ?? {
        subscriber: { entitlements: {}, subscriptions: {} },
      },
    )

const rowsOf = (userId: string) =>
  db
    .select()
    .from(storeSubscriptions)
    .where(eq(storeSubscriptions.userId, userId))

describe('syncStoreSubscriber', () => {
  it('records an App Store purchase as Pro for the buyer only', async () => {
    await syncStoreSubscriber(
      { app_user_id: USER_BUYER },
      reading({ [USER_BUYER]: subscriber() }),
    )

    expect(await callerFor(USER_BUYER).plan.current()).toMatchObject({
      plan: 'pro',
      subscription: { plan: 'pro', endsAt: null, billedBy: 'appStore' },
    })
    expect(await callerFor(USER_OTHER).plan.current()).toMatchObject({
      plan: 'free',
      subscription: null,
    })
  })

  it('keeps one row per store purchase when the same event arrives twice', async () => {
    await syncStoreSubscriber(
      { app_user_id: USER_BUYER },
      reading({ [USER_BUYER]: subscriber() }),
    )

    expect(await rowsOf(USER_BUYER)).toHaveLength(1)
  })

  it('reports the end date once auto-renew is turned off', async () => {
    await syncStoreSubscriber(
      { app_user_id: USER_CANCELLED },
      reading({
        [USER_CANCELLED]: subscriber({ unsubscribed: '2026-12-01T00:00:00Z' }),
      }),
    )

    expect(
      (await callerFor(USER_CANCELLED).plan.current()).subscription,
    ).toEqual({
      plan: 'pro',
      endsAt: new Date(future),
      billedBy: 'appStore',
      alsoBilledBy: null,
    })
  })

  it('drops Pro once the entitlement has expired', async () => {
    await syncStoreSubscriber(
      { app_user_id: USER_CANCELLED },
      reading({ [USER_CANCELLED]: subscriber({ expires: past }) }),
    )

    expect(await callerFor(USER_CANCELLED).plan.current()).toMatchObject({
      plan: 'free',
      subscription: null,
    })
  })

  it('keeps Pro through the store grace period after a failed renewal', async () => {
    await syncStoreSubscriber(
      { app_user_id: USER_GRACE },
      reading({
        [USER_GRACE]: subscriber({
          expires: past,
          grace: future,
          unsubscribed: past,
        }),
      }),
    )

    expect(await callerFor(USER_GRACE).plan.current()).toMatchObject({
      plan: 'pro',
      subscription: { plan: 'pro', endsAt: new Date(future) },
    })
  })

  it('lets a newer sync win over a slower one that started first', async () => {
    let releaseFirstRead = () => {}
    const firstRead = new Promise<void>((resolve) => {
      releaseFirstRead = resolve
    })
    let reads = 0
    const read = async () => {
      reads += 1
      if (reads === 1) {
        await firstRead
        return subscriber()
      }
      return { subscriber: { entitlements: {}, subscriptions: {} } }
    }

    const older = syncStoreSubscriber({ app_user_id: USER_RACE }, read)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const newer = syncStoreSubscriber({ app_user_id: USER_RACE }, read)
    await new Promise((resolve) => setTimeout(resolve, 50))
    releaseFirstRead()
    await Promise.all([older, newer])

    expect(await rowsOf(USER_RACE)).toHaveLength(0)
  })

  it('ignores entitlements the stores did not bill', async () => {
    await syncStoreSubscriber(
      { app_user_id: USER_OTHER },
      reading({ [USER_OTHER]: subscriber({ store: 'promotional' }) }),
    )

    expect(await rowsOf(USER_OTHER)).toHaveLength(0)
  })

  it('moves a purchase to the new account on a transfer', async () => {
    await syncStoreSubscriber(
      { app_user_id: USER_TRANSFER_FROM },
      reading({ [USER_TRANSFER_FROM]: subscriber() }),
    )

    await syncStoreSubscriber(
      {
        transferred_from: [USER_TRANSFER_FROM],
        transferred_to: [USER_OTHER],
      },
      reading({ [USER_OTHER]: subscriber() }),
    )

    expect(await rowsOf(USER_TRANSFER_FROM)).toHaveLength(0)
    expect(await rowsOf(USER_OTHER)).toHaveLength(1)
  })

  it('skips anonymous and unknown app user ids', async () => {
    await expect(
      syncStoreSubscriber(
        { app_user_id: '$RCAnonymousID:abc' },
        reading({ '$RCAnonymousID:abc': subscriber() }),
      ),
    ).resolves.toBeUndefined()
    await expect(
      syncStoreSubscriber(
        { app_user_id: 'no-such-user' },
        reading({ 'no-such-user': subscriber() }),
      ),
    ).resolves.toBeUndefined()
  })
})

describe('hasLiveStoreSubscription', () => {
  it('is true only while the store says the purchase runs', async () => {
    await syncStoreSubscriber(
      { app_user_id: USER_STORE_LIVE },
      reading({ [USER_STORE_LIVE]: subscriber() }),
    )
    await syncStoreSubscriber(
      { app_user_id: USER_STORE_LAPSED },
      reading({ [USER_STORE_LAPSED]: subscriber({ expires: past }) }),
    )

    expect(await hasLiveStoreSubscription(USER_STORE_LIVE)).toBe(true)
    expect(await hasLiveStoreSubscription(USER_STORE_LAPSED)).toBe(false)
  })
})
