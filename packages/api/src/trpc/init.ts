import { TRPCError, initTRPC } from '@trpc/server'
import superjson from 'superjson'
import { auth } from '../lib/auth'
import { log, requestField } from '../lib/log'
import { e2eBypassSession } from '../lib/e2e-auth'
import { ACCOUNT_PENDING_DELETION, deletedAtOf } from '../lib/account-status'
import { resolvePlan } from '../lib/allowance'
import { GearLimitReached } from '../lib/plan'
import { lookupNameClashMessage } from '../lib/lookup-name'
import { missingReferenceMessage } from '../lib/pg-error'
import { shelfLoader } from '../lib/shelf'
import type { Shelf } from '../lib/shelf'
import type { PlanId } from '../lib/plan'
import type { LogLevel } from '../lib/log'

export interface TRPCContext {
  headers: Headers
  // Written by authedProcedure, not passed through `next`: onError only ever
  // sees what createContext returned. Keyed by procedure because one context
  // serves a whole batch, and a public procedure in that batch belongs to
  // nobody however the rest of it authed. See ADR-0012.
  callers?: Map<string, Caller>
}

export interface Caller {
  id: string
  plan?: PlanId
}

const t = initTRPC.context<TRPCContext>().create({
  transformer: superjson,
  errorFormatter: ({ shape, error }) => ({
    ...shape,
    data: {
      ...shape.data,
      gearLimit:
        error.cause instanceof GearLimitReached
          ? {
              plan: error.cause.plan,
              limit: error.cause.limit,
              item: error.cause.item,
            }
          : null,
    },
  }),
})

export const createTRPCRouter = t.router
export const createCallerFactory = t.createCallerFactory

// A refusal is the server working; only a bug it could not name is an error.
const levelFor = (code: TRPCError['code']): LogLevel =>
  code === 'INTERNAL_SERVER_ERROR' ? 'error' : 'warn'

// One line per call, on the base procedure so anonymous calls are logged too,
// and outermost so it sees what the authed middleware refused.
// The database's refusals, named once here rather than checked per router.
const databaseRefusals = t.middleware(async ({ next }) => {
  const result = await next()
  if (!result.ok) {
    const clash = lookupNameClashMessage(result.error)
    const missing = missingReferenceMessage(result.error)
    const refusal = clash
      ? { code: 'CONFLICT' as const, message: clash }
      : missing
        ? { code: 'NOT_FOUND' as const, message: missing }
        : null
    if (refusal) {
      return {
        ...result,
        error: new TRPCError({ ...refusal, cause: result.error.cause }),
      }
    }
  }
  return result
})

export const publicProcedure = t.procedure
  .use(async ({ ctx, next, path, type }) => {
    const started = performance.now()
    const result = await next()
    const duration = Math.round(performance.now() - started)
    const userId = ctx.callers?.get(path)?.id

    log(result.ok ? 'info' : levelFor(result.error.code), 'procedure', {
      path,
      type,
      ok: result.ok,
      ...(result.ok ? {} : { code: result.error.code }),
      duration,
      ...requestField(ctx.headers),
      ...(userId ? { userId } : {}),
    })

    return result
  })
  .use(databaseRefusals)

// What a user's Plan allows them to read: the Plan itself, and the Shelf whose
// size it sets.
interface Allowance {
  plan: PlanId
  shelf: () => Promise<Shelf>
}

// Resolved once per request rather than once per procedure: tRPC batches a
// dashboard's feeds into a single HTTP request, and the adapter builds one
// context object for it. Keyed on that object, so it is discarded with the
// request. Resolving the Plan and the Shelf together also stops them
// disagreeing — the Shelf's size comes from the Plan.
const allowances = new WeakMap<TRPCContext, Promise<Allowance>>()

function allowanceFor(ctx: TRPCContext, userId: string): Promise<Allowance> {
  const cached = allowances.get(ctx)
  if (cached) return cached

  // Stored before the first await, so procedures sharing a request share this
  // promise rather than racing to resolve one each.
  const pending = resolvePlan(userId).then((plan) => ({
    plan,
    shelf: shelfLoader(userId, plan),
  }))
  allowances.set(ctx, pending)
  return pending
}

export const authedProcedure = publicProcedure.use(
  async ({ ctx, next, path }) => {
    // e2e bypass (test builds only) takes precedence; otherwise resolve the real
    // session from better-auth.
    const session =
      e2eBypassSession(ctx.headers) ??
      (await auth.api.getSession({ headers: ctx.headers }))

    if (!session) {
      throw new TRPCError({ code: 'UNAUTHORIZED' })
    }

    // Before the allowance: a failure resolving it is exactly the error worth
    // naming a caller on.
    const caller: Caller = { id: session.user.id }
    ctx.callers = (ctx.callers ?? new Map()).set(path, caller)

    const deletedAt = await deletedAtOf(session.user.id)
    if (deletedAt) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: ACCOUNT_PENDING_DELETION,
      })
    }

    const { plan, shelf } = await allowanceFor(ctx, session.user.id)
    caller.plan = plan

    return next({ ctx: { ...ctx, session, plan, shelf } })
  },
)

// A session that belongs to an account in the restore window. Live accounts
// and signed-out callers are refused.
export const pendingProcedure = publicProcedure.use(
  async ({ ctx, next, path }) => {
    const session =
      e2eBypassSession(ctx.headers) ??
      (await auth.api.getSession({ headers: ctx.headers }))

    if (!session) {
      throw new TRPCError({ code: 'UNAUTHORIZED' })
    }

    const caller: Caller = { id: session.user.id }
    ctx.callers = (ctx.callers ?? new Map()).set(path, caller)

    const deletedAt = await deletedAtOf(session.user.id)
    if (!deletedAt) {
      throw new TRPCError({ code: 'FORBIDDEN' })
    }

    return next({ ctx: { ...ctx, session } })
  },
)
