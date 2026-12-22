import { Platform } from 'react-native'
import Purchases, {
  PACKAGE_TYPE,
  PURCHASES_ERROR_CODE,
} from 'react-native-purchases'
import type {
  PurchasesPackage,
  PurchasesStoreProduct,
} from 'react-native-purchases'
import type { Store } from '@coffee-companion/api/lib/plan'
import type { BuyResult, StoreOffer, StorePackage } from './types'

const WEB_SALE_COUNTRIES = new Set(['US', 'USA'])

export function sellsOnWeb(store: Store, countryCode: string): boolean {
  return (
    store === 'appStore' && WEB_SALE_COUNTRIES.has(countryCode.toUpperCase())
  )
}

export function inAppStore(os: string = Platform.OS): Store | null {
  if (os === 'ios') return 'appStore'
  if (os === 'android') return 'playStore'
  return null
}

export function revenueCatKey(
  store: Store | null = inAppStore(),
  keys: Record<Store, string | undefined> = {
    appStore: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
    playStore: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  },
): string | null {
  return (store && keys[store]) || null
}

const periodOf: Partial<Record<PACKAGE_TYPE, StorePackage['period']>> = {
  [PACKAGE_TYPE.MONTHLY]: 'monthly',
  [PACKAGE_TYPE.ANNUAL]: 'annual',
}

type OfferedPackage = Pick<PurchasesPackage, 'identifier' | 'packageType'> & {
  product: Pick<PurchasesStoreProduct, 'priceString'>
}

export function storePackagesFrom(
  available: ReadonlyArray<OfferedPackage>,
): Array<StorePackage> {
  return available.flatMap((storePackage) => {
    const period = periodOf[storePackage.packageType]
    return period
      ? [
          {
            id: storePackage.identifier,
            period,
            price: storePackage.product.priceString,
          },
        ]
      : []
  })
}

function hasCode(error: unknown, code: PURCHASES_ERROR_CODE): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  )
}

let signedInAs: string | null = null
const offered = new Map<string, PurchasesPackage>()

async function signIn(userId: string): Promise<boolean> {
  const apiKey = revenueCatKey()
  if (!apiKey) return false
  if (signedInAs === null) {
    Purchases.configure({ apiKey, appUserID: userId })
  } else if (signedInAs !== userId) {
    await Purchases.logIn(userId)
  }
  signedInAs = userId
  return true
}

const UNAVAILABLE: StoreOffer = { kind: 'unavailable' }

export async function storeOffer(userId: string): Promise<StoreOffer> {
  const store = inAppStore()
  if (!store || !(await signIn(userId))) return UNAVAILABLE
  const storefront = await Purchases.getStorefront()
  if (!storefront) return UNAVAILABLE
  if (sellsOnWeb(store, storefront.countryCode)) return { kind: 'web' }

  const offerings = await Purchases.getOfferings()
  const available = offerings.current?.availablePackages ?? []
  offered.clear()
  for (const storePackage of available) {
    offered.set(storePackage.identifier, storePackage)
  }
  const packages = storePackagesFrom(available)
  return packages.length > 0 ? { kind: 'inApp', store, packages } : UNAVAILABLE
}

export async function buyPackage(
  userId: string,
  packageId: string,
): Promise<BuyResult> {
  const storePackage = offered.get(packageId)
  if (!storePackage) throw new Error(`No store package ${packageId}`)
  if (!(await signIn(userId))) throw new Error('RevenueCat is not configured')
  try {
    await Purchases.purchasePackage(storePackage)
    return 'bought'
  } catch (error) {
    if (hasCode(error, PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR)) {
      return 'cancelled'
    }
    if (hasCode(error, PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR)) {
      return 'pending'
    }
    throw error
  }
}

export async function restoreStorePurchases(userId: string): Promise<void> {
  if (!(await signIn(userId))) throw new Error('RevenueCat is not configured')
  await Purchases.restorePurchases()
}
