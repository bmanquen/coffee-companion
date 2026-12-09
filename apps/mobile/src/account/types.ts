import type {
  CurrentGrant,
  CurrentSubscription,
  EndedGrant,
  PlanId,
} from '@coffee-companion/api/lib/plan'

export type AccountPlan = {
  plan: PlanId
  subscription: CurrentSubscription | null
  grant: CurrentGrant | null
  endedGrant: EndedGrant | null
}

export type AccountApi = {
  plan: () => Promise<AccountPlan>
  personDeleteConfigured: () => Promise<boolean>
  remove: () => Promise<void>
  restore: () => Promise<void>
}

const offline = () => Promise.reject(new Error('Not connected'))

export const idleAccountApi: AccountApi = {
  plan: () =>
    Promise.resolve({
      plan: 'free',
      subscription: null,
      grant: null,
      endedGrant: null,
    }),
  personDeleteConfigured: () => Promise.resolve(false),
  remove: offline,
  restore: offline,
}

export function pendingDeletionSince(
  deletedAt: Date | string | null | undefined,
): Date | null {
  if (deletedAt instanceof Date) return deletedAt
  if (typeof deletedAt !== 'string' || deletedAt === '') return null
  const parsed = new Date(deletedAt)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}
