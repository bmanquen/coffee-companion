import { gearLimitWords, planIdFrom } from '@coffee-companion/api/lib/plan'
import { BREW_DAY_OUT_OF_RANGE } from '@coffee-companion/api/lib/text-limits'
import type { GearLimit } from '@coffee-companion/api/lib/plan'

function trpcCodeOf(error: unknown): unknown {
  if (
    error instanceof Error &&
    'data' in error &&
    typeof error.data === 'object' &&
    error.data !== null &&
    'code' in error.data
  ) {
    return error.data.code
  }
  return undefined
}

export const TRPC_FORBIDDEN = 'FORBIDDEN'
export const TRPC_NOT_FOUND = 'NOT_FOUND'
export const TRPC_CONFLICT = 'CONFLICT'
export const TRPC_PRECONDITION_FAILED = 'PRECONDITION_FAILED'

// espressoShot throws these with user-facing copy (sealed, missing device/shot,
// mismatched idempotent replay). BAD_REQUEST also carries raw Zod JSON, so it
// and other codes use the fallback.
const USER_FACING_TRPC_CODES = new Set([
  TRPC_FORBIDDEN,
  TRPC_NOT_FOUND,
  TRPC_CONFLICT,
  TRPC_PRECONDITION_FAILED,
])

function gearLimitOf(error: unknown): GearLimit | null {
  if (
    !(error instanceof Error) ||
    !('data' in error) ||
    typeof error.data !== 'object' ||
    error.data === null ||
    !('gearLimit' in error.data)
  ) {
    return null
  }
  const refusal: unknown = error.data.gearLimit
  if (
    typeof refusal !== 'object' ||
    refusal === null ||
    !('plan' in refusal) ||
    !('limit' in refusal) ||
    !('item' in refusal) ||
    typeof refusal.plan !== 'string' ||
    typeof refusal.limit !== 'number'
  ) {
    return null
  }
  const plan = planIdFrom(refusal.plan)
  const { item, limit } = refusal
  if (!plan || (item !== 'grinders' && item !== 'brewingDevices')) return null
  return { plan, limit, item }
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  const gearLimit = gearLimitOf(error)
  if (gearLimit) return gearLimitWords(gearLimit)
  if (!(error instanceof Error) || !error.message) return fallback
  if (error.message === BREW_DAY_OUT_OF_RANGE) return error.message
  const code = trpcCodeOf(error)
  if (typeof code !== 'string' || !USER_FACING_TRPC_CODES.has(code)) {
    return fallback
  }
  return error.message
}

export function isNotFound(error: unknown): boolean {
  return trpcCodeOf(error) === TRPC_NOT_FOUND
}

// The API answers a refusal with a tRPC code before it saves anything; a lost
// response, or a server error, may have come after the save committed.
export function mayHaveCommitted(error: unknown): boolean {
  const code = trpcCodeOf(error)
  return typeof code !== 'string' || code === 'INTERNAL_SERVER_ERROR'
}
