import { PACKAGE_TYPE } from 'react-native-purchases'
import {
  buyPackage,
  restoreStorePurchases,
  revenueCatKey,
  sellsOnWeb,
  storeOffer,
  storePackagesFrom,
} from './purchases'

const mockCalls: Array<string> = []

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
        return Promise.resolve()
      },
      restorePurchases: () => {
        mockCalls.push('restore')
        return Promise.resolve()
      },
    },
  }
})

describe('sellsOnWeb', () => {
  it('sends US store accounts to the web, in either store code', () => {
    expect(sellsOnWeb('USA')).toBe(true)
    expect(sellsOnWeb('US')).toBe(true)
    expect(sellsOnWeb('usa')).toBe(true)
  })

  it('sells in the app everywhere else', () => {
    expect(sellsOnWeb('CAN')).toBe(false)
    expect(sellsOnWeb('GB')).toBe(false)
    expect(sellsOnWeb('AUS')).toBe(false)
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

describe('revenueCatKey', () => {
  it('uses the iOS key on iOS only', () => {
    expect(revenueCatKey('ios', 'appl_fixture')).toBe('appl_fixture')
    expect(revenueCatKey('android', 'appl_fixture')).toBeNull()
    expect(revenueCatKey('ios', '')).toBeNull()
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
