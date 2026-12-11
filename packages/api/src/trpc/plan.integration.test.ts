import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  anonCaller,
  callerFor,
  grantPlan,
  scheduleCancellation,
  scheduleCancellationOn,
  seedUsers,
  setSubscriptionStatus,
  subscribeInStore,
  subscribePlan,
  subscribeRetiredPlan,
} from '../../test/trpc'

const USER_FREE = 'plan-user-free'
const USER_PAID = 'plan-user-paid'
const asFree = callerFor(USER_FREE)
const asPaid = callerFor(USER_PAID)

// One user per two-source case, so no case inherits another's sources.
const USER_SUBSCRIBED = 'plan-user-subscribed'
const USER_LAPSED = 'plan-user-lapsed'
const USER_BOTH = 'plan-user-both'
const USER_RICHER_GRANT = 'plan-user-richer-grant'
const USER_LESSER_GRANT = 'plan-user-lesser-grant'
const USER_RETRYING = 'plan-user-retrying'
const USER_RETRYING_GRANT = 'plan-user-retrying-grant'
const USER_RETRYING_RETIRED = 'plan-user-retrying-retired'
const USER_MANAGING = 'plan-user-managing'
const USER_MANAGING_CANCELED = 'plan-user-managing-canceled'
const USER_MANAGING_DATED = 'plan-user-managing-dated'
const USER_GRANTED_DATED = 'plan-user-granted-dated'
const USER_GRANT_ENDED = 'plan-user-grant-ended'
const USER_GRANTS_TWO_DATED = 'plan-user-grants-two-dated'
const USER_GRANTS_OPEN_AND_DATED = 'plan-user-grants-open-and-dated'
const USER_GRANTS_STACKED = 'plan-user-grants-stacked'
const USER_GRANTS_EXPIRED_AND_LIVE = 'plan-user-grants-expired-and-live'
const USER_GRANTS_TWO_ENDED = 'plan-user-grants-two-ended'
const USER_APP_STORE = 'plan-user-app-store'
const USER_APP_STORE_ENDING = 'plan-user-app-store-ending'
const USER_APP_STORE_LAPSED = 'plan-user-app-store-lapsed'
const USER_APP_STORE_AND_STRIPE = 'plan-user-app-store-and-stripe'
const USER_SYNCING = 'plan-user-syncing'

seedUsers([
  USER_FREE,
  USER_PAID,
  USER_SUBSCRIBED,
  USER_LAPSED,
  USER_BOTH,
  USER_RICHER_GRANT,
  USER_LESSER_GRANT,
  USER_RETRYING,
  USER_RETRYING_GRANT,
  USER_RETRYING_RETIRED,
  USER_MANAGING,
  USER_MANAGING_CANCELED,
  USER_MANAGING_DATED,
  USER_GRANTED_DATED,
  USER_GRANT_ENDED,
  USER_GRANTS_TWO_DATED,
  USER_GRANTS_OPEN_AND_DATED,
  USER_GRANTS_STACKED,
  USER_GRANTS_EXPIRED_AND_LIVE,
  USER_GRANTS_TWO_ENDED,
  USER_APP_STORE,
  USER_APP_STORE_ENDING,
  USER_APP_STORE_LAPSED,
  USER_APP_STORE_AND_STRIPE,
  USER_SYNCING,
])

describe('plan.current', () => {
  it('reports Free and its equipment limits when no Grant applies', async () => {
    expect(await asFree.plan.current()).toEqual({
      plan: 'free',
      limits: { grinders: 1, brewingDevices: 3 },
      renewalFailing: false,
      subscription: null,
      grant: null,
      endedGrant: null,
    })
  })

  it('reports the granted Plan and its unlimited equipment', async () => {
    await grantPlan(USER_PAID, 'pro')

    expect(await asPaid.plan.current()).toEqual({
      plan: 'pro',
      limits: { grinders: null, brewingDevices: null },
      renewalFailing: false,
      subscription: null,
      grant: { plan: 'pro', endsAt: null, afterThat: null },
      endedGrant: null,
    })
  })

  it('reports when a Grant will end', async () => {
    const endsAt = new Date(Date.now() + 60_000)
    await grantPlan(USER_GRANTED_DATED, 'pro', { expiresAt: endsAt })

    expect(await callerFor(USER_GRANTED_DATED).plan.current()).toEqual({
      plan: 'pro',
      limits: { grinders: null, brewingDevices: null },
      renewalFailing: false,
      subscription: null,
      grant: { plan: 'pro', endsAt, afterThat: null },
      endedGrant: null,
    })
  })

  it('keeps one Grant when two dated Grants confer the same Plan', async () => {
    const earlier = new Date(Date.now() + 60_000)
    const later = new Date(Date.now() + 120_000)
    await grantPlan(USER_GRANTS_TWO_DATED, 'pro', { expiresAt: earlier })
    await grantPlan(USER_GRANTS_TWO_DATED, 'pro', { expiresAt: later })

    expect(await callerFor(USER_GRANTS_TWO_DATED).plan.current()).toEqual({
      plan: 'pro',
      limits: { grinders: null, brewingDevices: null },
      renewalFailing: false,
      subscription: null,
      grant: { plan: 'pro', endsAt: later, afterThat: null },
      endedGrant: null,
    })
  })

  it('uses the open-ended Grant when the same Plan also has a dated one', async () => {
    await grantPlan(USER_GRANTS_OPEN_AND_DATED, 'pro', {
      expiresAt: new Date(Date.now() + 60_000),
    })
    await grantPlan(USER_GRANTS_OPEN_AND_DATED, 'pro')

    expect(await callerFor(USER_GRANTS_OPEN_AND_DATED).plan.current()).toEqual({
      plan: 'pro',
      limits: { grinders: null, brewingDevices: null },
      renewalFailing: false,
      subscription: null,
      grant: { plan: 'pro', endsAt: null, afterThat: null },
      endedGrant: null,
    })
  })

  it('names the more generous Plan and the Plan that continues after it ends', async () => {
    const endsAt = new Date(Date.now() + 60_000)
    await grantPlan(USER_GRANTS_STACKED, 'proPlus', { expiresAt: endsAt })
    await grantPlan(USER_GRANTS_STACKED, 'pro')

    expect(await callerFor(USER_GRANTS_STACKED).plan.current()).toEqual({
      plan: 'proPlus',
      limits: { grinders: null, brewingDevices: null },
      renewalFailing: false,
      subscription: null,
      grant: { plan: 'proPlus', endsAt, afterThat: 'pro' },
      endedGrant: null,
    })
  })

  it('ignores an expired Grant when another is still live', async () => {
    await grantPlan(USER_GRANTS_EXPIRED_AND_LIVE, 'proPlus', {
      expiresAt: new Date(Date.now() - 60_000),
    })
    await grantPlan(USER_GRANTS_EXPIRED_AND_LIVE, 'pro')

    expect(
      await callerFor(USER_GRANTS_EXPIRED_AND_LIVE).plan.current(),
    ).toEqual({
      plan: 'pro',
      limits: { grinders: null, brewingDevices: null },
      renewalFailing: false,
      subscription: null,
      grant: { plan: 'pro', endsAt: null, afterThat: null },
      endedGrant: null,
    })
  })

  it('reports the latest ended Grant when every Grant has expired', async () => {
    const earlier = new Date(Date.now() - 120_000)
    const later = new Date(Date.now() - 60_000)
    await grantPlan(USER_GRANTS_TWO_ENDED, 'pro', { expiresAt: earlier })
    await grantPlan(USER_GRANTS_TWO_ENDED, 'proPlus', { expiresAt: later })

    expect(await callerFor(USER_GRANTS_TWO_ENDED).plan.current()).toEqual({
      plan: 'free',
      limits: { grinders: 1, brewingDevices: 3 },
      renewalFailing: false,
      subscription: null,
      grant: null,
      endedGrant: { plan: 'proPlus', endedAt: later },
    })
  })

  it('does not confer a Grant that has expired', async () => {
    const endedAt = new Date(Date.now() - 60_000)
    await grantPlan(USER_GRANT_ENDED, 'pro', { expiresAt: endedAt })

    expect(await callerFor(USER_GRANT_ENDED).plan.current()).toEqual({
      plan: 'free',
      limits: { grinders: 1, brewingDevices: 3 },
      renewalFailing: false,
      subscription: null,
      grant: null,
      endedGrant: { plan: 'pro', endedAt },
    })
  })

  it('is not readable without a session', async () => {
    await expect(anonCaller.plan.current()).rejects.toThrow(/unauthorized/i)
  })
})

// A Subscription is the resolver's second source beside a Grant, and the
// resolver returns the most generous of them — so neither source can pull a
// user down to what the other one says.
describe('plan.current with a Subscription', () => {
  const planOf = async (userId: string) =>
    (await callerFor(userId).plan.current()).plan

  it('reports the subscribed Plan with no Grant on record', async () => {
    await subscribePlan(USER_SUBSCRIBED, 'pro')

    expect(await planOf(USER_SUBSCRIBED)).toBe('pro')
  })

  it('ignores a Subscription that is not being paid for', async () => {
    await subscribePlan(USER_LAPSED, 'pro', { status: 'canceled' })

    expect(await planOf(USER_LAPSED)).toBe('free')
  })

  it('reports the Plan once when a Grant and a Subscription agree', async () => {
    await grantPlan(USER_BOTH, 'pro')
    await subscribePlan(USER_BOTH, 'pro')

    expect(await planOf(USER_BOTH)).toBe('pro')
  })

  it('keeps a more generous Grant when the Subscription is for less', async () => {
    await grantPlan(USER_RICHER_GRANT, 'proPlus')
    await subscribePlan(USER_RICHER_GRANT, 'pro')

    expect(await planOf(USER_RICHER_GRANT)).toBe('proPlus')
  })

  it('keeps the paid Subscription when the Grant is for less', async () => {
    await grantPlan(USER_LESSER_GRANT, 'free')
    await subscribePlan(USER_LESSER_GRANT, 'pro')

    expect(await planOf(USER_LESSER_GRANT)).toBe('pro')
  })
})

// A declined renewal is Stripe retrying a card, not an ending. The Plan is
// untouched for as long as that lasts, and the app says so while the card can
// still be fixed (ADR-0008).
describe('plan.current while a renewal is failing', () => {
  it('keeps the subscribed Plan for as long as Stripe retries', async () => {
    await subscribePlan(USER_RETRYING, 'pro', { status: 'past_due' })

    expect((await callerFor(USER_RETRYING).plan.current()).plan).toBe('pro')
  })

  it('reports the failure, so the app can offer to fix the card', async () => {
    expect((await callerFor(USER_RETRYING).plan.current()).renewalFailing).toBe(
      true,
    )
  })

  it('reports it even when a Grant is carrying the Plan anyway', async () => {
    // The Grant is why they still read their history; it is not why their card
    // was declined, and staying quiet would leave the card unfixed.
    await grantPlan(USER_RETRYING_GRANT, 'proPlus')
    await subscribePlan(USER_RETRYING_GRANT, 'pro', { status: 'past_due' })

    expect(await callerFor(USER_RETRYING_GRANT).plan.current()).toMatchObject({
      plan: 'proPlus',
      renewalFailing: true,
    })
  })

  it('says nothing once the payment is recovered', async () => {
    await setSubscriptionStatus(USER_RETRYING, 'active')

    expect(await callerFor(USER_RETRYING).plan.current()).toMatchObject({
      plan: 'pro',
      renewalFailing: false,
    })
  })

  it('stays quiet about a Plan the app no longer recognises', async () => {
    // That Subscription confers nothing, so there is no access to lose and
    // nothing the user could usefully be asked to fix.
    await subscribeRetiredPlan(USER_RETRYING_RETIRED, 'past_due')

    expect(await callerFor(USER_RETRYING_RETIRED).plan.current()).toMatchObject(
      {
        plan: 'free',
        renewalFailing: false,
      },
    )
  })
})

describe('plan.current for a subscriber', () => {
  it('reports a Subscription with no end in sight', async () => {
    await subscribePlan(USER_MANAGING, 'pro')

    expect(
      (await callerFor(USER_MANAGING).plan.current()).subscription,
    ).toEqual({
      plan: 'pro',
      endsAt: null,
      billedBy: 'stripe',
      alsoBilledBy: null,
    })
  })

  it('says when access ends once a cancellation is pending', async () => {
    const endsAt = new Date('2026-10-14T09:30:00.000Z')
    await scheduleCancellation(USER_MANAGING, endsAt)

    expect(
      (await callerFor(USER_MANAGING).plan.current()).subscription,
    ).toEqual({ plan: 'pro', endsAt, billedBy: 'stripe', alsoBilledBy: null })
  })

  it('reads the end date when Stripe recorded it as a date', async () => {
    const endsAt = new Date('2026-11-01T00:00:00.000Z')
    await subscribePlan(USER_MANAGING_DATED, 'pro')
    await scheduleCancellationOn(USER_MANAGING_DATED, endsAt)

    expect(
      (await callerFor(USER_MANAGING_DATED).plan.current()).subscription,
    ).toEqual({ plan: 'pro', endsAt, billedBy: 'stripe', alsoBilledBy: null })
  })

  it('offers nothing to manage once the Subscription has ended', async () => {
    await subscribePlan(USER_MANAGING_CANCELED, 'pro', { status: 'canceled' })

    expect(
      (await callerFor(USER_MANAGING_CANCELED).plan.current()).subscription,
    ).toBeNull()
  })
})

describe('plan.current for an App Store subscriber', () => {
  it('confers the Plan and reports the App Store as billing it', async () => {
    await subscribeInStore(USER_APP_STORE, {
      expiresAt: new Date(Date.now() + 86_400_000),
    })

    expect(await callerFor(USER_APP_STORE).plan.current()).toMatchObject({
      plan: 'pro',
      subscription: {
        plan: 'pro',
        endsAt: null,
        billedBy: 'appStore',
        alsoBilledBy: null,
      },
    })
  })

  it('says when access ends once auto-renew is off', async () => {
    const endsAt = new Date(Date.now() + 86_400_000)
    await subscribeInStore(USER_APP_STORE_ENDING, {
      expiresAt: endsAt,
      willRenew: false,
    })

    expect(
      (await callerFor(USER_APP_STORE_ENDING).plan.current()).subscription,
    ).toEqual({ plan: 'pro', endsAt, billedBy: 'appStore', alsoBilledBy: null })
  })

  it('confers nothing once the store says it expired', async () => {
    await subscribeInStore(USER_APP_STORE_LAPSED, {
      expiresAt: new Date(Date.now() - 60_000),
    })

    expect(await callerFor(USER_APP_STORE_LAPSED).plan.current()).toMatchObject(
      { plan: 'free', subscription: null },
    )
  })

  it('reports Stripe when the web Subscription is also live', async () => {
    await subscribeInStore(USER_APP_STORE_AND_STRIPE, {
      expiresAt: new Date(Date.now() + 86_400_000),
    })
    await subscribePlan(USER_APP_STORE_AND_STRIPE, 'pro')

    expect(
      (await callerFor(USER_APP_STORE_AND_STRIPE).plan.current()).subscription,
    ).toMatchObject({ billedBy: 'stripe', alsoBilledBy: 'appStore' })
  })
})

describe('plan.syncStore', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('reads only the caller from RevenueCat and confers what it bought', async () => {
    vi.stubEnv('REVENUECAT_SECRET_API_KEY', 'sk_fixture')
    const fetch = vi.fn((_url: string, _init?: RequestInit) =>
      Promise.resolve(
        Response.json({
          subscriber: {
            entitlements: {
              pro: {
                expires_date: '2099-01-01T00:00:00Z',
                product_identifier: 'pro_yearly',
              },
            },
            subscriptions: {
              pro_yearly: { store: 'app_store', unsubscribe_detected_at: null },
            },
          },
        }),
      ),
    )
    vi.stubGlobal('fetch', fetch)

    await callerFor(USER_SYNCING).plan.syncStore()

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0][0]).toBe(
      `https://api.revenuecat.com/v1/subscribers/${USER_SYNCING}`,
    )
    expect(
      new Headers(fetch.mock.calls[0][1]?.headers).get('x-is-sandbox'),
    ).toBe('true')
    expect(await callerFor(USER_SYNCING).plan.current()).toMatchObject({
      plan: 'pro',
      subscription: { billedBy: 'appStore' },
    })
  })

  it('does nothing when RevenueCat is not configured', async () => {
    vi.stubEnv('REVENUECAT_SECRET_API_KEY', '')
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)

    await callerFor(USER_SYNCING).plan.syncStore()

    expect(fetch).not.toHaveBeenCalled()
  })

  it('refuses a signed-out caller', async () => {
    await expect(anonCaller.plan.syncStore()).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    })
  })
})
