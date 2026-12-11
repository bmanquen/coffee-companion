import { Platform } from 'react-native'
import Purchases, {
  PACKAGE_TYPE,
  PURCHASES_ERROR_CODE,
} from 'react-native-purchases'
import type {
  PurchasesPackage,
  PurchasesStoreProduct,
} from 'react-native-purchases'
import type { StoreOffer, StorePackage } from './types'

const WEB_SALE_COUNTRIES = new Set(['US', 'USA'])

export function sellsOnWeb(countryCode: string): boolean {
  return WEB_SALE_COUNTRIES.has(countryCode.toUpperCase())
}

export function revenueCatKey(
  os: string = Platform.OS,
  iosKey: string | undefined = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
): string | null {
  return os === 'ios' && iosKey ? iosKey : null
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

function isCancelled(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR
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
  if (!(await signIn(userId))) return UNAVAILABLE
  const storefront = await Purchases.getStorefront()
  if (!storefront) return UNAVAILABLE
  if (sellsOnWeb(storefront.countryCode)) return { kind: 'web' }

  const offerings = await Purchases.getOfferings()
  const available = offerings.current?.availablePackages ?? []
  offered.clear()
  for (const storePackage of available) {
    offered.set(storePackage.identifier, storePackage)
  }
  const packages = storePackagesFrom(available)
  return packages.length > 0 ? { kind: 'inApp', packages } : UNAVAILABLE
}

export async function buyPackage(
  userId: string,
  packageId: string,
): Promise<'bought' | 'cancelled'> {
  const storePackage = offered.get(packageId)
  if (!storePackage) throw new Error(`No store package ${packageId}`)
  if (!(await signIn(userId))) throw new Error('RevenueCat is not configured')
  try {
    await Purchases.purchasePackage(storePackage)
    return 'bought'
  } catch (error) {
    if (isCancelled(error)) return 'cancelled'
    throw error
  }
}

export async function restoreStorePurchases(userId: string): Promise<void> {
  if (!(await signIn(userId))) throw new Error('RevenueCat is not configured')
  await Purchases.restorePurchases()
}
