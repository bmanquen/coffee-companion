// The Plan catalogue: the identifiers, what each Plan allows, and how a limit
// is worded. Deliberately free of database access so the web app can import it
// and reason about limits before asking the server to refuse.

export type PlanId = 'free' | 'pro' | 'proPlus'

export type Store = 'appStore' | 'playStore'

export type BilledBy = 'stripe' | Store

const storeName: Record<Store, string> = {
  appStore: 'the App Store',
  playStore: 'Google Play',
}

export const storeSubscriptionsUrl: Record<Store, string> = {
  appStore: 'https://apps.apple.com/account/subscriptions',
  playStore: 'https://play.google.com/store/account/subscriptions',
}

export function billedByLine(store: Store): string {
  return `Billed through ${storeName[store]}.`
}

export function storeDeleteLine(store: Store): string {
  return `Deleting your account doesn't cancel your subscription with ${storeName[store]}. Cancel it there so you aren't charged again.`
}

// A paid Subscription as the app shows it: which Plan it buys, when access
// ends if a cancellation is pending, and who takes the payment.
export type CurrentSubscription = {
  plan: PlanId
  endsAt: Date | null
  billedBy: BilledBy
  alsoBilledBy: Store | null
}

// A Grant as the app shows it: the most generous live paid Grant, when that
// ends if it expires, and the Plan that continues after that date when a
// lesser Grant outlasts it. endsAt and afterThat are null when the winning
// Grant does not expire.
export type CurrentGrant = {
  plan: PlanId
  endsAt: Date | null
  afterThat: PlanId | null
}

// A Grant that has already expired. Shown only so /account can say the Plan
// ended, rather than treating the user as someone who never had one.
export type EndedGrant = { plan: PlanId; endedAt: Date }

export type BillingPeriod = 'monthly' | 'annual'

// A declined renewal is Stripe retrying a card, not an ending, and nothing may
// Seal while it can still be fixed (ADR-0008) — so this is a status in which a
// Subscription still confers its Plan.
export const RETRYING = 'past_due'

export const paidStatuses = ['active', 'trialing', RETRYING]

// What a Plan costs, as the seller has it on record. The amount is in whole
// currency units — 4.99, not 499 — so nothing outside the billing module has to
// know how a payment provider stores money.
export type PlanPrice = {
  planId: PlanId
  period: BillingPeriod
  amount: number
  currency: string
}

const rank: Array<PlanId> = ['free', 'pro', 'proPlus']

export const planName: Record<PlanId, string> = {
  free: 'Free',
  pro: 'Pro',
  proPlus: 'Pro+',
}

// Whether a Plan can be bought. An unsellable Plan is the only kind that can
// receive Interest — the way to have a sellable one is to subscribe to it.
export const sellable: Record<PlanId, boolean> = {
  free: true,
  pro: true,
  proPlus: false,
}

export type GearResource = 'grinders' | 'brewingDevices'

// null is unlimited.
export type GearLimits = Record<GearResource, number | null>

export const planLimits: Record<PlanId, GearLimits> = {
  free: { grinders: 1, brewingDevices: 3 },
  pro: { grinders: null, brewingDevices: null },
  proPlus: { grinders: null, brewingDevices: null },
}

// How many Coffees a Plan keeps readable, most recently brewed first. null is
// the whole library.
export const shelfSizes: Record<PlanId, number | null> = {
  free: 5,
  pro: null,
  proPlus: null,
}

const gearLabel: Record<GearResource, { one: string; many: string }> = {
  grinders: { one: 'Grinder', many: 'Grinders' },
  brewingDevices: { one: 'Brewing Device', many: 'Brewing Devices' },
}

// Reads a Plan identifier back out of a store that lowercases what it is
// given, so proPlus comes back as proplus. Anything unrecognised is undefined
// rather than Free, so a caller has to decide what an unknown Plan means.
export function planIdFrom(value: string): PlanId | undefined {
  return rank.find((planId) => planId.toLowerCase() === value.toLowerCase())
}

export function mostGenerous(plans: Array<PlanId>): PlanId {
  return plans.reduce<PlanId>(
    (best, plan) => (rank.indexOf(plan) > rank.indexOf(best) ? plan : best),
    'free',
  )
}

export type GearLimit = { plan: PlanId; limit: number; item: GearResource }

export class GearLimitReached extends Error {
  readonly plan: PlanId
  readonly limit: number
  readonly item: GearResource

  constructor({ plan, limit, item }: GearLimit) {
    super('Plan limit reached.')
    this.name = 'GearLimitReached'
    this.plan = plan
    this.limit = limit
    this.item = item
  }
}

export function gearLimitWords({ plan, limit, item }: GearLimit): string {
  const label = limit === 1 ? gearLabel[item].one : gearLabel[item].many
  const upgrade = plan === 'free' ? ' Subscribe to add more.' : ''
  return `${planName[plan]} holds ${limit} ${label}.${upgrade}`
}

// How a Plan's equipment limit is worded, wherever it is said — the server's
// refusal and the app's warning before the user reaches it. Null when the Plan
// holds as much as the user likes.
export function gearLimitSentence(
  plan: PlanId,
  resource: GearResource,
): string | null {
  const limit = planLimits[plan][resource]
  if (limit === null) return null

  return gearLimitWords({ plan, limit, item: resource })
}
