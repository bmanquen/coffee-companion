import type {
  CurrentGrant,
  CurrentSubscription,
  EndedGrant,
  PlanId,
  Store,
} from '@coffee-companion/api/lib/plan'

export type AccountPlan = {
  plan: PlanId
  subscription: CurrentSubscription | null
  grant: CurrentGrant | null
  endedGrant: EndedGrant | null
}

export type StorePackage = {
  id: string
  period: 'monthly' | 'annual'
  price: string
}

export type StoreOffer =
  | { kind: 'web' }
  | { kind: 'inApp'; store: Store; packages: Array<StorePackage> }
  | { kind: 'unavailable' }

export type BuyResult = 'bought' | 'cancelled' | 'pending'

export type WebPage = '/pricing' | '/account' | '/privacy'

export type AccountApi = {
  plan: () => Promise<AccountPlan>
  storeOffer: (userId: string) => Promise<StoreOffer>
  buy: (userId: string, packageId: string) => Promise<BuyResult>
  restorePurchases: (userId: string) => Promise<void>
  manageInStore: (store: Store) => Promise<void>
  openWeb: (page: WebPage) => Promise<void>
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
  storeOffer: () => Promise.resolve({ kind: 'unavailable' }),
  buy: offline,
  restorePurchases: offline,
  manageInStore: offline,
  openWeb: offline,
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
