export const DIAL_IN = 'Dial in'
export const ERROR_DIAL_IN =
  "We couldn't change this dialed-in brew. Try again."

export const markLabel = (coffeeName: string) =>
  `Mark ${coffeeName} as dialed in`
export const clearLabel = (coffeeName: string) =>
  `Dialed in ${coffeeName} — clear`
export const referenceHeading = (deviceName: string) =>
  `Dialed-in for ${deviceName}`

export const DIALED_IN_TOGGLE_TEST_ID_PREFIX = 'dialed-in-toggle-'
export const DIALED_IN_REFERENCE_TEST_ID = 'dialed-in-reference'
