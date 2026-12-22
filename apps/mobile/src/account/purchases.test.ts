import { PACKAGE_TYPE, PURCHASES_ERROR_CODE } from 'react-native-purchases'
import {
  buyPackage,
  inAppStore,
  restoreStorePurchases,
  revenueCatKey,
  sellsOnWeb,
  storeOffer,
  storePackagesFrom,
} from './purchases'

const mockCalls: Array<string> = []
const mockPurchaseFailures: Array<{ code: string }> = []

jest.mock('react-native-purchases', () => {
  const actual = jest.requireActual('react-native-purchases')
  const annual = {
    identifier: '$rc_annual',
    packageType: actual.PACKAGE_TYPE.ANNUAL,
    product: { priceString: '£44.99' },
  }
  return {
    ...actual,
    __esModule: true,
    default: {
      configure: ({ appUserID }: { appUserID: string }) => {
        mockCalls.push(`configure ${appUserID}`)
      },
      logIn: (userId: string) => {
        mockCalls.push(`logIn ${userId}`)
        return Promise.resolve()
      },
      getStorefront: () => Promise.resolve({ countryCode: 'GBR' }),
      getOfferings: () =>
        Promise.resolve({ current: { availablePackages: [annual] } }),
      purchasePackage: () => {
        mockCalls.push('purchase')
        const failure = mockPurchaseFailures.shift()
        return failure ? Promise.reject(failure) : Promise.resolve()
      },
      restorePurchases: () => {
        mockCalls.push('restore')
        return Promise.resolve()
      },
    },
  }
})

describe('sellsOnWeb', () => {
  it('sends US App Store accounts to the web, in either store code', () => {
    expect(sellsOnWeb('appStore', 'USA')).toBe(true)
    expect(sellsOnWeb('appStore', 'US')).toBe(true)
    expect(sellsOnWeb('appStore', 'usa')).toBe(true)
  })

  it('sells in the app everywhere else', () => {
    expect(sellsOnWeb('appStore', 'CAN')).toBe(false)
    expect(sellsOnWeb('appStore', 'GB')).toBe(false)
    expect(sellsOnWeb('appStore', 'AUS')).toBe(false)
  })

  it('sells through Google Play in the US too', () => {
    expect(sellsOnWeb('playStore', 'USA')).toBe(false)
    expect(sellsOnWeb('playStore', 'US')).toBe(false)
  })
})

describe('storePackagesFrom', () => {
  it('keeps the monthly and annual packages at the store price', () => {
    expect(
      storePackagesFrom([
        {
          identifier: '$rc_annual',
          packageType: PACKAGE_TYPE.ANNUAL,
          product: { priceString: '£44.99' },
        },
        {
          identifier: '$rc_weekly',
          packageType: PACKAGE_TYPE.WEEKLY,
          product: { priceString: '£1.99' },
        },
        {
          identifier: '$rc_monthly',
          packageType: PACKAGE_TYPE.MONTHLY,
          product: { priceString: '£4.99' },
        },
      ]),
    ).toEqual([
      { id: '$rc_annual', period: 'annual', price: '£44.99' },
      { id: '$rc_monthly', period: 'monthly', price: '£4.99' },
    ])
  })
})

describe('inAppStore', () => {
  it('bills through the App Store on iOS and Google Play on Android', () => {
    expect(inAppStore('ios')).toBe('appStore')
    expect(inAppStore('android')).toBe('playStore')
    expect(inAppStore('web')).toBeNull()
  })
})

describe('revenueCatKey', () => {
  const keys = { appStore: 'appl_fixture', playStore: 'goog_fixture' }

  it("uses each store's own key", () => {
    expect(revenueCatKey('appStore', keys)).toBe('appl_fixture')
    expect(revenueCatKey('playStore', keys)).toBe('goog_fixture')
  })

  it('starts nothing without a store or without its key', () => {
    expect(revenueCatKey(null, keys)).toBeNull()
    expect(revenueCatKey('playStore', { ...keys, playStore: '' })).toBeNull()
    expect(
      revenueCatKey('appStore', { appStore: undefined, playStore: 'goog_x' }),
    ).toBeNull()
  })
})

describe('buying for the signed-in account', () => {
  it('buys and restores as the account that asks, after another account loaded its offer', async () => {
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY = 'appl_fixture'

    await storeOffer('user-a')
    await storeOffer('user-b')
    await buyPackage('user-a', '$rc_annual')
    await storeOffer('user-b')
    await restoreStorePurchases('user-a')

    expect(mockCalls).toEqual([
      'configure user-a',
      'logIn user-b',
      'logIn user-a',
      'purchase',
      'logIn user-b',
      'logIn user-a',
      'restore',
    ])
  })
})

describe('buyPackage', () => {
  it('reports a purchase still waiting on payment as pending, not as a failure', async () => {
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY = 'appl_fixture'
    await storeOffer('user-a')
    mockPurchaseFailures.push({
      code: PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR,
    })

    await expect(buyPackage('user-a', '$rc_annual')).resolves.toBe('pending')
  })

  it('still fails a purchase the store refused', async () => {
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY = 'appl_fixture'
    await storeOffer('user-a')
    mockPurchaseFailures.push({
      code: PURCHASES_ERROR_CODE.PURCHASE_NOT_ALLOWED_ERROR,
    })

    await expect(buyPackage('user-a', '$rc_annual')).rejects.toEqual({
      code: PURCHASES_ERROR_CODE.PURCHASE_NOT_ALLOWED_ERROR,
    })
  })
})
