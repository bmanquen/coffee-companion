import { PACKAGE_TYPE } from 'react-native-purchases'
import { revenueCatKey, sellsOnWeb, storePackagesFrom } from './purchases'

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
