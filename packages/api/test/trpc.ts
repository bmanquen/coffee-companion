import { afterAll, beforeAll, beforeEach } from 'vitest'
import { eq, inArray, sql } from 'drizzle-orm'
import { db } from '../src/db'
import { REQUEST_ID_HEADER, setLogSink } from '../src/lib/log'
import {
  brewingDeviceTypes,
  planGrants,
  storeSubscriptions,
  subscription,
  user,
} from '../src/db/schema'
import { createCallerFactory } from '../src/trpc/init'
import { trpcRouter } from '../src/trpc/router'
import { allowE2EAuthUsers } from './e2e-auth'
import type { InsertCoffee } from '../src/db/zod'
import type { PlanId } from '../src/lib/plan'
import type { LogLevel } from '../src/lib/log'

// Shared setup for the per-router integration tests. Each router has its own
// `<router>.integration.test.ts` file; they all authenticate through the e2e
// cookie bypass instead of mocking better-auth. Enabling it here (imported by
// every integration file) keeps those files free of auth boilerplate.
//
// See src/lib/e2e-auth.ts for the bypass: with E2E_BYPASS_AUTH set and
// NODE_ENV=test, an `e2e_auth=<userId>` cookie authenticates as that user.
process.env.E2E_BYPASS_AUTH = 'true'
process.env.NODE_ENV = 'test'

export const UNKNOWN_UUID = '00000000-0000-4000-8000-000000000000'

// A request id per headers object, the way the server entry puts one on every
// request it handles: procedures sharing one context share the id, and each
// context built afresh gets its own.
const requestHeaders = (extra: Record<string, string> = {}) =>
  new Headers({ [REQUEST_ID_HEADER]: crypto.randomUUID(), ...extra })

const cookieFor = (userId: string) =>
  requestHeaders({ cookie: `e2e_auth=${userId}` })

// A caller authenticated as the given user id (must exist in the `user` table).
// Builds a context per call, so each procedure is its own request — matching an
// app that fires one query at a time, and keeping per-request state (the Plan
// and the Shelf) from going stale across a test file.
export const callerFor = (userId: string) => {
  allowE2EAuthUsers([userId])
  return createCallerFactory(trpcRouter)(() => ({ headers: cookieFor(userId) }))
}

// A caller whose procedures all share one context, the way tRPC's HTTP batching
// puts a dashboard's feeds in a single request. Use it to assert what a request
// resolves once; prefer callerFor everywhere else.
export const batchedCallerFor = (userId: string) => {
  allowE2EAuthUsers([userId])
  const ctx = { headers: cookieFor(userId) }
  return createCallerFactory(trpcRouter)(ctx)
}

// A caller with no bypass cookie → treated as unauthenticated.
export const anonCaller = createCallerFactory(trpcRouter)(() => ({
  headers: requestHeaders(),
}))

// What the procedures under test wrote through the logging seam. Emptied before
// each test and unwired at the end of the file, so one file's lines never reach
// another's assertions.
export function captureLogLines() {
  const lines: Array<{
    level: LogLevel
    message: string
    fields: Record<string, unknown>
  }> = []

  beforeEach(() => {
    lines.length = 0
    setLogSink((level, message, fields) =>
      lines.push({ level, message, fields }),
    )
  })
  afterAll(() => setLogSink(null))

  return lines
}

// Puts a user on a paid Plan without any payment, the way a comp or a
// developer's own account does. Call it before any fixture that exercises a
// paid Plan's allowances.
export const grantPlan = async (
  userId: string,
  planId: PlanId,
  { reason = 'integration test', expiresAt = null }: GrantOptions = {},
) => {
  await db.insert(planGrants).values({ userId, planId, reason, expiresAt })
}

type GrantOptions = { reason?: string; expiresAt?: Date | null }

// The row the Stripe plugin writes when a purchase completes, without going
// near Stripe. The plan name is stored lowercased because that is what the
// plugin persists; status defaults to a Subscription that is being paid for.
export const subscribePlan = async (
  userId: string,
  planId: PlanId,
  { status = 'active' }: { status?: string } = {},
) => {
  await db.insert(subscription).values({
    id: crypto.randomUUID(),
    plan: planId.toLowerCase(),
    referenceId: userId,
    status,
  })
}

export const subscribeInStore = async (
  userId: string,
  {
    planId = 'pro',
    expiresAt,
    willRenew = true,
  }: { planId?: PlanId; expiresAt: Date | null; willRenew?: boolean },
) => {
  await db.insert(storeSubscriptions).values({
    userId,
    store: 'appStore',
    productId: 'pro_monthly',
    planId,
    expiresAt,
    willRenew,
  })
}

// A Subscription to a Plan the app no longer recognises — a price retired while
// someone was still on it. It confers nothing, so nothing about it is the user's
// to put right.
export const subscribeRetiredPlan = async (userId: string, status: string) => {
  await db.insert(subscription).values({
    id: crypto.randomUUID(),
    plan: 'legacy-gold',
    referenceId: userId,
    status,
  })
}

// Moves a Subscription to the status Stripe would next put it in. Every way a
// paid Plan ends reaches the app as this column changing, so driving it is
// driving the event that wrote it.
export const setSubscriptionStatus = async (userId: string, status: string) => {
  await db
    .update(subscription)
    .set({ status })
    .where(eq(subscription.referenceId, userId))
}

// A cancellation Stripe has accepted but not yet acted on: the Subscription is
// still paid up, and stays that way until the period runs out.
export const scheduleCancellation = async (userId: string, endsAt?: Date) => {
  await db
    .update(subscription)
    .set({ cancelAtPeriodEnd: true, periodEnd: endsAt })
    .where(eq(subscription.referenceId, userId))
}

// The same cancellation expressed as Stripe's `cancel_at`: a date rather than
// a flag, which is how newer API versions record cancelling at period end.
export const scheduleCancellationOn = async (userId: string, endsAt: Date) => {
  await db
    .update(subscription)
    .set({ cancelAt: endsAt })
    .where(eq(subscription.referenceId, userId))
}

// Backdates every Grant a user holds, which is how a Plan lapses: no event
// arrives, the Grant simply stops applying on the next request.
export const expireGrants = async (userId: string) => {
  await db
    .update(planGrants)
    .set({ expiresAt: new Date(Date.now() - 60_000) })
    .where(eq(planGrants.userId, userId))
}

// Brewing device types are global rather than per-user, so they neither cascade
// with a test user nor belong to one file. Take whatever is already there, and
// hand back a `cleanup` that removes only the rows this file had to create.
export const deviceTypes = () => {
  const created: Array<string> = []
  return {
    findOrCreate: async (name: string) => {
      const existing = await db
        .select()
        .from(brewingDeviceTypes)
        .where(eq(brewingDeviceTypes.name, name))
      if (existing.length) return existing[0].id
      const [row] = await db
        .insert(brewingDeviceTypes)
        .values({ name })
        .returning()
      created.push(row.id)
      return row.id
    },
    cleanup: async () => {
      if (created.length) {
        await db
          .delete(brewingDeviceTypes)
          .where(inArray(brewingDeviceTypes.id, created))
      }
    },
  }
}

// Unique names sidestep cross-run collisions on globally-unique lookup columns;
// scope rows to a per-file test user so they cascade-delete with that user.
export const uniqFor = (userId: string) => (label: string) =>
  `${label} ${userId} ${Math.random()}`

// Coffee create now requires a roaster and roast level. Reuse one pair per
// caller so files that used to pass only a name stay one call.
export function createCoffeeFor(
  caller: ReturnType<typeof callerFor>,
  uniq: (label: string) => string,
) {
  let lookups: Promise<{ roasterId: string; roastLevelId: string }> | undefined
  const ensureLookups = () => {
    lookups ??= Promise.all([
      caller.roaster.create({ name: uniq('Roaster') }),
      caller.roastLevel.create({ name: uniq('Medium') }),
    ]).then(([roaster, roastLevel]) => ({
      roasterId: roaster.id,
      roastLevelId: roastLevel.id,
    }))
    return lookups
  }
  return async (name: string, extras: Partial<InsertCoffee> = {}) => {
    const ids = await ensureLookups()
    return caller.coffee.create({ name, ...ids, ...extras })
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

// A row saved before the database refused another user's data, for the reads
// that still hide one. Skips foreign keys and triggers for this transaction
// only, which takes a superuser, as the test databases have.
export const writeLegacy = <T>(write: (tx: Tx) => Promise<T>) =>
  db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL session_replication_role = replica`)
    return write(tx)
  })

// Registers beforeAll/afterAll to seed the given test users and tear them down.
// Deleting the users cascades all their scoped rows, so most files need no other
// cleanup; pass `onCleanup` for global rows (e.g. device types) that don't
// cascade. The DB client is closed last. Call this before registering any
// fixture beforeAll so the users exist by the time those fixtures run.
export function seedUsers(
  ids: Array<string>,
  onCleanup?: () => Promise<void> | void,
) {
  allowE2EAuthUsers(ids)
  beforeAll(async () => {
    await db.delete(user).where(inArray(user.id, ids))
    await db
      .insert(user)
      .values(ids.map((id) => ({ id, name: id, email: `${id}@example.com` })))
  })
  afterAll(async () => {
    await db.delete(user).where(inArray(user.id, ids))
    await onCleanup?.()
    await db.$client.end()
  })
}

export const calendarDaysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)
